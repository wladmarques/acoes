"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SolicitacaoEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
/** Identidade da cidade (rodapé dos cartões V2 — mesma do painel de agendamento). */
const IDENTIDADE = 'Agendamento de Ações | VANTUS © 2026 Todos os direitos reservados';
class SolicitacaoEmbedBuilder {
    static buildDetalhes(sol) {
        let cor = constants_1.CORES.PADRAO;
        if (sol.status === 'APROVADA')
            cor = constants_1.CORES.APROVADO;
        if (sol.status === 'PENDENTE')
            cor = constants_1.CORES.PENDENTE;
        if (sol.status === 'REJEITADA')
            cor = constants_1.CORES.REJEITADO;
        if (sol.status === 'CANCELADA')
            cor = constants_1.CORES.CANCELADO;
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(cor)
            .setTitle(`📋 SOLICITAÇÃO DE AÇÃO #${sol.id} — ${sol.acao_nome.toUpperCase()}`)
            .setDescription(`Detalhes completos da solicitação de ação FiveM.`)
            .addFields({ name: '📍 Ação', value: `**${sol.acao_nome}** (${sol.acao_categoria})`, inline: true }, { name: '👤 Jogador', value: `<@${sol.jogador_id}> (\`${sol.jogador_tag}\`)`, inline: true }, { name: '📊 Status', value: constants_1.STATUS_TEXTO[sol.status] || sol.status, inline: true }, {
            name: '📅 Data & Horário',
            value: `Data: **${timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data)}**\nInício: **${sol.horario_hora_inicio}** (${sol.horario_duracao} min)`,
            inline: true
        }, {
            name: '🕒 Solicitada Em',
            value: timeUtils_1.TimeUtils.formatDateTimePtBr(sol.solicitada_em),
            inline: true
        }, {
            name: '👥 Quantidade',
            value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informada',
            inline: true
        });
        if (sol.policial_id) {
            embed.addFields({
                name: '👮 Avaliado por',
                value: `<@${sol.policial_id}> (\`${sol.policial_tag || 'Polícia'}\`)`,
                inline: true
            });
        }
        if (sol.decidido_em) {
            embed.addFields({
                name: '⏱️ Decidido Em',
                value: timeUtils_1.TimeUtils.formatDateTimePtBr(sol.decidido_em),
                inline: true
            });
        }
        if (sol.motivo_rejeicao) {
            embed.addFields({
                name: '❌ Motivo da Rejeição',
                value: sol.motivo_rejeicao,
                inline: false
            });
        }
        if (sol.motivo_cancelamento) {
            embed.addFields({
                name: '⚠️ Motivo do Cancelamento',
                value: sol.motivo_cancelamento,
                inline: false
            });
        }
        // Histórico de eventos
        try {
            const historico = JSON.parse(sol.historico);
            if (Array.isArray(historico) && historico.length > 0) {
                const histTxt = historico.map((h) => `• \`[${timeUtils_1.TimeUtils.formatDateTimePtBr(h.data_hora)}]\` **${h.evento}** por ${h.usuario_tag}${h.detalhes ? ` (${h.detalhes})` : ''}`).join('\n');
                embed.addFields({
                    name: '📜 Histórico de Auditoria',
                    value: histTxt.slice(0, 1024),
                    inline: false
                });
            }
        }
        catch { }
        if (sol.acao_imagem_url) {
            embed.setImage(sol.acao_imagem_url);
        }
        embed.setTimestamp();
        return embed;
    }
    /**
     * Cartão de ação APROVADA (estado normal) — mesmo conteúdo do anúncio enviado pelo
     * worker; usado para reexibir o cartão após "Voltar" no fluxo de cancelamento.
     */
    static buildAprovacao(sol) {
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.APROVADO)
            .setTitle(`🟢 AÇÃO APROVADA — ${String(sol.acao_nome || '').toUpperCase()}`)
            .setDescription(`A corporação policial autorizou a realização da ação abaixo:`)
            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👥 Participantes', value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informado', inline: true }, { name: '👮 Oficial Responsável', value: sol.policial_id ? `<@${sol.policial_id}>` : '-', inline: true }, { name: '🛡️ Status', value: '🔵 **Aprovada pela Polícia**', inline: true })
            .setFooter({ text: 'Cidade FiveM • Gestão Oficial de Ações' })
            .setTimestamp();
        if (sol.acao_imagem_url) {
            embed.setImage(sol.acao_imagem_url);
        }
        return embed;
    }
    /**
     * Cartão de ação aprovada em estado de CONFIRMAÇÃO de cancelamento (passo 1 do fluxo).
     */
    static buildAprovacaoConfirmarCancelamento(sol) {
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PENDENTE)
            .setTitle(`⚠️ CONFIRMAR CANCELAMENTO — ${String(sol.acao_nome || '').toUpperCase()}`)
            .setDescription(`Você está prestes a **cancelar o agendamento aprovado** desta ação.\n\nO horário voltará a ficar **disponível para outros jogadores** e a **Polícia será notificada**.\n\n*Esta ação não é reversível.*`)
            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👮 Aprovada por', value: sol.policial_id ? `<@${sol.policial_id}>` : '-', inline: true })
            .setFooter({ text: 'Confirme para efetivar o cancelamento ou volte sem cancelar.' })
            .setTimestamp();
        if (sol.acao_imagem_url) {
            embed.setImage(sol.acao_imagem_url);
        }
        return embed;
    }
    /**
     * Cartão de ação aprovada após CANCELADA pelo jogador (estado final, sem botões).
     */
    static buildAprovacaoCancelada(sol, canceladoPorTag, canceladaEm = new Date()) {
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.CANCELADO)
            .setTitle(`❌ AÇÃO CANCELADA — ${String(sol.acao_nome || '').toUpperCase()}`)
            .setDescription(`O agendamento aprovado para a ação abaixo foi **cancelado pelo jogador solicitante**. O horário voltou a ficar disponível.`)
            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👥 Participantes', value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informado', inline: true }, { name: '👮 Oficial Responsável', value: sol.policial_id ? `<@${sol.policial_id}>` : '-', inline: true }, { name: '🛡️ Status', value: '❌ **CANCELADA pelo jogador**', inline: true }, { name: '🚫 Cancelada por', value: `${String(canceladoPorTag || 'Jogador')} (${timeUtils_1.TimeUtils.formatDateTimePtBr(canceladaEm)})`, inline: true })
            .setFooter({ text: `Solicitação #${sol.id} • A Polícia foi notificada do cancelamento.` })
            .setTimestamp();
        if (sol.acao_imagem_url) {
            embed.setImage(sol.acao_imagem_url);
        }
        return embed;
    }
    /** Confirmação do cancelamento de ação APROVADA iniciado PELA POLÍCIA (passo 1). */
    static buildAprovacaoConfirmarCancelamentoPelaPolicial(sol) {
        return new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PENDENTE)
            .setTitle(`🚔 CONFIRMAR CANCELAMENTO (POLÍCIA) — ${String(sol.acao_nome || '').toUpperCase()}`)
            .setDescription(`A **Polícia** está prestes a **cancelar o agendamento aprovado** desta ação.\n\nO horário voltará a ficar **disponível para outros jogadores** e o **jogador será notificado por DM**.\n\n*Esta ação não é reversível.*`)
            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👮 Aprovada por', value: sol.policial_id ? `<@${sol.policial_id}>` : '-', inline: true })
            .setFooter({ text: 'Confirme para efetivar o cancelamento ou volte sem cancelar.' })
            .setTimestamp();
    }
    /**
     * NOVA SOLICITAÇÃO DE AÇÃO — cartão V2 (Components v2 / Container) enviado
     * no canal da Polícia. Mesmo estilo do painel de "marcar ação": cabeçalho
     * com logo (avatar do bot), seções e botões de avaliação DENTRO do card.
     */
    static buildSolicitacaoPoliciaV2(sol, avatarUrl = null, mentionRoleId = null) {
        // Mensagens V2 não têm campo `content`: a menção ao cargo vai DENTRO do
        // card (primeira linha do cabeçalho) para alertar a guarnição.
        const headerTexto = [
            ...(mentionRoleId ? [`<@&${mentionRoleId}>`] : []),
            `${constants_1.EMOJIS.POLICIA} **NOVA SOLICITAÇÃO DE AÇÃO #${sol.id}**`,
            '',
            'Uma nova ação foi solicitada e aguarda **autorização da Polícia**.'
        ].join('\n');
        const container = new discord_js_1.ContainerBuilder().setAccentColor(constants_1.CORES.PENDENTE);
        // Seção só com thumbnail (regra do builder: seção SEM accessory quebra o toJSON)
        if (typeof avatarUrl === 'string' && avatarUrl) {
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(headerTexto))
                .setThumbnailAccessory(new discord_js_1.ThumbnailBuilder().setURL(avatarUrl)));
        }
        else {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(headerTexto));
        }
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setDivider(true).setSpacing(2));
        const quantidadeTxt = sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informada';
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            `📍 **Ação:** **${sol.acao_nome}** (${sol.acao_categoria})`,
            `👤 **Solicitante:** <@${sol.jogador_id}> (\`${sol.jogador_tag}\`)`,
            ...(sol.grupo_livre ? [`👥 **Grupo:** ${discord_js_1.escapeMarkdown(String(sol.grupo_livre).replace(/[\r\n]/g, ' '))}`] : []),
            `👥 **Quantidade:** ${quantidadeTxt}`,
            `⏰ **Data & Horário:** ${timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data)} às ${sol.horario_hora_inicio} (${sol.horario_duracao} min)`,
            `📊 **Status:** ${constants_1.EMOJIS.PENDENTE} **PENDENTE DE ANÁLISE**`,
            `🕒 **Solicitada em:** ${timeUtils_1.TimeUtils.formatDateTimePtBr(sol.solicitada_em)}`
        ].join('\n')));
        // Ações da guarnição (dentro do card, estilo V2)
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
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
            .setStyle(discord_js_1.ButtonStyle.Secondary)));
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            'Clique nos botões acima para avaliar a solicitação.',
            `*${IDENTIDADE}*`
        ].join('\n')));
        return { container };
    }
    /**
     * Cartão V2 que SUBSTITUI o card de solicitação no canal da Polícia após a
     * decisão (aprovação/rejeição): sem botões ativos, apenas o selo desabilitado.
     */
    static buildSolicitacaoDecididaV2(sol, opts) {
        const aprovado = !!opts.aprovado;
        const headerTexto = [
            `${aprovado ? constants_1.EMOJIS.APROVADO : constants_1.EMOJIS.REJEITADO} **SOLICITAÇÃO ${aprovado ? 'APROVADA' : 'REJEITADA'}**`,
            '',
            `por **${opts.decisorTag}** em ${timeUtils_1.TimeUtils.formatDateTimePtBr(opts.decididaEm || new Date())}`
        ].join('\n');
        const container = new discord_js_1.ContainerBuilder().setAccentColor(aprovado ? constants_1.CORES.APROVADO : constants_1.CORES.REJEITADO);
        // Seção só com thumbnail (regra do builder: seção SEM accessory quebra o toJSON)
        if (typeof opts.avatarUrl === 'string' && opts.avatarUrl) {
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(headerTexto))
                .setThumbnailAccessory(new discord_js_1.ThumbnailBuilder().setURL(opts.avatarUrl)));
        }
        else {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(headerTexto));
        }
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setDivider(true).setSpacing(2));
        const linhas = [
            `📍 **Ação:** **${sol.acao_nome}** (${sol.acao_categoria})`,
            `👤 **Solicitante:** <@${sol.jogador_id}> (\`${sol.jogador_tag}\`)`,
            `👥 **Quantidade:** ${sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informada'}`,
            `⏰ **Data & Horário:** ${timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data)} às ${sol.horario_hora_inicio} (${sol.horario_duracao} min)`,
            `📊 **Status:** ${aprovado ? `${constants_1.EMOJIS.APROVADO} **APROVADA**` : `${constants_1.EMOJIS.REJEITADO} **REJEITADA**`}`
        ];
        if (sol.grupo_livre) linhas.splice(2, 0, `👥 **Grupo:** ${discord_js_1.escapeMarkdown(String(sol.grupo_livre).replace(/[\r\n]/g, ' '))}`);
        if (!aprovado && opts.motivo) {
            linhas.push(`📝 **Motivo da rejeição:** ${opts.motivo}`);
        }
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(linhas.join('\n')));
        const btn = new discord_js_1.ButtonBuilder()
            .setCustomId(aprovado ? 'btn_desativado_aprovado' : 'btn_desativado_rejeitado')
            .setLabel(`${aprovado ? 'Aprovada' : 'Rejeitada'} por ${opts.decisorTag}`.slice(0, 80))
            .setEmoji(aprovado ? '🛡️' : '🚫')
            .setStyle(aprovado ? discord_js_1.ButtonStyle.Success : discord_js_1.ButtonStyle.Danger)
            .setDisabled(true);
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(btn));
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(`*${IDENTIDADE}*`));
        return { container };
    }
    /** Cartão final: ação APROVADA cancelada PELA POLÍCIA (sem botões). */
    static buildAprovacaoCanceladaPelaPolicial(sol, canceladoPorTag, canceladaEm = new Date()) {
        return new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.CANCELADO)
            .setTitle(`❌ AÇÃO CANCELADA — ${String(sol.acao_nome || '').toUpperCase()}`)
            .setDescription(`O agendamento aprovado para a ação abaixo foi **cancelado pela Polícia**. O horário voltou a ficar disponível.`)
            .addFields({ name: '📅 Data', value: timeUtils_1.TimeUtils.formatDatePtBr(sol.horario_data), inline: true }, { name: '⏰ Horário', value: String(sol.horario_hora_inicio || '-'), inline: true }, { name: '👤 Solicitante', value: `<@${sol.jogador_id}>`, inline: true }, { name: '👥 Participantes', value: sol.quantidade ? `${sol.quantidade} ${sol.quantidade === 1 ? 'pessoa' : 'pessoas'}` : 'Não informado', inline: true }, { name: '🚔 Cancelada por', value: `${String(canceladoPorTag || 'Polícia')} (${timeUtils_1.TimeUtils.formatDateTimePtBr(canceladaEm)})`, inline: true }, { name: '🛡️ Status', value: '❌ **CANCELADA pela Polícia**', inline: true })
            .setFooter({ text: `Solicitação #${sol.id} • O jogador foi notificado do cancelamento.` })
            .setTimestamp();
    }
}
exports.SolicitacaoEmbedBuilder = SolicitacaoEmbedBuilder;
//# sourceMappingURL=solicitacaoEmbed.js.map