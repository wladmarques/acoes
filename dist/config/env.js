"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
exports.validateEnv = validateEnv;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
dotenv_1.default.config();
function getEnv(key, defaultValue = '') {
    return process.env[key] || defaultValue;
}
function getEnvNumber(key, defaultValue) {
    const val = process.env[key];
    if (!val)
        return defaultValue;
    const num = parseInt(val, 10);
    return isNaN(num) ? defaultValue : num;
}
const defaultWebPort = process.getuid && process.getuid() === 0 ? 80 : 3000;
exports.env = {
    DISCORD_TOKEN: getEnv('DISCORD_TOKEN'),
    DISCORD_CLIENT_ID: getEnv('DISCORD_CLIENT_ID'),
    DISCORD_GUILD_ID: getEnv('DISCORD_GUILD_ID'),
    DISCORD_GUILD_VANTUS_ID: getEnv('DISCORD_GUILD_VANTUS_ID'),
    VANTUS_CIDADAO_ROLE_ID: getEnv('VANTUS_CIDADAO_ROLE_ID'),
    DISCORD_GUILD_POLICIA_ID: getEnv('DISCORD_GUILD_POLICIA_ID') || getEnv('DISCORD_GUILD_ID'),
    // Upload automático do pack de emojis (assets/emojis/) no boot
    SUBIR_EMOJIS: getEnv('SUBIR_EMOJIS'),
    SUBIR_EMOJIS_GUILD: getEnv('SUBIR_EMOJIS_GUILD'),
    DB_PATH: path_1.default.resolve(process.cwd(), getEnv('DB_PATH', 'data/acoes.sqlite')),
    NODE_ENV: getEnv('NODE_ENV', 'development'),
    TIMEZONE: getEnv('TIMEZONE', 'America/Belem'),
    POLICIA_ROLE_ID: getEnv('POLICIA_ROLE_ID'),
    ADMIN_ROLE_ID: getEnv('ADMIN_ROLE_ID'),
    CANAL_PAINEL_PUBLICO_ID: getEnv('CANAL_PAINEL_PUBLICO_ID'),
    CANAL_SOLICITACOES_POLICIA_ID: getEnv('CANAL_SOLICITACOES_POLICIA_ID'),
    CANAL_NOTIFICACOES_DECISOES_ID: getEnv('CANAL_NOTIFICACOES_DECISOES_ID'),
    CANAL_HORARIOS_LIVRES_ID: getEnv('CANAL_HORARIOS_LIVRES_ID'),
    CANAL_LOGS_ID: getEnv('CANAL_LOGS_ID'),
    ANTECEDENCIA_MINIMA_MINUTOS: getEnvNumber('ANTECEDENCIA_MINIMA_MINUTOS', 30),
    MAX_DIAS_AGENDAMENTO: getEnvNumber('MAX_DIAS_AGENDAMENTO', 7),
    INTERVALO_MIN_ACOES_MINUTOS: getEnvNumber('INTERVALO_MIN_ACOES_MINUTOS', 15),
    BACKUP_INTERVAL_HOURS: getEnvNumber('BACKUP_INTERVAL_HOURS', 6),
    MAX_BACKUPS_RETAINED: getEnvNumber('MAX_BACKUPS_RETAINED', 10),
    WEB_ENABLED: getEnv('WEB_ENABLED', 'true') === 'true',
    WEB_PORT: getEnvNumber('PORT', getEnvNumber('WEB_PORT', defaultWebPort)),
    WEB_ADMIN_PASSWORD: getEnv('WEB_ADMIN_PASSWORD').trim(),
    WEB_ADMIN_PASSWORD_GERADA: false,
    BACKUP_DIR: path_1.default.resolve(process.cwd(), getEnv('BACKUP_DIR', 'backups')),
    SUBDOMAIN: getEnv('SUBDOMAIN', 'fivem-acoes-painel')
};
// Segurança: não existe senha padrão. Se WEB_ADMIN_PASSWORD não for definida,
// uma senha aleatória forte é gerada a cada inicialização e exibida apenas no console.
if (!exports.env.WEB_ADMIN_PASSWORD) {
    exports.env.WEB_ADMIN_PASSWORD = crypto_1.default.randomBytes(12).toString('base64url');
    exports.env.WEB_ADMIN_PASSWORD_GERADA = true;
}
function validateEnv(strictDiscord = true) {
    if (exports.env.DISCORD_GUILD_VANTUS_ID && (exports.env.DISCORD_GUILD_VANTUS_ID === exports.env.DISCORD_GUILD_ID || exports.env.DISCORD_GUILD_VANTUS_ID === exports.env.DISCORD_GUILD_POLICIA_ID)) {
        throw new Error('[CONFIGURAÇÃO] DISCORD_GUILD_VANTUS_ID deve ser diferente dos servidores do ilegal e da Polícia.');
    }
    const missing = [];
    if (strictDiscord) {
        if (!exports.env.DISCORD_TOKEN)
            missing.push('DISCORD_TOKEN');
        if (!exports.env.DISCORD_CLIENT_ID)
            missing.push('DISCORD_CLIENT_ID');
        if (!exports.env.DISCORD_GUILD_ID)
            missing.push('DISCORD_GUILD_ID');
    }
    if (missing.length > 0) {
        throw new Error(`[CONFIGURAÇÃO] Variáveis de ambiente obrigatórias não encontradas: ${missing.join(', ')}`);
    }
}
//# sourceMappingURL=env.js.map