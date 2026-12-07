"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AcaoEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
class AcaoEmbedBuilder {
    /** Rótulo relativo do dia no fuso da cidade: 'Hoje', 'Amanhã' ou null (usar rotuloDiaCompleto). */
    static rotuloDiaRelativo(dataStr, timezone) {
        const hoje = timeUtils_1.TimeUtils.hojeNoFuso(timezone);
        if (dataStr === hoje)
            return 'Hoje';
        if (dataStr === timeUtils_1.TimeUtils.somarDias(hoje, 1))
            return 'Amanhã';
        return null;
    }
    /** Ex.: 'seg 07/12' — dia da semana abreviado + dia/mês (data YYYY-MM-DD). */
    static rotuloDiaCompleto(dataStr) {
        const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
        return `${DIAS_SEMANA[timeUtils_1.TimeUtils.diaDaSemana(dataStr)]} ${timeUtils_1.TimeUtils.formatDatePtBr(dataStr).slice(0, 5)}`;
    }
    static buildDetalhes(acao, horarios = [], timezone) {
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
            // Agrupamento por dia (Hoje / Amanhã / qua 09/12): a janela de marcação
            // pode abranger mais de um dia (Grade Diária: grade_dias_antecedencia).
            const MAX_LINHAS_POR_DIA = 12;
            const porDia = new Map();
            for (const h of horarios) {
                if (!porDia.has(h.data))
                    porDia.set(h.data, []);
                porDia.get(h.data).push(h);
            }
            for (const [data, listaDia] of porDia) {
                const livres = listaDia.filter(h => h.status === 'DISPONIVEL').length;
                const diaCompleto = AcaoEmbedBuilder.rotuloDiaCompleto(data);
                const relativo = AcaoEmbedBuilder.rotuloDiaRelativo(data, timezone);
                const rotulo = relativo ? `**${relativo}** — ${diaCompleto}` : `**${diaCompleto}**`;
                const linhas = listaDia.slice(0, MAX_LINHAS_POR_DIA).map(h => {
                    const statusTxt = constants_1.STATUS_TEXTO[h.status] || h.status;
                    return `• 🕒 **${h.hora_inicio}** — ${statusTxt}`;
                });
                if (listaDia.length > MAX_LINHAS_POR_DIA)
                    linhas.push(`• _…e mais ${listaDia.length - MAX_LINHAS_POR_DIA} horário(s) — veja o menu abaixo._`);
                embed.addFields({
                    name: `📅 ${rotulo} (${livres} ${livres === 1 ? 'livre' : 'livres'})`,
                    value: linhas.join('\n'),
                    inline: false
                });
            }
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