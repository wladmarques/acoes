"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionUtils = void 0;
const discord_js_1 = require("discord.js");
const configRepository_1 = require("../database/repositories/configRepository");
const env_1 = require("../config/env");
class PermissionUtils {
    static async isAdmin(member, guildId) {
        if (!member)
            return false;
        // Dono do servidor ou permissão de Administrador nativa
        if (member.permissions.has(discord_js_1.PermissionsBitField.Flags.Administrator)) {
            return true;
        }
        // Cargo configurado no banco de dados
        const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
        if (config.cargo_admin_id && member.roles.cache.has(config.cargo_admin_id)) {
            return true;
        }
        return false;
    }
    static async isPolicia(member, guildId) {
        if (!member)
            return false;
        // Administrador tem permissão superior
        if (member.permissions.has(discord_js_1.PermissionsBitField.Flags.Administrator)) {
            return true;
        }
        const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
        if (config.cargo_admin_id && member.roles.cache.has(config.cargo_admin_id)) {
            return true;
        }
        if (config.cargo_policia_id && member.roles.cache.has(config.cargo_policia_id)) {
            return true;
        }
        // Interação vinda do Discord da Polícia: aceita o cargo específico daquele servidor
        if (guildId === env_1.env.DISCORD_GUILD_POLICIA_ID
            && config.cargo_policia_guild_policia_id
            && member.roles.cache.has(config.cargo_policia_guild_policia_id)) {
            return true;
        }
        return false;
    }
}
exports.PermissionUtils = PermissionUtils;
//# sourceMappingURL=permissions.js.map