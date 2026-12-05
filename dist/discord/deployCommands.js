"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.commandsList = void 0;
exports.deploySlashCommands = deploySlashCommands;
const discord_js_1 = require("discord.js");
const env_1 = require("../config/env");
const logger_1 = require("../utils/logger");
const cmdAcoes = __importStar(require("./commands/acoes"));
const cmdPainelAdmin = __importStar(require("./commands/painelAdmin"));
const cmdSolicitacoes = __importStar(require("./commands/solicitacoes"));
const cmdAgendamentos = __importStar(require("./commands/agendamentos"));
const cmdAgendamento = __importStar(require("./commands/agendamento"));
const cmdAcao = __importStar(require("./commands/acao"));
const cmdConfigurar = __importStar(require("./commands/configurar"));
const cmdBackup = __importStar(require("./commands/backup"));
const cmdPainel = __importStar(require("./commands/painel"));
exports.commandsList = [
    cmdAcoes,
    cmdPainelAdmin,
    cmdSolicitacoes,
    cmdAgendamentos,
    cmdAgendamento,
    cmdAcao,
    cmdConfigurar,
    cmdBackup,
    cmdPainel
];
async function deploySlashCommands(token = env_1.env.DISCORD_TOKEN, clientId = env_1.env.DISCORD_CLIENT_ID, guildId = env_1.env.DISCORD_GUILD_ID) {
    if (!token || !clientId) {
        logger_1.logger.warn('[DEPLOY_COMMANDS] DISCORD_TOKEN ou DISCORD_CLIENT_ID ausentes. Ignorando registro de comandos via REST.');
        return;
    }
    const rest = new discord_js_1.REST({ version: '10' }).setToken(token);
    const commandsJson = exports.commandsList.map(cmd => cmd.data.toJSON());
    try {
        logger_1.logger.info(`[DEPLOY_COMMANDS] Iniciando registro de ${commandsJson.length} comandos slash...`);
        if (guildId) {
            // Registro imediato para a Guild do servidor de FiveM
            await rest.put(discord_js_1.Routes.applicationGuildCommands(clientId, guildId), { body: commandsJson });
            logger_1.logger.info(`[DEPLOY_COMMANDS] Comandos registrados com sucesso na Guild ${guildId}!`);
        }
        else {
            // Registro global
            await rest.put(discord_js_1.Routes.applicationCommands(clientId), { body: commandsJson });
            logger_1.logger.info('[DEPLOY_COMMANDS] Comandos registrados globalmente com sucesso!');
        }
    }
    catch (error) {
        logger_1.logger.error('[DEPLOY_COMMANDS] Erro ao registrar comandos slash:', error);
        throw error;
    }
}
// Execução direta via CLI se chamado diretamente
if (require.main === module) {
    deploySlashCommands()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}
//# sourceMappingURL=deployCommands.js.map