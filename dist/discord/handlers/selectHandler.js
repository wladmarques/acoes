"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SelectHandler = void 0;
const discord_js_1 = require("discord.js");
const acoesRepository_1 = require("../../database/repositories/acoesRepository");
const horariosRepository_1 = require("../../database/repositories/horariosRepository");
const configRepository_1 = require("../../database/repositories/configRepository");
const acaoEmbed_1 = require("../embeds/acaoEmbed");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
const logger_1 = require("../../utils/logger");
const ephemeralCleaner_1 = require("../ephemeralCleaner");
class SelectHandler {
    static async handle(interaction) {
        const { customId, values } = interaction;
        try {
            // 1. SELEÇÃO DE UMA AÇÃO NO PAINEL
            if (customId === 'painel_selecionar_acao') {
                const acaoId = parseInt(values[0], 10);
                const acao = await acoesRepository_1.AcoesRepository.buscarPorId(acaoId);
                if (!acao) {
                    await (0, ephemeralCleaner_1.responderNoLugar)(interaction, { content: `${constants_1.EMOJIS.ERRO} Ação não encontrada ou desativada.` });
                    return;
                }
                const cfgAcao = await configRepository_1.ConfigRepository.obterConfig(interaction.guildId || '');
                const horarios = await horariosRepository_1.HorariosRepository.listarParaJogadores(cfgAcao, { acaoId });
                const embed = acaoEmbed_1.AcaoEmbedBuilder.buildDetalhes(acao, horarios, cfgAcao?.timezone);
                // Filtra horários que estejam disponíveis para agendamento
                const horariosDisponiveis = horarios.filter(h => h.status === 'DISPONIVEL');
                const components = [];
                if (horariosDisponiveis.length > 0) {
                    // Menu agrupado por dia (Hoje / Amanhã / qua 09/12), com teto por dia
                    // para nenhum dia ser cortado quando a janela de marcação tem +1 dia.
                    const MAX_OPCOES_POR_DIA = 12;
                    const porDia = new Map();
                    for (const h of horariosDisponiveis) {
                        if (!porDia.has(h.data))
                            porDia.set(h.data, []);
                        porDia.get(h.data).push(h);
                    }
                    const opcoesHorario = [];
                    for (const [data, listaDia] of porDia) {
                        const rotuloDia = acaoEmbed_1.AcaoEmbedBuilder.rotuloDiaRelativo(data, cfgAcao?.timezone)
                            || acaoEmbed_1.AcaoEmbedBuilder.rotuloDiaCompleto(data);
                        for (const h of listaDia.slice(0, MAX_OPCOES_POR_DIA)) {
                            opcoesHorario.push(new discord_js_1.StringSelectMenuOptionBuilder()
                                .setLabel(`${h.hora_inicio} — ${rotuloDia}`)
                                .setDescription(`${timeUtils_1.TimeUtils.formatDatePtBr(h.data)} • ${h.duracao} min`)
                                .setValue(String(h.id))
                                .setEmoji('⏰'));
                        }
                    }
                    const menuHorarios = new discord_js_1.StringSelectMenuBuilder()
                        .setCustomId('painel_selecionar_horario')
                        .setPlaceholder('👉 Selecione a data e horário desejado...')
                        .addOptions(opcoesHorario.slice(0, 25));
                    components.push(new discord_js_1.ActionRowBuilder().addComponents(menuHorarios));
                }
                else {
                    embed.addFields({
                        name: '⚠️ Atenção',
                        value: 'Não há horários disponíveis no momento para esta ação. Todos os horários estão agendados ou em análise.',
                        inline: false
                    });
                }
                await (0, ephemeralCleaner_1.responderNoLugar)(interaction, { embeds: [embed], components });
                return;
            }
            // 2. SELEÇÃO DO HORÁRIO ESPECÍFICO
            if (customId === 'painel_selecionar_horario') {
                const horarioId = parseInt(values[0], 10);
                const horarioComAcao = await horariosRepository_1.HorariosRepository.buscarComAcao(horarioId);
                if (!horarioComAcao) {
                    await (0, ephemeralCleaner_1.responderNoLugar)(interaction, { content: `${constants_1.EMOJIS.ERRO} Horário não encontrado.` });
                    return;
                }
                if (horarioComAcao.status !== 'DISPONIVEL') {
                    await (0, ephemeralCleaner_1.responderNoLugar)(interaction, {
                        content: `${constants_1.EMOJIS.AVISO} Este horário não está mais disponível. Status atual: ${constants_1.STATUS_TEXTO[horarioComAcao.status] || horarioComAcao.status}.`
                    });
                    return;
                }
                const acao = await acoesRepository_1.AcoesRepository.buscarPorId(horarioComAcao.acao_id);
                let regras = {};
                try {
                    regras = JSON.parse(acao?.regras || '{}');
                }
                catch { }
                const confirmEmbed = new discord_js_1.EmbedBuilder()
                    .setColor(constants_1.CORES.PENDENTE)
                    .setTitle(`CONFIRMAÇÃO DE SOLICITAÇÃO — ${horarioComAcao.acao_nome.toUpperCase()}`)
                    .setDescription(`Você está prestes a solicitar o agendamento da ação abaixo.\n\n` +
                    `⚠️ **Importante:** A confirmação enviará sua solicitação para análise da Polícia Militar. O horário ficará bloqueado e passará para o status **EM ANÁLISE**.`)
                    .addFields({ name: '📍 Ação', value: `**${horarioComAcao.acao_nome}** (${horarioComAcao.acao_categoria})`, inline: true }, { name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(horarioComAcao.data), inline: true }, { name: '🕒 Horário de Início', value: `${horarioComAcao.hora_inicio} (${horarioComAcao.duracao} min)`, inline: true }, {
                    name: '📜 Regras Principais',
                    value: `• Criminosos: **${regras.min_criminosos || 1} a ${regras.max_criminosos || 10}**\n• Polícia: **${regras.min_policiais || 1} a ${regras.max_policiais || 10}**\n• Armamento: **${regras.armamento_minimo || 'Padrão'}**\n• Negociação: **${regras.negociacao_obrigatoria ? 'Obrigatória' : 'Opcional'}**`,
                    inline: false
                })
                    .setFooter({ text: 'Clique em Confirmar para informar a quantidade de pessoas e enviar à Polícia, ou Cancelar para desistir.' });
                const rowBotoes = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                    .setCustomId(`confirmar_agendamento_${horarioId}`)
                    .setLabel('Confirmar Solicitação')
                    .setEmoji('✅')
                    .setStyle(discord_js_1.ButtonStyle.Success), new discord_js_1.ButtonBuilder()
                    .setCustomId(`cancelar_agendamento_${horarioId}`)
                    .setLabel('Cancelar')
                    .setEmoji('❌')
                    .setStyle(discord_js_1.ButtonStyle.Secondary));
                await (0, ephemeralCleaner_1.responderNoLugar)(interaction, { embeds: [confirmEmbed], components: [rowBotoes] });
                return;
            }
        }
        catch (err) {
            if (err?.code === 10062 || /Unknown interaction/i.test(String(err?.message || ''))) {
                logger_1.logger.warn('[SELECT_HANDLER] Interação expirada (Unknown interaction): a seleção não pôde ser respondida a tempo. Se ocorrer em sequência, verifique incidentes na API do Discord (status.discord.com).');
                return;
            }
            logger_1.logger.error('[SELECT_HANDLER] Erro ao processar seleção no menu:', err);
            try {
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: `${constants_1.EMOJIS.ERRO} Erro ao processar sua seleção.`,
                        flags: discord_js_1.MessageFlags.Ephemeral
                    });
                }
            }
            catch (erroFallback) {
                logger_1.logger.warn('[SELECT_HANDLER] Não foi possível notificar o jogador sobre o erro (a interação expirou ou a API do Discord está indisponível):', erroFallback?.message || erroFallback);
            }
        }
    }
}
exports.SelectHandler = SelectHandler;
//# sourceMappingURL=selectHandler.js.map