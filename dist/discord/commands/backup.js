"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const backupService_1 = require("../../services/backupService");
const schema_1 = require("../../database/schema");
const connection_1 = require("../../database/connection");
const permissions_1 = require("../../utils/permissions");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
const fs_1 = __importDefault(require("fs"));
const env_1 = require("../../config/env");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('backup')
    .setDescription('Gerenciamento de cópias de segurança do SQLite (Admin)')
    .addSubcommand(sub => sub
    .setName('criar')
    .setDescription('Executa um backup atômico imediato do banco de dados SQLite'))
    .addSubcommand(sub => sub
    .setName('status')
    .setDescription('Consulta a saúde, integridade e os backups existentes'));
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
    if (!isAdmin) {
        await interaction.reply({
            content: `${constants_1.EMOJIS.ERRO} Apenas administradores autorizados podem gerenciar backups.`,
            flags: discord_js_1.MessageFlags.Ephemeral
        });
        return;
    }
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    if (sub === 'criar') {
        const res = await backupService_1.BackupService.criarBackup(`MANUAL_${interaction.user.username}`);
        if (!res.sucesso) {
            await interaction.editReply({
                content: `${constants_1.EMOJIS.ERRO} Falha ao gerar backup: ${res.erro}`
            });
            return;
        }
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.DISPONIVEL)
            .setTitle(`💾 Backup SQLite Realizado com Sucesso`)
            .setDescription(`Uma cópia atômica e consistente do banco foi criada no disco persistente da Square Cloud.`)
            .addFields({ name: '📁 Arquivo', value: `\`${res.arquivo}\``, inline: false }, { name: '📦 Tamanho', value: `${(res.tamanhoBytes / 1024).toFixed(2)} KB`, inline: true }, { name: '🕒 Horário', value: timeUtils_1.TimeUtils.formatDateTimePtBr(new Date()), inline: true }, { name: '🛡️ Integridade', value: '✅ Verificada com sucesso (`PRAGMA integrity_check`)', inline: false })
            .setFooter({ text: 'Armazenado no diretório /backups' });
        await interaction.editReply({ embeds: [embed] });
        return;
    }
    if (sub === 'status') {
        const db = await (0, connection_1.getDatabase)();
        const integridade = await (0, schema_1.checkDatabaseIntegrity)(db);
        const backups = await backupService_1.BackupService.listarBackups();
        let tamanhoDbFormatado = 'Desconhecido';
        if (fs_1.default.existsSync(env_1.env.DB_PATH)) {
            const stats = fs_1.default.statSync(env_1.env.DB_PATH);
            tamanhoDbFormatado = `${(stats.size / 1024).toFixed(2)} KB`;
        }
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.ADMIN)
            .setTitle(`💾 STATUS DO BANCO DE DADOS & BACKUPS`)
            .setDescription(`Relatório de saúde e integridade do armazenamento SQLite local na Square Cloud.`)
            .addFields({ name: '📍 Arquivo do Banco', value: `\`${env_1.env.DB_PATH}\``, inline: false }, { name: '📦 Tamanho do Banco', value: tamanhoDbFormatado, inline: true }, {
            name: '🛡️ Integridade SQLite',
            value: integridade.ok ? '🟢 **Banco Saudável (OK)**' : `🔴 **Erro:** ${integridade.message}`,
            inline: true
        }, {
            name: '⏰ Intervalo Automático',
            value: `A cada **${env_1.env.BACKUP_INTERVAL_HOURS} horas** (Retenção: últimos ${env_1.env.MAX_BACKUPS_RETAINED} backups)`,
            inline: false
        });
        if (backups.length > 0) {
            const lista = backups.slice(0, 5).map(b => `• \`${b.nome}\` (${b.tamanhoFormatado}) — 📅 ${timeUtils_1.TimeUtils.formatDateTimePtBr(b.criadoEm)}`).join('\n');
            embed.addFields({
                name: `📂 Últimos Backups Disponíveis (${backups.length})`,
                value: lista,
                inline: false
            });
        }
        else {
            embed.addFields({
                name: '📂 Backups Disponíveis',
                value: '*Nenhum backup gerado até o momento. Use /backup criar.*',
                inline: false
            });
        }
        await interaction.editReply({ embeds: [embed] });
        return;
    }
}
//# sourceMappingURL=backup.js.map