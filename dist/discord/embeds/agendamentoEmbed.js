"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgendamentoEmbedBuilder = exports.AGENDAR_VALIDADE_SEG = void 0;
const discord_js_1 = require("discord.js");
const constants_1 = require("../../config/constants");
const timeUtils_1 = require("../../utils/timeUtils");
const emojiCodes_1 = require("../../utils/emojiCodes");
const painelEmbed_1 = require("./painelEmbed");
/**
 * FLUXO V2 DE AGENDAMENTO (passo a passo, estilo "wizard") — Components v2
 * (Container): TUDO dentro do card, inclusive os botões.
 *
 * Layout (referências 2.png/3.png/5.png):
 *   - Cabeçalho: "📅 Agendar Nova Ação" + subtítulo do passo + logo (avatar do
 *     bot, canto superior direito)
 *   - Seção de conteúdo: "Ações disponíveis — {porte}" / "Horários disponíveis — {dia}"
 *   - Blocos: nome + regras/status à esquerda, botão à direita
 *   - Paginação (Anterior/Próximo) + linha de expiração
 *
 * Limite do Container: 10 componentes — o layout dos passos 2/3 usa exatamente 10
 * (cabeçalho, separador, header, 5 blocos, separador, controles, texto final).
 *
 * Cada passo tem validade de AGENDAR_VALIDADE_SEG (5 min, real): o timestamp de
 * criação do passo vai embutido no custom_id dos botões (stateless — sobrevive
 * a restart do bot). Clique em passo expirado → card vira "Passo expirado".
 */
/** Validade de cada passo do fluxo (segundos). */
exports.AGENDAR_VALIDADE_SEG = 300;
const POR_PAGINA_ACACOES = 3;
const POR_PAGINA_HORARIOS = 3;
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
    /** Linha divisória entre blocos (estilo 2.png). */
    static separador() {
        return new discord_js_1.SeparatorBuilder().setDivider(true).setSpacing(2);
    }
    static expirado(ts) {
        return !ts || (Date.now() / 1000) > ts + exports.AGENDAR_VALIDADE_SEG;
    }
    /** Texto final do card: paginação (opcional) + expiração + identidade. */
    static textoFinal(paginaExtra = '') {
        return [
            paginaExtra,
            `${emojiCodes_1.E('ampulheta')} *Este passo expira em **5 minutos**.*`,
            `*${IDENTIDADE}*`
        ].filter(Boolean).join('\n\n');
    }
    /** Cabeçalho padrão dos passos (estilo 2.png): título + subtítulo + logo. */
    static cabecalho(subtitulo, linhaExtra, avatarUrl) {
        const texto = [
            `${emojiCodes_1.E('calendario')} **Agendar Nova Ação**`,
            '',
            `**${subtitulo}**`,
            linhaExtra
        ].filter(Boolean).join('\n');
        const secao = new discord_js_1.SectionBuilder()
            .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(texto));
        if (typeof avatarUrl === 'string' && avatarUrl) {
            secao.setThumbnailAccessory(new discord_js_1.ThumbnailBuilder().setURL(avatarUrl));
        }
        return secao;
    }
    /** Visual do status de um horário (Encerrado / Ocupado / Disponível). */
    static statusHorario(h, timezone) {
        try {
            const inicio = timeUtils_1.TimeUtils.parseDateAndTime(h.data, h.hora_inicio, timezone);
            if (inicio.getTime() < Date.now())
                return { label: `${emojiCodes_1.E('cadeado')} Encerrado`, ok: false };
        }
        catch { }
        if (h.status === 'DISPONIVEL')
            return { label: `${emojiCodes_1.E('check')} Disponível`, ok: true };
        return { label: `${emojiCodes_1.E('cadeado')} Ocupado`, ok: false };
    }
    /** Container base do fluxo (borda vermelha VANTUS). */
    static novoContainer(cor = 0xEF4444) {
        return new discord_js_1.ContainerBuilder().setAccentColor(cor);
    }
    /**
     * PASSO 1/3 — Escolha do tipo de ação.
     * @param livresPorPorte contagem de horários DISPONIVEL por porte (janela vigente).
     */
    static buildPassoPorte(config, livresPorPorte, ts, avatarUrl = null) {
        const container = this.novoContainer();
        container.addSectionComponents(this.cabecalho('Passo 1/3: Escolha o tipo de ação', null, avatarUrl));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            `${emojiCodes_1.E('cronometro')} **Antecedência mínima:** ${emojiCodes_1.E('porte_pequeno')} **${config?.antecedencia_pequeno_minutos ?? 30} min** (Pequeno) • ${emojiCodes_1.E('porte_medio')} **${config?.antecedencia_medio_minutos ?? 60} min** (Médio) • ${emojiCodes_1.E('porte_grande')} **${config?.antecedencia_grande_minutos ?? 60} min** (Grande)`,
            `${emojiCodes_1.E('grafico')} **Vagas abertas no momento:** ${emojiCodes_1.E('porte_pequeno')} ${livresPorPorte?.PEQUENO ?? 0} • ${emojiCodes_1.E('porte_medio')} ${livresPorPorte?.MEDIO ?? 0} • ${emojiCodes_1.E('porte_grande')} ${livresPorPorte?.GRANDE ?? 0}`
        ].join('\n')));
        const portoes = [
            ['PEQUENO', emojiCodes_1.E('porte_pequeno'), 'Pequeno Porte'],
            ['MEDIO', emojiCodes_1.E('porte_medio'), 'Médio Porte'],
            ['GRANDE', emojiCodes_1.E('porte_grande'), 'Grande Porte']
        ];
        portoes.forEach(([porte, emoji, label]) => {
            container.addSeparatorComponents(AgendamentoEmbedBuilder.separador());
            const n = livresPorPorte?.[porte] ?? 0;
            const btn = new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_porte_${porte}_${ts}`)
                .setLabel(label)
                .setEmoji(emoji)
                .setStyle(n > 0 ? discord_js_1.ButtonStyle.Primary : discord_js_1.ButtonStyle.Secondary)
                .setDisabled(n === 0);
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                `${emoji} **${label}**\n${n > 0 ? `${emojiCodes_1.E('check')} ${n} ${n === 1 ? 'vaga livre' : 'vagas livres'} no momento` : `${emojiCodes_1.E('x_mark')} Sem vagas no momento`}`))
                .setButtonAccessory(btn));
        });
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(this.textoFinal()));
        return { container };
    }
    /**
     * PASSO 2/3 — Ações do porte escolhido (estilo 2.png: header + blocos com botão à direita).
     * @param acoes lista completa do porte, cada item com `vagas` (horários DISPONIVEL).
     */
    static buildPassoAcoes({ porte, acoes, pagina, ts, timezone, avatarUrl = null }) {
        const container = this.novoContainer();
        const emoji = painelEmbed_1.PainelEmbedBuilder.getPorteEmoji(porte);
        const label = painelEmbed_1.PainelEmbedBuilder.getPorteLabel(porte);
        const totalAcoes = acoes.length;
        const totalPaginas = Math.max(1, Math.ceil(totalAcoes / POR_PAGINA_ACACOES));
        const paginaSegura = Math.min(Math.max(1, pagina), totalPaginas);
        const itens = acoes.slice((paginaSegura - 1) * POR_PAGINA_ACACOES, paginaSegura * POR_PAGINA_ACACOES);
        // Cabeçalho (2.png): título + subtítulo + tipo + logo
        container.addSectionComponents(this.cabecalho('Passo 2/3: Escolha a ação disponível', `Tipo: ${emoji} **${label}**`, avatarUrl));
        // Header da seção de ações (2.png: "Ações disponíveis — Grande")
        // (sem separador aqui: o container tem teto de 10 componentes com 5 blocos/página)
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            `${emojiCodes_1.E('clipboard')} **Ações disponíveis — ${label}**`,
            totalAcoes > 0
                ? 'Ações sem vagas livres no momento aparecem desabilitadas.'
                : `${emojiCodes_1.E('alerta')} Nenhuma ação ativa neste tipo no momento. Clique em **Voltar** para escolher outro tipo.`
        ].join('\n')));
        itens.forEach((a, i) => {
            if (i > 0)
                container.addSeparatorComponents(AgendamentoEmbedBuilder.separador());
            const regras = parseRegras(a.regras);
            const semVaga = (a.vagas ?? 0) === 0;
            const linhaVaga = semVaga
                ? `${emojiCodes_1.E('alerta')} **Sem vagas no momento**`
                : `${emojiCodes_1.E('check')} **${a.vagas} ${a.vagas === 1 ? 'vaga livre' : 'vagas livres'}**`;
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
                a.descricao ? `${emojiCodes_1.E('info')} ${a.descricao}` : null
            ]
                .filter(Boolean)
                .join('\n');
            const maxCorpo = 3500 - linhaVaga.length - 1;
            const texto = `**${a.nome}**\n${corpo.length > maxCorpo ? corpo.slice(0, Math.max(0, maxCorpo - 1)) + '…' : corpo}\n${linhaVaga}`;
            // Botão no estilo da referência (2.png): Secondary; desabilitado sem vagas
            const btn = new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_escolher_acao_${a.id}_${porte}_${ts}`)
                .setLabel(a.nome.slice(0, 80))
                .setEmoji(emojiCodes_1.E('osso'))
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(semVaga);
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(texto))
                .setButtonAccessory(btn));
        });
        const inicio = (paginaSegura - 1) * POR_PAGINA_ACACOES + 1;
        const fim = Math.min(totalAcoes, paginaSegura * POR_PAGINA_ACACOES);
        const paginaExtra = totalAcoes > 0
            ? `${emojiCodes_1.E('paginas')} **Página ${paginaSegura} de ${totalPaginas}** • Mostrando ${inicio}–${fim} de ${totalAcoes} ações`
            : '';
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
        const ctrl = [new discord_js_1.ButtonBuilder()
            .setCustomId(`agendar_voltar_1_${ts}`)
            .setLabel('Voltar')
            .setEmoji(emojiCodes_1.E('voltar'))
            .setStyle(discord_js_1.ButtonStyle.Secondary)];
        if (totalAcoes > 0) {
            ctrl.push(new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_acoes_${porte}_${paginaSegura - 1}_${ts}`)
                .setLabel('Anterior')
                .setEmoji(emojiCodes_1.E('anterior'))
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === 1), new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_acoes_${porte}_${paginaSegura + 1}_${ts}`)
                .setLabel('Próximo')
                .setEmoji(emojiCodes_1.E('proximo'))
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === totalPaginas));
        }
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(...ctrl));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(this.textoFinal(paginaExtra)));
        return { container };
    }
    /**
     * PASSO 3/3 — Horários da ação (estilo 5.png: header + blocos com botão à direita).
     * @param horarios lista completa da ação (todos os status) já ordenada por data/hora.
     */
    static buildPassoHorarios({ acao, horarios, pagina, ts, timezone, avatarUrl = null }) {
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
        // Cabeçalho (5.png): título + subtítulo + tipo/ação + logo
        container.addSectionComponents(this.cabecalho('Passo 3/3: Escolha o horário',
            `Tipo: ${emoji} ${painelEmbed_1.PainelEmbedBuilder.getPorteLabel(acao.porte)} | Ação: **${acao.nome}**`, avatarUrl));
        // Header da seção de horários (5.png: "Horários disponíveis — dd/mm/aaaa")
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent([
            total > 0 ? `${emojiCodes_1.E('relogio_horarios')} **Horários disponíveis ${headerDia}**` : `${emojiCodes_1.E('relogio_horarios')} **Horários disponíveis**`,
            total > 0
                ? 'Horários ocupados aparecem desabilitados.'
                : `${emojiCodes_1.E('alerta')} Nenhum horário disponível no momento — todos estão agendados ou em análise.`,
            `${emojiCodes_1.E('cadeado')} Esta ação fica reservada para você até ${reservaAte}.`
        ].join('\n')));
        itens.forEach((h, i) => {
            if (i > 0)
                container.addSeparatorComponents(AgendamentoEmbedBuilder.separador());
            const st = this.statusHorario(h, timezone);
            const rotulo = `${timeUtils_1.TimeUtils.formatDatePtBr(h.data)} ${h.hora_inicio}`;
            const btn = new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_escolher_horario_${h.id}_${ts}`)
                .setLabel(rotulo.slice(0, 80))
                .setEmoji(emojiCodes_1.E('relogio_botao'))
                .setStyle(st.ok ? discord_js_1.ButtonStyle.Success : discord_js_1.ButtonStyle.Secondary)
                .setDisabled(!st.ok);
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
                `**${rotulo}** (${h.duracao} min)\nStatus: ${st.label}`))
                .setButtonAccessory(btn));
        });
        const inicio = total === 0 ? 0 : (paginaSegura - 1) * POR_PAGINA_HORARIOS + 1;
        const fim = Math.min(total, paginaSegura * POR_PAGINA_HORARIOS);
        const paginaExtra = total > 0
            ? `${emojiCodes_1.E('paginas')} **Página ${paginaSegura} de ${totalPaginas}** • Mostrando ${inicio}–${fim} de ${total} horários`
            : '';
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setSpacing(2));
        const ctrl = [new discord_js_1.ButtonBuilder()
            .setCustomId(`agendar_voltar_2_${acao.id}_${ts}`)
            .setLabel('Voltar')
            .setEmoji(emojiCodes_1.E('voltar'))
            .setStyle(discord_js_1.ButtonStyle.Secondary)];
        if (total > 0) {
            ctrl.push(new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_horarios_${acao.id}_${acao.porte}_${paginaSegura - 1}_${ts}`)
                .setLabel('Anterior')
                .setEmoji(emojiCodes_1.E('anterior'))
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === 1), new discord_js_1.ButtonBuilder()
                .setCustomId(`agendar_horarios_${acao.id}_${acao.porte}_${paginaSegura + 1}_${ts}`)
                .setLabel('Próximo')
                .setEmoji(emojiCodes_1.E('proximo'))
                .setStyle(discord_js_1.ButtonStyle.Secondary)
                .setDisabled(paginaSegura === totalPaginas));
        }
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(...ctrl));
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(this.textoFinal(paginaExtra)));
        return { container };
    }
    /** Estado final do passo quando a validade (5 min) se esgotou. */
    static buildPassoExpirado() {
        const container = this.novoContainer(constants_1.CORES.SUSPENSO);
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
            `${emojiCodes_1.E('ampulheta')} **Passo expirado**\n\nO tempo deste passo expirou (5 minutos).\nClique abaixo para recomeçar o agendamento.\n\n*${IDENTIDADE}*`));
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('agendar_reiniciar')
            .setLabel('Agendar novamente')
            .setEmoji(emojiCodes_1.E('refresh'))
            .setStyle(discord_js_1.ButtonStyle.Primary)));
        return { container };
    }
    /**
     * Estado final do fluxo V2 — substitui o card do passo 3 NO LUGAR.
     * A edição do modal precisa do payload Components v2 + flag 32768
     * (tratado no modalHandler; aqui só monta o container).
     */
    static buildResultadoEnviado({ acaoNome, data, hora, quantidade }) {
        const container = this.novoContainer(constants_1.CORES.DISPONIVEL);
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
            `${emojiCodes_1.E('check')} **Solicitação enviada com sucesso!**\n\n` +
            `${emojiCodes_1.E('info')} **Ação:** ${acaoNome}\n` +
            `${emojiCodes_1.E('relogio_horarios')} **Quando:** ${data} às ${hora}\n` +
            `${emojiCodes_1.E('grafico')} **Pessoas:** ${quantidade}\n\n` +
            `${emojiCodes_1.E('cadeado')} Aguardando análise da Polícia — o resultado chega por **DM** e no **canal de avisos**.\n\n*${IDENTIDADE}*`));
        return { container };
    }
    /** Falha do envio no fluxo V2 (o horário pode já ter saído) — botão de recomeçar. */
    static buildResultadoFalha(motivo) {
        const container = this.novoContainer(constants_1.CORES.SUSPENSO);
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(
            `${emojiCodes_1.E('alerta')} **Não foi possível enviar a solicitação**\n\n${motivo}\n\n*${IDENTIDADE}*`));
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('agendar_iniciar')
            .setLabel('Agendar novamente')
            .setEmoji(emojiCodes_1.E('refresh'))
            .setStyle(discord_js_1.ButtonStyle.Primary)));
        return { container };
    }
}
exports.AgendamentoEmbedBuilder = AgendamentoEmbedBuilder;
//# sourceMappingURL=agendamentoEmbed.js.map
