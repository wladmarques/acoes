"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificacoesRepository = void 0;
const connection_1 = require("../connection");
class NotificacoesRepository {
    static async enfileirar(tipo, destinatarioTipo, destinatarioId, payload, solicitacaoId, idempotencyKey) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        const chave = idempotencyKey || `${tipo}_${destinatarioId}_${solicitacaoId || 'none'}_${Date.now()}_${Math.random()}`;
        try {
            const result = await db.run(`INSERT OR IGNORE INTO fila_notificacoes (
          tipo, destinatario_tipo, destinatario_id, payload_json, 
          solicitacao_id, status, tentativas, max_tentativas, 
          proxima_tentativa, erro, idempotency_key, criado_em
        ) VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, 5, ?, NULL, ?, ?)`, [
                tipo,
                destinatarioTipo,
                destinatarioId,
                JSON.stringify(payload),
                solicitacaoId || null,
                agora,
                chave,
                agora
            ]);
            return result.lastID ?? null;
        }
        catch {
            return null;
        }
    }
    static async obterPendentes(limite = 10) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        return db.all(`SELECT * FROM fila_notificacoes 
       WHERE status = 'PENDENTE' AND proxima_tentativa <= ? AND tentativas < max_tentativas
       ORDER BY id ASC LIMIT ?`, [agora, limite]);
    }
    static async marcarEnviada(id) {
        const db = await (0, connection_1.getDatabase)();
        await db.run(`UPDATE fila_notificacoes 
       SET status = 'ENVIADO', erro = NULL 
       WHERE id = ?`, [id]);
    }
    static async registrarFalha(id, erro, proximaEmSegundos = 30) {
        const db = await (0, connection_1.getDatabase)();
        const proximaData = new Date(Date.now() + proximaEmSegundos * 1000).toISOString();
        await db.run(`UPDATE fila_notificacoes 
       SET tentativas = tentativas + 1,
           erro = ?,
           proxima_tentativa = ?,
           status = CASE WHEN tentativas + 1 >= max_tentativas THEN 'FALHA' ELSE 'PENDENTE' END
       WHERE id = ?`, [erro.substring(0, 500), proximaData, id]);
    }
}
exports.NotificacoesRepository = NotificacoesRepository;
//# sourceMappingURL=notificacoesRepository.js.map