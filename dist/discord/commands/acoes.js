"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const acoesRepository_1 = require("../../database/repositories/acoesRepository");
const horariosRepository_1 = require("../../database/repositories/horariosRepository");
const painelEmbed_1 = require("../embeds/painelEmbed");
const configRepository_1 = require("../../database/repositories/configRepository");
const gradeRepository_1 = require("../../database/repositories/gradeRepository");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('acoes')
    .setDescription('Abre o painel oficial para consulta e agendamento de ações.');
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild) {
        await interaction.reply({ content: 'Este comando só pode ser utilizado em um servidor.', flags: discord_js_1.MessageFlags.Ephemeral });
        return;
    }
    // Card V2 em Components v2: o flag IsComponentsV2 é obrigatório no payload
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral | discord_js_1.MessageFlags.IsComponentsV2 });
    const acoes = await acoesRepository_1.AcoesRepository.listarAtivas();
    const config = await configRepository_1.ConfigRepository.obterConfig(interaction.guildId);
    const horarios = await horariosRepository_1.HorariosRepository.listarParaJogadores(config);
    // Logo da cidade no card V2 = avatar do bot (mesma identidade do painel público)
    const avatarUrl = (interaction.client?.user && typeof interaction.client.user.displayAvatarURL === 'function')
        ? interaction.client.user.displayAvatarURL()
        : undefined;
    const { container } = painelEmbed_1.PainelEmbedBuilder.buildPainelPrincipal(acoes, horarios, config, await gradeRepository_1.GradeRepository.listar(), { avatarUrl });
    await interaction.editReply({
        components: [container],
        flags: discord_js_1.MessageFlags.Ephemeral | discord_js_1.MessageFlags.IsComponentsV2
    });
}
//# sourceMappingURL=acoes.js.map