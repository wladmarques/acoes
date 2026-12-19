"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ButtonHandler = void 0;
const discord_js_1 = require("discord.js");
const env_1 = require("../../config/env");
const { sincronizarAprovacoesCanceladas } = require("../../services/sincronizarAprovacoes");
const permissions_1 = require("../../utils/permissions");
const policiaService_1 = require("../../services/policiaService");
const agendamentoService_1 = require("../../services/agendamentoService");
const solicitacoesRepository_1 = require("../../database/repositories/solicitacoesRepository");
const organizacoesRepository_1 = require("../../database/repositories/organizacoesRepository");
const horariosRepository_1 = require("../../database/repositories/horariosRepository");
const acoesRepository_1 = require("../../database/repositories/acoesRepository");
const configRepository_1 = require("../../database/repositories/configRepository");
const solicitacaoEmbed_1 = require("../embeds/solicitacaoEmbed");
const painelEmbed_1 = require("../embeds/painelEmbed");
const agendamentoEmbed_1 = require("../embeds/agendamentoEmbed");
const painelService_1 = require("../../services/painelService");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
const logger_1 = require("../../utils/logger");
const ephemeralCleaner_1 = require("../ephemeralCleaner");
const ocorrenciaDiscord_1 = require("../ocorrenciaDiscord");
const avisosService_1 = require("../../services/avisosService");
const nomesService_1 = require("../../services/nomesService");
class ButtonHandler {
    static async handle(interaction) {
        const { customId, guild, member, user } = interaction;
        if (!guild)
            return;
        try {
            // 1. POLÍCIA: Aceitar Solicitação
            if (customId.startsWith('policia_aceitar_')) {
                const solId = parseInt(customId.replace('policia_aceitar_', ''), 10);
                const isPol = await permissions_1.PermissionUtils.isPolicia(member, guild.id);
                if (!isPol) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.ERRO} Você não possui permissão de Policial para analisar esta solicitação.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                    return;
                }
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const nomePolicial = await nomesService_1.NomesService.nomeDe(interaction);
                const resultado = await policiaService_1.PoliciaService.processarDecisao({
                    solicitacao_id: solId,
                    policial_id: user.id,
                    policial_tag: nomePolicial,
                    aprovada: true
                }, guild.id);
                if (!resultado.sucesso) {
                    await interaction.editReply({
                        content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}`
                    });
                    return;
                }
                // Atualiza o cartão da polícia (V2) marcando APROVADA e desativando os botões
                try {
                    const solAtual = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                    const { container } = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildSolicitacaoDecididaV2(solAtual || {}, {
                        aprovado: true,
                        decisorTag: nomePolicial,
                        avatarUrl: interaction.client.user?.displayAvatarURL?.()
                    });
                    await interaction.message.edit({
                        content: null,
                        embeds: [],
                        components: [container],
                        flags: discord_js_1.MessageFlags.IsComponentsV2
                    });
                }
                catch (e) {
                    logger_1.logger.warn('[BUTTON_HANDLER] Não foi possível atualizar o cartão da polícia (aprovação):', e);
                }
                // Atualiza o painel público em tempo real
                await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
                await interaction.editReply({
                    content: `${constants_1.EMOJIS.SUCESSO} Você aprovou a solicitação #${solId} com sucesso! O jogador e os canais de notificação foram atualizados.`
                });
                return;
            }
            // 2. POLÍCIA: Rejeitar Solicitação (Abre Modal com motivo obrigatório)
            if (customId.startsWith('policia_rejeitar_')) {
                const solId = parseInt(customId.replace('policia_rejeitar_', ''), 10);
                const isPol = await permissions_1.PermissionUtils.isPolicia(member, guild.id);
                if (!isPol) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.ERRO} Você não possui permissão de Policial para analisar esta solicitação.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                    return;
                }
                const modal = new discord_js_1.ModalBuilder()
                    .setCustomId(`modal_rejeitar_${solId}`)
                    .setTitle(`Rejeitar Solicitação #${solId}`);
                const inputMotivo = new discord_js_1.TextInputBuilder()
                    .setCustomId('motivo_rejeicao')
                    .setLabel('Motivo da Rejeição (Obrigatório)')
                    .setStyle(discord_js_1.TextInputStyle.Paragraph)
                    .setPlaceholder('Informe com clareza o motivo pelo qual a polícia rejeitou esta solicitação...')
                    .setMinLength(5)
                    .setMaxLength(500)
                    .setRequired(true);
                const row = new discord_js_1.ActionRowBuilder().addComponents(inputMotivo);
                modal.addComponents(row);
                await interaction.showModal(modal);
                return;
            }
            // 2.1. POLÍCIA: Registrar Ocorrência em ação aprovada (abre formulário)
            if (customId.startsWith(ocorrenciaDiscord_1.PREFIXO_BOTAO_OCORRENCIA)) {
                const solId = parseInt(customId.replace(ocorrenciaDiscord_1.PREFIXO_BOTAO_OCORRENCIA, ''), 10);
                if (!(await permissions_1.PermissionUtils.isPolicia(member, guild.id))) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Apenas a Polícia pode registrar ocorrências.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (!sol) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Solicitação #${solId} não encontrada.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                if (!['APROVADA', 'CONCLUIDA', 'CANCELADA'].includes(sol.status)) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.AVISO} Só é possível registrar ocorrência em ações aprovadas. Status atual: **${sol.status}**.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                    return;
                }
                await interaction.showModal((0, ocorrenciaDiscord_1.modalOcorrencia)(solId, sol.acao_nome));
                return;
            }
            // 2.1b. POLÍCIA: Cancelar Ação APROVADA (botão ao lado de "Registrar Ocorrência").
            // Fluxo em 2 passos: cartão vira confirmação → "Confirmar cancelamento" efetiva.
            if (customId.startsWith(ocorrenciaDiscord_1.PREFIXO_BOTAO_CANCELAR_POLICIA)) {
                const solId = parseInt(customId.replace(ocorrenciaDiscord_1.PREFIXO_BOTAO_CANCELAR_POLICIA, ''), 10);
                if (!(await permissions_1.PermissionUtils.isPolicia(member, guild.id))) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Apenas a Polícia pode cancelar a ação.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (!sol) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Solicitação #${solId} não encontrada.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                if (sol.status !== 'APROVADA') {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.AVISO} Só é possível cancelar ações aprovadas. Status atual: **${sol.status}**.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                    return;
                }
                const embedConfirm = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildAprovacaoConfirmarCancelamentoPelaPolicial(sol);
                await interaction.update({ embeds: [embedConfirm], components: [(0, ocorrenciaDiscord_1.linhaConfirmarCancelamentoPolicia)(solId)] });
                return;
            }
            if (customId.startsWith(ocorrenciaDiscord_1.PREFIXO_BOTAO_VOLTAR_POLICIA)) {
                const solId = parseInt(customId.replace(ocorrenciaDiscord_1.PREFIXO_BOTAO_VOLTAR_POLICIA, ''), 10);
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (!sol || sol.status !== 'APROVADA') {
                    await interaction.update({ content: `ℹ️ Cartão desatualizado: a ação está com status ${sol ? sol.status : 'inexistente'}.`, embeds: [], components: [] });
                    return;
                }
                const embedAprov = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildAprovacao(sol);
                await interaction.update({ embeds: [embedAprov], components: [(0, ocorrenciaDiscord_1.linhaAprovacaoPolicia)(solId)] });
                return;
            }
            if (customId.startsWith(ocorrenciaDiscord_1.PREFIXO_BOTAO_CONFIRMAR_POLICIA)) {
                const solId = parseInt(customId.replace(ocorrenciaDiscord_1.PREFIXO_BOTAO_CONFIRMAR_POLICIA, ''), 10);
                if (!(await permissions_1.PermissionUtils.isPolicia(member, guild.id))) {
                    await interaction.update({ content: `${constants_1.EMOJIS.ERRO} Cancelamento não permitido: apenas a Polícia pode usar este cartão.`, embeds: [], components: [] });
                    return;
                }
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const nomePolicial = await nomesService_1.NomesService.nomeDaInteracao(interaction);
                const resultado = await agendamentoService_1.AgendamentoService.cancelarAprovadaPelaPolicial(solId, user.id, nomePolicial, guild.id);
                if (!resultado.sucesso) {
                    await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
                    return;
                }
                await sincronizarAprovacoesCanceladas(interaction.client, guild.id, solId).catch(err => logger_1.logger.warn(`[APROVAÇÕES] ${err.message}`));
                const solFinal = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (solFinal) {
                    const embedFinal = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildAprovacaoCanceladaPelaPolicial(solFinal, nomePolicial);
                    // Cartão da Polícia (o clicado): vira "CANCELADA" e perde os botões
                    try {
                        await interaction.message.edit({ embeds: [embedFinal], components: [] });
                    }
                    catch (e) {
                        logger_1.logger.warn('[BUTTON_HANDLER] Não foi possível atualizar o cartão da polícia (cancelamento):', e);
                    }
                    // Cartão do jogador (servidor principal): mesmo estado final
                    const cfg = await configRepository_1.ConfigRepository.obterConfig(guild.id);
                    const canalMainId = String(cfg.canal_notificacoes_decisoes_id || '').trim();
                    if (solFinal.mensagem_aprovacao_id && canalMainId) {
                        try {
                            const canalMain = await interaction.client.channels.fetch(canalMainId);
                            const msgMain = canalMain ? await canalMain.messages.fetch(solFinal.mensagem_aprovacao_id) : null;
                            if (msgMain) {
                                await msgMain.edit({ embeds: [embedFinal], components: [] });
                            }
                        }
                        catch (e) {
                            logger_1.logger.warn('[BUTTON_HANDLER] Não foi possível atualizar o cartão do jogador (cancelamento pela polícia):', e);
                        }
                    }
                    // Painel público: o horário voltou a ficar disponível
                    await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id).catch(() => null);
                }
                await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Ação **${solFinal?.acao_nome || '#' + solId}** cancelada pela Polícia. O horário foi liberado e o **jogador foi notificado por DM**.` });
                return;
            }
            // 2.2. POLÍCIA: Enviar aviso (abre formulário com imagem opcional)
            if (customId === avisosService_1.BOTAO_NOVO_AVISO) {
                if (!(await permissions_1.PermissionUtils.isPolicia(member, guild.id))) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Apenas a Polícia pode enviar avisos.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                await interaction.showModal(avisosService_1.AvisosService.montarModal());
                return;
            }
            // 3. POLÍCIA: Ver Detalhes
            if (customId.startsWith('policia_detalhes_')) {
                const solId = parseInt(customId.replace('policia_detalhes_', ''), 10);
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (!sol) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.ERRO} Solicitação não encontrada.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                    return;
                }
                const embed = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildDetalhes(sol);
                await interaction.reply({
                    embeds: [embed],
                    flags: discord_js_1.MessageFlags.Ephemeral
                });
                return;
            }
            // 4. JOGADOR: Confirmar Solicitação de Horário
            // O botão ABRE O MODAL de quantidade de pessoas (o envio da solicitação
            // acontece no modal — handler modal_quantidade_ no modalHandler).
            if (customId.startsWith('confirmar_agendamento_')) {
                const horarioId = parseInt(customId.replace('confirmar_agendamento_', ''), 10);
                await this.abrirModalQuantidade(interaction, horarioId, guild.id);
                return;
            }
            // 4.1. JOGADOR: FLUXO V2 — AGENDAMENTO PASSO A PASSO (botões agendar_*)
            // Wizard: tipo de ação (porte) → ação do porte → horários → modal de
            // quantidade (fluxo existente). Cada passo tem validade REAL de 5 min:
            // o timestamp de criação do passo vai embutido no custom_id (stateless).
            if (customId.startsWith('agendar_')) {
                await this.tratarFluxoAgendamento(interaction, customId);
                return;
            }
            // 5. JOGADOR: Cancelar Diálogo de Seleção
            if (customId.startsWith('cancelar_agendamento_')) {
                await interaction.update({
                    content: '❌ Solicitação cancelada por você. O horário não foi reservado.',
                    embeds: [],
                    components: []
                });
                return;
            }
            // 5.5. JOGADOR: Cancelar Ação APROVADA — botão no cartão de aprovação.
            // Somente quem agendou a ação pode usar. Fluxo em 2 passos:
            //   cancelar_acao_aprovada → confirmação (o card vira um aviso) → confirmar_cancelar_acao
            if (customId.startsWith('cancelar_acao_aprovada_')) {
                const solId = parseInt(customId.replace('cancelar_acao_aprovada_', ''), 10);
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (!sol) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Solicitação #${solId} não encontrada.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                if (sol.status !== 'APROVADA') {
                    await interaction.reply({ content: `${constants_1.EMOJIS.AVISO} Esta ação não está mais com status APROVADO (status atual: ${sol.status}).`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                if (String(sol.jogador_id) !== String(user.id)) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Apenas quem agendou a ação pode cancelá-la.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                // Passo 1: o cartão vira um aviso de confirmação
                const embedConfirm = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildAprovacaoConfirmarCancelamento(sol);
                const rowConfirm = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                    .setCustomId(`confirmar_cancelar_acao_${solId}`)
                    .setLabel('Confirmar cancelamento')
                    .setEmoji('❌')
                    .setStyle(discord_js_1.ButtonStyle.Danger), new discord_js_1.ButtonBuilder()
                    .setCustomId(`voltar_acao_aprovada_${solId}`)
                    .setLabel('Voltar')
                    .setEmoji('↩️')
                    .setStyle(discord_js_1.ButtonStyle.Secondary));
                await interaction.update({ embeds: [embedConfirm], components: [rowConfirm] });
                return;
            }
            // 5.6. JOGADOR: Voltar do fluxo de cancelamento (restaura o cartão aprovado + botão)
            if (customId.startsWith('voltar_acao_aprovada_')) {
                const solId = parseInt(customId.replace('voltar_acao_aprovada_', ''), 10);
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (!sol || sol.status !== 'APROVADA') {
                    await interaction.update({ content: `ℹ️ Cartão desatualizado: a ação está com status ${sol ? sol.status : 'inexistente'}.`, embeds: [], components: [] });
                    return;
                }
                const embedAprov = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildAprovacao(sol);
                const rowVoltar = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                    .setCustomId(`cancelar_acao_aprovada_${solId}`)
                    .setLabel('Cancelar Ação')
                    .setEmoji('❌')
                    .setStyle(discord_js_1.ButtonStyle.Secondary));
                await interaction.update({ embeds: [embedAprov], components: [rowVoltar] });
                return;
            }
            // 5.7. JOGADOR: Confirmar o cancelamento da ação aprovada (passo final)
            if (customId.startsWith('confirmar_cancelar_acao_')) {
                const solId = parseInt(customId.replace('confirmar_cancelar_acao_', ''), 10);
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solId);
                if (!sol || String(sol.jogador_id) !== String(user.id)) {
                    await interaction.update({ content: `${constants_1.EMOJIS.ERRO} Cancelamento não permitido: apenas quem agendou a ação pode cancelá-la.`, embeds: [], components: [] });
                    return;
                }
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const nomeJogador = await nomesService_1.NomesService.nomeDaInteracao(interaction);
                const resultado = await agendamentoService_1.AgendamentoService.cancelarAprovadaPeloJogador(solId, user.id, nomeJogador, guild.id);
                if (!resultado.sucesso) {
                    await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
                    return;
                }
                await sincronizarAprovacoesCanceladas(interaction.client, guild.id, solId).catch(err => logger_1.logger.warn(`[APROVAÇÕES] ${err.message}`));
                const solFinal = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                if (solFinal) {
                    const embedFinal = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildAprovacaoCancelada(solFinal, nomeJogador);
                    // Cartão principal: vira "❌ CANCELADA" e perde os botões
                    try {
                        await interaction.message.edit({ embeds: [embedFinal], components: [] });
                    }
                    catch (e) {
                        logger_1.logger.warn('[BUTTON_HANDLER] Não foi possível atualizar o cartão principal de cancelamento:', e);
                    }
                    // Cartão da Polícia: marca como CANCELADA e remove o botão "Registrar Ocorrência"
                    const cfg = await configRepository_1.ConfigRepository.obterConfig(guild.id);
                    const canalPolId = String(cfg.canal_notificacoes_decisoes_guild_policia_id || cfg.canal_solicitacoes_policia_id || '').trim();
                    if (solFinal.mensagem_aprovacao_policia_id && canalPolId) {
                        try {
                            const canalPol = await interaction.client.channels.fetch(canalPolId);
                            const msgPol = canalPol ? await canalPol.messages.fetch(solFinal.mensagem_aprovacao_policia_id) : null;
                            if (msgPol) {
                                await msgPol.edit({ embeds: [embedFinal], components: [] });
                            }
                        }
                        catch (e) {
                            logger_1.logger.warn('[BUTTON_HANDLER] Não foi possível atualizar o cartão da polícia de cancelamento:', e);
                        }
                    }
                    // Painel público: o horário voltou a ficar disponível
                    await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id).catch(() => null);
                }
                await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Ação **${solFinal?.acao_nome || '#' + solId}** cancelada com sucesso. O horário foi liberado e a **Polícia foi notificada**.` });
                return;
            }
            // 6. PAINEL PÚBLICO: Minhas Solicitações
            if (customId === 'painel_meus_pedidos') {
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const minhas = await solicitacoesRepository_1.SolicitacoesRepository.listarPorJogador(user.id);
                if (minhas.length === 0) {
                    await interaction.editReply({
                        content: 'ℹ️ Você não possui nenhuma solicitação de ação registrada no momento.'
                    });
                    return;
                }
                const embed = new discord_js_1.EmbedBuilder()
                    .setColor(constants_1.CORES.PADRAO)
                    .setTitle(`📋 Suas Solicitações de Ação (${minhas.length})`)
                    .setDescription(minhas.slice(0, 10).map(s => {
                    return `• **#${s.id} — ${s.acao_nome}** | 👥 ${s.quantidade ?? '—'} | 📅 ${timeUtils_1.TimeUtils.formatDatePtBr(s.horario_data)} às ${s.horario_hora_inicio}\n  Status: \`${s.status}\`${s.motivo_rejeicao ? ` (Rejeição: ${s.motivo_rejeicao})` : ''}`;
                }).join('\n\n'))
                    .setFooter({ text: 'Pendentes: /agendamento cancelar [id]. Ações aprovadas: botão "Cancelar Ação" no cartão da ação (até 15 min antes do início).' });
                await interaction.editReply({ embeds: [embed] });
                return;
            }
            // 7. PAINEL PÚBLICO: Atualizar Painel
            if (customId === 'painel_atualizar') {
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
                await interaction.editReply({
                    content: '🔄 Painel público sincronizado e atualizado com sucesso!'
                });
                return;
            }
            // 8. FILTROS POR PORTE NO PAINEL PÚBLICO
            if (customId.startsWith('painel_filtro_')) {
                const porteFiltro = customId.replace('painel_filtro_', '');
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const todasAcoes = await acoesRepository_1.AcoesRepository.listarAtivas();
                const acoesFiltradas = todasAcoes.filter(a => {
                    if (porteFiltro === 'MEDIO')
                        return a.porte === 'MEDIO' || !a.porte;
                    return a.porte === porteFiltro;
                });
                const pEmoji = painelEmbed_1.PainelEmbedBuilder.getPorteEmoji(porteFiltro);
                const pLabel = painelEmbed_1.PainelEmbedBuilder.getPorteLabel(porteFiltro);
                if (acoesFiltradas.length === 0) {
                    await interaction.editReply({
                        content: `ℹ️ Nenhuma ação ativa de **${pLabel}** encontrada no momento.`
                    });
                    return;
                }
                const embedFiltro = new discord_js_1.EmbedBuilder()
                    .setColor(constants_1.CORES.PADRAO)
                    .setTitle(`${pEmoji} Ações de ${pLabel} (${acoesFiltradas.length})`)
                    .setDescription(`Abaixo estão as ações cadastradas classificadas como **${pLabel}**.\n` +
                    `Selecione uma no menu para visualizar as regras completas e horários disponíveis.`)
                    .addFields(acoesFiltradas.slice(0, 10).map(a => ({
                    name: `${pEmoji} ${a.nome} (${a.categoria})`,
                    value: a.descricao.length > 120 ? a.descricao.substring(0, 117) + '...' : a.descricao,
                    inline: false
                })));
                const menuAcoes = new discord_js_1.StringSelectMenuBuilder()
                    .setCustomId('painel_selecionar_acao')
                    .setPlaceholder(`👉 Selecione uma ação de ${pLabel}...`)
                    .addOptions(acoesFiltradas.slice(0, 25).map(a => new discord_js_1.StringSelectMenuOptionBuilder()
                    .setLabel(a.nome)
                    .setDescription(`${a.categoria} • Ver regras e horários`)
                    .setValue(String(a.id))
                    .setEmoji(pEmoji)));
                const row = new discord_js_1.ActionRowBuilder().addComponents(menuAcoes);
                await interaction.editReply({
                    embeds: [embedFiltro],
                    components: [row]
                });
                return;
            }
            // 9. VAGAS LIVRES (HORÁRIOS DISPONÍVEIS)
            if (customId === 'painel_horarios_livres') {
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const cfgVagas = await configRepository_1.ConfigRepository.obterConfig(interaction.guildId || '');
                const horariosDisponiveis = await horariosRepository_1.HorariosRepository.listarParaJogadores(cfgVagas, { apenasDisponiveis: true });
                if (horariosDisponiveis.length === 0) {
                    await interaction.editReply({
                        content: 'ℹ️ No momento não há nenhuma vaga de horário disponível para agendamento imediato.'
                    });
                    return;
                }
                const embedVagas = new discord_js_1.EmbedBuilder()
                    .setColor(constants_1.CORES.PADRAO)
                    .setTitle(`🕒 Vagas & Horários Disponíveis (${horariosDisponiveis.length})`)
                    .setDescription(`Estes são os horários atualmente livres para reserva.\n` +
                    `Selecione um horário no menu abaixo para iniciar a solicitação diretamente à Polícia Militar.`);
                const menuHorarios = new discord_js_1.StringSelectMenuBuilder()
                    .setCustomId('painel_selecionar_horario')
                    .setPlaceholder('👉 Selecione uma vaga livre para solicitar...')
                    .addOptions(horariosDisponiveis.slice(0, 25).map(h => {
                    const pEmoji = painelEmbed_1.PainelEmbedBuilder.getPorteEmoji(h.acao_porte);
                    return new discord_js_1.StringSelectMenuOptionBuilder()
                        .setLabel(`${h.acao_nome} — ${timeUtils_1.TimeUtils.formatDatePtBr(h.data)} às ${h.hora_inicio}`)
                        .setDescription(`Duração: ${h.duracao} min | Porte: ${h.acao_porte || 'MEDIO'}`)
                        .setValue(String(h.id))
                        .setEmoji(pEmoji);
                }));
                const row = new discord_js_1.ActionRowBuilder().addComponents(menuHorarios);
                await interaction.editReply({
                    embeds: [embedVagas],
                    components: [row]
                });
                return;
            }
        }
        catch (err) {
            if (err?.code === 10062 || /Unknown interaction/i.test(String(err?.message || ''))) {
                // A interação expirou (a janela de resposta do Discord é de 3s).
                // Muito comum em incidentes da API do Discord (HTTP 503): o clique
                // já não pode mais ser respondido — não há ação possível além de
                // registrar em log (sem escalonar para erro).
                logger_1.logger.warn('[BUTTON_HANDLER] Interação expirada (Unknown interaction): o clique não pôde ser respondido a tempo. Se ocorrer em sequência, verifique incidentes na API do Discord (status.discord.com).');
                return;
            }
            logger_1.logger.error('[BUTTON_HANDLER] Erro ao processar clique em botão:', err);
            try {
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.ERRO} Ocorreu um erro ao processar esta ação.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                }
                else {
                    await interaction.editReply({
                        content: `${constants_1.EMOJIS.ERRO} Ocorreu um erro ao processar esta ação.`
                    });
                }
            }
            catch (erroFallback) {
                logger_1.logger.warn('[BUTTON_HANDLER] Não foi possível notificar o jogador sobre o erro (a interação expirou ou a API do Discord está indisponível):', erroFallback?.message || erroFallback);
            }
        }
    }
    // =========================================================================
    // FLUXO V2 — AGENDAMENTO PASSO A PASSO (wizard: tipo → ação → horário)
    // =========================================================================
    /**
     * Abre o modal de quantidade de pessoas para o horário (compartilhado entre o
     * fluxo clássico — botão "Confirmar" — e o fluxo V2). O envio da solicitação
     * acontece no modal (handler modal_quantidade_ no modalHandler).
     */
    static async abrirModalQuantidade(interaction, horarioId, guildId) {
        // Chave mestra (Painel Web): agendamentos pausados não abrem nem o modal
        const cfgPausa = await configRepository_1.ConfigRepository.obterConfig(guildId);
        if (Number(cfgPausa.marcar_acoes_no_discord ?? 1) === 0) {
            await interaction.reply({
                content: `${constants_1.EMOJIS.AVISO} Agendamentos estão pausados no momento: não é possível marcar ações pelo painel. Tente novamente mais tarde.`,
                flags: discord_js_1.MessageFlags.Ephemeral
            });
            return;
        }
        const horarioComAcao = await horariosRepository_1.HorariosRepository.buscarComAcao(horarioId);
        if (!horarioComAcao) {
            await interaction.reply({
                content: `${constants_1.EMOJIS.ERRO} Horário não encontrado. Atualize o painel e tente novamente.`,
                flags: discord_js_1.MessageFlags.Ephemeral
            });
            return;
        }
        if (horarioComAcao.status !== 'DISPONIVEL') {
            await interaction.reply({
                content: `${constants_1.EMOJIS.AVISO} Este horário não está mais disponível. Status atual: ${constants_1.STATUS_TEXTO[horarioComAcao.status] || horarioComAcao.status}. Atualize o painel.`,
                flags: discord_js_1.MessageFlags.Ephemeral
            });
            return;
        }
        const acaoConfirm = await acoesRepository_1.AcoesRepository.buscarPorId(horarioComAcao.acao_id);
        let regrasAcao = {};
        try { regrasAcao = JSON.parse(acaoConfirm?.regras || '{}'); } catch { }
        const minCriminosos = regrasAcao.min_criminosos || 1;
        const maxCriminosos = regrasAcao.max_criminosos || 10;
        // Modal: o jogador informa quantas pessoas participarão da ação
        // (faixa mínima/máxima exibida como dica — validação final no envio)
        const modal = new discord_js_1.ModalBuilder()
            .setCustomId(`modal_quantidade_${horarioId}`)
            .setTitle(`Quantidade de Pessoas — ${acaoConfirm?.nome || 'Ação'}`.slice(0, 45));
        modal.addComponents(new discord_js_1.TextInputBuilder()
            .setCustomId(`quantidade_pessoas_${horarioId}`)
            .setLabel(`Quantas pessoas? (${minCriminosos} a ${maxCriminosos})`)
            .setPlaceholder(`${minCriminosos} - ${maxCriminosos}`)
            .setStyle(discord_js_1.TextInputStyle.Short)
            .setRequired(true)
            .setMinLength(1)
            .setMaxLength(3));
        if (env_1.env.DISCORD_GUILD_VANTUS_ID && interaction.guild.id === env_1.env.DISCORD_GUILD_VANTUS_ID) {
            modal.addComponents(new discord_js_1.TextInputBuilder()
                .setCustomId('grupo_livre')
                .setLabel('Nome do grupo (opcional, sem família)')
                .setStyle(discord_js_1.TextInputStyle.Short)
                .setRequired(false).setMaxLength(100));
        }
        await interaction.showModal(modal);
    }
    /**
     * V2: conta horários vigentes e DISPONIVEIS por porte — exatamente as mesmas
     * regras que o jogador vê (antecedência mínima por porte e "somente hoje").
     */
    static async contarVagasPorPorte(cfg) {
        const livres = { PEQUENO: 0, MEDIO: 0, GRANDE: 0 };
        const horarios = await horariosRepository_1.HorariosRepository.listarParaJogadores(cfg, { apenasDisponiveis: true });
        for (const h of horarios) {
            const porte = h.acao_porte || 'MEDIO';
            if (livres[porte] !== undefined)
                livres[porte] += 1;
        }
        return livres;
    }
    /**
     * V2: exibe o PASSO 2 (ações do porte, paginado). Cada exibição gera um novo
     * timestamp de validade (5 min) para o passo — inclusive ao voltar/paginar.
     */
    static async mostrarPassoAcoes(interaction, porte, pagina, cfg, avatarUrl = null) {
        const acoes = await acoesRepository_1.AcoesRepository.listarAtivas();
        const livres = await horariosRepository_1.HorariosRepository.listarParaJogadores(cfg, { apenasDisponiveis: true });
        const vagasPorAcao = {};
        for (const h of livres)
            vagasPorAcao[h.acao_id] = (vagasPorAcao[h.acao_id] || 0) + 1;
        const doPorte = acoes
            .filter(a => (a.porte || 'MEDIO') === porte)
            .map(a => ({ ...a, vagas: vagasPorAcao[a.id] || 0 }))
            .sort((x, y) => (y.vagas - x.vagas) || String(x.nome).localeCompare(String(y.nome)));
        const passo = agendamentoEmbed_1.AgendamentoEmbedBuilder.buildPassoAcoes({
            porte,
            acoes: doPorte,
            pagina,
            ts: agendamentoEmbed_1.AgendamentoEmbedBuilder.tsAgora(),
            timezone: cfg.timezone,
            avatarUrl
        });
        await ephemeralCleaner_1.responderNoLugar(interaction, { components: [passo.container] });
    }
    /** V2: exibe o PASSO 3 (horários da ação, paginado, ocupados desabilitados). */
    static async mostrarPassoHorarios(interaction, acaoId, pagina, cfg, avatarUrl = null) {
        const acao = await acoesRepository_1.AcoesRepository.buscarPorId(acaoId);
        if (!acao) {
            await ephemeralCleaner_1.responderNoLugar(interaction, {
                content: `${constants_1.EMOJIS.AVISO} Ação não encontrada. Clique em "Agendar Ação" no painel para recomeçar.`,
                embeds: [],
                components: []
            });
            return;
        }
        // Todos os horários vigentes da ação (inclusive ocupados — aparecem desabilitados)
        const horarios = await horariosRepository_1.HorariosRepository.listarParaJogadores(cfg, { acaoId });
        const passo = agendamentoEmbed_1.AgendamentoEmbedBuilder.buildPassoHorarios({
            acao,
            horarios,
            pagina,
            ts: agendamentoEmbed_1.AgendamentoEmbedBuilder.tsAgora(),
            timezone: cfg.timezone,
            avatarUrl
        });
        await ephemeralCleaner_1.responderNoLugar(interaction, { components: [passo.container] });
    }
    /**
     * V2: roteador dos botões agendar_* do fluxo passo a passo.
     * Formato dos custom_ids (stateless — o ts de criação do passo vai no ID):
     *   agendar_iniciar                                   → começa no passo 1
     *   agendar_reiniciar                                 → recomeça (card de expirado)
     *   agendar_porte_{PORTE}_{ts}                        → passo 1 → 2
     *   agendar_acoes_{PORTE}_{pagina}_{ts}               → paginação do passo 2
     *   agendar_voltar_1_{ts}                             → passo 2 → 1
     *   agendar_escolher_acao_{acaoId}_{PORTE}_{ts}       → passo 2 → 3
     *   agendar_horarios_{acaoId}_{PORTE}_{pagina}_{ts}   → paginação do passo 3
     *   agendar_voltar_2_{acaoId}_{ts}                    → passo 3 → 2
     *   agendar_escolher_horario_{horarioId}_{ts}         → passo 3 → modal (fluxo existente)
     * Expiração REAL de 5 min: clique com ts vencido → card vira "Passo expirado".
     */
    static async tratarFluxoAgendamento(interaction, customId) {
        const { guild } = interaction;
        const cfg = await configRepository_1.ConfigRepository.obterConfig(guild.id);
        // Logo da cidade nos cards do fluxo = avatar do bot (estilo 2.png)
        const avatarUrl = (interaction.client?.user && typeof interaction.client.user.displayAvatarURL === 'function')
            ? interaction.client.user.displayAvatarURL()
            : null;
        // Chave mestra (Painel Web): com agendamentos pausados o fluxo inteiro trava
        if (Number(cfg.marcar_acoes_no_discord ?? 1) === 0) {
            await ephemeralCleaner_1.responderNoLugar(interaction, {
                content: `${constants_1.EMOJIS.AVISO} Agendamentos estão pausados no momento: não é possível marcar ações agora.`,
                embeds: [],
                components: []
            });
            return;
        }
        const mostrarExpirado = () => {
            const passo = agendamentoEmbed_1.AgendamentoEmbedBuilder.buildPassoExpirado();
            return ephemeralCleaner_1.responderNoLugar(interaction, { components: [passo.container] });
        };
        // Início (botão do card público) ou reinício (card de passo expirado)
        if (customId === 'agendar_iniciar' || customId === 'agendar_reiniciar') {
            const livres = await this.contarVagasPorPorte(cfg);
            const passo = agendamentoEmbed_1.AgendamentoEmbedBuilder.buildPassoPorte(cfg, livres, agendamentoEmbed_1.AgendamentoEmbedBuilder.tsAgora(), avatarUrl);
            await ephemeralCleaner_1.responderNoLugar(interaction, { components: [passo.container] });
            return;
        }
        let m = customId.match(/^agendar_porte_(PEQUENO|MEDIO|GRANDE)_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[2], 10)))
                return mostrarExpirado();
            return this.mostrarPassoAcoes(interaction, m[1], 1, cfg, avatarUrl);
        }
        m = customId.match(/^agendar_acoes_(PEQUENO|MEDIO|GRANDE)_(\d+)_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[3], 10)))
                return mostrarExpirado();
            return this.mostrarPassoAcoes(interaction, m[1], parseInt(m[2], 10), cfg, avatarUrl);
        }
        m = customId.match(/^agendar_escolher_acao_(\d+)_(PEQUENO|MEDIO|GRANDE)_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[3], 10)))
                return mostrarExpirado();
            return this.mostrarPassoHorarios(interaction, parseInt(m[1], 10), 1, cfg, avatarUrl);
        }
        m = customId.match(/^agendar_horarios_(\d+)_(PEQUENO|MEDIO|GRANDE)_(\d+)_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[4], 10)))
                return mostrarExpirado();
            return this.mostrarPassoHorarios(interaction, parseInt(m[1], 10), parseInt(m[3], 10), cfg, avatarUrl);
        }
        m = customId.match(/^agendar_voltar_1_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[1], 10)))
                return mostrarExpirado();
            const livres = await this.contarVagasPorPorte(cfg);
            const passo = agendamentoEmbed_1.AgendamentoEmbedBuilder.buildPassoPorte(cfg, livres, agendamentoEmbed_1.AgendamentoEmbedBuilder.tsAgora(), avatarUrl);
            await ephemeralCleaner_1.responderNoLugar(interaction, { components: [passo.container] });
            return;
        }
        m = customId.match(/^agendar_voltar_2_(\d+)_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[2], 10)))
                return mostrarExpirado();
            const acao = await acoesRepository_1.AcoesRepository.buscarPorId(parseInt(m[1], 10));
            if (!acao)
                return mostrarExpirado();
            return this.mostrarPassoAcoes(interaction, acao.porte || 'MEDIO', 1, cfg, avatarUrl);
        }
        m = customId.match(/^agendar_escolher_horario_(\d+)_(\d+)$/);
        if (m) {
            if (agendamentoEmbed_1.AgendamentoEmbedBuilder.expirado(parseInt(m[2], 10)))
                return mostrarExpirado();
            // Travamento real do horário: mesmo modal/validação do fluxo clássico
            return this.abrirModalQuantidade(interaction, parseInt(m[1], 10), guild.id);
        }
        // agendar_* não reconhecido — cartão desatualizado
        await ephemeralCleaner_1.responderNoLugar(interaction, {
            content: `${constants_1.EMOJIS.AVISO} Botão desatualizado. Clique em "Agendar Ação" no painel para recomeçar.`,
            embeds: [],
            components: []
        });
    }
}
exports.ButtonHandler = ButtonHandler;
//# sourceMappingURL=buttonHandler.js.map