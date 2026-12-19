"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SolicitacoesRepository = void 0;
const connection_1 = require("../connection");
class SolicitacoesRepository {
    static async buscarPorId(id) {
        const db = await (0, connection_1.getDatabase)();
        const sol = await db.get('SELECT * FROM solicitacoes WHERE id = ?', [id]);
        return sol || null;
    }
    static async buscarCompletaPorId(id) {
        const db = await (0, connection_1.getDatabase)();
        const sol = await db.get(`SELECT s.*, 
              a.nome as acao_nome, 
              a.categoria as acao_categoria, 
              a.porte as acao_porte,
              a.imagem_url as acao_imagem_url,
              h.data as horario_data, 
              h.hora_inicio as horario_hora_inicio, 
              h.duracao as horario_duracao
       FROM solicitacoes s
       JOIN acoes a ON a.id = s.acao_id
       JOIN horarios h ON h.id = s.horario_id
       WHERE s.id = ?`, [id]);
        return sol || null;
    }
    static async buscarPorHorario(horario_id) {
        const db = await (0, connection_1.getDatabase)();
        const sol = await db.get('SELECT * FROM solicitacoes WHERE horario_id = ? AND status IN ("PENDENTE", "APROVADA") ORDER BY id DESC LIMIT 1', [horario_id]);
        return sol || null;
    }
    static async listarPorJogador(jogador_id) {
        const db = await (0, connection_1.getDatabase)();
        return db.all(`SELECT s.*, 
              a.nome as acao_nome, 
              a.categoria as acao_categoria, 
              a.porte as acao_porte,
              a.imagem_url as acao_imagem_url,
              h.data as horario_data, 
              h.hora_inicio as horario_hora_inicio, 
              h.duracao as horario_duracao
       FROM solicitacoes s
       JOIN acoes a ON a.id = s.acao_id
       JOIN horarios h ON h.id = s.horario_id
       WHERE s.jogador_id = ?
       ORDER BY s.id DESC`, [jogador_id]);
    }
    static async listarPendentes() {
        const db = await (0, connection_1.getDatabase)();
        return db.all(`SELECT s.*, 
              a.nome as acao_nome, 
              a.categoria as acao_categoria, 
              a.porte as acao_porte,
              a.imagem_url as acao_imagem_url,
              h.data as horario_data, 
              h.hora_inicio as horario_hora_inicio, 
              h.duracao as horario_duracao
       FROM solicitacoes s
       JOIN acoes a ON a.id = s.acao_id
       JOIN horarios h ON h.id = s.horario_id
       WHERE s.status = 'PENDENTE'
       ORDER BY h.data ASC, h.hora_inicio ASC`);
    }
    static async listarAgendadas() {
        const db = await (0, connection_1.getDatabase)();
        return db.all(`SELECT s.*, 
              a.nome as acao_nome, 
              a.categoria as acao_categoria, 
              a.porte as acao_porte,
              a.imagem_url as acao_imagem_url,
              h.data as horario_data, 
              h.hora_inicio as horario_hora_inicio, 
              h.duracao as horario_duracao
       FROM solicitacoes s
       JOIN acoes a ON a.id = s.acao_id
       JOIN horarios h ON h.id = s.horario_id
       WHERE s.status = 'APROVADA'
       ORDER BY h.data ASC, h.hora_inicio ASC`);
    }
    static async atualizarMensagemPoliciaId(id, mensagemId) {
        const db = await (0, connection_1.getDatabase)();
        await db.run('UPDATE solicitacoes SET mensagem_policia_id = ? WHERE id = ?', [mensagemId, id]);
    }
    static async atualizarMensagemAprovacaoId(id, mensagemId) {
        const db = await (0, connection_1.getDatabase)();
        await db.run('UPDATE solicitacoes SET mensagem_aprovacao_id = ? WHERE id = ?', [mensagemId, id]);
    }
    static async atualizarMensagemAprovacaoIdVantus(id, mensagemId) {
        const db = await (0, connection_1.getDatabase)();
        await db.run('UPDATE solicitacoes SET mensagem_aprovacao_vantus_id = ? WHERE id = ?', [mensagemId, id]);
    }
    static async atualizarMensagemAprovacaoIdPolicia(id, mensagemId) {
        const db = await (0, connection_1.getDatabase)();
        await db.run('UPDATE solicitacoes SET mensagem_aprovacao_policia_id = ? WHERE id = ?', [mensagemId, id]);
    }
    static async adicionarHistorico(id, evento, usuario_id, usuario_tag, detalhes) {
        const db = await (0, connection_1.getDatabase)();
        const sol = await this.buscarPorId(id);
        if (!sol)
            return;
        let lista = [];
        try {
            lista = JSON.parse(sol.historico);
        }
        catch {
            lista = [];
        }
        const novoEvento = {
            evento,
            data_hora: new Date().toISOString(),
            usuario_id,
            usuario_tag,
            detalhes
        };
        lista.push(novoEvento);
        await db.run('UPDATE solicitacoes SET historico = ? WHERE id = ?', [JSON.stringify(lista), id]);
    }
    static async contarAcoesPorDataEPorte(data, porte, statusList = ['APROVADA']) {
        const db = await (0, connection_1.getDatabase)();
        const placeholders = statusList.map(() => '?').join(',');
        let query = `
      SELECT COUNT(*) as total
      FROM solicitacoes s
      JOIN horarios h ON h.id = s.horario_id
      JOIN acoes a ON a.id = s.acao_id
      WHERE h.data = ? AND s.status IN (${placeholders})
    `;
        const params = [data, ...statusList];
        if (porte) {
            query += ' AND a.porte = ?';
            params.push(porte);
        }
        const row = await db.get(query, params);
        return row?.total ?? 0;
    }
}
exports.SolicitacoesRepository = SolicitacoesRepository;
//# sourceMappingURL=solicitacoesRepository.js.map