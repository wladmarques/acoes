"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GradeRepository = exports.NOMES_DIAS = exports.TODOS_OS_DIAS = void 0;
exports.normalizarHora = normalizarHora;
exports.serializarDias = serializarDias;
exports.parseDias = parseDias;
exports.descreverDias = descreverDias;
const connection_1 = require("../connection");
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
exports.TODOS_OS_DIAS = [0, 1, 2, 3, 4, 5, 6];
exports.NOMES_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Normaliza "9:5" → "09:05" e valida o formato HH:MM. */
function normalizarHora(valor) {
    const m = String(valor || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
    if (!m)
        return null;
    const hora = `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}`;
    return REGEX_HORA.test(hora) ? hora : null;
}
/** Converte lista de dias em texto "0,1,2" (ordenado, sem repetição). */
function serializarDias(dias) {
    const lista = Array.from(new Set((dias ?? exports.TODOS_OS_DIAS).map(Number)))
        .filter(d => Number.isInteger(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b);
    return lista.length ? lista.join(',') : null;
}
function parseDias(texto) {
    if (!texto)
        return [...exports.TODOS_OS_DIAS];
    return texto.split(',').map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6);
}
/** Descrição amigável dos dias: "Todos os dias", "Seg a Sex", "Sáb, Dom"... */
function descreverDias(texto) {
    const dias = parseDias(texto);
    if (dias.length === 7)
        return 'Todos os dias';
    if (dias.join(',') === '1,2,3,4,5')
        return 'Seg a Sex';
    if (dias.join(',') === '0,6')
        return 'Fins de semana';
    return dias.map(d => exports.NOMES_DIAS[d]).join(', ');
}
class GradeRepository {
    static async listar() {
        const db = await (0, connection_1.getDatabase)();
        return db.all(`SELECT g.*, a.nome AS acao_nome, a.porte AS acao_porte, a.status AS acao_status
       FROM grade_horarios g
       JOIN acoes a ON a.id = g.acao_id
       ORDER BY a.nome COLLATE NOCASE ASC, g.hora_inicio ASC`);
    }
    static async listarPorAcao(acaoId) {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM grade_horarios WHERE acao_id = ? ORDER BY hora_inicio ASC', [acaoId]);
    }
    static async buscarPorId(id) {
        const db = await (0, connection_1.getDatabase)();
        return (await db.get('SELECT * FROM grade_horarios WHERE id = ?', [id])) || null;
    }
    static validar(hora, duracao, dias) {
        if (!hora)
            return 'Horário inválido. Use o formato HH:MM (ex: 20:00).';
        if (!Number.isInteger(duracao) || duracao < 5 || duracao > 720)
            return 'A duração deve ser um número inteiro entre 5 e 720 minutos.';
        if (!dias)
            return 'Selecione pelo menos um dia da semana.';
        return null;
    }
    static async criar(dto) {
        const db = await (0, connection_1.getDatabase)();
        const acaoId = Number(dto.acao_id);
        const acao = await db.get('SELECT id FROM acoes WHERE id = ?', [acaoId]);
        if (!acao)
            return { sucesso: false, motivo: 'Ação não encontrada.' };
        const hora = normalizarHora(dto.hora_inicio || '');
        const duracao = Number(dto.duracao ?? 60);
        const dias = serializarDias(dto.dias_semana);
        const erro = this.validar(hora, duracao, dias);
        if (erro)
            return { sucesso: false, motivo: erro };
        const existente = await db.get('SELECT id FROM grade_horarios WHERE acao_id = ? AND hora_inicio = ?', [acaoId, hora]);
        if (existente)
            return { sucesso: false, motivo: `Esta ação já possui o horário fixo das ${hora} na grade.` };
        const agora = new Date().toISOString();
        const r = await db.run(`INSERT INTO grade_horarios (acao_id, hora_inicio, duracao, dias_semana, observacoes, ativo, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [acaoId, hora, duracao, dias, dto.observacoes?.trim() || null, dto.ativo === false ? 0 : 1, agora, agora]);
        return { sucesso: true, grade: (await this.buscarPorId(r.lastID)) };
    }
    static async atualizar(id, dto) {
        const db = await (0, connection_1.getDatabase)();
        const atual = await this.buscarPorId(id);
        if (!atual)
            return { sucesso: false, motivo: 'Horário fixo não encontrado.' };
        const hora = dto.hora_inicio !== undefined ? normalizarHora(dto.hora_inicio) : atual.hora_inicio;
        const duracao = dto.duracao !== undefined ? Number(dto.duracao) : atual.duracao;
        const dias = dto.dias_semana !== undefined ? serializarDias(dto.dias_semana) : atual.dias_semana;
        const erro = this.validar(hora, duracao, dias);
        if (erro)
            return { sucesso: false, motivo: erro };
        const conflito = await db.get('SELECT id FROM grade_horarios WHERE acao_id = ? AND hora_inicio = ? AND id <> ?', [atual.acao_id, hora, id]);
        if (conflito)
            return { sucesso: false, motivo: `Esta ação já possui o horário fixo das ${hora} na grade.` };
        const observacoes = dto.observacoes !== undefined ? (dto.observacoes?.trim() || null) : atual.observacoes;
        const ativo = dto.ativo !== undefined ? (dto.ativo ? 1 : 0) : atual.ativo;
        await db.run(`UPDATE grade_horarios
       SET hora_inicio = ?, duracao = ?, dias_semana = ?, observacoes = ?, ativo = ?, atualizado_em = ?
       WHERE id = ?`, [hora, duracao, dias, observacoes, ativo, new Date().toISOString(), id]);
        return { sucesso: true, grade: (await this.buscarPorId(id)) };
    }
    /**
     * Remove um horário fixo. Vagas futuras livres geradas por ele são apagadas;
     * vagas com reserva ou histórico são mantidas (apenas desvinculadas da grade).
     */
    static async remover(id) {
        const db = await (0, connection_1.getDatabase)();
        const atual = await this.buscarPorId(id);
        if (!atual)
            return { sucesso: false, motivo: 'Horário fixo não encontrado.' };
        const r = await db.run(`DELETE FROM horarios
       WHERE grade_id = ? AND status = 'DISPONIVEL'
         AND NOT EXISTS (SELECT 1 FROM solicitacoes s WHERE s.horario_id = horarios.id)`, [id]);
        // Vagas livres que já tiveram solicitação (histórico) são fechadas, não apagadas
        await db.run(`UPDATE horarios SET status = 'SUSPENSO' WHERE grade_id = ? AND status = 'DISPONIVEL'`, [id]);
        await db.run('UPDATE horarios SET grade_id = NULL WHERE grade_id = ?', [id]);
        await db.run('DELETE FROM grade_horarios WHERE id = ?', [id]);
        return { sucesso: true, vagasRemovidas: r.changes ?? 0 };
    }
}
exports.GradeRepository = GradeRepository;
//# sourceMappingURL=gradeRepository.js.map