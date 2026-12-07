"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PainelEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
class PainelEmbedBuilder {
    static getPorteEmoji(porte) {
        switch (porte) {
            case 'GRANDE':
                return '🔴';
            case 'PEQUENO':
                return '🟢';
            case 'MEDIO':
            default:
                return '🟡';
        }
    }
    static getPorteLabel(porte) {
        switch (porte) {
            case 'GRANDE':
                return 'Grande Porte';
            case 'PEQUENO':
                return 'Pequeno Porte';
            case 'MEDIO':
            default:
                return 'Médio Porte';
        }
    }
    static buildPainelPrincipal(acoes, horarios, config, grade = []) {
        const grandeLimit = config?.max_acoes_grande_dia ?? 1;
        const medioLimit = config?.max_acoes_medio_dia ?? 2;
        const totalLimit = config?.max_acoes_total_dia ?? 3;
        const somenteHoje = Number(config?.agendamento_somente_hoje ?? 1) === 1;
        const marcacaoAtiva = Number(config?.marcar_acoes_no_discord ?? 1) === 1;
        // Quadro de vagas abertas por porte. A contagem usa exatamente as mesmas
        // regras que o jogador vê ao clicar: apenas horários VIGENTES com status
        // DISPONIVEL (antecedência mínima por porte e "somente hoje" já filtrados).
        const livresPorPorte = { PEQUENO: 0, MEDIO: 0, GRANDE: 0 };
        for (const h of horarios) {
            if (h.status !== 'DISPONIVEL')
                continue;
            const porte = h.acao_porte || 'MEDIO';
            if (livresPorPorte[porte] !== undefined)
                livresPorPorte[porte] += 1;
        }
        const linhaVaga = (porte) => {
            const emoji = PainelEmbedBuilder.getPorteEmoji(porte);
            const nome = porte === 'PEQUENO' ? 'Pequeno' : porte === 'MEDIO' ? 'Médio' : 'Grande';
            const n = livresPorPorte[porte];
            return `${emoji} ${nome}: ${n > 0 ? `✅ ${n} ${n === 1 ? 'vaga livre' : 'vagas livres'}` : '❌ sem vagas'}`;
        };
        // Separador visual discreto (estilo ticket VANTUS)
        const SEPARADOR = '──────────────────────────';
        const quadroVagas = `${linhaVaga('PEQUENO')}\n${linhaVaga('MEDIO')}\n${linhaVaga('GRANDE')}`;
        // Janela de marcação (mesma regra da Grade Diária): grade_dias_antecedencia =
        // quantos dias APÓS hoje a grade abre (0 = só hoje; 1 = hoje e amanhã), limitada
        // pelo teto de dias no futuro. Exibida para o jogador no painel público.
        const maxDiasJanela = Math.max(0, Number(config?.max_dias_agendamento ?? 7));
        const diasAbertos = Math.min(Math.max(0, Number(config?.grade_dias_antecedencia ?? 1)), maxDiasJanela, 14);
        const diasJanela = diasAbertos + 1;
        let linhaJanela = '';
        if (somenteHoje || diasAbertos <= 0)
            linhaJanela = `**As ações só podem ser marcadas para o dia de hoje.**`;
        else if (diasJanela === 2)
            linhaJanela = `**Você pode marcar para hoje e amanhã (janela de 2 dias).**`;
        else
            linhaJanela = `**Você pode marcar para os próximos ${diasJanela} dias (incluindo hoje).**`;
        // Identidade visual VANTUS: borda lateral vermelha + tipografia em camadas
        // (texto e informações idênticos ao painel anterior — só a apresentação mudou)
        const descricaoPainel = [
            `Consulte as regras de cada ação.`,
            SEPARADOR,
            `📌 **Como Agendar:**`,
            `1️⃣ Escolha a ação no menu.`,
            `2️⃣ Selecione um horário 🟢 **DISPONÍVEL** e confirme o envio.`,
            `3️⃣ A Polícia analisará e notificará você via DM e no canal de avisos.`,
            ...(linhaJanela ? ['', linhaJanela] : []),
            SEPARADOR,
            `⏰ **Antecedência mínima:** 🟢 **${config?.antecedencia_pequeno_minutos ?? 30} min** (Pequeno) • 🟡 **${config?.antecedencia_medio_minutos ?? 60} min** (Médio) • 🔴 **${config?.antecedencia_grande_minutos ?? 60} min** (Grande)`,
            ...(marcacaoAtiva ? [] : [`🚫 **AGENDAMENTOS PAUSADOS** — não é possível marcar ações no momento. O painel segue aberto para consulta.`]),
            SEPARADOR,
            `📊 **Vagas abertas no momento:**`,
            quadroVagas
        ].join('\n');
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle(`Painel de Ações — VANTUS`)
            .setDescription(descricaoPainel)
            .setTimestamp()
            .setFooter({ text: 'Sistema de Ações  • VANTUS' });
        
            // Agrupamento por Porte
        const acoesComDisponiveis = acoes.filter(a => horarios.some(h => h.acao_id === a.id && h.status === 'DISPONIVEL'));
        const grandes = acoesComDisponiveis.filter(a => a.porte === 'GRANDE');
        const medias = acoesComDisponiveis.filter(a => a.porte === 'MEDIO' || !a.porte);
        const pequenas = acoesComDisponiveis.filter(a => a.porte === 'PEQUENO');
        const listaPortes = [];
        if (grandes.length > 0) {
            listaPortes.push(`🔴 **Grande Porte (${grandes.length}):**\n` + grandes.map(a => `↳ **${a.nome}** (\`${a.categoria}\`)`).join('\n'));
        }
        if (medias.length > 0) {
            listaPortes.push(`🟡 **Médio Porte (${medias.length}):**\n` + medias.map(a => `↳ **${a.nome}** (\`${a.categoria}\`)`).join('\n'));
        }
        if (pequenas.length > 0) {
            listaPortes.push(`🟢 **Pequeno Porte (${pequenas.length}):**\n` + pequenas.map(a => `↳ **${a.nome}** (\`${a.categoria}\`)`).join('\n'));
        }



        const components = [];
        // Dropdown para seleção direta da ação
        if (acoesComDisponiveis.length > 0) {
            const menuAcoes = new discord_js_1.StringSelectMenuBuilder()
                .setCustomId('painel_selecionar_acao')
                .setPlaceholder('👉 Selecione uma ação para ver regras e horários...')
                .addOptions(acoesComDisponiveis.slice(0, 25).map(a => {
                const pEmoji = PainelEmbedBuilder.getPorteEmoji(a.porte);
                const pLabel = PainelEmbedBuilder.getPorteLabel(a.porte);
                return new discord_js_1.StringSelectMenuOptionBuilder()
                    .setLabel(`${a.nome} (${pLabel})`)
                    .setDescription(`${a.categoria} • Ver detalhes e horários`)
                    .setValue(String(a.id))
                    .setEmoji(pEmoji);
            }));
            // Com agendamentos bloqueados, o menu fica acinzentado (o aviso de
            // pausa já aparece na descrição do embed)
            if (!marcacaoAtiva)
                menuAcoes.setDisabled(true);
            components.push(new discord_js_1.ActionRowBuilder().addComponents(menuAcoes));
        }
        // Linha 1 de Botões: Filtros por Porte e Horários Livres
        // (desabilitados quando a marcação de ações está bloqueada no Painel Web)
        const filtrosRow = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('painel_filtro_GRANDE')
            .setLabel('Grandes')
            .setEmoji('🔴')
            .setStyle(discord_js_1.ButtonStyle.Secondary)
            .setDisabled(!marcacaoAtiva), new discord_js_1.ButtonBuilder()
            .setCustomId('painel_filtro_MEDIO')
            .setLabel('Médias')
            .setEmoji('🟡')
            .setStyle(discord_js_1.ButtonStyle.Secondary)
            .setDisabled(!marcacaoAtiva), new discord_js_1.ButtonBuilder()
            .setCustomId('painel_filtro_PEQUENO')
            .setLabel('Pequenas')
            .setEmoji('🟢')
            .setStyle(discord_js_1.ButtonStyle.Secondary)
            .setDisabled(!marcacaoAtiva), new discord_js_1.ButtonBuilder()
            .setCustomId('painel_horarios_livres')
            .setLabel('Vagas Livres')
            .setEmoji('⏰')
            .setStyle(discord_js_1.ButtonStyle.Secondary)
            .setDisabled(!marcacaoAtiva));
        components.push(filtrosRow);
        // Linha 2 de Botões: Minhas Solicitações e Atualizar
        const botoesRow = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('painel_meus_pedidos')
            .setLabel('Minhas Solicitações')
            .setEmoji('📋')
            .setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder()
            .setCustomId('painel_atualizar')
            .setLabel('Atualizar Painel')
            .setEmoji('🔄')
            .setStyle(discord_js_1.ButtonStyle.Secondary));
        components.push(botoesRow);
        return { embed, components };
    }
}
exports.PainelEmbedBuilder = PainelEmbedBuilder;
//# sourceMappingURL=painelEmbed.js.map