"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OcorrenciaService = exports.TIPOS_OCORRENCIA = void 0;
exports.rotuloOcorrencia = rotuloOcorrencia;
const connection_1 = require("../database/connection");
const solicitacoesRepository_1 = require("../database/repositories/solicitacoesRepository");
const auditoriaRepository_1 = require("../database/repositories/auditoriaRepository");
const notificacoesRepository_1 = require("../database/repositories/notificacoesRepository");
const configRepository_1 = require("../database/repositories/configRepository");
const timeUtils_1 = require("../utils/timeUtils");
const mutex_1 = require("../utils/mutex");
const logger_1 = require("../utils/logger");
/** Tipos de ocorrência disponíveis para a Polícia (rótulo exibido no Discord e nos relatórios). */
exports.TIPOS_OCORRENCIA = {
    NAO_COMPARECERAM: { rotulo: 'Bandidos não compareceram', emoji: '🚷', descricao: 'Os solicitantes não apareceram no horário' },
    DESRESPEITO: { rotulo: 'Desrespeito / conduta inadequada', emoji: '🤬', descricao: 'Ofensas, provocações ou falta de respeito' },
    QUEBRA_REGRAS: { rotulo: 'Descumprimento das regras da ação', emoji: '📛', descricao: 'Efetivo, armamento ou regras não respeitados' },
    ATRASO: { rotulo: 'Atraso excessivo', emoji: '⏰', descricao: 'Os solicitantes chegaram muito atrasados' },
    OUTRO: { rotulo: 'Outro motivo', emoji: '📝', descricao: 'Qualquer outro motivo que forçou o cancelamento' }
};
function rotuloOcorrencia(tipo) {
    const t = exports.TIPOS_OCORRENCIA[tipo];
    return t ? `${t.emoji} ${t.rotulo}` : tipo;
}
const SELECT_COMPLETA = `
  SELECT o.*, s.origem_guild_id, a.nome AS acao_nome, h.data AS horario_data, h.hora_inicio AS horario_hora_inicio
  FROM ocorrencias o
  JOIN solicitacoes s ON s.id = o.solicitacao_id
  JOIN acoes a ON a.id = o.acao_id
  JOIN horarios h ON h.id = s.horario_id`;
class OcorrenciaService {
    /**
     * Registra uma ocorrência em uma ação aprovada. Se a ação ainda estiver APROVADA, ela é
     * CANCELADA na mesma transação (o horário fica fechado, sem reabrir para outro jogador).
     * Ações já concluídas ou canceladas recebem o registro sem mudar de status.
     */
    static async registrar(dto, guildId) {
        const tipo = String(dto.tipo || '').toUpperCase();
        const descricao = String(dto.descricao || '').trim();
        if (!exports.TIPOS_OCORRENCIA[tipo])
            return { sucesso: false, motivo: 'Tipo de ocorrência inválido.' };
        if (descricao.length < 5)
            return { sucesso: false, motivo: 'Descreva a ocorrência com pelo menos 5 caracteres.' };
        const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
        const resultado = await mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const sol = await db.get('SELECT * FROM solicitacoes WHERE id = ?', [dto.solicitacao_id]);
                if (!sol) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: 'Solicitação não encontrada.' };
                }
                if (!['APROVADA', 'CONCLUIDA', 'CANCELADA'].includes(sol.status)) {
                    await db.run('ROLLBACK;');
                    return { sucesso: false, motivo: `Só é possível registrar ocorrência em ações aprovadas. Status atual: ${sol.status}.` };
                }
                const agora = new Date().toISOString();
                const cancelar = sol.status === 'APROVADA';
                const ins = await db.run(`INSERT INTO ocorrencias
             (solicitacao_id, acao_id, jogador_id, jogador_tag, tipo, descricao, envolvidos,
              policial_id, policial_tag, acao_cancelada, status_anterior, evidencia_url, mensagem_url, criado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`, [
                    sol.id, sol.acao_id, sol.jogador_id, sol.jogador_tag, tipo, descricao.slice(0, 1000),
                    dto.envolvidos ? String(dto.envolvidos).trim().slice(0, 300) || null : null,
                    dto.policial_id, dto.policial_tag, cancelar ? 1 : 0, sol.status, dto.evidencia_url || null, agora
                ]);
                const ocorrenciaId = ins.lastID;
                if (cancelar) {
                    await db.run(`UPDATE solicitacoes SET status = 'CANCELADA', motivo_cancelamento = ? WHERE id = ? AND status = 'APROVADA'`, [`Cancelada pela Polícia (${dto.policial_tag}) — Ocorrência #${ocorrenciaId}: ${exports.TIPOS_OCORRENCIA[tipo].rotulo}. ${descricao}`.slice(0, 1000), sol.id]);
                    // O horário fica FECHADO (não reabre para outro jogador)
                    await db.run(`UPDATE horarios SET status = 'SUSPENSO', solicitacao_ativa_id = NULL, atualizado_em = ? WHERE id = ?`, [agora, sol.horario_id]);
                }
                const oc = (await db.get(`${SELECT_COMPLETA} WHERE o.id = ?`, [ocorrenciaId]));
                // Histórico, auditoria e avisos na MESMA transação (atômico com a ocorrência)
                await solicitacoesRepository_1.SolicitacoesRepository.adicionarHistorico(oc.solicitacao_id, cancelar ? 'CANCELADA_POR_OCORRENCIA' : 'OCORRENCIA_REGISTRADA', dto.policial_id, dto.policial_tag, `Ocorrência #${oc.id} — ${exports.TIPOS_OCORRENCIA[oc.tipo].rotulo}: ${oc.descricao}`);
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: dto.policial_id,
                    usuario_tag: dto.policial_tag,
                    operacao: 'REGISTRAR_OCORRENCIA',
                    entidade: 'ocorrencias',
                    entidade_id: String(oc.id),
                    estado_anterior: sol.status,
                    estado_posterior: cancelar ? 'CANCELADA' : sol.status,
                    justificativa: `Solicitação #${oc.solicitacao_id} (${oc.acao_nome}) — ${exports.TIPOS_OCORRENCIA[oc.tipo].rotulo}: ${oc.descricao}`
                });
                await notificacoesRepository_1.NotificacoesRepository.enfileirar('DM_JOGADOR', 'USUARIO', oc.jogador_id, {
                    titulo: cancelar ? 'Ação Cancelada pela Polícia' : 'Ocorrência Registrada na sua Ação',
                    mensagem: `Foi registrada uma ocorrência na sua ação **${oc.acao_nome}** de **${timeUtils_1.TimeUtils.formatDatePtBr(oc.horario_data)} às ${oc.horario_hora_inicio}**.\n` +
                        `**Motivo:** ${exports.TIPOS_OCORRENCIA[oc.tipo].rotulo}\n**Descrição:** ${oc.descricao}\n` +
                        `**Registrada por:** ${dto.policial_tag}` +
                        (cancelar ? `\n\nA ação foi **cancelada**.` : '')
                }, oc.solicitacao_id, `dm_ocorrencia_${oc.id}`);
                if (config.canal_logs_id) {
                    await notificacoesRepository_1.NotificacoesRepository.enfileirar('LOG_ADMIN', 'CANAL', config.canal_logs_id, {
                        operacao: 'OCORRÊNCIA REGISTRADA',
                        detalhes: `**Ocorrência #${oc.id}** na solicitação #${oc.solicitacao_id} — **${oc.acao_nome}** ` +
                            `(${timeUtils_1.TimeUtils.formatDatePtBr(oc.horario_data)} às ${oc.horario_hora_inicio})\n` +
                            `**Jogador:** <@${oc.jogador_id}>\n**Policial:** ${dto.policial_tag} (<@${dto.policial_id}>)\n` +
                            `**Tipo:** ${exports.TIPOS_OCORRENCIA[oc.tipo].rotulo}\n**Descrição:** ${oc.descricao}` +
                            (cancelar ? '\n**Ação cancelada.**' : '')
                    }, oc.solicitacao_id, `log_ocorrencia_${oc.id}`);
                }
                await db.run('COMMIT;');
                const ocorrencia = oc;
                return { sucesso: true, motivo: 'Ocorrência registrada.', ocorrencia: ocorrencia, acaoCancelada: cancelar, statusAnterior: sol.status, jogadorId: sol.jogador_id };
            }
            catch (err) {
                await db.run('ROLLBACK;').catch(() => null);
                throw err;
            }
        });
        if (!resultado.sucesso || !resultado.ocorrencia)
            return resultado;
        const oc = resultado.ocorrencia;
        logger_1.logger.info(`[OCORRÊNCIA] #${oc.id} registrada na solicitação #${oc.solicitacao_id} por ${dto.policial_tag} (${oc.tipo}).`);
        return { sucesso: true, motivo: resultado.motivo, ocorrencia: oc, acaoCancelada: resultado.acaoCancelada };
    }
    static async definirMensagemUrl(id, url) {
        await mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            await db.run('UPDATE ocorrencias SET mensagem_url = ? WHERE id = ?', [url, id]);
        });
    }
    static async listarPorSolicitacao(solicitacaoId) {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM ocorrencias WHERE solicitacao_id = ? ORDER BY id ASC', [solicitacaoId]);
    }
    /** Lista para relatórios: filtros opcionais por período (criado_em) e ação. */
    static async listar(filtros = {}) {
        const db = await (0, connection_1.getDatabase)();
        let sql = `${SELECT_COMPLETA} WHERE 1=1`;
        const params = [];
        if (filtros.desde) {
            sql += ' AND o.criado_em >= ?';
            params.push(filtros.desde);
        }
        if (filtros.acao_id) {
            sql += ' AND o.acao_id = ?';
            params.push(filtros.acao_id);
        }
        sql += ' ORDER BY o.id DESC';
        return db.all(sql, params);
    }
}
exports.OcorrenciaService = OcorrenciaService;
//# sourceMappingURL=ocorrenciaService.js.map