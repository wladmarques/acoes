"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HorariosRepository = void 0;
const connection_1 = require("../connection");
const configRepository_1 = require("./configRepository");
const timeUtils_1 = require("../../utils/timeUtils");
const env_1 = require("../../config/env");
class HorariosRepository {
    static async criar(dto) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        const result = await db.run(`INSERT INTO horarios (acao_id, data, hora_inicio, duracao, status, solicitacao_ativa_id, observacoes, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, 'DISPONIVEL', NULL, ?, ?, ?)`, [
            dto.acao_id,
            dto.data,
            dto.hora_inicio,
            dto.duracao || 60,
            dto.observacoes || null,
            agora,
            agora
        ]);
        return (await this.buscarPorId(result.lastID));
    }
    static async criarMultiplos(horarios) {
        const db = await (0, connection_1.getDatabase)();
        let inseridos = 0;
        // Inserção em transação segura
        await db.run('BEGIN TRANSACTION;');
        try {
            const agora = new Date().toISOString();
            for (const h of horarios) {
                await db.run(`INSERT OR IGNORE INTO horarios (acao_id, data, hora_inicio, duracao, status, solicitacao_ativa_id, observacoes, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, 'DISPONIVEL', NULL, ?, ?, ?)`, [h.acao_id, h.data, h.hora_inicio, h.duracao || 60, h.observacoes || null, agora, agora]);
                inseridos++;
            }
            await db.run('COMMIT;');
        }
        catch (err) {
            await db.run('ROLLBACK;');
            throw err;
        }
        return inseridos;
    }
    static async buscarPorId(id) {
        const db = await (0, connection_1.getDatabase)();
        const horario = await db.get('SELECT * FROM horarios WHERE id = ?', [id]);
        return horario || null;
    }
    static async buscarComAcao(id) {
        const db = await (0, connection_1.getDatabase)();
        const horario = await db.get(`SELECT h.*, a.nome as acao_nome, a.categoria as acao_categoria, a.porte as acao_porte, a.imagem_url as acao_imagem_url
       FROM horarios h
       JOIN acoes a ON a.id = h.acao_id
       WHERE h.id = ?`, [id]);
        return horario || null;
    }
    static async listarPorAcao(acao_id, apenasDisponiveis = false) {
        const db = await (0, connection_1.getDatabase)();
        let query = 'SELECT * FROM horarios WHERE acao_id = ?';
        const params = [acao_id];
        if (apenasDisponiveis) {
            query += ' AND status = "DISPONIVEL"';
        }
        query += ' ORDER BY data ASC, hora_inicio ASC';
        return db.all(query, params);
    }
    static async listarTodosComAcao(apenasAtivos = false) {
        const db = await (0, connection_1.getDatabase)();
        let query = `
      SELECT h.*, a.nome as acao_nome, a.categoria as acao_categoria, a.porte as acao_porte, a.imagem_url as acao_imagem_url
      FROM horarios h
      JOIN acoes a ON a.id = h.acao_id
    `;
        if (apenasAtivos) {
            query += ` WHERE a.status = 'ATIVA'`;
        }
        query += ` ORDER BY h.data ASC, h.hora_inicio ASC`;
        return db.all(query);
    }
    /**
     * Horários que ainda podem ser exibidos/solicitados: de ações ATIVAS e cujo início
     * respeita a antecedência mínima (no fuso da cidade). Vagas vencidas nunca aparecem.
     */
    static async listarVigentesComAcao(opcoes = {}) {
        const db = await (0, connection_1.getDatabase)();
        const tz = opcoes.timezone || env_1.env.TIMEZONE;
        // Antecedência mínima por porte (Pequeno / Médio / Grande). Por compatibilidade,
        // um valor único legado (antecedenciaMinutos) é aplicado a todos os portes
        // quando o objeto por porte não for informado.
        const legado = Math.max(0, opcoes.antecedenciaMinutos ?? 0);
        const minutosPorPorte = {
            PEQUENO: Math.max(0, opcoes.antecedenciaPorPorte?.PEQUENO ?? legado),
            MEDIO: Math.max(0, opcoes.antecedenciaPorPorte?.MEDIO ?? legado),
            GRANDE: Math.max(0, opcoes.antecedenciaPorPorte?.GRANDE ?? legado)
        };
        const cortes = {};
        for (const porte of Object.keys(minutosPorPorte)) {
            const corte = new Date(Date.now() + minutosPorPorte[porte] * 60000);
            cortes[porte] = {
                data: timeUtils_1.TimeUtils.hojeNoFuso(tz, corte),
                hora: timeUtils_1.TimeUtils.horaAtualNoFuso(tz, corte)
            };
        }
        const params = [
            cortes.PEQUENO.data, cortes.PEQUENO.data, cortes.PEQUENO.hora,
            cortes.MEDIO.data, cortes.MEDIO.data, cortes.MEDIO.hora,
            cortes.GRANDE.data, cortes.GRANDE.data, cortes.GRANDE.hora
        ];
        let query = `
      SELECT h.*, a.nome as acao_nome, a.categoria as acao_categoria, a.porte as acao_porte, a.imagem_url as acao_imagem_url
      FROM horarios h
      JOIN acoes a ON a.id = h.acao_id
      WHERE a.status = 'ATIVA' AND (
        (COALESCE(a.porte, 'MEDIO') = 'PEQUENO' AND (h.data > ? OR (h.data = ? AND h.hora_inicio >= ?)))
        OR (COALESCE(a.porte, 'MEDIO') = 'MEDIO' AND (h.data > ? OR (h.data = ? AND h.hora_inicio >= ?)))
        OR (COALESCE(a.porte, 'MEDIO') = 'GRANDE' AND (h.data > ? OR (h.data = ? AND h.hora_inicio >= ?)))
      )`;
        if (opcoes.apenasDisponiveis)
            query += ` AND h.status = 'DISPONIVEL'`;
        if (opcoes.somenteHoje) {
            query += ' AND h.data = ?';
            params.push(timeUtils_1.TimeUtils.hojeNoFuso(tz));
        }
        if (opcoes.acaoId) {
            query += ' AND h.acao_id = ?';
            params.push(opcoes.acaoId);
        }
        query += ' ORDER BY h.data ASC, h.hora_inicio ASC';
        return db.all(query, params);
    }
    /**
     * Vagas que podem ser oferecidas aos jogadores no Discord, aplicando as regras da configuração:
     * ação ativa, horário ainda não iniciado, antecedência mínima e (se ativo) somente o dia de hoje.
     */
    static async listarParaJogadores(config, opcoes = {}) {
        return this.listarVigentesComAcao({
            ...opcoes,
            timezone: config.timezone,
            antecedenciaPorPorte: {
                PEQUENO: configRepository_1.ConfigRepository.antecedenciaParaPorte(config, 'PEQUENO'),
                MEDIO: configRepository_1.ConfigRepository.antecedenciaParaPorte(config, 'MEDIO'),
                GRANDE: configRepository_1.ConfigRepository.antecedenciaParaPorte(config, 'GRANDE')
            },
            somenteHoje: Number(config.agendamento_somente_hoje ?? 1) === 1
        });
    }
    /** Horários de um dia específico (Painel Web), com filtros opcionais. */
    static async listarPorDataComAcao(data, filtros = {}) {
        const db = await (0, connection_1.getDatabase)();
        const params = [data];
        let query = `
      SELECT h.*, a.nome as acao_nome, a.categoria as acao_categoria, a.porte as acao_porte, a.imagem_url as acao_imagem_url,
             (SELECT s.jogador_tag FROM solicitacoes s WHERE s.id = h.solicitacao_ativa_id) as jogador_tag
      FROM horarios h
      JOIN acoes a ON a.id = h.acao_id
      WHERE h.data = ?`;
        if (filtros.acaoId) {
            query += ' AND h.acao_id = ?';
            params.push(filtros.acaoId);
        }
        if (filtros.status) {
            query += ' AND h.status = ?';
            params.push(filtros.status);
        }
        query += ' ORDER BY h.hora_inicio ASC, a.nome COLLATE NOCASE ASC';
        return db.all(query, params);
    }
    /** Quantidade de vagas por dia (para a navegação por datas do Painel Web). */
    static async resumoPorDia(deData, ateData) {
        const db = await (0, connection_1.getDatabase)();
        return db.all(`SELECT data,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'DISPONIVEL' THEN 1 ELSE 0 END) AS livres,
              SUM(CASE WHEN status <> 'DISPONIVEL' THEN 1 ELSE 0 END) AS ocupados
       FROM horarios
       WHERE data BETWEEN ? AND ?
       GROUP BY data
       ORDER BY data ASC`, [deData, ateData]);
    }
    static async listarDisponiveisComAcao() {
        const db = await (0, connection_1.getDatabase)();
        return db.all(`SELECT h.*, a.nome as acao_nome, a.categoria as acao_categoria, a.porte as acao_porte, a.imagem_url as acao_imagem_url
       FROM horarios h
       JOIN acoes a ON a.id = h.acao_id
       WHERE h.status = 'DISPONIVEL' AND a.status = 'ATIVA'
       ORDER BY h.data ASC, h.hora_inicio ASC`);
    }
    static async atualizarStatus(id, status, solicitacao_id = null) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        const result = await db.run(`UPDATE horarios 
       SET status = ?, solicitacao_ativa_id = ?, atualizado_em = ?
       WHERE id = ?`, [status, solicitacao_id, agora, id]);
        return (result.changes ?? 0) > 0;
    }
    static async removerSeDesocupado(id) {
        const db = await (0, connection_1.getDatabase)();
        const horario = await this.buscarPorId(id);
        if (!horario) {
            return { removido: false, motivo: 'Horário não encontrado.' };
        }
        if (horario.status === 'RESERVADO' || horario.status === 'AGENDADO') {
            return {
                removido: false,
                motivo: `Não é possível remover um horário com status ${horario.status}. Libere ou cancele a ação antes.`
            };
        }
        await db.run('DELETE FROM horarios WHERE id = ?', [id]);
        return { removido: true };
    }
}
exports.HorariosRepository = HorariosRepository;
//# sourceMappingURL=horariosRepository.js.map