"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const solicitacoesRepository_1 = require("../../database/repositories/solicitacoesRepository");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('agendamentos')
    .setDescription('Visualiza todas as ações atualmente agendadas e aprovadas pela Polícia');
async function execute(interaction) {
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    const agendadas = await solicitacoesRepository_1.SolicitacoesRepository.listarAgendadas();
    if (agendadas.length === 0) {
        await interaction.editReply({
            content: 'ℹ️ No momento não há ações com agendamento aprovado no calendário.'
        });
        return;
    }
    const embed = new discord_js_1.EmbedBuilder()
        .setColor(constants_1.CORES.APROVADO)
        .setTitle(`📅 Calendário de Ações Aprovadas (${agendadas.length})`)
        .setDescription(agendadas.slice(0, 15).map(s => `• **${s.acao_nome}** (#${s.id})\n` +
        `  📅 Data: **${timeUtils_1.TimeUtils.formatDatePtBr(s.horario_data)}** às **${s.horario_hora_inicio}** (${s.horario_duracao} min)\n` +
        `  👤 Solicitante: <@${s.jogador_id}>\n` +
        `  👮 Aprovado por: <@${s.policial_id || 'Polícia'}>\n` +
        `  📊 Status: ${constants_1.STATUS_TEXTO[s.status] || s.status}`).join('\n\n'))
        .setFooter({ text: 'Use /agendamento detalhes para ver regras completas' })
        .setTimestamp();
    await interaction.editReply({ embeds: [embed] });
}
//# sourceMappingURL=agendamentos.js.map