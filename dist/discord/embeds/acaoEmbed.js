"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AcaoEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
class AcaoEmbedBuilder {
    static buildDetalhes(acao, horarios = []) {
        let regras;
        try {
            regras = JSON.parse(acao.regras);
        }
        catch {
            regras = {
                min_criminosos: 1,
                max_criminosos: 10,
                min_policiais: 1,
                max_policiais: 10,
                proporcao: 'Livre',
                armamento_minimo: 'Pistola',
                negociacao_obrigatoria: true,
                saida_liberada: false,
                veiculos_utilitarios: false,
                locais_proibidos: 'Nenhum',
                restricoes_especificas: 'Nenhuma',
                regras_adicionais: 'Nenhuma'
            };
        }
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PADRAO)
            .setTitle(`🏛️ AÇÃO: ${acao.nome.toUpperCase()}`)
            .setDescription(`**Porte:** ${acao.porte === 'GRANDE' ? '**GRANDE PORTE**' : acao.porte === 'PEQUENO' ? '**PEQUENO PORTE**' : '**MÉDIO PORTE**'}\n` +
            `**Categoria:** \`${acao.categoria}\`\n\n` +
            `${acao.descricao}`)
            .addFields({
            name: `${constants_1.EMOJIS.CRIMINOSO} Bandidos`,
            value: `Min: **${regras.min_criminosos}** | Max: **${regras.max_criminosos}**`,
            inline: true
        }, {
            name: `${constants_1.EMOJIS.POLICIA} Policiais`,
            value: `Min: **${regras.min_policiais}** | Max: **${regras.max_policiais}**\n*(${regras.proporcao})*`,
            inline: true
        }, {
            name: `${constants_1.EMOJIS.REGRAS} Armamento Mínimo`,
            value: `\`${regras.armamento_minimo}\``,
            inline: true
        }, {
            name: '🤝 Negociação Obrigatória',
            value: regras.negociacao_obrigatoria ? '✅ **Sim**' : '❌ Não',
            inline: true
        }, {
            name: '🚪 Saída Liberada após Início',
            value: regras.saida_liberada ? '✅ **Sim**' : '❌ Não',
            inline: true
        }, {
            name: '🚙 Veículos Utilitários',
            value: regras.veiculos_utilitarios ? '✅ **Permitido**' : '❌ Proibido',
            inline: true
        }, {
            name: '🚫 Locais Proibidos',
            value: regras.locais_proibidos || 'Nenhum',
            inline: false
        }, ...(regras.restricoes_especificas && regras.restricoes_especificas !== 'Nenhuma'
            ? [{ name: '⚠️ Restrições Específicas', value: String(regras.restricoes_especificas).slice(0, 1024), inline: false }]
            : []), {
            name: '📜 Regras Adicionais',
            value: regras.regras_adicionais || 'Seguir as diretrizes gerais de RP da cidade.',
            inline: false
        });
        if (horarios.length > 0) {
            const listaHorarios = horarios.slice(0, 15).map(h => {
                const statusTxt = constants_1.STATUS_TEXTO[h.status] || h.status;
                return `• 📅 **${timeUtils_1.TimeUtils.formatDatePtBr(h.data)}** às 🕒 **${h.hora_inicio}** — ${statusTxt}`;
            }).join('\n');
            embed.addFields({
                name: `⏰ Próximos Horários (${horarios.length})`,
                value: listaHorarios,
                inline: false
            });
        }
        else {
            embed.addFields({
                name: '⏰ Horários',
                value: '*Nenhum horário cadastrado no momento.*',
                inline: false
            });
        }
        if (acao.imagem_url) {
            embed.setImage(acao.imagem_url);
        }
        embed.setFooter({ text: 'Selecione um horário disponível abaixo para solicitar o agendamento.' });
        return embed;
    }
}
exports.AcaoEmbedBuilder = AcaoEmbedBuilder;
//# sourceMappingURL=acaoEmbed.js.map