"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificacaoWorker = void 0;
const discord_js_1 = require("discord.js");
const notificacoesRepository_1 = require("../database/repositories/notificacoesRepository");
const solicitacoesRepository_1 = require("../database/repositories/solicitacoesRepository");
const constants_1 = require("../config/constants");
const timeUtils_1 = require("../utils/timeUtils");
const logger_1 = require("../utils/logger");
const ocorrenciaDiscord_1 = require("../discord/ocorrenciaDiscord");
const configRepository_1 = require("../database/repositories/configRepository");
const env_1 = require("../config/env");
class NotificacaoWorker {
    static timer = null;
    static isRunning = false;
    static start(client, intervaloMs = 5000) {
        if (this.timer)
            return;
        logger_1.logger.info('[NOTIFICAÇÕES] Fila persistente de notificações iniciada.');
        this.timer = setInterval(async () => {
            if (this.isRunning)
                return;
            this.isRunning = true;
            try {
                await this.processarFila(client);
            }
            catch (err) {
                logger_1.logger.error('[NOTIFICAÇÕES] Erro no ciclo da fila:', err);
            }
            finally {
                this.isRunning = false;
            }
        }, intervaloMs);
    }
    static stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
            logger_1.logger.info('[NOTIFICAÇÕES] Fila de notificações pausada.');
        }
    }
    static async processarFila(client) {
        const pendentes = await notificacoesRepository_1.NotificacoesRepository.obterPendentes(10);
        if (pendentes.length === 0)
            return;
        for (const item of pendentes) {
            try {
                const payload = JSON.parse(item.payload_json);
                if (item.destinatario_tipo === 'USUARIO') {
                    // Envio de Mensagem Direta (DM)
                    try {
                        const user = await client.users.fetch(item.destinatario_id);
                        if (user) {
                            const embed = new discord_js_1.EmbedBuilder()
                                .setColor(constants_1.CORES.PADRAO)
                                .setTitle(`${constants_1.EMOJIS.INFO} ${payload.titulo || 'Notificação FiveM'}`)
                                .setDescription(payload.mensagem || '')
                                .setTimestamp();
                            await user.send({ embeds: [embed] });
                            await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                        }
                    }
                    catch (dmErr) {
                        logger_1.logger.warn(`[NOTIFICAÇÕES] Falha ao enviar DM para ${item.destinatario_id} (DMs fechadas?): ${dmErr?.message}`);
                        // Se o usuário bloqueou DM, registramos mas não quebramos nada
                        await notificacoesRepository_1.NotificacoesRepository.registrarFalha(item.id, `DM bloqueada ou erro: ${dmErr?.message}`, 300);
                    }
                }
                else if (item.destinatario_tipo === 'CANAL') {
                    // Envio para Canal de Texto
                    const channel = await client.channels.fetch(item.destinatario_id).catch(() => null);
                    if (!channel || !channel.isSendable()) {
                        logger_1.logger.warn(`[NOTIFICAÇÕES] Item #${item.id} (${item.tipo}): canal ${item.destinatario_id} não encontrado ou sem permissão de texto.`);
                        await notificacoesRepository_1.NotificacoesRepository.registrarFalha(item.id, 'Canal não encontrado ou sem permissão de texto.', 120);
                        continue;
                    }
                    // Cargo da Polícia a mencionar: canal do 2º servidor (Discord da Polícia)
                    // usa o cargo daquele servidor; canal principal usa o cargo principal.
                    // (Cargo inexistente/ausente → envio sem menção, nada quebra.)
                    const cfgAvisos = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
                    const noServidorPolicia = !!(channel.guild && channel.guild.id === env_1.env.DISCORD_GUILD_POLICIA_ID);
                    const cargoMenciona = noServidorPolicia
                        ? (cfgAvisos.cargo_policia_guild_policia_id || cfgAvisos.cargo_policia_id || '')
                        : (cfgAvisos.cargo_policia_id || '');
                    const mencaoCargo = cargoMenciona
                        ? { content: `<@&${cargoMenciona}>`, allowedMentions: { roles: [cargoMenciona] } }
                        : {};
                    if (item.tipo === 'SOLICITACAO_POLICIA') {
                        const sol = payload.solicitacao;
                        const embed = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.PENDENTE)
                            .setTitle(`${constants_1.EMOJIS.POLICIA} NOVA SOLICITAÇÃO DE AÇÃO #${sol.id}`)
                            .setDescription(`Uma nova ação foi solicitada e aguarda autorização da Polícia.`)
                            .addFields({ name: '📍 Ação', value: `**${sol.acao_nome}** (${sol.acao_categoria})`, inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}> (\`${sol.jogador_tag}\`)`, inline: true }, { name: '👥 Quantidade', value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informada', inline: true }, { name: '⏰ Data & Horário', value: `📅 ${timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data)} às 🕒 ${sol.horario_hora_inicio} (${sol.horario_duracao} min)`, inline: false }, { name: '📊 Status', value: '🟡 **PENDENTE DE ANÁLISE**', inline: true }, { name: '📅 Solicitada em', value: timeUtils_1.TimeUtils.formatDateTimePtBr(sol.solicitada_em), inline: true })
                            .setFooter({ text: 'Clique nos botões abaixo para avaliar a solicitação.' })
                            .setTimestamp();
                        if (sol.acao_imagem_url) {
                            embed.setImage(sol.acao_imagem_url);
                        }
                        const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                            .setCustomId(`policia_aceitar_${sol.id}`)
                            .setLabel('Aceitar Solicitação')
                            .setEmoji('✅')
                            .setStyle(discord_js_1.ButtonStyle.Success), new discord_js_1.ButtonBuilder()
                            .setCustomId(`policia_rejeitar_${sol.id}`)
                            .setLabel('Rejeitar Solicitação')
                            .setEmoji('❌')
                            .setStyle(discord_js_1.ButtonStyle.Danger), new discord_js_1.ButtonBuilder()
                            .setCustomId(`policia_detalhes_${sol.id}`)
                            .setLabel('Ver Detalhes')
                            .setEmoji('📜')
                            .setStyle(discord_js_1.ButtonStyle.Secondary));
                        // Marca o cargo da Polícia para alertar a guarnição da nova solicitação
                        const msg = await channel.send({ ...mencaoCargo, embeds: [embed], components: [row] });
                        await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemPoliciaId(sol.id, msg.id);
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'APROVACAO') {
                        const sol = payload.solicitacao;
                        const embed = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.APROVADO)
                            .setTitle(`🟢 AÇÃO APROVADA — ${sol.acao_nome.toUpperCase()}`)
                            .setDescription(`A corporação policial autorizou a realização da ação abaixo:`)
                            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: sol.horario_hora_inicio, inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👥 Participantes', value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informado', inline: true }, { name: '👮 Oficial Responsável', value: `<@${sol.policial_id}>${payload.policial_tag ? ` (${payload.policial_tag})` : ''}`, inline: true }, { name: '🛡️ Status', value: '🔵 **Aprovada pela Polícia**', inline: true })
                            .setFooter({ text: 'Cidade FiveM • Gestão Oficial de Ações' })
                            .setTimestamp();
                        if (sol.acao_imagem_url) {
                            embed.setImage(sol.acao_imagem_url);
                        }
                        // Card "operacional" (botão Registrar Ocorrência) vai para o Discord da
                        // Polícia; no servidor principal sai o card de consulta com o botão de
                        // cancelamento (somente o jogador solicitante pode usá-lo).
                        // O ID de cada mensagem é gravado p/ o cartão ser atualizado no cancelamento.
                        if (noServidorPolicia) {
                            const rowOcorrencia = new discord_js_1.ActionRowBuilder().addComponents((0, ocorrenciaDiscord_1.botaoRegistrarOcorrencia)(sol.id));
                            const msgPolicia = await channel.send({ embeds: [embed], components: [rowOcorrencia], allowedMentions: { parse: [] } });
                            await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemAprovacaoIdPolicia(sol.id, msgPolicia.id);
                        } else {
                            const rowCancelar = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                                .setCustomId(`cancelar_acao_aprovada_${sol.id}`)
                                .setLabel('Cancelar Ação')
                                .setEmoji('❌')
                                .setStyle(discord_js_1.ButtonStyle.Secondary));
                            const msgPrincipal = await channel.send({ embeds: [embed], components: [rowCancelar], allowedMentions: { parse: [] } });
                            await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemAprovacaoId(sol.id, msgPrincipal.id);
                        }
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'CANCELAMENTO') {
                        // Ação APROVADA cancelada pelo jogador: card dedicado (Polícia com menção ao
                        // cargo e espelho no servidor principal)
                        const sol = payload.solicitacao;
                        const embedCancel = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.CANCELADO)
                            .setTitle(`❌ AÇÃO CANCELADA — ${String(sol.acao_nome || '').toUpperCase()}`)
                            .setDescription(`O agendamento APROVADO abaixo foi **cancelado pelo jogador solicitante** e o horário foi liberado.`)
                            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👮 Aprovada por', value: sol.policial_id ? `<@${sol.policial_id}>` : '-', inline: true }, { name: '🚫 Cancelada por', value: String(payload.cancelado_por_tag || sol.jogador_tag || 'Jogador'), inline: true }, { name: '🕒 Cancelada em', value: timeUtils_1.TimeUtils.formatDateTimePtBr(new Date()), inline: true })
                            .setFooter({ text: `Solicitação #${sol.id} • A ação não será realizada.` })
                            .setTimestamp();
                        if (noServidorPolicia) {
                            await channel.send({ ...mencaoCargo, embeds: [embedCancel] });
                        }
                        else {
                            await channel.send({ embeds: [embedCancel], allowedMentions: { parse: [] } });
                        }
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'REJEICAO') {
                        // Ação NEGADA: anúncio no canal configurado marcando o jogador solicitante
                        const sol = payload.solicitacao;
                        const embed = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.REJEITADO)
                            .setTitle(`🔴 AÇÃO NEGADA — ${String(sol.acao_nome || '').toUpperCase()}`)
                            .setDescription(`A solicitação de <@${sol.jogador_id}> foi **negada** pela Polícia.`)
                            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👮 Analisado por', value: String(payload.policial_tag || sol.policial_tag || 'Polícia'), inline: true }, { name: '📝 Motivo', value: String(payload.motivo || sol.motivo_rejeicao || '-').slice(0, 1024), inline: false })
                            .setFooter({ text: `Solicitação #${sol.id} .` })
                            .setTimestamp();
                        await channel.send({
                            content: `<@${sol.jogador_id}>`,
                            embeds: [embed],
                            allowedMentions: { users: [sol.jogador_id] }
                        });
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'HORARIO_LIBERADO') {
                        const embed = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.DISPONIVEL)
                            .setTitle(`📢 HORÁRIO DISPONÍVEL NOVAMENTE`)
                            .setDescription(`A ação **${payload.acao_nome}**, anteriormente solicitada para **${timeUtils_1.TimeUtils.formatDatePtBr(payload.data)} às ${payload.hora}**, voltou a ficar disponível.\n\n` +
                            `**Motivo:** ${payload.motivo}\n\n` +
                            `*O horário já pode ser solicitado por outro jogador no painel de ações públicas.*`)
                            .setTimestamp();
                      
                        await channel.send({ ...mencaoCargo, embeds: [embed] });
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'LOG_ADMIN') {
                        const embed = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.ADMIN)
                            .setTitle(`🛡️ LOG ADMINISTRATIVO — ${payload.operacao}`)
                            .setDescription(payload.detalhes || '')
                            .setTimestamp();
                        await channel.send({ embeds: [embed] });
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                }
            }
            catch (err) {
                logger_1.logger.error(`[NOTIFICAÇÕES] Erro ao processar item #${item.id}:`, err);
                await notificacoesRepository_1.NotificacoesRepository.registrarFalha(item.id, err?.message || String(err));
            }
        }
    }
}
exports.NotificacaoWorker = NotificacaoWorker;
//# sourceMappingURL=notificacaoWorker.js.map