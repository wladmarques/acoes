"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SolicitacaoEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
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