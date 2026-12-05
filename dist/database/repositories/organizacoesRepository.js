"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrganizacoesRepository = void 0;
const connection_1 = require("../connection");
const logger_1 = require("../../utils/logger");
/**
 * Organizações da cidade (gangs, facções, empresas...) — cada uma com um cargo
 * do Discord e limites diários de ações por porte (0 = sem limite).
 */
class OrganizacoesRepository {
    static normalizarLimite(valor) {
        const n = Math.trunc(Number(valor));
        return Number.isFinite(n) && n >= 0 ? Math.min(999, n) : 0;
    }
    static async listar() {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM organizacoes ORDER BY nome COLLATE NOCASE ASC');
    }
    static async buscarPorId(id) {
        const db = await (0, connection_1.getDatabase)();
        return (await db.get('SELECT * FROM organizacoes WHERE id = ?', [id])) || null;
    }
    /** Organização vinculada a um cargo do Discord (a cadastrada mais antiga vence). */
    static async buscarPorRoleId(roleId) {
        if (!roleId)
            return null;
        const db = await (0, connection_1.getDatabase)();
        return (await db.get('SELECT * FROM organizacoes WHERE role_id = ? ORDER BY id ASC', [String(roleId)])) || null;
    }
    /**
     * Organização do jogador entre os cargos dele no Discord.
     * Em caso de mais de um cargo vinculado, prevalece a organização cadastrada
     * mais antiga (o servidor opera na premissa de um cargo por jogador).
     */
    static async buscarPorRoleIds(roleIds = []) {
        for (const roleId of roleIds) {
            const org = await this.buscarPorRoleId(roleId);
            if (org)
                return org;
        }
        return null;
    }
    static async criar(dados) {
        const db = await (0, connection_1.getDatabase)();
        const nome = String(dados.nome ?? '').trim();
        const roleId = String(dados.role_id ?? '').trim();
        if (!nome)
            return { sucesso: false, motivo: 'O nome da organização é obrigatório.' };
        if (!roleId)
            return { sucesso: false, motivo: 'O cargo (role) do Discord é obrigatório para vincular a organização aos jogadores.' };
        const duplo = await db.get('SELECT id FROM organizacoes WHERE lower(nome) = lower(?)', [nome]);
        if (duplo)
            return { sucesso: false, motivo: `Já existe uma organização cadastrada com o nome "${nome}".` };
        const dupRole = await db.get('SELECT id FROM organizacoes WHERE role_id = ?', [roleId]);
        if (dupRole)
            return { sucesso: false, motivo: 'Este cargo do Discord já está vinculado a outra organização.' };
        const agora = new Date().toISOString();
        const r = await db.run(`INSERT INTO organizacoes (nome, role_id, limite_pequeno_dia, limite_medio_dia, limite_grande_dia, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [
            nome,
            roleId,
            this.normalizarLimite(dados.limite_pequeno_dia),
            this.normalizarLimite(dados.limite_medio_dia),
            this.normalizarLimite(dados.limite_grande_dia),
            agora,
            agora
        ]);
        return { sucesso: true, organizacao: await this.buscarPorId(r.lastID) };
    }
    static async atualizar(id, dados) {
        const db = await (0, connection_1.getDatabase)();
        const atual = await this.buscarPorId(id);
        if (!atual)
            return { sucesso: false, motivo: 'Organização não encontrada.' };
        const nome = dados.nome !== undefined ? String(dados.nome).trim() : atual.nome;
        const roleId = dados.role_id !== undefined ? String(dados.role_id).trim() : atual.role_id;
        if (!nome)
            return { sucesso: false, motivo: 'O nome da organização é obrigatório.' };
        if (!roleId)
            return { sucesso: false, motivo: 'O cargo (role) do Discord é obrigatório.' };
        const duplo = await db.get('SELECT id FROM organizacoes WHERE lower(nome) = lower(?) AND id <> ?', [nome, id]);
        if (duplo)
            return { sucesso: false, motivo: `Já existe outra organização cadastrada com o nome "${nome}".` };
        const dupRole = await db.get('SELECT id FROM organizacoes WHERE role_id = ? AND id <> ?', [roleId, id]);
        if (dupRole)
            return { sucesso: false, motivo: 'Este cargo do Discord já está vinculado a outra organização.' };
        await db.run(`UPDATE organizacoes
       SET nome = ?, role_id = ?, limite_pequeno_dia = ?, limite_medio_dia = ?, limite_grande_dia = ?, atualizado_em = ?
       WHERE id = ?`, [
            nome,
            roleId,
            dados.limite_pequeno_dia !== undefined ? this.normalizarLimite(dados.limite_pequeno_dia) : atual.limite_pequeno_dia,
            dados.limite_medio_dia !== undefined ? this.normalizarLimite(dados.limite_medio_dia) : atual.limite_medio_dia,
            dados.limite_grande_dia !== undefined ? this.normalizarLimite(dados.limite_grande_dia) : atual.limite_grande_dia,
            new Date().toISOString(),
            id
        ]);
        return { sucesso: true, organizacao: await this.buscarPorId(id) };
    }
    static async excluir(id) {
        const db = await (0, connection_1.getDatabase)();
        const atual = await this.buscarPorId(id);
        if (!atual)
            return { sucesso: false, motivo: 'Organização não encontrada.' };
        await db.run('BEGIN IMMEDIATE TRANSACTION;');
        try {
            // Desvincula solicitações históricas (o histórico é preservado, sem organização)
            await db.run('UPDATE solicitacoes SET organizacao_id = NULL WHERE organizacao_id = ?', [id]);
            await db.run('DELETE FROM organizacoes WHERE id = ?', [id]);
            await db.run('COMMIT;');
        }
        catch (err) {
            try {
                await db.run('ROLLBACK;');
            }
            catch { }
            throw err;
        }
        logger_1.logger.info(`[ORGANIZAÇÕES] #${id} (${atual.nome}) excluída; solicitações históricas desvinculadas.`);
        return { sucesso: true };
    }
    /**
     * Ações APROVADAS da organização no dia da ação, para o porte informado.
     * (Mesma base de contagem do limite diário global: apenas status APROVADA.)
     */
    static async contarAprovadasNoDia(data, porte, organizacaoId) {
        const db = await (0, connection_1.getDatabase)();
        const r = await db.get(`SELECT COUNT(*) AS total FROM solicitacoes s
       JOIN horarios h ON h.id = s.horario_id
       JOIN acoes a ON a.id = h.acao_id
       WHERE s.organizacao_id = ? AND s.status = 'APROVADA' AND h.data = ? AND a.porte = ?`, [organizacaoId, data, porte]);
        return r?.total ?? 0;
    }
}
exports.OrganizacoesRepository = OrganizacoesRepository;
