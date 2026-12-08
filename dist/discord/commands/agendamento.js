"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const solicitacoesRepository_1 = require("../../database/repositories/solicitacoesRepository");
const horariosRepository_1 = require("../../database/repositories/horariosRepository");
const auditoriaRepository_1 = require("../../database/repositories/auditoriaRepository");
const solicitacaoEmbed_1 = require("../embeds/solicitacaoEmbed");
const agendamentoService_1 = require("../../services/agendamentoService");
const painelService_1 = require("../../services/painelService");
const permissions_1 = require("../../utils/permissions");
const constants_1 = require("../../config/constants");
const nomesService_1 = require("../../services/nomesService");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('agendamento')
    .setDescription('Gerenciamento de solicitações e agendamentos')
    .addSubcommand(sub => sub
    .setName('detalhes')
    .setDescription('Consulta os detalhes completos de uma solicitação')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da solicitação').setRequired(true)))
    .addSubcommand(sub => sub
    .setName('cancelar')
    .setDescription('Cancela uma solicitação ou agendamento de ação')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da solicitação').setRequired(true))
    .addStringOption(opt => opt.setName('motivo').setDescription('Motivo do cancelamento').setRequired(true)))
    .addSubcommand(sub => sub
    .setName('concluir')
    .setDescription('Marca uma ação como realizada/concluída')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da solicitação').setRequired(true)))
    .addSubcommand(sub => sub
    .setName('liberar')
    .setDescription('Libera manualmente um horário reservado ou suspenso (Apenas Admin)')
    .addIntegerOption(opt => opt.setName('horario_id').setDescription('ID do horário').setRequired(true))
    .addStringOption(opt => opt.setName('motivo').setDescription('Justificativa para a liberação').setRequired(true)));
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    // 1. DETALHES
    if (sub === 'detalhes') {
        const id = interaction.options.getInteger('id', true);
        const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(id);
        if (!sol) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Solicitação #${id} não foi encontrada.` });
            return;
        }
        const embed = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildDetalhes(sol);
        await interaction.editReply({ embeds: [embed] });
        return;
    }
    // 2. CANCELAR
    if (sub === 'cancelar') {
        const id = interaction.options.getInteger('id', true);
        const motivo = interaction.options.getString('motivo', true).trim();
        const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
        const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(id);
        if (!sol) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Solicitação #${id} não encontrada.` });
            return;
        }
        if (isAdmin) {
            // Cancelamento administrativo
            const resultado = await agendamentoService_1.AgendamentoService.cancelarPeloAdmin(id, interaction.user.id, nomesService_1.NomesService.nomeDaInteracao(interaction), guild.id, motivo, true);
            if (!resultado.sucesso) {
                await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
                return;
            }
            await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
            await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Agendamento #${id} cancelado administrativamente com sucesso.` });
            return;
        }
        else {
            // Cancelamento pelo jogador
            if (sol.status === 'APROVADA') {
                // Ação já aprovada: mesma regra do cartão de aprovação (15 min de antecedência,
                // liberação do horário e aviso à Polícia)
                const resultadoAprovada = await agendamentoService_1.AgendamentoService.cancelarAprovadaPeloJogador(id, interaction.user.id, nomesService_1.NomesService.nomeDaInteracao(interaction), guild.id);
                if (!resultadoAprovada.sucesso) {
                    await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultadoAprovada.motivo}` });
                    return;
                }
                await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
                await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Ação #${id} (aprovada) cancelada com sucesso. O horário foi liberado e a Polícia foi notificada.` });
                return;
            }
            const resultado = await agendamentoService_1.AgendamentoService.cancelarPeloJogador(id, interaction.user.id, nomesService_1.NomesService.nomeDaInteracao(interaction), guild.id, motivo);
            if (!resultado.sucesso) {
                await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
                return;
            }
            await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
            await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Sua solicitação #${id} foi cancelada com sucesso.` });
            return;
        }
    }
    // 3. CONCLUIR
    if (sub === 'concluir') {
        const isPol = await permissions_1.PermissionUtils.isPolicia(interaction.member, guild.id);
        if (!isPol) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Apenas a Polícia ou Administradores podem marcar uma ação como concluída.` });
            return;
        }
        const id = interaction.options.getInteger('id', true);
        const resultado = await agendamentoService_1.AgendamentoService.concluirAgendamento(id, interaction.user.id, nomesService_1.NomesService.nomeDaInteracao(interaction));
        if (!resultado.sucesso) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
            return;
        }
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Ação #${id} marcada como CONCLUÍDA com sucesso.` });
        return;
    }
    // 4. LIBERAR HORÁRIO
    if (sub === 'liberar') {
        const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
        if (!isAdmin) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Apenas administradores podem liberar horários manualmente.` });
            return;
        }
        const horarioId = interaction.options.getInteger('horario_id', true);
        const motivo = interaction.options.getString('motivo', true).trim();
        const horario = await horariosRepository_1.HorariosRepository.buscarPorId(horarioId);
        if (!horario) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Horário #${horarioId} não encontrado.` });
            return;
        }
        await horariosRepository_1.HorariosRepository.atualizarStatus(horarioId, 'DISPONIVEL', null);
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'LIBERAR_HORARIO_MANUAL',
            entidade: 'horarios',
            entidade_id: String(horarioId),
            estado_anterior: horario.status,
            estado_posterior: 'DISPONIVEL',
            justificativa: motivo
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Horário #${horarioId} liberado com sucesso para 'DISPONÍVEL'.` });
        return;
    }
}
//# sourceMappingURL=agendamento.js.map