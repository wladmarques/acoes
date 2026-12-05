"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const permissions_1 = require("../../utils/permissions");
const acoesRepository_1 = require("../../database/repositories/acoesRepository");
const solicitacoesRepository_1 = require("../../database/repositories/solicitacoesRepository");
const configRepository_1 = require("../../database/repositories/configRepository");
const constants_1 = require("../../config/constants");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('painel-admin')
    .setDescription('Abre o painel de controle administrativo do sistema de ações');
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
    if (!isAdmin) {
        await interaction.reply({
            content: `${constants_1.EMOJIS.ERRO} Você não possui permissão administrativa para acessar este painel.`,
            flags: discord_js_1.MessageFlags.Ephemeral
        });
        return;
    }
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    const acoes = await acoesRepository_1.AcoesRepository.listarTodas();
    const pendentes = await solicitacoesRepository_1.SolicitacoesRepository.listarPendentes();
    const agendadas = await solicitacoesRepository_1.SolicitacoesRepository.listarAgendadas();
    const config = await configRepository_1.ConfigRepository.obterConfig(guild.id);
    const embed = new discord_js_1.EmbedBuilder()
        .setColor(constants_1.CORES.ADMIN)
        .setTitle('⚙️ PAINEL ADMINISTRATIVO — GESTÃO DE AÇÕES VANTUS')
        .setDescription(`Central administrativa para gerenciamento de ações, regras, horários e integridade do bot.\n\n` +
        `**Status Geral:**\n` +
        `• Total de Ações Cadastradas: **${acoes.length}**\n` +
        `• Solicitações Pendentes (Polícia): **${pendentes.length}**\n` +
        `• Ações Agendadas e Aprovadas: **${agendadas.length}**\n` +
        `• Fuso Horário Configurado: \`${config.timezone}\`\n\n` +
        `**Comandos Administrativos Rápidos:**\n` +
        `• \`/acao criar\` — Cadastrar nova ação e regras\n` +
        `• \`/acao editar\` — Alterar detalhes e limites\n` +
        `• \`/acao suspender\` / \`/acao ativar\` — Alterar status da ação\n` +
        `• \`/agendamento cancelar\` — Cancelar agendamento aprovado com motivo\n` +
        `• \`/agendamento concluir\` — Marcar ação como concluída\n` +
        `• \`/agendamento liberar\` — Liberar horário manualmente\n` +
        `• \`/configurar\` — Alterar canais, cargos e limites\n` +
        `• \`/backup criar\` — Gerar cópia de segurança do SQLite\n` +
        `• \`/painel reconstruir\` — Recriar a mensagem do painel público`)
        .setFooter({ text: 'Sistema FiveM RP • Square Cloud' })
        .setTimestamp();
    await interaction.editReply({ embeds: [embed] });
}
//# sourceMappingURL=painelAdmin.js.map