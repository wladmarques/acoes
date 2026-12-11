"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgendamentoEmbedBuilder = exports.AGENDAR_VALIDADE_SEG = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
const painelEmbed_1 = require("./painelEmbed");
/**
 * FLUXO V2 DE AGENDAMENTO (passo a passo, estilo "wizard") — Components v2
 * (Container): TUDO dentro do card, inclusive os botões (referências 3.png/5.png).
 *
 *  Passo 1: tipo de ação (Pequeno / Médio / Grande)
 *  Passo 2: ação do porte escolhido (5 por página)
 *  Passo 3: horários da ação (5 por página, ocupados desabilitados)
 *  Depois: modal de quantidade (fluxo existente) → solicitação → Polícia.
 *
 * Cada passo tem validade de AGENDAR_VALIDADE_SEG (5 min, real): o timestamp de
 * criação do passo vai embutido no custom_id dos botões (stateless — sobrevive
 * a restart do bot). Clique em passo expirado → card vira "Passo expirado".
 */
/** Validade de cada passo do fluxo (segundos). */
exports.AGENDAR_VALIDADE_SEG = 300;
const POR_PAGINA_ACACOES = 5;
const POR_PAGINA_HORARIOS = 5;
/** Identidade da cidade (rodapé dos cartões do fluxo). */
const IDENTIDADE = 'Agendamento de Ações | VANTUS © 2026 Todos os direitos reservados';
function parseRegras(regrasJson) {
    try {
        return JSON.parse(regrasJson || '{}') || {};
    }
    catch {
        return {};
    }
}
class AgendamentoEmbedBuilder {
    /** Timestamp (segundos) usado para ancorar a validade do passo. */
    static tsAgora() {
        return Math.floor(Date.now() / 1000);
    }
    static expirado(ts) {
        return !ts || (Date.now() / 1000) > ts + exports.AGENDAR_VALIDADE_SEG;
    }
    /** Linha de expiração do passo (estilo "Este passo expira em 5 minutos"). */
    static linhaExpiracao() {
        return `⏳ *Este passo expira em **5 minutos**.*\n\n*${IDENTIDADE}*`;
    }
    /** Janela de marcação (mesma regra exibida no painel antigo). */
    static linhaJanela(config) {
        const somenteHoje = Number(config?.agendamento_somente_hoje ?? 1) === 1;
        const maxDiasJanela = Math.max(0, Number(config?.max_dias_agendamento ?? 7));
        const diasAbertos = Math.min(Math.max(0, Number(config?.grade_dias_antecedencia ?? 1)), maxDiasJanela, 14);
        const diasJanela = diasAbertos + 1;
        if (somenteHoje || diasAbertos <= 0)
            return '📌 As ações só podem ser marcadas para o **dia de hoje**.';
        if (diasJanela === 2)
            return '📌 Você pode marcar para **hoje e amanhã** (janela de 2 dias).';
        return `📌 Você pode marcar para os **próximos ${diasJanela} dias** (incluindo hoje).`;
    }
    /** Visual do status de um horário (Encerrado / Ocupado / Disponível). */
    static statusHorario(h, timezone) {
        try {
            const inicio = timeUtils_1.TimeUtils.parseDateAndTime(h.data, h.hora_inicio, timezone);
            if (inicio.getTime() < Date.now())
                return { label: '🔒 Encerrado', ok: false };
        }
        catch { }
        if (h.status === 'DISPONIVEL')
            return { label: '✅ Disponível', ok: true };
        return { label: '🔒 Ocupado', ok: false };
    }
    /** Container base do fluxo (borda vermelha VANTUS). */
    static novoContainer(cor = 0xEF4444) {
        return new discord_js_1.ContainerBuilder().setAccentColor(cor);
    }
    /**
     * PASSO 1/3 — Escolha do tipo de ação.
     * @param livresPorPorte contagem de horários DISPONIVEL por porte (janela vigente).
     */
    static buildPassoPorte(config, livresPorPorte, ts) {
        const container = this.novoContainer();
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            '**Passo 1/3: Escolha o tipo de ação**',
            '',
            this.linhaJanela(config),
            `⏱ **Antecedência mínima:** 🟢 **${config?.antecedencia_pequeno_minutos ?? 30} min** (Pequeno) • 🟡 **${config?.antecedencia_medio_minutos ?? 60} min** (Médio) • 🔴 **${config?.antecedencia_grande_minutos ?? 60} min** (Grande)`,
            `📊 **Vagas abertas no momento:** 🟢 ${livresPorPorte?.PEQUENO ?? 0} • 🟡 ${livresPorPorte?.MEDIO ?? 0} • 🔴 ${livresPorPorte?.GRANDE ?? 0}`
        ].join('\n')));
        const portoes = [
            ['PEQUENO', '🟢', 'Pequeno Porte'],
            ['MEDIO', '🟡', 'Médio Porte'],
            ['GRANDE', '🔴', 'Grande Porte']
        ];
        for (const [porte, emoji, label] of portoes) {
            const n = livresPorPorte?.[porte] ?? 0;
            const btn = new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_porte_${porte}_${ts}`)
                .setLabel(label)
                .setEmoji(emoji)
                .setStyle(n > 0 ? discord_js_1.ButtonStyle.Primary : discord_js_1.ButtonStyle.Secondary)
                .setDisabled(n === 0);
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                `${emoji} **${label}**\n${n > 0 ? `✅ ${n} ${n === 1 ? 'vaga livre' : 'vagas livres'} no momento` : '❌ Sem vagas no momento'}`))
                .setButtonAccessory(btn));
        }
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(this.linhaExpiracao()));
        return { container };
    }
    /**
     * PASSO 2/3 — Ações do porte escolhido (5 por página, blocos com botão à direita — ref 3.png).
     * @param acoes lista completa do porte, cada item com `vagas` (horários DISPONIVEL).
     */
    static buildPassoAcoes({ porte, acoes, pagina, ts, timezone }) {
        const container = this.novoContainer();
        const emoji = painelEmbed_1.PainelEmbedBuilder.getPorteEmoji(porte);
        const label = painelEmbed_1.PainelEmbedBuilder.getPorteLabel(porte);
        const totalAcoes = acoes.length;
        const totalPaginas = Math.max(1, Math.ceil(totalAcoes / POR_PAGINA_ACACOES));
        const paginaSegura = Math.min(Math.max(1, pagina), totalPaginas);
        const itens = acoes.slice((paginaSegura - 1) * POR_PAGINA_ACACOES, paginaSegura * POR_PAGINA_ACACOES);
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            '**Passo 2/3: Escolha a ação**',
            '',
            `Tipo: ${emoji} **${label}**`
        ].join('\n')));
        if (totalAcoes === 0) {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                '⚠️ Nenhuma ação ativa neste tipo no momento. Clique em **Voltar** para escolher outro tipo.'));
        }
        for (const a of itens) {
            const regras = parseRegras(a.regras);
            const semVaga = (a.vagas ?? 0) === 0;
            const linhaVaga = semVaga
                ? '⚠️ **Sem vagas no momento**'
                : `✅ **${a.vagas} ${a.vagas === 1 ? 'vaga livre' : 'vagas livres'}**`;
            const corpo = [
                `Pessoas: ${regras.min_criminosos ?? 1} a ${regras.max_criminosos ?? 10}`,
                `Polícia: ${regras.min_policiais ?? 1} a ${regras.max_policiais ?? 10}${regras.proporcao && regras.proporcao !== 'Livre' ? ` (${regras.proporcao})` : ''}`,
                regras.armamento_minimo ? `Armamento: ${regras.armamento_minimo}` : null,
                `Negociação: ${regras.negociacao_obrigatoria ? 'obrigatória' : 'opcional'}`,
                `Saída após início: ${regras.saida_liberada ? 'liberada' : 'bloqueada'}`,
                `Veículos utilitários: ${regras.veiculos_utilitarios ? 'permitidos' : 'não permitidos'}`,
                regras.locais_proibidos && regras.locais_proibidos !== 'Nenhum' ? `Locais proibidos: ${regras.locais_proibidos}` : null,
                regras.restricoes_especificas && regras.restricoes_especificas !== 'Nenhum' ? `Restrições: ${regras.restricoes_especificas}` : null,
                regras.regras_adicionais && regras.regras_adicionais !== 'Nenhum' ? `Extras: ${regras.regras_adicionais}` : null,
                a.descricao ? `ℹ️ ${a.descricao}` : null
            ]
                .filter(Boolean)
                .join('\n');
            const maxCorpo = 3500 - linhaVaga.length - 1;
            const texto = `**${a.nome}**\n${corpo.length > maxCorpo ? corpo.slice(0, Math.max(0, maxCorpo - 1)) + '…' : corpo}\n${linhaVaga}`;
            const btn = new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_escolher_acao_${a.id}_${porte}_${ts}`)
                .setLabel(a.nome.slice(0, 80))
                .setEmoji('💀')
                .setStyle(semVaga ? discord_js_1.ButtonStyle.Secondary : discord_js_1.ButtonStyle.Primary)
                .setDisabled(semVaga);
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(texto))
                .setButtonAccessory(btn));
        }
        if (totalAcoes > 0) {
            container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
            const inicio = (paginaSegura - 1) * POR_PAGINA_ACACOES + 1;
            const fim = Math.min(totalAcoes, paginaSegura * POR_PAGINA_ACACOES);
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                `📄 **Página ${paginaSegura} de ${totalPaginas}** • Mostrando ${inicio}–${fim} de ${totalAcoes} ações`));
            container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_voltar_1_${ts}`)
                .setLabel('Voltar')
                .setEmoji('↩️')
                .setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_acoes_${porte}_${paginaSegura - 1}_${ts}`)
                .setLabel('Anterior')
                .setEmoji('◀️')
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === 1), new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_acoes_${porte}_${paginaSegura + 1}_${ts}`)
                .setLabel('Próximo')
                .setEmoji('▶️')
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === totalPaginas)));
        }
        else {
            container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_voltar_1_${ts}`)
                .setLabel('Voltar')
                .setEmoji('↩️')
                .setStyle(discord_js_1.ButtonStyle.Secondary)));
        }
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(this.linhaExpiracao()));
        return { container };
    }
    /**
     * PASSO 3/3 — Horários da ação (5 por página, ocupados desabilitados — ref 5.png).
     * @param horarios lista completa da ação (todos os status) já ordenada por data/hora.
     */
    static buildPassoHorarios({ acao, horarios, pagina, ts, timezone }) {
        const container = this.novoContainer();
        const emoji = painelEmbed_1.PainelEmbedBuilder.getPorteEmoji(acao.porte);
        const total = horarios.length;
        const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA_HORARIOS));
        const paginaSegura = Math.min(Math.max(1, pagina), totalPaginas);
        const itens = horarios.slice((paginaSegura - 1) * POR_PAGINA_HORARIOS, paginaSegura * POR_PAGINA_HORARIOS);
        const diasUnicos = [...new Set(horarios.map(h => h.data))];
        const headerDia = diasUnicos.length === 1
            ? `— ${timeUtils_1.TimeUtils.formatDatePtBr(diasUnicos[0])}`
            : 'no período';
        const reservaAte = timeUtils_1.TimeUtils.horaAtualNoFuso(timezone, new Date((ts + exports.AGENDAR_VALIDADE_SEG) * 1000));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            '**Passo 3/3: Escolha o horário**',
            '',
            `Tipo: ${emoji} ${painelEmbed_1.PainelEmbedBuilder.getPorteLabel(acao.porte)} | Ação: **${acao.nome}**`,
            '',
            total > 0 ? `🕒 **Horários disponíveis ${headerDia}**` : '🕒 **Horários disponíveis**',
            total > 0
                ? 'Horários ocupados aparecem desabilitados.'
                : '⚠️ Nenhum horário disponível no momento — todos estão agendados ou em análise.',
            `🔒 Esta ação fica reservada para você até ${reservaAte}.`
        ].join('\n')));
        for (const h of itens) {
            const st = this.statusHorario(h, timezone);
            const rotulo = `${timeUtils_1.TimeUtils.formatDatePtBr(h.data)} ${h.hora_inicio}`;
            const btn = new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_escolher_horario_${h.id}_${ts}`)
                .setLabel(rotulo.slice(0, 80))
                .setEmoji('🕐')
                .setStyle(st.ok ? discord_js_1.ButtonStyle.Success : discord_js_1.ButtonStyle.Secondary)
                .setDisabled(!st.ok);
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                `**${rotulo}** (${h.duracao} min)\nStatus: ${st.label}`))
                .setButtonAccessory(btn));
        }
        if (total > 0) {
            container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
            const inicio = (paginaSegura - 1) * POR_PAGINA_HORARIOS + 1;
            const fim = Math.min(total, paginaSegura * POR_PAGINA_HORARIOS);
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                `📄 **Página ${paginaSegura} de ${totalPaginas}** • Mostrando ${inicio}–${fim} de ${total} horários`));
            container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_voltar_2_${acao.id}_${ts}`)
                .setLabel('Voltar')
                .setEmoji('↩️')
                .setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_horarios_${acao.id}_${acao.porte}_${paginaSegura - 1}_${ts}`)
                .setLabel('Anterior')
                .setEmoji('◀️')
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === 1), new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_horarios_${acao.id}_${acao.porte}_${paginaSegura + 1}_${ts}`)
                .setLabel('Próximo')
                .setEmoji('▶️')
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === totalPaginas)));
        }
        else {
            container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_voltar_2_${acao.id}_${ts}`)
                .setLabel('Voltar')
                .setEmoji('↩️')
                .setStyle(discord_js_1.ButtonStyle.Secondary)));
        }
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(this.linhaExpiracao()));
        return { container };
    }
    /** Estado final do passo quando a validade (5 min) se esgotou. */
    static buildPassoExpirado() {
        const container = this.novoContainer(constants_1.CORES.SUSPENSO);
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
            '⏳ **Passo expirado**\n\nO tempo deste passo expirou (5 minutos).\nClique abaixo para recomeçar o agendamento.'));
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('agendar_reiniciar')
            .setLabel('Agendar novamente')
            .setEmoji('🔄')
            .setStyle(discord_js_1.ButtonStyle.Primary)));
        return { container };
    }
}
exports.AgendamentoEmbedBuilder = AgendamentoEmbedBuilder;
//# sourceMappingURL=agendamentoEmbed.js.map
