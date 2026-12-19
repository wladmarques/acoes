"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgendamentoService = void 0;
const connection_1 = require("../database/connection");
const env_1 = require("../config/env");
const solicitacoesRepository_1 = require("../database/repositories/solicitacoesRepository");
const auditoriaRepository_1 = require("../database/repositories/auditoriaRepository");
const notificacoesRepository_1 = require("../database/repositories/notificacoesRepository");
const configRepository_1 = require("../database/repositories/configRepository");
const organizacoesRepository_1 = require("../database/repositories/organizacoesRepository");
const timeUtils_1 = require("../utils/timeUtils");
const mutex_1 = require("../utils/mutex");
const logger_1 = require("../utils/logger");
async function avisarCancelamento(config, sol, ator, tag) {
    const canais = [...new Set([config.canal_notificacoes_decisoes_id, config.canal_notificacoes_decisoes_guild_policia_id || config.canal_solicitacoes_policia_id, config.canal_aprovadas_vantus_id].map(id => String(id || '').trim()).filter(Boolean))];
    for (const canalId of canais) {
        await notificacoesRepository_1.NotificacoesRepository.enfileirar('CANCELAMENTO', 'CANAL', canalId,
            { solicitacao: sol, cancelado_por_tag: tag, cancelado_por_tipo: ator }, sol.id, `cancelamento_${ator}_${canalId}_${sol.id}`);
    }
}
class AgendamentoService {
    /** Minutos de antecedência mínima para o jogador cancelar uma ação APROVADA. */
    static MIN_ANTecedENCIA_CANCELAMENTO = 15;
    /**
     * Realiza a reserva de um horário de forma estritamente transacional e atômica.
     * Garante que dois jogadores nunca conseguirão agendar o mesmo horário simultaneamente.
     */
    static async solicitarHorario(horarioId, jogadorId, jogadorTag, guildId, organizacaoId = null, quantidade = null, grupoLivre = null) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            // 0. Chave mestra (Painel Web): permite ou bloqueia o jogador de marcar
            // (agendar) ações pelo painel no Discord. Com desligada, o painel continua
            // consultável, mas nenhuma solicitação nova é criada.
            if (Number(config.marcar_acoes_no_discord ?? 1) === 0) {
                return { sucesso: false, motivo: 'Agendamentos estão pausados no momento: não é possível marcar ações pelo painel. Tente novamente mais tarde.' };
            }
            // Inicia transação imediata (bloqueio atômico de escrita no SQLite)
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                // 1. Busca e valida o horário
                const horario = await db.get('SELECT * FROM horarios WHERE id = ?', [horarioId]);
                if (!horario) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'O horário selecionado não existe mais no sistema.' };
                }
                // Verifica se ainda está disponível
                if (horario.status !== 'DISPONIVEL') {
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: 'Este horário acabou de ser reservado por outro jogador. Atualize o painel e selecione outro horário.'
                    };
                }
                // 2. Busca e valida a ação
                const acao = await db.get('SELECT * FROM acoes WHERE id = ?', [horario.acao_id]);
                if (!acao || acao.status !== 'ATIVA') {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Esta ação foi suspensa ou desativada pela administração.' };
                }
                // 2.1. Organização: o jogador precisa pertencer a uma organização cadastrada
                // (identificada pelo cargo do Discord informado no botão de confirmação).
                const origemVantus = !!env_1.env.DISCORD_GUILD_VANTUS_ID && guildId === env_1.env.DISCORD_GUILD_VANTUS_ID;
                if (!organizacaoId && !origemVantus) {
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: 'Não foi possível identificar a organização do seu cargo no Discord. Para marcar ações, você precisa pertencer a uma organização cadastrada — confira seu cargo com a administração.'
                    };
                }
                const organizacao = organizacaoId ? await organizacoesRepository_1.OrganizacoesRepository.buscarPorId(organizacaoId) : null;
                if (organizacaoId && !organizacao) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'A organização vinculada ao seu cargo não está mais cadastrada. Fale com a administração.' };
                }
                // 2.2. Quantidade de pessoas: obrigatória e dentro da faixa da ação
                // (mesmos valores exibidos ao jogador: min_criminosos/max_criminosos das regras).
                let regrasAcao = {};
                try { regrasAcao = JSON.parse(acao.regras || '{}'); } catch { }
                const minCriminosos = regrasAcao.min_criminosos || 1;
                const maxCriminosos = regrasAcao.max_criminosos || 10;
                if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 500) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: `Informe a quantidade de pessoas da ação (número inteiro, entre ${minCriminosos} e ${maxCriminosos}).` };
                }
                if (quantidade < minCriminosos || quantidade > maxCriminosos) {
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: `A ação ${acao.nome} exige entre ${minCriminosos} e ${maxCriminosos} criminoso(s). Você informou ${quantidade}.`
                    };
                }
                // 3. Validação temporal (antecedência mínima POR PORTE da ação e limite futuro)
                const antecedenciaAcao = configRepository_1.ConfigRepository.antecedenciaParaPorte(config, acao.porte || 'MEDIO');
                const validacaoTempo = timeUtils_1.TimeUtils.isHorarioValido(horario.data, horario.hora_inicio, antecedenciaAcao, config.max_dias_agendamento, config.timezone);
                if (!validacaoTempo.valido) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: validacaoTempo.motivo };
                }
                // 3.1. Regra do servidor: agendamento somente para o dia de hoje (fuso da cidade)
                if (Number(config.agendamento_somente_hoje ?? 1) === 1 && horario.data !== timeUtils_1.TimeUtils.hojeNoFuso(config.timezone)) {
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: 'As ações só podem ser marcadas para o dia de hoje. Volte no dia da ação para solicitar este horário.'
                    };
                }
                // 3.1. Validação de limites diários: organização (por porte) e limite global
                const porteAcao = acao.porte || 'MEDIO';
                const limiteOrg = {
                    'PEQUENO': organizacao?.limite_pequeno_dia,
                    'MEDIO': organizacao?.limite_medio_dia,
                    'GRANDE': organizacao?.limite_grande_dia
                }[porteAcao] ?? 0;
                if (limiteOrg > 0) {
                    const aprovadasOrg = await organizacoesRepository_1.OrganizacoesRepository.contarAprovadasNoDia(horario.data, porteAcao, organizacao.id);
                    if (aprovadasOrg >= limiteOrg) {
                        const nomePorte = porteAcao === 'PEQUENO' ? 'PEQUENO' : porteAcao === 'MEDIO' ? 'MÉDIO' : 'GRANDE';
                        await db.run('ROLLBACK;');
                        return {
                            sucesso: false,
                            motivo: `A sua organização (${organizacao.nome}) atingiu o limite diário de ${limiteOrg} ação(ões) de ${nomePorte} porte em ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)}.`
                        };
                    }
                }
                if (config.max_acoes_total_dia && config.max_acoes_total_dia > 0) {
                    const totalAprovadas = await solicitacoesRepository_1.SolicitacoesRepository.contarAcoesPorDataEPorte(horario.data, undefined, ['APROVADA']);
                    if (totalAprovadas >= config.max_acoes_total_dia) {
                        await db.run('ROLLBACK;');
                        return {
                            sucesso: false,
                            motivo: `O limite diário total de ações (${config.max_acoes_total_dia} ações) para o dia ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)} já foi atingido.`
                        };
                    }
                }
                if (porteAcao === 'GRANDE' && config.max_acoes_grande_dia && config.max_acoes_grande_dia > 0) {
                    const grandeAprovadas = await solicitacoesRepository_1.SolicitacoesRepository.contarAcoesPorDataEPorte(horario.data, 'GRANDE', ['APROVADA']);
                    if (grandeAprovadas >= config.max_acoes_grande_dia) {
                        await db.run('ROLLBACK;');
                        return {
                            sucesso: false,
                            motivo: `O limite diário para ações de GRANDE porte (${config.max_acoes_grande_dia} por dia) já foi atingido em ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)}.`
                        };
                    }
                }
                else if (porteAcao === 'MEDIO' && config.max_acoes_medio_dia && config.max_acoes_medio_dia > 0) {
                    const medioAprovadas = await solicitacoesRepository_1.SolicitacoesRepository.contarAcoesPorDataEPorte(horario.data, 'MEDIO', ['APROVADA']);
                    if (medioAprovadas >= config.max_acoes_medio_dia) {
                        await db.run('ROLLBACK;');
                        return {
                            sucesso: false,
                            motivo: `O limite diário para ações de MÉDIO porte (${config.max_acoes_medio_dia} por dia) já foi atingido em ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)}.`
                        };
                    }
                }
                const agora = new Date().toISOString();
                const historicoInicial = JSON.stringify([
                    {
                        evento: 'SOLICITACAO_CRIADA',
                        data_hora: agora,
                        usuario_id: jogadorId,
                        usuario_tag: jogadorTag,
                        detalhes: `Solicitação registrada pelo jogador no painel (${quantidade} ${quantidade === 1 ? 'pessoa' : 'pessoas'})`
                    }
                ]);
                // 4. Insere a solicitação com status PENDENTE (vinculada à organização do jogador)
                const solResult = await db.run(`INSERT INTO solicitacoes (
            horario_id, acao_id, jogador_id, jogador_tag, status, solicitada_em, historico, organizacao_id, quantidade, grupo_livre, origem_guild_id
          ) VALUES (?, ?, ?, ?, 'PENDENTE', ?, ?, ?, ?, ?, ?)`, [horario.id, acao.id, jogadorId, jogadorTag, agora, historicoInicial, organizacao?.id ?? null, quantidade, origemVantus && !organizacao ? (String(grupoLivre || '').trim().slice(0, 100) || null) : null, guildId]);
                const solicitacaoId = solResult.lastID;
                // 5. Atualiza o horário para RESERVADO de forma condicional
                const updateResult = await db.run(`UPDATE horarios 
           SET status = 'RESERVADO', solicitacao_ativa_id = ?, atualizado_em = ?
           WHERE id = ? AND status = 'DISPONIVEL'`, [solicitacaoId, agora, horario.id]);
                if ((updateResult.changes ?? 0) === 0) {
                    // Conflito de concorrência detectado
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: 'Este horário acabou de ser reservado por outro jogador. Atualize o painel e selecione outro horário.'
                    };
                }
                // 6. Confirma a transação com segurança ACID
                await db.run('COMMIT;');
                logger_1.logger.info(`[AGENDAMENTO] Horário #${horario.id} reservado com sucesso para ${jogadorTag} (Solicitação #${solicitacaoId})`);
                // 7. Registra auditoria
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: jogadorId,
                    usuario_tag: jogadorTag,
                    operacao: 'SOLICITAR_AGENDAMENTO',
                    entidade: 'solicitacoes',
                    entidade_id: String(solicitacaoId),
                    estado_anterior: 'DISPONIVEL',
                    estado_posterior: 'RESERVADO',
                    justificativa: `Solicitação da ação ${acao.nome} para ${horario.data} às ${horario.hora_inicio}`
                });
                const solicitacaoCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solicitacaoId);
                // 8. Enfileira notificação para o canal da Polícia
                if (config.canal_solicitacoes_policia_id && solicitacaoCompleta) {
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('SOLICITACAO_POLICIA', 'CANAL', config.canal_solicitacoes_policia_id, { solicitacao: solicitacaoCompleta }, solicitacaoId, `solicitacao_policia_${solicitacaoId}`);
                }
                // 9. Enfileira notificação DM de confirmação ao Jogador
                await notificacoesRepository_1.NotificacoesRepository.enfileirar('DM_JOGADOR', 'USUARIO', jogadorId, {
                    titulo: 'Solicitação Enviada com Sucesso!',
                    mensagem: `Sua solicitação para a ação **${acao.nome}** em **${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)} às ${horario.hora_inicio}** (${quantidade} ${quantidade === 1 ? 'pessoa' : 'pessoas'}) foi enviada e está aguardando análise policial.`
                }, solicitacaoId, `dm_solicitacao_criada_${solicitacaoId}`);
                return {
                    sucesso: true,
                    solicitacao: solicitacaoCompleta
                };
            }
            catch (error) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                logger_1.logger.error('[AGENDAMENTO] Erro fatal durante reserva:', error);
                throw error;
            }
        });
    }
    /**
     * Cancelamento de solicitação pelo próprio jogador (permitido apenas enquanto PENDENTE)
     */
    static async cancelarPeloJogador(solicitacaoId, jogadorId, jogadorTag, guildId, motivo) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solicitacaoId);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada.' };
                }
                if (sol.jogador_id !== jogadorId) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Você não tem permissão para cancelar uma solicitação de outro jogador.' };
                }
                if (sol.status !== 'PENDENTE') {
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: `Não é possível cancelar uma solicitação com status '${sol.status}'. Apenas solicitações pendentes podem ser canceladas por jogadores.`
                    };
                }
                const agora = new Date().toISOString();
                // Atualiza solicitação
                await db.run(`UPDATE solicitacoes 
           SET status = 'CANCELADA', motivo_cancelamento = ?, decidido_em = ?
           WHERE id = ?`, [`Cancelado pelo jogador: ${motivo}`, agora, solicitacaoId]);
                // Libera o horário para DISPONÍVEL novamente
                await db.run(`UPDATE horarios 
           SET status = 'DISPONIVEL', solicitacao_ativa_id = NULL, atualizado_em = ?
           WHERE id = ?`, [agora, sol.horario_id]);
                await db.run('COMMIT;');
                await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(solicitacaoId, 'CANCELADA_PELO_JOGADOR', jogadorId, jogadorTag, motivo);
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: jogadorId,
                    usuario_tag: jogadorTag,
                    operacao: 'CANCELAR_PELO_JOGADOR',
                    entidade: 'solicitacoes',
                    entidade_id: String(solicitacaoId),
                    estado_anterior: 'PENDENTE',
                    estado_posterior: 'CANCELADA',
                    justificativa: motivo
                });
                // Notifica no canal de horários liberados
                const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solicitacaoId);
                if (config.canal_horarios_livres_id && solCompleta) {
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('HORARIO_LIBERADO', 'CANAL', config.canal_horarios_livres_id, {
                        acao_nome: solCompleta.acao_nome,
                        data: solCompleta.horario_data,
                        hora: solCompleta.horario_hora_inicio,
                        motivo: 'O jogador solicitante cancelou o pedido pendente.'
                    }, solicitacaoId, `horario_liberado_cancel_jogador_${solicitacaoId}`);
                }
                return { sucesso: true, motivo: 'Sua solicitação foi cancelada com sucesso e o horário foi liberado.' };
            }
            catch (err) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                logger_1.logger.error('[AGENDAMENTO] Erro ao cancelar pelo jogador:', err);
                return { sucesso: false, motivo: err?.message || 'Erro interno ao processar cancelamento.' };
            }
        });
    }
    /**
     * Cancelamento pelo JOGADOR de uma ação já APROVADA (botão no cartão de aprovação
     * ou /agendamento cancelar). Regras:
     *  - somente quem agendou a ação;
     *  - somente com 15 minutos de antecedência do início (MIN_ANTecedENCIA_CANCELAMENTO).
     * Efeitos: status CANCELADA, horário volta a DISPONIVEL, auditoria/histórico,
     * e notificações: card CANCELAMENTO no canal de aprovadas da Polícia (+ espelho no
     * servidor principal) e HORARIO_LIBERADO no canal de horários livres.
     */
    static async cancelarAprovadaPeloJogador(solicitacaoId, jogadorId, jogadorTag, guildId) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solicitacaoId);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada.' };
                }
                if (sol.jogador_id !== jogadorId) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Você não tem permissão para cancelar uma solicitação de outro jogador.' };
                }
                if (sol.status !== 'APROVADA') {
                    await db.run('ROLLBACK;');
                    if (sol.status === 'PENDENTE') {
                        return { sucesso: false, motivo: 'Esta solicitação ainda está PENDENTE: use /agendamento cancelar [id] para cancelá-la.' };
                    }
                    return { sucesso: false, motivo: `Não é possível cancelar: a solicitação está com status '${sol.status}'.` };
                }
                const horario = await db.get('SELECT * FROM horarios WHERE id = ?', [sol.horario_id]);
                if (!horario) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Horário vinculado à solicitação não encontrado.' };
                }
                // Regra de antecedência mínima: só cancela com X minutos ou mais antes do início
                const inicio = timeUtils_1.TimeUtils.parseDateAndTime(horario.data, horario.hora_inicio, config.timezone);
                const minutosRestantes = Math.floor((inicio.getTime() - Date.now()) / 60000);
                if (minutosRestantes < 0) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'A ação já começou: o cancelamento pelo jogador não é mais permitido. Se necessário, acione a Administração.' };
                }
                if (minutosRestantes < this.MIN_ANTecedENCIA_CANCELAMENTO) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: `A ação começa em ${minutosRestantes} min. O cancelamento pelo jogador só é permitido com ${this.MIN_ANTecedENCIA_CANCELAMENTO} minutos de antecedência do início.` };
                }
                const agora = new Date().toISOString();
                await db.run(`UPDATE solicitacoes 
       SET status = 'CANCELADA', motivo_cancelamento = ?, decidido_em = ?
       WHERE id = ? AND status = 'APROVADA'`, [`Cancelado pelo jogador (cartão de aprovação)`, agora, solicitacaoId]);
                // Libera o horário para DISPONÍVEL novamente
                await db.run(`UPDATE horarios 
       SET status = 'DISPONIVEL', solicitacao_ativa_id = NULL, atualizado_em = ?
       WHERE id = ?`, [agora, sol.horario_id]);
                await db.run('COMMIT;');
                await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(solicitacaoId, 'CANCELADA_PELO_JOGADOR', jogadorId, jogadorTag, `Ação aprovada cancelada pelo jogador com ${minutosRestantes} min de antecedência`);
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: jogadorId,
                    usuario_tag: jogadorTag,
                    operacao: 'CANCELAR_APROVADA_PELO_JOGADOR',
                    entidade: 'solicitacoes',
                    entidade_id: String(solicitacaoId),
                    estado_anterior: 'APROVADA',
                    estado_posterior: 'CANCELADA',
                    justificativa: `Cancelada pelo jogador com ${minutosRestantes} min de antecedência do início`
                });
                const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solicitacaoId);
                if (solCompleta) {
                    // A Polícia é notificada no canal de aprovadas (fallback: canal de solicitações)
                    const canalPolicia = String(config.canal_notificacoes_decisoes_guild_policia_id || config.canal_solicitacoes_policia_id || '').trim();
                    if (canalPolicia) {
                        await notificacoesRepository_1.NotificacoesRepository.enfileirar('CANCELAMENTO', 'CANAL', canalPolicia, {
                            solicitacao: solCompleta,
                            cancelado_por_tag: jogadorTag
                        }, solicitacaoId, `cancelamento_policia_${solicitacaoId}`);
                    }
                    else {
                        logger_1.logger.warn(`[AGENDAMENTO] Cancelamento #${solicitacaoId}: nenhum canal da polícia configurado — sem card de aviso.`);
                    }
                    // Espelho no servidor principal (mesmo canal que anunciou a aprovação)
                    const canalPrincipal = String(config.canal_notificacoes_decisoes_id || '').trim();
                    if (canalPrincipal) {
                        await notificacoesRepository_1.NotificacoesRepository.enfileirar('CANCELAMENTO', 'CANAL', canalPrincipal, {
                            solicitacao: solCompleta,
                            cancelado_por_tag: jogadorTag
                        }, solicitacaoId, `cancelamento_principal_${solicitacaoId}`);
                    }
                    const canalVantus = String(config.canal_aprovadas_vantus_id || '').trim();
                    if (canalVantus && canalVantus !== canalPrincipal && canalVantus !== canalPolicia) {
                        await notificacoesRepository_1.NotificacoesRepository.enfileirar('CANCELAMENTO', 'CANAL', canalVantus, {
                            solicitacao: solCompleta, cancelado_por_tag: jogadorTag
                        }, solicitacaoId, `cancelamento_vantus_${solicitacaoId}`);
                    }
                    // Horário voltou a ficar disponível
                    if (config.canal_horarios_livres_id) {
                        await notificacoesRepository_1.NotificacoesRepository.enfileirar('HORARIO_LIBERADO', 'CANAL', config.canal_horarios_livres_id, {
                            acao_nome: solCompleta.acao_nome,
                            data: solCompleta.horario_data,
                            hora: solCompleta.horario_hora_inicio,
                            motivo: 'O jogador cancelou a ação APROVADA. O horário voltou a ficar disponível.'
                        }, solicitacaoId, `horario_liberado_cancel_aprovada_${solicitacaoId}`);
                    }
                }
                return { sucesso: true, motivo: 'Ação cancelada com sucesso: horário liberado e Polícia notificada.' };
            }
            catch (err) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                logger_1.logger.error('[AGENDAMENTO] Erro ao cancelar ação aprovada pelo jogador:', err);
                return { sucesso: false, motivo: err?.message || 'Erro interno ao processar cancelamento.' };
            }
        });
    }
    /**
     * Cancelamento de ação APROVADA pela POLÍCIA (botão no cartão da polícia).
     * Mesmas regras do cancelamento pelo jogador (status + antecedência mínima);
     * o jogador é notificado por DM e o cartão dele é atualizado pelo handler.
     */
    static async cancelarAprovadaPelaPolicial(solicitacaoId, policialId, policialTag, guildId) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solicitacaoId);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada.' };
                }
                if (sol.status !== 'APROVADA') {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: `Não é possível cancelar: a solicitação está com status '${sol.status}'.` };
                }
                const horario = await db.get('SELECT * FROM horarios WHERE id = ?', [sol.horario_id]);
                if (!horario) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Horário vinculado à solicitação não encontrado.' };
                }
                // Mesma regra de antecedência mínima do cancelamento pelo jogador
                const inicio = timeUtils_1.TimeUtils.parseDateAndTime(horario.data, horario.hora_inicio, config.timezone);
                const minutosRestantes = Math.floor((inicio.getTime() - Date.now()) / 60000);
                if (minutosRestantes < 0) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'A ação já começou: para problemas durante a ação, use **Registrar Ocorrência** (ou acione a Administração).' };
                }
                if (minutosRestantes < this.MIN_ANTecedENCIA_CANCELAMENTO) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: `A ação começa em ${minutosRestantes} min. O cancelamento só é permitido com ${this.MIN_ANTecedENCIA_CANCELAMENTO} minutos de antecedência do início.` };
                }
                const agora = new Date().toISOString();
                await db.run(`UPDATE solicitacoes
       SET status = 'CANCELADA', motivo_cancelamento = ?, decidido_em = ?
       WHERE id = ? AND status = 'APROVADA'`, [`Cancelada pela Polícia (${policialTag})`, agora, solicitacaoId]);
                // Libera o horário para DISPONÍVEL novamente
                await db.run(`UPDATE horarios
       SET status = 'DISPONIVEL', solicitacao_ativa_id = NULL, atualizado_em = ?
       WHERE id = ?`, [agora, sol.horario_id]);
                await db.run('COMMIT;');
                await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(solicitacaoId, 'CANCELADA_PELA_POLICIA', policialId, policialTag, `Ação aprovada cancelada pela Polícia com ${minutosRestantes} min de antecedência`);
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: policialId,
                    usuario_tag: policialTag,
                    operacao: 'CANCELAR_APROVADA_PELA_POLICIA',
                    entidade: 'solicitacoes',
                    entidade_id: String(solicitacaoId),
                    estado_anterior: 'APROVADA',
                    estado_posterior: 'CANCELADA',
                    justificativa: `Cancelada pela Polícia com ${minutosRestantes} min de antecedência do início`
                });
                const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solicitacaoId);
                if (solCompleta) {
                    await avisarCancelamento(config, solCompleta, 'policia', policialTag);
                    // DM ao jogador solicitante
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('DM_JOGADOR', 'USUARIO', sol.jogador_id, {
                        titulo: 'Agendamento Cancelado pela Polícia',
                        mensagem: `Seu agendamento para a ação **${solCompleta.acao_nome}** em **${timeUtils_1.TimeUtils.formatDatePtBr(solCompleta.horario_data)} às ${solCompleta.horario_hora_inicio}** foi **cancelado pela Polícia**.\nO horário voltou a ficar disponível. Para mais detalhes, procure a guarnição responsável ou a Administração.`
                    }, solicitacaoId, `dm_cancel_policia_${solicitacaoId}`);
                    // Horário voltou a ficar disponível
                    if (config.canal_horarios_livres_id) {
                        await notificacoesRepository_1.NotificacoesRepository.enfileirar('HORARIO_LIBERADO', 'CANAL', config.canal_horarios_livres_id, {
                            acao_nome: solCompleta.acao_nome,
                            data: solCompleta.horario_data,
                            hora: solCompleta.horario_hora_inicio,
                            motivo: 'A Polícia cancelou a ação APROVADA. O horário voltou a ficar disponível.'
                        }, solicitacaoId, `horario_liberado_cancel_policia_${solicitacaoId}`);
                    }
                }
                return { sucesso: true, motivo: 'Ação cancelada com sucesso: horário liberado e jogador notificado.' };
            }
            catch (err) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                logger_1.logger.error('[AGENDAMENTO] Erro ao cancelar ação aprovada pela Polícia:', err);
                return { sucesso: false, motivo: err?.message || 'Erro interno ao processar cancelamento.' };
            }
        });
    }
    /**
     * Cancelamento administrativo de agendamento (inclusive após aprovação)
     */
    static async cancelarPeloAdmin(solicitacaoId, adminId, adminTag, guildId, motivo, liberarHorario = true) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solicitacaoId);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada.' };
                }
                if (sol.status === 'CANCELADA' || sol.status === 'REJEITADA' || sol.status === 'CONCLUIDA') {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: `A solicitação já está com status final: ${sol.status}.` };
                }
                const agora = new Date().toISOString();
                await db.run(`UPDATE solicitacoes 
           SET status = 'CANCELADA', motivo_cancelamento = ?, decidido_em = ?
           WHERE id = ?`, [`Cancelado pela Administração (${adminTag}): ${motivo}`, agora, solicitacaoId]);
                const novoStatusHorario = liberarHorario ? 'DISPONIVEL' : 'SUSPENSO';
                await db.run(`UPDATE horarios 
           SET status = ?, solicitacao_ativa_id = NULL, atualizado_em = ?
           WHERE id = ?`, [novoStatusHorario, agora, sol.horario_id]);
                await db.run('COMMIT;');
                await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(solicitacaoId, 'CANCELADA_PELA_ADMINISTRACAO', adminId, adminTag, motivo);
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: adminId,
                    usuario_tag: adminTag,
                    operacao: 'CANCELAR_PELO_ADMIN',
                    entidade: 'solicitacoes',
                    entidade_id: String(solicitacaoId),
                    estado_anterior: sol.status,
                    estado_posterior: 'CANCELADA',
                    justificativa: motivo
                });
                const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solicitacaoId);
                if (solCompleta) await avisarCancelamento(config, solCompleta, 'admin', adminTag);
                // DM ao jogador
                await notificacoesRepository_1.NotificacoesRepository.enfileirar('DM_JOGADOR', 'USUARIO', sol.jogador_id, {
                    titulo: 'Agendamento Cancelado pela Administração',
                    mensagem: `Seu agendamento para a ação **${solCompleta?.acao_nome || 'Ação'}** em **${solCompleta ? timeUtils_1.TimeUtils.formatDatePtBr(solCompleta.horario_data) : ''} às ${solCompleta?.horario_hora_inicio || ''}** foi cancelado pela Administração.\n**Motivo:** ${motivo}`
                }, solicitacaoId, `dm_cancel_admin_${solicitacaoId}`);
                // Notificação no canal de horários livres se liberado
                if (liberarHorario && config.canal_horarios_livres_id && solCompleta) {
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('HORARIO_LIBERADO', 'CANAL', config.canal_horarios_livres_id, {
                        acao_nome: solCompleta.acao_nome,
                        data: solCompleta.horario_data,
                        hora: solCompleta.horario_hora_inicio,
                        motivo: `Ação cancelada pela administração. Motivo: ${motivo}`
                    }, solicitacaoId, `horario_liberado_admin_${solicitacaoId}`);
                }
                return { sucesso: true, motivo: 'Agendamento cancelado com sucesso.' };
            }
            catch (err) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                logger_1.logger.error('[AGENDAMENTO] Erro ao cancelar pelo admin:', err);
                return { sucesso: false, motivo: err?.message || 'Erro ao processar cancelamento.' };
            }
        });
    }
    /**
     * Conclui um agendamento / ação
     */
    static async concluirAgendamento(solicitacaoId, usuarioId, usuarioTag) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solicitacaoId);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada.' };
                }
                const agora = new Date().toISOString();
                await db.run(`UPDATE solicitacoes SET status = 'CONCLUIDA' WHERE id = ?`, [solicitacaoId]);
                await db.run(`UPDATE horarios SET status = 'CONCLUIDO', atualizado_em = ? WHERE id = ?`, [agora, sol.horario_id]);
                await db.run('COMMIT;');
                await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(solicitacaoId, 'ACAO_CONCLUIDA', usuarioId, usuarioTag, 'Ação marcada como concluída');
                return { sucesso: true, motivo: 'Ação concluída com sucesso no sistema!' };
            }
            catch (err) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                return { sucesso: false, motivo: err?.message || 'Erro ao concluir ação.' };
            }
        });
    }
}
exports.AgendamentoService = AgendamentoService;
//# sourceMappingURL=agendamentoService.js.map