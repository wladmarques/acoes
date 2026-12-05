"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const connection_1 = require("./connection");
const schema_1 = require("./schema");
const logger_1 = require("../utils/logger");
/**
 * Inicializa um banco SQLite VAZIO (somente estrutura: tabelas, índices e migrações).
 * Nenhuma ação, horário, solicitação ou log de exemplo é inserido.
 * Uso opcional — o bot já executa esta etapa automaticamente ao iniciar.
 */
async function inicializarBanco() {
    const db = await (0, connection_1.getDatabase)();
    await (0, schema_1.initDatabaseSchema)(db);
    const integridade = await (0, schema_1.checkDatabaseIntegrity)(db);
    logger_1.logger.info(`[INIT-DB] Banco pronto em: ${(0, connection_1.getCurrentDbPath)()}`);
    logger_1.logger.info(`[INIT-DB] Integridade: ${integridade.ok ? 'OK' : integridade.message}`);
    await (0, connection_1.closeDatabase)();
}
inicializarBanco()
    .then(() => process.exit(0))
    .catch(err => {
    logger_1.logger.error('[INIT-DB] Falha ao inicializar o banco:', err);
    process.exit(1);
});
//# sourceMappingURL=init.js.map