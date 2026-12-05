"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const painelService_1 = require("../../services/painelService");
const avisosService_1 = require("../../services/avisosService");
const permissions_1 = require("../../utils/permissions");
const constants_1 = require("../../config/constants");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('painel')
    .setDescription('Gerenciamento e reconstrução dos painéis de mensagens')
    .addSubcommand(sub => sub
    .setName('reconstruir')
    .setDescription('Recria ou atualiza a mensagem oficial do painel público de ações'))
    .addSubcommand(sub => sub
    .setName('avisos')
    .setDescription('Publica ou atualiza o embed com o botão "Enviar Aviso" da Polícia'));
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
    if (!isAdmin) {
        await interaction.reply({
            content: `${constants_1.EMOJIS.ERRO} Apenas administradores autorizados podem reconstruir os painéis.`,
            flags: discord_js_1.MessageFlags.Ephemeral
        });
        return;
    }
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    if (interaction.options.getSubcommand() === 'avisos') {
        const ok = await avisosService_1.AvisosService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({
            content: ok
                ? `${constants_1.EMOJIS.SUCESSO} O painel de avisos da Polícia foi publicado/atualizado com sucesso!`
                : `${constants_1.EMOJIS.ERRO} Não foi possível publicar o painel de avisos. Verifique o canal em \`/configurar canais\` e as permissões do bot.`
        });
        return;
    }
    const sucesso = await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
    if (sucesso) {
        await interaction.editReply({
            content: `${constants_1.EMOJIS.SUCESSO} O painel público de ações foi reconstruído e atualizado com sucesso no canal configurado!`
        });
    }
    else {
        await interaction.editReply({
            content: `${constants_1.EMOJIS.ERRO} Não foi possível reconstruir o painel. Verifique se o canal do painel público foi configurado em \`/configurar canais\` e se o bot possui permissão para enviar mensagens nele.`
        });
    }
}
//# sourceMappingURL=painel.js.map