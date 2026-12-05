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
}
exports.SolicitacaoEmbedBuilder = SolicitacaoEmbedBuilder;
//# sourceMappingURL=solicitacaoEmbed.js.map