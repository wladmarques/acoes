"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PoliciaService = void 0;
const connection_1 = require("../database/connection");
const solicitacoesRepository_1 = require("../database/repositories/solicitacoesRepository");
const configRepository_1 = require("../database/repositories/configRepository");
const auditoriaRepository_1 = require("../database/repositories/auditoriaRepository");
const notificacoesRepository_1 = require("../database/repositories/notificacoesRepository");
const timeUtils_1 = require("../utils/timeUtils");
const mutex_1 = require("../utils/mutex");
const logger_1 = require("../utils/logger");
class PoliciaService {
    /**
     * Processa a decisão policial (aprovação ou rejeição) de forma atômica e segura.
     * Impede que duas decisões ocorram para o mesmo pedido.
     */
    static async processarDecisao(dto, guildId) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            // Inicia transação exclusiva para evitar condições de corrida entre policiais
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                // 1. Busca a solicitação
                const sol = await db.get('SELECT * FROM solicitacoes WHERE id = ?', [dto.solicitacao_id]);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada no banco de dados.' };
                }
                // Verifica se ainda está pendente
                if (sol.status !== 'PENDENTE') {
                    await db.run('ROLLBACK;');
                    return {
                        sucesso: false,
                        motivo: `Esta solicitação já foi processada anteriormente. Status atual: ${sol.status}.`
                    };
                }
                const agora = new Date().toISOString();
                if (dto.aprovada) {
                    // --- FLUXO DE APROVAÇÃO ---
                    // Validação de limites diários por porte antes de autorizar
                    const horario = await db.get('SELECT * FROM horarios WHERE id = ?', [sol.horario_id]);
                    const acao = await db.get('SELECT * FROM acoes WHERE id = ?', [sol.acao_id]);
                    if (horario && acao) {
                        const porteAcao = acao.porte || 'MEDIO';
                        if (config.max_acoes_total_dia && config.max_acoes_total_dia > 0) {
                            const totalAprovadas = await solicitacoesRepository_1.SolicitacoesRepository.contarAcoesPorDataEPorte(horario.data, undefined, ['APROVADA']);
                            if (totalAprovadas >= config.max_acoes_total_dia) {
                                await db.run('ROLLBACK;');
                                return {
                                    sucesso: false,
                                    motivo: `Não é possível aprovar: o limite diário total de ações (${config.max_acoes_total_dia}) já foi atingido para a data ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)}.`
                                };
                            }
                        }
                        if (porteAcao === 'GRANDE' && config.max_acoes_grande_dia && config.max_acoes_grande_dia > 0) {
                            const grandeAprovadas = await solicitacoesRepository_1.SolicitacoesRepository.contarAcoesPorDataEPorte(horario.data, 'GRANDE', ['APROVADA']);
                            if (grandeAprovadas >= config.max_acoes_grande_dia) {
                                await db.run('ROLLBACK;');
                                return {
                                    sucesso: false,
                                    motivo: `Não é possível aprovar: o limite diário para ações de GRANDE porte (${config.max_acoes_grande_dia} por dia) já foi atingido para a data ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)}.`
                                };
                            }
                        }
                        else if (porteAcao === 'MEDIO' && config.max_acoes_medio_dia && config.max_acoes_medio_dia > 0) {
                            const medioAprovadas = await solicitacoesRepository_1.SolicitacoesRepository.contarAcoesPorDataEPorte(horario.data, 'MEDIO', ['APROVADA']);
                            if (medioAprovadas >= config.max_acoes_medio_dia) {
                                await db.run('ROLLBACK;');
                                return {
                                    sucesso: false,
                                    motivo: `Não é possível aprovar: o limite diário para ações de MÉDIO porte (${config.max_acoes_medio_dia} por dia) já foi atingido para a data ${timeUtils_1.TimeUtils.formatDatePtBr(horario.data)}.`
                                };
                            }
                        }
                    }
                    const updateSol = await db.run(`UPDATE solicitacoes 
             SET status = 'APROVADA', policial_id = ?, policial_tag = ?, decidido_em = ?
             WHERE id = ? AND status = 'PENDENTE'`, [dto.policial_id, dto.policial_tag, agora, dto.solicitacao_id]);
                    if ((updateSol.changes ?? 0) === 0) {
                        await db.run('ROLLBACK;');
                        return { sucesso: false, motivo: 'A solicitação acabou de ser decidida por outro policial.' };
                    }
                    // Horário passa a ser AGENDADO
                    await db.run(`UPDATE horarios 
             SET status = 'AGENDADO', atualizado_em = ?
             WHERE id = ?`, [agora, sol.horario_id]);
                    await db.run('COMMIT;');
                    logger_1.logger.info(`[POLICIA] Solicitação #${dto.solicitacao_id} APROVADA por ${dto.policial_tag}`);
                    // Histórico e auditoria
                    await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(dto.solicitacao_id, 'APROVADA_PELA_POLICIA', dto.policial_id, dto.policial_tag, 'Ação autorizada pela corporação policial');
                    await auditoriaRepository_1.AuditoriaRepository.registrar({
                        usuario_id: dto.policial_id,
                        usuario_tag: dto.policial_tag,
                        operacao: 'APROVAR_SOLICITACAO',
                        entidade: 'solicitacoes',
                        entidade_id: String(dto.solicitacao_id),
                        estado_anterior: 'PENDENTE',
                        estado_posterior: 'APROVADA',
                        justificativa: 'Aprovada pela Polícia'
                    });
                    const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(dto.solicitacao_id);
                    // Notificação de aprovação: anúncio duplicado no canal do servidor
                    // principal e no canal do Discord da Polícia (se configurados)
                    if (solCompleta) {
                        const canaisAprovadas = [config.canal_notificacoes_decisoes_id, config.canal_notificacoes_decisoes_guild_policia_id, config.canal_aprovadas_vantus_id]
                            .map(c => String(c || '').trim())
                            .filter(c => c !== '')
                            .filter((c, i, arr) => arr.indexOf(c) === i);
                        logger_1.logger.info(`[POLICIA] Solicitação #${dto.solicitacao_id} aprovada | guild=${guildId} → linhaConfig=${configRepository_1.ConfigRepository.guildEfetiva(guildId)} | canais de anúncio: [${canaisAprovadas.join(', ') || 'nenhum'}] (principal=${config.canal_notificacoes_decisoes_id || 'vazio'} | polícia=${config.canal_notificacoes_decisoes_guild_policia_id || 'vazio'})`);
                        for (const canalId of canaisAprovadas) {
                            await notificacoesRepository_1.NotificacoesRepository.enfileirar('APROVACAO', 'CANAL', canalId, {
                                solicitacao: solCompleta,
                                policial_tag: dto.policial_tag
                            }, dto.solicitacao_id, `aprovacao_canal_${canalId}_${dto.solicitacao_id}`);
                        }
                    }
                    // Notificação privada (DM) ao jogador
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('DM_JOGADOR', 'USUARIO', sol.jogador_id, {
                        titulo: 'Ação Aprovada pela Polícia!',
                        mensagem: `Sua solicitação para a ação **${solCompleta?.acao_nome}** marcada para o dia **${solCompleta ? timeUtils_1.TimeUtils.formatDatePtBr(solCompleta.horario_data) : ''} às ${solCompleta?.horario_hora_inicio}** foi **APROVADA** pelo Oficial <@${dto.policial_id}>.\nPrepare seus equipamentos e cumpra todas as regras acordadas!`
                    }, dto.solicitacao_id, `dm_aprovada_${dto.solicitacao_id}`);
                    return {
                        sucesso: true,
                        motivo: 'Solicitação aprovada com sucesso!',
                        solicitacao: solCompleta
                    };
                }
                else {
                    // --- FLUXO DE REJEIÇÃO ---
                    const motivoRejeicao = dto.motivo_rejeicao?.trim();
                    if (!motivoRejeicao) {
                        await db.run('ROLLBACK;');
                        return { sucesso: false, motivo: 'O motivo da rejeição é obrigatório.' };
                    }
                    const updateSol = await db.run(`UPDATE solicitacoes 
             SET status = 'REJEITADA', policial_id = ?, policial_tag = ?, decidido_em = ?, motivo_rejeicao = ?
             WHERE id = ? AND status = 'PENDENTE'`, [dto.policial_id, dto.policial_tag, agora, motivoRejeicao, dto.solicitacao_id]);
                    if ((updateSol.changes ?? 0) === 0) {
                        await db.run('ROLLBACK;');
                        return { sucesso: false, motivo: 'A solicitação acabou de ser decidida por outro policial.' };
                    }
                    // Libera o horário para DISPONÍVEL novamente
                    await db.run(`UPDATE horarios 
             SET status = 'DISPONIVEL', solicitacao_ativa_id = NULL, atualizado_em = ?
             WHERE id = ?`, [agora, sol.horario_id]);
                    await db.run('COMMIT;');
                    logger_1.logger.info(`[POLICIA] Solicitação #${dto.solicitacao_id} REJEITADA por ${dto.policial_tag}. Motivo: ${motivoRejeicao}`);
                    // Histórico e auditoria
                    await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(dto.solicitacao_id, 'REJEITADA_PELA_POLICIA', dto.policial_id, dto.policial_tag, motivoRejeicao);
                    await auditoriaRepository_1.AuditoriaRepository.registrar({
                        usuario_id: dto.policial_id,
                        usuario_tag: dto.policial_tag,
                        operacao: 'REJEITAR_SOLICITACAO',
                        entidade: 'solicitacoes',
                        entidade_id: String(dto.solicitacao_id),
                        estado_anterior: 'PENDENTE',
                        estado_posterior: 'REJEITADA',
                        justificativa: motivoRejeicao
                    });
                    const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(dto.solicitacao_id);
                    // Anúncio da ação NEGADA: duplicado no canal do servidor principal e
                    // no canal do Discord da Polícia (se configurados), marcando o jogador
                    if (solCompleta) {
                        const canaisNegadas = [config.canal_acoes_negadas_id, config.canal_acoes_negadas_guild_policia_id, config.canal_negadas_vantus_id]
                            .map(c => String(c || '').trim())
                            .filter(c => c !== '')
                            .filter((c, i, arr) => arr.indexOf(c) === i);
                        logger_1.logger.info(`[POLICIA] Solicitação #${dto.solicitacao_id} rejeitada | guild=${guildId} → linhaConfig=${configRepository_1.ConfigRepository.guildEfetiva(guildId)} | canais de aviso: [${canaisNegadas.join(', ') || 'nenhum'}] (principal=${config.canal_acoes_negadas_id || 'vazio'} | polícia=${config.canal_acoes_negadas_guild_policia_id || 'vazio'})`);
                        for (const canalId of canaisNegadas) {
                            await notificacoesRepository_1.NotificacoesRepository.enfileirar('REJEICAO', 'CANAL', canalId, {
                                solicitacao: solCompleta,
                                policial_tag: dto.policial_tag,
                                motivo: motivoRejeicao
                            }, dto.solicitacao_id, `rejeicao_canal_${canalId}_${dto.solicitacao_id}`);
                        }
                    }
                    // Notificação de Horário Livre Novamente
                    if (config.canal_horarios_livres_id && solCompleta) {
                        await notificacoesRepository_1.NotificacoesRepository.enfileirar('HORARIO_LIBERADO', 'CANAL', config.canal_horarios_livres_id, {
                            acao_nome: solCompleta.acao_nome,
                            data: solCompleta.horario_data,
                            hora: solCompleta.horario_hora_inicio,
                            motivo: `A solicitação anterior foi rejeitada pela Polícia. Justificativa: ${motivoRejeicao}`
                        }, dto.solicitacao_id, `horario_liberado_rejeicao_${dto.solicitacao_id}`);
                    }
                    // Notificação privada (DM) ao jogador
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('DM_JOGADOR', 'USUARIO', sol.jogador_id, {
                        titulo: 'Solicitação Rejeitada pela Polícia',
                        mensagem: `Sua solicitação para a ação **${solCompleta?.acao_nome}** para **${solCompleta ? timeUtils_1.TimeUtils.formatDatePtBr(solCompleta.horario_data) : ''} às ${solCompleta?.horario_hora_inicio}** foi **REJEITADA** pela Polícia.\n**Motivo:** ${motivoRejeicao}\nVocê pode solicitar outro horário disponível no painel.`
                    }, dto.solicitacao_id, `dm_rejeitada_${dto.solicitacao_id}`);
                    return {
                        sucesso: true,
                        motivo: 'Solicitação rejeitada com sucesso e horário liberado.',
                        solicitacao: solCompleta
                    };
                }
            }
            catch (error) {
                try {
                    await db.run('ROLLBACK;');
                }
                catch { }
                logger_1.logger.error('[POLICIA] Erro ao processar decisão policial:', error);
                throw error;
            }
        });
    }
}
exports.PoliciaService = PoliciaService;
//# sourceMappingURL=policiaService.js.map