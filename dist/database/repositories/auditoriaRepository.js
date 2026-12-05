"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditoriaRepository = void 0;
const connection_1 = require("../connection");
class AuditoriaRepository {
    static async registrar(dados) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        await db.run(`INSERT INTO logs_auditoria (usuario_id, usuario_tag, operacao, entidade, entidade_id, estado_anterior, estado_posterior, data_hora, justificativa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            dados.usuario_id,
            dados.usuario_tag,
            dados.operacao,
            dados.entidade,
            dados.entidade_id,
            dados.estado_anterior || null,
            dados.estado_posterior || null,
            agora,
            dados.justificativa || null
        ]);
    }
    static async listarRecentes(limite = 25) {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM logs_auditoria ORDER BY id DESC LIMIT ?', [limite]);
    }
}
exports.AuditoriaRepository = AuditoriaRepository;
//# sourceMappingURL=auditoriaRepository.js.map