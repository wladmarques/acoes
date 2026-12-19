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
const solicitacaoEmbed_1 = require("../discord/embeds/solicitacaoEmbed");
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
                        const embedV2 = (0, solicitacaoEmbed_1.SolicitacaoEmbedBuilder.buildSolicitacaoPoliciaV2)(sol, client.user?.displayAvatarURL?.(), cargoMenciona || null).container;
                        // Card V2 (Components v2 / Container) — mesmo estilo do painel de
                        // "marcar ação": cabeçalho com logo, seções e botões dentro do card.
                        // Mensagens V2 não aceitam o campo `content`: a menção ao cargo vai
                        // dentro do card + allowedMentions autoriza o ping.
                        const sendV2 = { components: [embedV2], flags: discord_js_1.MessageFlags.IsComponentsV2 };
                        if (cargoMenciona) {
                            sendV2.allowedMentions = { roles: [cargoMenciona] };
                        }
                        // Marca o cargo da Polícia para alertar a guarnição da nova solicitação
                        const msg = await channel.send(sendV2);
                        await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemPoliciaId(sol.id, msg.id);
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'APROVACAO') {
                        const sol = payload.solicitacao;
                        const estadoAtual = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(sol.id);
                        if (!estadoAtual || estadoAtual.status !== 'APROVADA') {
                            await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                            continue;
                        }
                        const embed = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.APROVADO)
                            .setTitle(`🟢 AÇÃO APROVADA — ${sol.acao_nome.toUpperCase()}`)
                            .setDescription(`A corporação policial autorizou a realização da ação abaixo:`)
                            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: sol.horario_hora_inicio, inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👥 Participantes', value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informado', inline: true }, { name: '👮 Oficial Responsável', value: `<@${sol.policial_id}>${payload.policial_tag ? ` (${payload.policial_tag})` : ''}`, inline: true }, { name: '🛡️ Status', value: '🔵 **Aprovada pela Polícia**', inline: true })
                            .setFooter({ text: 'Cidade FiveM • Gestão Oficial de Ações' })
                            .setTimestamp();
                        if (sol.grupo_livre) embed.addFields({ name: '👥 Grupo', value: String(sol.grupo_livre).slice(0, 100), inline: true });
                        if (sol.acao_imagem_url) {
                            embed.setImage(sol.acao_imagem_url);
                        }
                        // Card "operacional" (botão Registrar Ocorrência) vai para o Discord da
                        // Polícia; no servidor principal sai o card de consulta com o botão de
                        // cancelamento (somente o jogador solicitante pode usá-lo).
                        // O ID de cada mensagem é gravado p/ o cartão ser atualizado no cancelamento.
                        if (noServidorPolicia) {
                            const rowOcorrencia = (0, ocorrenciaDiscord_1.linhaAprovacaoPolicia)(sol.id);
                            const msgPolicia = await channel.send({ embeds: [embed], components: [rowOcorrencia], allowedMentions: { parse: [] } });
                            await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemAprovacaoIdPolicia(sol.id, msgPolicia.id);
                        } else {
                            const rowCancelar = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                                .setCustomId(`cancelar_acao_aprovada_${sol.id}`)
                                .setLabel('Cancelar Ação')
                                .setEmoji('❌')
                                .setStyle(discord_js_1.ButtonStyle.Secondary));
                            const msgPrincipal = await channel.send({ embeds: [embed], components: [rowCancelar], allowedMentions: { parse: [] } });
                            if (env_1.env.DISCORD_GUILD_VANTUS_ID && channel.guild?.id === env_1.env.DISCORD_GUILD_VANTUS_ID)
                                await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemAprovacaoIdVantus(sol.id, msgPrincipal.id);
                            else
                                await solicitacoesRepository_1.SolicitacoesRepository.atualizarMensagemAprovacaoId(sol.id, msgPrincipal.id);
                        }
                        // Um cancelamento pode ter ocorrido enquanto a mensagem era enviada.
                        const depoisDoEnvio = await solicitacoesRepository_1.SolicitacoesRepository.buscarPorId(sol.id);
                        if (depoisDoEnvio?.status === 'CANCELADA') {
                            await require('./sincronizarAprovacoes').sincronizarAprovacoesCanceladas(client, env_1.env.DISCORD_GUILD_ID, sol.id);
                        }
                        await notificacoesRepository_1.NotificacoesRepository.marcarEnviada(item.id);
                    }
                    else if (item.tipo === 'CANCELAMENTO') {
                        // O card de aprovação é o registro principal. Atualize-o em vez de
                        // publicar outra mensagem com as mesmas informações neste canal.
                        // Releia os IDs: o payload da fila pode ter sido criado antes do envio.
                        const sol = await solicitacoesRepository_1.SolicitacoesRepository.buscarCompletaPorId(payload.solicitacao.id) || payload.solicitacao;
                        const por = payload.cancelado_por_tipo === 'admin' ? 'pela Administração' : payload.cancelado_por_tipo === 'policia' ? 'pela Polícia' : 'pelo jogador solicitante';
                        const linhas = [
                            `📍 **Ação:** ${discord_js_1.escapeMarkdown(String(sol.acao_nome || 'Ação'))}`,
                            `👤 **Solicitante:** <@${sol.jogador_id}>`,
                            `👥 **Quantidade:** ${sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informada'}`,
                            `⏰ **Data & Horário:** ${timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data)} às ${sol.horario_hora_inicio || '-'}`,
                            `📊 **Status:** ❌ **CANCELADA**`,
                            `🚫 **Cancelada por:** ${discord_js_1.escapeMarkdown(String(payload.cancelado_por_tag || sol.jogador_tag || 'Jogador'))}`,
                            `🕒 **Cancelada em:** ${timeUtils_1.TimeUtils.formatDateTimePtBr(sol.decidido_em || new Date())}`
                        ];
                        if (sol.grupo_livre) linhas.splice(2, 0, `👥 **Grupo:** ${discord_js_1.escapeMarkdown(String(sol.grupo_livre).replace(/[\r\n]/g, ' '))}`);
                        if (sol.policial_id) linhas.push(`👮 **Aprovada por:** <@${sol.policial_id}>`);
                        if (sol.motivo_cancelamento) linhas.push(`📝 **Motivo:** ${discord_js_1.escapeMarkdown(String(sol.motivo_cancelamento).replace(/[\r\n]/g, ' ').slice(0, 800))}`);
                        const embedCancel = new discord_js_1.EmbedBuilder()
                            .setColor(constants_1.CORES.CANCELADO)
                            .setTitle(`❌ AÇÃO CANCELADA — ${String(sol.acao_nome || '').toUpperCase()}`.slice(0, 256))
                            .setDescription(`O agendamento foi cancelado ${por}.\n\n${linhas.join('\n')}`)
                            .setFooter({ text: `Solicitação #${sol.id} • A ação não será realizada.` })
                            .setTimestamp(sol.decidido_em ? new Date(sol.decidido_em) : new Date());
                        const destinos = [
                            [cfgAvisos.canal_notificacoes_decisoes_id, sol.mensagem_aprovacao_id],
                            [cfgAvisos.canal_notificacoes_decisoes_guild_policia_id, sol.mensagem_aprovacao_policia_id],
                            [cfgAvisos.canal_aprovadas_vantus_id, sol.mensagem_aprovacao_vantus_id]
                        ];
                        const mensagemId = destinos.find(([id]) => id && String(id) === String(channel.id))?.[1];
                        let mensagem = null;
                        if (mensagemId) {
                            try {
                                mensagem = await channel.messages.fetch(mensagemId);
                            } catch (err) {
                                // Uma mensagem apagada pode ser substituída. Erros de acesso ou
                                // falhas temporárias devem voltar à fila, não criar duplicatas.
                                if (err?.code !== 10008) throw err;
                            }
                        }
                        if (mensagem) {
                            await mensagem.edit({ embeds: [embedCancel], components: [], allowedMentions: { parse: [] } });
                        } else if (noServidorPolicia) {
                            await channel.send({ ...mencaoCargo, embeds: [embedCancel] });
                        } else {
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
                        // O aviso de horário livre sai no Discord da cidade: marca o cargo
                        // dos ILEGALs (quem pode remarcar); fallback: cargo da polícia.
                        const cargoHL = noServidorPolicia
                            ? (cargoMenciona || '')
                            : (cfgAvisos.cargo_ilegal_id || cfgAvisos.cargo_policia_id || '');
                        const mencaoHL = cargoHL
                            ? { content: `<@&${cargoHL}>`, allowedMentions: { roles: [cargoHL] } }
                            : {};
                        await channel.send({ ...mencaoHL, embeds: [embed] });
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