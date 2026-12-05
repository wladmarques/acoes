"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const solicitacoesRepository_1 = require("../../database/repositories/solicitacoesRepository");
const permissions_1 = require("../../utils/permissions");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('solicitacoes')
    .setDescription('Consulta as solicitações de ações')
    .addStringOption(option => option
    .setName('tipo')
    .setDescription('Filtrar solicitações')
    .setRequired(false)
    .addChoices({ name: 'Minhas Solicitações', value: 'minhas' }, { name: 'Todas as Pendentes (Polícia / Staff)', value: 'pendentes' }));
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const tipo = interaction.options.getString('tipo') || 'minhas';
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    if (tipo === 'pendentes') {
        const isPol = await permissions_1.PermissionUtils.isPolicia(interaction.member, guild.id);
        if (!isPol) {
            await interaction.editReply({
                content: `${constants_1.EMOJIS.ERRO} Apenas membros da Polícia ou Administradores podem visualizar a lista geral de solicitações pendentes.`
            });
            return;
        }
        const pendentes = await solicitacoesRepository_1.SolicitacoesRepository.listarPendentes();
        if (pendentes.length === 0) {
            await interaction.editReply({
                content: '✅ Nenhuma solicitação pendente no momento! Todas foram analisadas.'
            });
            return;
        }
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PENDENTE)
            .setTitle(`📋 Solicitações Pendentes de Análise Policial (${pendentes.length})`)
            .setDescription(pendentes.slice(0, 15).map(s => `• **#${s.id} — ${s.acao_nome}**\n  Solicitante: <@${s.jogador_id}> (\`${s.jogador_tag}\`)\n  📅 ${timeUtils_1.TimeUtils.formatDatePtBr(s.horario_data)} às ${s.horario_hora_inicio}\n  *Use o botão no canal da polícia ou /agendamento detalhes id:${s.id}*`).join('\n\n'))
            .setTimestamp();
        await interaction.editReply({ embeds: [embed] });
    }
    else {
        // Minhas solicitações
        const minhas = await solicitacoesRepository_1.SolicitacoesRepository.listarPorJogador(interaction.user.id);
        if (minhas.length === 0) {
            await interaction.editReply({
                content: 'ℹ️ Você não possui solicitações de agendamento registradas.'
            });
            return;
        }
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PADRAO)
            .setTitle(`📋 Suas Solicitações (${minhas.length})`)
            .setDescription(minhas.slice(0, 15).map(s => `• **#${s.id} — ${s.acao_nome}**\n  📅 ${timeUtils_1.TimeUtils.formatDatePtBr(s.horario_data)} às ${s.horario_hora_inicio}\n  Status: ${constants_1.STATUS_TEXTO[s.status] || s.status}${s.motivo_rejeicao ? `\n  Motivo Rejeição: *${s.motivo_rejeicao}*` : ''}`).join('\n\n'))
            .setFooter({ text: 'Para cancelar uma pendente, use /agendamento cancelar' })
            .setTimestamp();
        await interaction.editReply({ embeds: [embed] });
    }
}
//# sourceMappingURL=solicitacoes.js.map