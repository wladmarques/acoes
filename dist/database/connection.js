"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentDbPath = getCurrentDbPath;
exports.getDatabase = getDatabase;
exports.closeDatabase = closeDatabase;
const sqlite3_1 = __importDefault(require("sqlite3"));
const sqlite_1 = require("sqlite");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const env_1 = require("../config/env");
const logger_1 = require("../utils/logger");
let dbInstance = null;
let currentDbPath = null;
/** Caminho absoluto do arquivo SQLite efetivamente em uso pela conexão atual. */
function getCurrentDbPath() {
    return currentDbPath || env_1.env.DB_PATH;
}
async function getDatabase(customPath) {
    if (dbInstance) {
        return dbInstance;
    }
    const dbPath = path_1.default.resolve(customPath || currentDbPath || env_1.env.DB_PATH);
    const dir = path_1.default.dirname(dbPath);
    if (!fs_1.default.existsSync(dir)) {
        fs_1.default.mkdirSync(dir, { recursive: true });
        logger_1.logger.info(`[BANCO] Diretório persistente criado: ${dir}`);
    }
    logger_1.logger.info(`[BANCO] Conectando ao SQLite em: ${dbPath}`);
    // Abre conexão com sqlite3
    const db = await (0, sqlite_1.open)({
        filename: dbPath,
        driver: sqlite3_1.default.Database
    });
    // Configurações de integridade, desempenho e concorrência para produção
    await db.exec('PRAGMA foreign_keys = ON;');
    await db.exec('PRAGMA busy_timeout = 5000;');
    // WAL mode para alta concorrência de leitura e escrita
    try {
        const walResult = await db.get('PRAGMA journal_mode = WAL;');
        logger_1.logger.info(`[BANCO] Modo de Journal ativado: ${walResult?.journal_mode}`);
    }
    catch (err) {
        logger_1.logger.warn('[BANCO] Aviso ao ativar WAL:', err);
    }
    await db.exec('PRAGMA synchronous = NORMAL;');
    dbInstance = db;
    currentDbPath = dbPath;
    return dbInstance;
}
async function closeDatabase() {
    if (dbInstance) {
        try {
            logger_1.logger.info('[BANCO] Executando checkpoint de WAL e fechando conexão com SQLite...');
            await dbInstance.exec('PRAGMA wal_checkpoint(TRUNCATE);');
            await dbInstance.close();
            dbInstance = null;
            logger_1.logger.info('[BANCO] Conexão com SQLite encerrada com segurança.');
        }
        catch (error) {
            logger_1.logger.error('[BANCO] Erro ao fechar banco de dados:', error);
        }
    }
}
//# sourceMappingURL=connection.js.map