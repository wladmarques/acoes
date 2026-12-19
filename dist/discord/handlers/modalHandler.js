"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModalHandler = void 0;
const discord_js_1 = require("discord.js");
const env_1 = require("../../config/env");
const { sincronizarAprovacoesCanceladas } = require("../../services/sincronizarAprovacoes");
const { identificarOrganizacao } = require("../../services/identificacaoOrganizacao");
const policiaService_1 = require("../../services/policiaService");
const solicitacoesRepository_1 = require("../../database/repositories/solicitacoesRepository");
const painelService_1 = require("../../services/painelService");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
const logger_1 = require("../../utils/logger");
const permissions_1 = require("../../utils/permissions");
const configRepository_1 = require("../../database/repositories/configRepository");
const ocorrenciaService_1 = require("../../services/ocorrenciaService");
const avisosService_1 = require("../../services/avisosService");
const ocorrenciaDiscord_1 = require("../ocorrenciaDiscord");
const agendamentoService_1 = require("../../services/agendamentoService");
const agendamentoEmbed_1 = require("../embeds/agendamentoEmbed");
const solicitacaoEmbed_1 = require("../embeds/solicitacaoEmbed");
const organizacoesRepository_1 = require("../../database/repositories/organizacoesRepository");
const ephemeralCleaner_1 = require("../ephemeralCleaner");
/** Primeiro arquivo enviado em um campo de upload do modal (ou null). */
function primeiroAnexo(interaction, campo) {
    try {
        const arquivos = interaction.fields.getUploadedFiles(campo, false);
        return arquivos?.first() ?? null;
    }
    catch {
        return null;
    }
}
function valorSelecionado(interaction, campo) {
    try {
        return interaction.fields.getStringSelectValues(campo)[0] ?? null;
    }
    catch {
        return null;
    }
}
function textoOpcional(interaction, campo) {
    try {
        return interaction.fields.getTextInputValue(campo)?.trim() || '';
    }
    catch {
        return '';
    }
}
const nomesService_1 = require("../../services/nomesService");
class ModalHandler {
    static async handle(interaction) {
        const { customId, guild, user, member } = interaction;
        if (!guild)
            return;
        try {
            // 0. JOGADOR: Quantidade de pessoas (pré-solicitação de horário)
            if (customId.startsWith('modal_quantidade_')) {
                const horarioId = parseInt(customId.replace('modal_quantidade_', ''), 10);
                const textoQuantidade = (interaction.fields.getTextInputValue(`quantidade_pessoas_${horarioId}`) || '').trim();
                const quantidadeBruta = parseInt(textoQuantidade, 10);
                const quantidade = Number.isInteger(quantidadeBruta) ? quantidadeBruta : null;
                // Se veio da tela de confirmação efêmera, o resultado substitui essa mesma mensagem
                const noLugar = (0, ephemeralCleaner_1.ehMensagemEfemera)(interaction);
                // Card de origem em Components v2 (wizard V2): a edição no lugar exige
                // payload v2 (container) + flag 32768 — content/embeds legados são rejeitados
                const origemV2 = noLugar && Boolean(interaction.message?.flags?.has(discord_js_1.MessageFlags.IsComponentsV2));
                if (noLugar) {
                    await interaction.deferUpdate();
                }
                else {
                    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                }
                const noVantus = !!env_1.env.DISCORD_GUILD_VANTUS_ID && guild.id === env_1.env.DISCORD_GUILD_VANTUS_ID;
                let orgJogador;
                if (noVantus) {
                    const cfg = await configRepository_1.ConfigRepository.obterConfig(guild.id);
                    const cargo = cfg.cargo_cidadao_vantus_id || env_1.env.VANTUS_CIDADAO_ROLE_ID;
                    // Fetch sem cache para não aceitar cargo removido recentemente.
                    const membroAtual = await guild.members.fetch({ user: user.id, force: true });
                    if (!cargo || !membroAtual.roles.cache.has(cargo)) {
                        const motivo = 'Você precisa do cargo de cidadão autorizado para marcar ações no VANTUS.';
                        if (origemV2) await interaction.editReply({ components: [agendamentoEmbed_1.AgendamentoEmbedBuilder.buildResultadoFalha(motivo).container], flags: discord_js_1.MessageFlags.IsComponentsV2 });
                        else await interaction.editReply({ content: motivo, components: [] });
                        return;
                    }
                    try {
                        orgJogador = await identificarOrganizacao({ client: interaction.client, guildId: env_1.env.DISCORD_GUILD_ID, userId: user.id, organizacoes: organizacoesRepository_1.OrganizacoesRepository });
                    } catch (err) {
                        logger_1.logger.warn(`[VANTUS] Falha ao identificar organização: ${err.message}`);
                        const motivo = 'Não foi possível confirmar sua organização no Discord do ilegal. Tente novamente ou procure a administração.';
                        if (origemV2) await interaction.editReply({ components: [agendamentoEmbed_1.AgendamentoEmbedBuilder.buildResultadoFalha(motivo).container], flags: discord_js_1.MessageFlags.IsComponentsV2 });
                        else await interaction.editReply({ content: motivo, components: [] });
                        return;
                    }
                } else {
                    orgJogador = await organizacoesRepository_1.OrganizacoesRepository.buscarPorRoleIds(member?.roles?.cache ? Array.from(member.roles.cache.keys()) : []);
                }
                const nome = noVantus ? nomesService_1.NomesService.nomeDaInteracao(interaction) : await nomesService_1.NomesService.nomeDe(interaction);
                const resultado = await agendamentoService_1.AgendamentoService.solicitarHorario(horarioId, user.id, nome, guild.id, orgJogador?.id ?? null, quantidade, noVantus ? textoOpcional(interaction, 'grupo_livre') : null);
                if (!resultado.sucesso) {
                    if (origemV2) {
                        await interaction.editReply({
                            content: null,
                            embeds: [],
                            components: [agendamentoEmbed_1.AgendamentoEmbedBuilder.buildResultadoFalha(resultado.motivo).container],
                            flags: discord_js_1.MessageFlags.IsComponentsV2
                        });
                    }
                    else {
                        await interaction.editReply({
                            content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}\n\nSe precisar, clique novamente em **Confirmar Solicitação** na tela anterior para tentar de novo.`,
                            embeds: [],
                            components: []
                        });
                    }
                    return;
                }
                const sol = resultado.solicitacao;
                const qtd = sol?.quantidade ?? quantidade;
                if (origemV2) {
                    await interaction.editReply({
                        content: null,
                        embeds: [],
                        components: [agendamentoEmbed_1.AgendamentoEmbedBuilder.buildResultadoEnviado({
                            acaoNome: sol.acao_nome,
                            data: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data),
                            hora: sol.horario_hora_inicio,
                            quantidade: qtd
                        }).container],
                        flags: discord_js_1.MessageFlags.IsComponentsV2
                    });
                }
                else {
                    await interaction.editReply({
                        content: `${constants_1.EMOJIS.SUCESSO} Sua solicitação para a ação **${sol.acao_nome}** em **${timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data)} às ${sol.horario_hora_inicio}** (${qtd} ${qtd === 1 ? 'pessoa' : 'pessoas'}) foi enviada para análise da Polícia! Você receberá o resultado por DM e no canal de avisos.`,
                        embeds: [],
                        components: []
                    });
                }
                // Mensagem pública (não efêmera) do diálogo: desativa os botões
                if (!noLugar)
                    try {
                        const rowDesativada = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                            .setCustomId('btn_concluido')
                            .setLabel('Solicitação Enviada')
                            .setStyle(discord_js_1.ButtonStyle.Success)
                            .setDisabled(true));
                        await interaction.message.edit({ components: [rowDesativada] });
                    }
                    catch { }
                // Atualiza o painel público
                await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
                return;
            }
            // 1. REJEIÇÃO POLICIAL
            if (customId.startsWith('modal_rejeitar_')) {
                const solId = parseInt(customId.replace('modal_rejeitar_', ''), 10);
                const motivo = interaction.fields.getTextInputValue('motivo_rejeicao').trim();
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const nomePolicial = await nomesService_1.NomesService.nomeDe(interaction);
                const resultado = await policiaService_1.PoliciaService.processarDecisao({
                    solicitacao_id: solId,
                    policial_id: user.id,
                    policial_tag: nomePolicial,
                    aprovada: false,
                    motivo_rejeicao: motivo
                }, guild.id);
                if (!resultado.sucesso) {
                    await interaction.editReply({
                        content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}`
                    });
                    return;
                }
                // Tenta atualizar o cartão da polícia (V2) marcando REJEITADA
                const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(solId);
                if (sol && sol.mensagem_policia_id && interaction.channel) {
                    try {
                        const msg = await interaction.channel.messages.fetch(sol.mensagem_policia_id);
                        if (msg) {
                            const solCompleta = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(solId);
                            const { container } = solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildSolicitacaoDecididaV2(solCompleta || {}, {
                                aprovado: false,
                                decisorTag: nomePolicial,
                                motivo,
                                avatarUrl: interaction.client.user?.displayAvatarURL?.()
                            });
                            await msg.edit({
                                content: null,
                                embeds: [],
                                components: [container],
                                flags: discord_js_1.MessageFlags.IsComponentsV2
                            });
                        }
                    }
                    catch (e) {
                        logger_1.logger.warn('[MODAL_HANDLER] Não foi possível atualizar o cartão da polícia (rejeição):', e);
                    }
                }
                // Atualiza o painel público liberando o horário para a cidade
                await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
                await interaction.editReply({
                    content: `${constants_1.EMOJIS.SUCESSO} Você rejeitou a solicitação #${solId}. O horário foi liberado novamente no painel público e os canais foram notificados.`
                });
                return;
            }
            // 2. OCORRÊNCIA EM AÇÃO APROVADA
            if (customId.startsWith(ocorrenciaDiscord_1.PREFIXO_MODAL_OCORRENCIA)) {
                const solId = parseInt(customId.replace(ocorrenciaDiscord_1.PREFIXO_MODAL_OCORRENCIA, ''), 10);
                if (!(await permissions_1.PermissionUtils.isPolicia(interaction.member, guild.id))) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Apenas a Polícia pode registrar ocorrências.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                const evidencia = primeiroAnexo(interaction, 'evidencia');
                const erroImagem = (0, ocorrenciaDiscord_1.validarImagem)(evidencia);
                if (erroImagem) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.AVISO} ${erroImagem}`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const nomePolicial = await nomesService_1.NomesService.nomeDe(interaction);
                const resultado = await ocorrenciaService_1.OcorrenciaService.registrar({
                    solicitacao_id: solId,
                    tipo: valorSelecionado(interaction, 'tipo') || '',
                    descricao: textoOpcional(interaction, 'descricao'),
                    envolvidos: textoOpcional(interaction, 'envolvidos') || null,
                    policial_id: user.id,
                    policial_tag: nomePolicial,
                    evidencia_url: evidencia?.url || null
                }, guild.id);
                if (!resultado.sucesso || !resultado.ocorrencia) {
                    await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
                    return;
                }
                const oc = resultado.ocorrencia;
                if (resultado.acaoCancelada) await sincronizarAprovacoesCanceladas(interaction.client, guild.id, oc.solicitacao_id).catch(err => logger_1.logger.warn(`[APROVAÇÕES] ${err.message}`));
                // 2.1. Atualiza a mensagem da ação aprovada (status cancelado e botão desativado)
                const msgAprovada = interaction.message;
                if (msgAprovada && resultado.acaoCancelada && msgAprovada.embeds.length > 0) {
                    try {
                        const atualizado = (0, ocorrenciaDiscord_1.embedAprovacaoCancelada)(discord_js_1.EmbedBuilder.from(msgAprovada.embeds[0]), oc);
                        await msgAprovada.edit({ embeds: [atualizado], components: [(0, ocorrenciaDiscord_1.linhaBotaoCancelada)(oc.id)] });
                    }
                    catch (e) {
                        logger_1.logger.warn('[OCORRÊNCIA] Não foi possível atualizar a mensagem da ação aprovada:', e);
                    }
                }
                // 2.2. Publica o registro da ocorrência nos canais "Registro de Ocorrência"
                // (polícia + principal, se configurados no painel). Enquanto o canal da polícia
                // estiver vazio, mantém o comportamento antigo: registro no canal do card de
                // aprovação (em reply à aprovação).
                let linkRegistro = '';
                try {
                    const config = await configRepository_1.ConfigRepository.obterConfig(guild.id);
                    const nomeArquivo = evidencia ? (0, ocorrenciaDiscord_1.nomeArquivoSeguro)(evidencia, `ocorrencia_${oc.id}`) : undefined;
                    const baseOpts = () => ({
                        content: `<@${oc.jogador_id}>`,
                        embeds: [(0, ocorrenciaDiscord_1.embedOcorrencia)(oc, !!resultado.acaoCancelada, nomeArquivo)],
                        files: evidencia && nomeArquivo ? [{ attachment: evidencia.url, name: nomeArquivo }] : [],
                        allowedMentions: { users: [oc.jogador_id] }
                    });
                    // Polícia: canal dedicado (fallback: canal do card de aprovação)
                    const canalPolId = String(config.canal_ocorrencias_guild_policia_id || '').trim();
                    let canalPol = canalPolId
                        ? await interaction.client.channels.fetch(canalPolId).catch(() => null)
                        : null;
                    if (!canalPol) {
                        canalPol = msgAprovada?.channel ||
                            (config.canal_notificacoes_decisoes_id
                                ? await interaction.client.channels.fetch(config.canal_notificacoes_decisoes_id).catch(() => null)
                                : null);
                    }
                    if (canalPol && canalPol.isSendable()) {
                        const noCanalDaAprovacao = !!(msgAprovada && msgAprovada.channel && canalPol.id === msgAprovada.channel.id);
                        try {
                            const enviada = await canalPol.send({
                                ...baseOpts(),
                                ...(noCanalDaAprovacao && msgAprovada ? { reply: { messageReference: msgAprovada.id, failIfNotExists: false } } : {})
                            });
                            linkRegistro = enviada.url;
                            await ocorrenciaService_1.OcorrenciaService.definirMensagemUrl(oc.id, enviada.url);
                        } catch (err) { logger_1.logger.warn(`[OCORRÊNCIA] Falha no canal policial: ${err.message}`); }
                    }
                    // Principal: canal dedicado (a cidade fica sabendo da ocorrência)
                    const canalPrincId = String(config.canal_ocorrencias_id || '').trim();
                    if (canalPrincId) {
                        const canalPrinc = await interaction.client.channels.fetch(canalPrincId).catch(() => null);
                        if (canalPrinc && canalPrinc.isSendable()) {
                            await canalPrinc.send(baseOpts()).catch(err => logger_1.logger.warn(`[OCORRÊNCIA] Falha no canal principal: ${err.message}`));
                        }
                        else {
                            logger_1.logger.warn(`[OCORRÊNCIA] #${oc.id}: canal de registro do principal (${canalPrincId}) não encontrado ou sem permissão — sem aviso à cidade.`);
                        }
                    }
                    const canalVantusId = String(config.canal_ocorrencias_vantus_id || '').trim();
                    if (canalVantusId && canalVantusId !== canalPrincId && canalVantusId !== canalPol?.id) {
                        const canalVantus = await interaction.client.channels.fetch(canalVantusId).catch(() => null);
                        if (canalVantus?.isSendable()) await canalVantus.send(baseOpts()).catch(err => logger_1.logger.warn(`[OCORRÊNCIA] Falha no canal VANTUS: ${err.message}`));
                        else logger_1.logger.warn(`[OCORRÊNCIA] #${oc.id}: canal VANTUS indisponível.`);
                    }
                    if (!linkRegistro) {
                        logger_1.logger.warn(`[OCORRÊNCIA] #${oc.id}: nenhum canal de registro disponível — a ocorrência ficou registrada apenas no banco/painel.`);
                    }
                }
                catch (e) {
                    logger_1.logger.warn('[OCORRÊNCIA] Não foi possível publicar o registro no canal:', e);
                }
                await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id).catch(() => null);
                await interaction.editReply({
                    content: `${constants_1.EMOJIS.SUCESSO} Ocorrência **#${oc.id}** registrada na ação **${oc.acao_nome}**.` +
                        (resultado.acaoCancelada ? ' A ação foi **cancelada** e o jogador foi avisado por DM.' : '') +
                        (linkRegistro ? `\n🔗 ${linkRegistro}` : '')
                });
                return;
            }
            // 3. AVISO DA POLÍCIA (com imagem opcional)
            if (customId === avisosService_1.MODAL_AVISO) {
                if (!(await permissions_1.PermissionUtils.isPolicia(interaction.member, guild.id))) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.ERRO} Apenas a Polícia pode enviar avisos.`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                const imagem = primeiroAnexo(interaction, 'imagem');
                const erroImagem = (0, ocorrenciaDiscord_1.validarImagem)(imagem);
                if (erroImagem) {
                    await interaction.reply({ content: `${constants_1.EMOJIS.AVISO} ${erroImagem}`, flags: discord_js_1.MessageFlags.Ephemeral });
                    return;
                }
                await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
                const config = await configRepository_1.ConfigRepository.obterConfig(guild.id);
                if (!config.canal_avisos_policia_id) {
                    await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} O canal de avisos não está configurado. Peça à administração para configurá-lo.` });
                    return;
                }
                const canal = await interaction.client.channels.fetch(config.canal_avisos_policia_id).catch(() => null);
                if (!canal || !canal.isSendable()) {
                    await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Não consegui acessar o canal de avisos (<#${config.canal_avisos_policia_id}>). Verifique as permissões do bot.` });
                    return;
                }
                const nomePolicial = await nomesService_1.NomesService.nomeDe(interaction);
                const membro = interaction.member;
                const mencao = (valorSelecionado(interaction, 'mencao') || 'NENHUMA');
                const nomeImagem = imagem ? (0, ocorrenciaDiscord_1.nomeArquivoSeguro)(imagem, `aviso_${Date.now()}`) : null;
                const dados = {
                    titulo: textoOpcional(interaction, 'titulo'),
                    mensagem: textoOpcional(interaction, 'mensagem'),
                    mencao,
                    policialId: user.id,
                    policialNome: nomePolicial,
                    policialAvatarUrl: typeof membro?.displayAvatarURL === 'function' ? membro.displayAvatarURL() : user.displayAvatarURL(),
                    cargoPoliciaId: config.cargo_policia_id,
                    nomeImagem
                };
                const payload = avisosService_1.AvisosService.montarMensagemAviso(dados);
                const enviada = await canal.send({
                    ...payload,
                    files: imagem && nomeImagem ? [{ attachment: imagem.url, name: nomeImagem }] : []
                });
                await avisosService_1.AvisosService.registrar({ ...dados, canalId: config.canal_avisos_policia_id, mensagemId: enviada.id });
                await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Aviso publicado em <#${config.canal_avisos_policia_id}>! 🔗 ${enviada.url}` });
                return;
            }
        }
        catch (err) {
            if (err?.code === 10062 || /Unknown interaction/i.test(String(err?.message || ''))) {
                logger_1.logger.warn('[MODAL_HANDLER] Interação expirada (Unknown interaction): o formulário não pôde ser respondido a tempo. Se ocorrer em sequência, verifique incidentes na API do Discord (status.discord.com).');
                return;
            }
            logger_1.logger.error('[MODAL_HANDLER] Erro ao processar envio de formulário modal:', err);
            try {
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.ERRO} Erro ao processar o formulário.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                }
                else {
                    await interaction.editReply({
                        content: `${constants_1.EMOJIS.ERRO} Erro ao processar o formulário.`
                    });
                }
            }
            catch (erroFallback) {
                logger_1.logger.warn('[MODAL_HANDLER] Não foi possível notificar o jogador sobre o erro (a interação expirou ou a API do Discord está indisponível):', erroFallback?.message || erroFallback);
            }
        }
    }
}
exports.ModalHandler = ModalHandler;
//# sourceMappingURL=modalHandler.js.map