"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GradeService = void 0;
const connection_1 = require("../database/connection");
const configRepository_1 = require("../database/repositories/configRepository");
const gradeRepository_1 = require("../database/repositories/gradeRepository");
const timeUtils_1 = require("../utils/timeUtils");
const mutex_1 = require("../utils/mutex");
const env_1 = require("../config/env");
const logger_1 = require("../utils/logger");
/**
 * Motor da GRADE DIÁRIA.
 *
 * Em vez de cadastrar manualmente uma vaga para cada dia, o administrador define apenas
 * os horários fixos de cada ação (ex.: Joalheria às 20:00 e 22:00). Este serviço:
 *  1. Abre automaticamente as vagas de HOJE (+ N dias configuráveis) a partir da grade;
 *  2. Apaga vagas vencidas que não tiveram nenhuma solicitação (a tabela não acumula lixo);
 *  3. Mantém as vagas futuras livres coerentes com a grade (horário/duração/dias alterados,
 *     ação suspensa, horário fixo pausado ou janela reduzida).
 *
 * Vagas com reserva, agendamento ou histórico de solicitações NUNCA são apagadas.
 * Tudo roda dentro de uma transação atômica e é idempotente (pode rodar quantas vezes quiser).
 */
class GradeService {
    static timer = null;
    static aoAlterar = null;
    static ultimoDiaSincronizado = '';
    /** Callback chamado quando a sincronização cria ou remove vagas (ex.: atualizar painel do Discord). */
    static definirAoAlterar(cb) {
        this.aoAlterar = cb;
    }
    static async sincronizar(guildId = env_1.env.DISCORD_GUILD_ID || '', agora = new Date()) {
        const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
        const tz = config.timezone || env_1.env.TIMEZONE;
        const maxDias = Math.max(0, Number(config.max_dias_agendamento ?? 7));
        const diasAbertos = Math.min(Math.max(0, Number(config.grade_dias_antecedencia ?? 1)), maxDias, 14);
        const hoje = timeUtils_1.TimeUtils.hojeNoFuso(tz, agora);
        const horaAgora = timeUtils_1.TimeUtils.horaAtualNoFuso(tz, agora);
        const ultimoDia = timeUtils_1.TimeUtils.somarDias(hoje, diasAbertos);
        const resultado = { criados: 0, removidos: 0, atualizados: 0, janela: { de: hoje, ate: ultimoDia } };
        await mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const marcador = new Date().toISOString();
                const semSolicitacoes = 'NOT EXISTS (SELECT 1 FROM solicitacoes s WHERE s.horario_id = horarios.id)';
                // 1. LIMPEZA: vagas livres vencidas (dias anteriores ou que já começaram hoje) sem nenhuma solicitação
                const limpeza = await db.run(`DELETE FROM horarios
           WHERE status = 'DISPONIVEL'
             AND (data < ? OR (data = ? AND hora_inicio <= ?))
             AND ${semSolicitacoes}`, [hoje, hoje, horaAgora]);
                resultado.removidos += limpeza.changes ?? 0;
                // 2. COERÊNCIA: vagas futuras livres geradas pela grade que não correspondem mais a ela
                const geradas = await db.all(`SELECT h.id, h.data, h.hora_inicio, h.duracao, h.grade_id,
                  g.hora_inicio AS g_hora, g.duracao AS g_duracao, g.dias_semana AS g_dias, g.ativo AS g_ativo,
                  a.status AS acao_status,
                  EXISTS (SELECT 1 FROM solicitacoes s WHERE s.horario_id = h.id) AS tem_historico
           FROM horarios h
           LEFT JOIN grade_horarios g ON g.id = h.grade_id
           LEFT JOIN acoes a ON a.id = h.acao_id
           WHERE h.grade_id IS NOT NULL AND h.status = 'DISPONIVEL' AND h.data >= ?`, [hoje]);
                for (const h of geradas) {
                    const foraDaGrade = h.g_hora == null || // horário fixo removido
                        !h.g_ativo ||
                        h.hora_inicio !== h.g_hora ||
                        h.data > ultimoDia ||
                        !(0, gradeRepository_1.parseDias)(h.g_dias).includes(timeUtils_1.TimeUtils.diaDaSemana(h.data));
                    const invalida = foraDaGrade || h.acao_status !== 'ATIVA';
                    if (invalida && h.tem_historico) {
                        // Vaga livre que já teve solicitação (ex.: cancelada): nunca apaga o histórico.
                        // Se saiu da grade, fecha a vaga (SUSPENSO) e desvincula; se só a ação está suspensa,
                        // não mexe (ação suspensa já não oferece vagas e volta ao normal quando reativada).
                        if (foraDaGrade) {
                            await db.run(`UPDATE horarios SET status = 'SUSPENSO', grade_id = NULL, atualizado_em = ? WHERE id = ?`, [marcador, h.id]);
                            resultado.removidos++;
                        }
                    }
                    else if (invalida) {
                        await db.run('DELETE FROM horarios WHERE id = ?', [h.id]);
                        resultado.removidos++;
                    }
                    else if (!h.tem_historico && h.duracao !== h.g_duracao) {
                        await db.run('UPDATE horarios SET duracao = ?, atualizado_em = ? WHERE id = ?', [h.g_duracao, marcador, h.id]);
                        resultado.atualizados++;
                    }
                }
                // 3. GERAÇÃO: abre as vagas da janela [hoje, hoje + N] a partir da grade ativa
                const grade = await db.all(`SELECT g.* FROM grade_horarios g
           JOIN acoes a ON a.id = g.acao_id
           WHERE g.ativo = 1 AND a.status = 'ATIVA'`);
                for (let i = 0; i <= diasAbertos; i++) {
                    const data = timeUtils_1.TimeUtils.somarDias(hoje, i);
                    const diaSemana = timeUtils_1.TimeUtils.diaDaSemana(data);
                    for (const g of grade) {
                        if (!(0, gradeRepository_1.parseDias)(g.dias_semana).includes(diaSemana))
                            continue;
                        if (data === hoje && g.hora_inicio <= horaAgora)
                            continue; // já começou hoje
                        const ins = await db.run(`INSERT OR IGNORE INTO horarios
                 (acao_id, data, hora_inicio, duracao, status, solicitacao_ativa_id, observacoes, grade_id, criado_em, atualizado_em)
               VALUES (?, ?, ?, ?, 'DISPONIVEL', NULL, ?, ?, ?, ?)`, [g.acao_id, data, g.hora_inicio, g.duracao, g.observacoes || null, g.id, marcador, marcador]);
                        if ((ins.changes ?? 0) > 0) {
                            resultado.criados++;
                        }
                        else {
                            // Já existia uma vaga avulsa no mesmo dia/horário: passa a ser gerenciada pela grade
                            await db.run(`UPDATE horarios SET grade_id = ? WHERE acao_id = ? AND data = ? AND hora_inicio = ? AND grade_id IS NULL`, [g.id, g.acao_id, data, g.hora_inicio]);
                        }
                    }
                }
                await db.run('COMMIT;');
            }
            catch (err) {
                await db.run('ROLLBACK;').catch(() => null);
                throw err;
            }
        });
        if (resultado.criados || resultado.removidos || resultado.atualizados) {
            logger_1.logger.info(`[GRADE] Sincronização ${hoje} → ${ultimoDia}: ${resultado.criados} vaga(s) aberta(s), ` +
                `${resultado.removidos} removida(s), ${resultado.atualizados} ajustada(s).`);
        }
        return resultado;
    }
    /** Sincroniza e dispara o callback de atualização quando algo mudou. */
    static async sincronizarENotificar(guildId) {
        const r = await this.sincronizar(guildId);
        // Na virada do dia o painel público também precisa ser renovado (vagas de "hoje" mudam)
        const virouODia = this.ultimoDiaSincronizado !== '' && this.ultimoDiaSincronizado !== r.janela.de;
        this.ultimoDiaSincronizado = r.janela.de;
        if ((r.criados || r.removidos || r.atualizados || virouODia) && this.aoAlterar) {
            try {
                this.aoAlterar();
            }
            catch (e) {
                logger_1.logger.warn('[GRADE] Falha no callback de atualização:', e);
            }
        }
        return r;
    }
    /** Inicia o agendador: sincroniza agora e depois periodicamente (padrão: a cada 5 minutos). */
    static iniciar(intervaloMs = 5 * 60 * 1000) {
        if (this.timer)
            return;
        const executar = () => this.sincronizarENotificar().catch(err => logger_1.logger.error('[GRADE] Erro na sincronização:', err));
        executar();
        this.timer = setInterval(executar, intervaloMs);
        logger_1.logger.info(`[GRADE] Grade diária ativa (verificação a cada ${Math.round(intervaloMs / 60000)} min).`);
    }
    static parar() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}
exports.GradeService = GradeService;
//# sourceMappingURL=gradeService.js.map