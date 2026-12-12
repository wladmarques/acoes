"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EphemeralCleaner = exports.TEMPO_MAXIMO_EFEMERAS_SEG = void 0;
exports.ehMensagemEfemera = ehMensagemEfemera;
exports.responderNoLugar = responderNoLugar;
const discord_js_1 = require("discord.js");
const configRepository_1 = require("../database/repositories/configRepository");
const logger_1 = require("../utils/logger");
/**
 * LIMPEZA AUTOMÁTICA DE MENSAGENS EFÊMERAS
 *
 * As respostas "Somente você pode ver esta mensagem" que o jogador recebe ao usar o painel
 * (detalhes da ação, escolha de horário, confirmação, resultado) são apagadas automaticamente
 * após X segundos SEM INTERAÇÃO (configurável; 0 = desativado). Enquanto o jogador continua
 * clicando na mesma mensagem, o tempo é renovado — ela nunca some no meio do agendamento.
 *
 * Limitações do Discord:
 * - Uma mensagem efêmera só pode ser apagada pelo token da interação, que vale 15 minutos.
 *   Por isso o tempo máximo é de 14 minutos.
 * - Mensagens efêmeras não ficam salvas no canal: se o bot reiniciar antes do prazo, elas
 *   desaparecem sozinhas quando o jogador recarregar/trocar de canal. Nenhum dado se perde.
 */
const VALIDADE_TOKEN_MS = 14.5 * 60 * 1000;
exports.TEMPO_MAXIMO_EFEMERAS_SEG = 14 * 60;
/** Comandos de barra voltados aos jogadores cujas respostas efêmeras também são limpas. */
const COMANDOS_DE_JOGADOR = new Set(['acoes', 'agendamentos']);
const agendados = new Map();
const respostas = new WeakMap();
/** Indica se a mensagem onde o componente foi clicado é efêmera. */
function ehMensagemEfemera(interaction) {
    try {
        return Boolean(interaction.message?.flags?.has(discord_js_1.MessageFlags.Ephemeral));
    }
    catch {
        return false;
    }
}
/** Detecta Components v2 (Container, type 17) no payload. */
function temComponentsV2(payload) {
    return (payload.components || []).some((c) => {
        try {
            return (c.toJSON ? c.toJSON() : c).type === 17;
        }
        catch {
            return false;
        }
    });
}
/**
 * Responde ao jogador mantendo o canal limpo: se o clique veio de uma mensagem efêmera,
 * substitui o conteúdo dela (em vez de empilhar uma nova); caso contrário, cria uma resposta efêmera.
 *
 * Components v2: quando o payload traz um Container, o flag IsComponentsV2 (32768) é
 * obrigatório no payload (também em edits) e não convive com content/embeds legados.
 */
async function responderNoLugar(interaction, payload) {
    const v2 = temComponentsV2(payload);
    if (ehMensagemEfemera(interaction)) {
        const dados = {
            // Com o flag v2, content/embeds legados são rejeitados pela API
            content: v2 ? null : payload.content ?? null,
            embeds: v2 ? [] : payload.embeds ?? [],
            components: payload.components ?? []
        };
        if (v2)
            dados.flags = discord_js_1.MessageFlags.IsComponentsV2;
        await interaction.update(dados);
    }
    else {
        const dados = {
            ...(payload.content ? { content: payload.content } : {}),
            embeds: payload.embeds ?? [],
            components: payload.components ?? [],
            flags: v2
                ? discord_js_1.MessageFlags.Ephemeral | discord_js_1.MessageFlags.IsComponentsV2
                : discord_js_1.MessageFlags.Ephemeral
        };
        await interaction.reply(dados);
    }
}
function chaveDaMensagem(msg) {
    const meta = msg.interactionMetadata || msg.interaction;
    return meta?.id ? `int:${meta.id}` : `msg:${msg.id}`;
}
class EphemeralCleaner {
    /**
     * Deve ser chamado ANTES do handler: registra se a interação vai atualizar a própria
     * mensagem (update/deferUpdate) ou abrir um modal, para saber qual mensagem apagar depois.
     */
    static instrumentar(interaction) {
        if (!interaction.isMessageComponent())
            return;
        const alvo = interaction;
        for (const metodo of ['update', 'deferUpdate']) {
            const original = alvo[metodo].bind(interaction);
            alvo[metodo] = async (...args) => {
                const r = await original(...args);
                respostas.set(interaction, 'update');
                return r;
            };
        }
        const showModalOriginal = alvo.showModal.bind(interaction);
        alvo.showModal = async (...args) => {
            const r = await showModalOriginal(...args);
            respostas.set(interaction, 'modal');
            return r;
        };
    }
    /** Deve ser chamado DEPOIS do handler: agenda (ou renova) a exclusão das mensagens efêmeras. */
    static async aposInteracao(interaction) {
        try {
            if (!interaction.isRepliable() || !interaction.inGuild())
                return;
            if (interaction.isChatInputCommand() && !COMANDOS_DE_JOGADOR.has(interaction.commandName))
                return;
            if (!interaction.replied && !interaction.deferred)
                return;
            const config = await configRepository_1.ConfigRepository.obterConfig(interaction.guildId);
            const segundos = Math.min(Math.max(0, Number(config.tempo_mensagens_efemeras_seg ?? 60)), exports.TEMPO_MAXIMO_EFEMERAS_SEG);
            if (segundos <= 0)
                return;
            const atrasoMs = segundos * 1000;
            // 1. Clique dentro de uma mensagem efêmera: renova o prazo dela
            if (interaction.isMessageComponent() && ehMensagemEfemera(interaction)) {
                const chave = chaveDaMensagem(interaction.message);
                if (respostas.get(interaction) === 'update') {
                    // A mensagem foi atualizada por esta interação → o token novo passa a controlá-la
                    this.agendar(chave, interaction, atrasoMs);
                }
                else {
                    // Mensagem nova ou modal aberto: apenas estende o prazo da mensagem de origem
                    this.estender(chave, atrasoMs);
                }
            }
            // 2. Nova resposta efêmera criada por esta interação (reply/deferReply com ephemeral)
            if (interaction.flags?.has(discord_js_1.MessageFlags.Ephemeral)) {
                this.agendar(`int:${interaction.id}`, interaction, atrasoMs);
            }
            // 3. Modal que atualizou a mensagem original no lugar (resultado do fluxo V2):
            //    agenda a limpeza do card de resultado (mesmo prazo das efêmeras)
            if (interaction.isModalSubmit && interaction.isModalSubmit() && interaction.deferred && ehMensagemEfemera(interaction)) {
                this.agendar(`int:${interaction.id}`, interaction, atrasoMs);
            }
        }
        catch (err) {
            logger_1.logger.debug('[EFÊMERAS] Não foi possível agendar limpeza:', err);
        }
    }
    static agendar(chave, interaction, atrasoMs) {
        const anterior = agendados.get(chave);
        if (anterior)
            clearTimeout(anterior.timer);
        const tokenExpiraEm = interaction.createdTimestamp + VALIDADE_TOKEN_MS;
        const espera = Math.max(1000, Math.min(atrasoMs, tokenExpiraEm - Date.now()));
        const timer = setTimeout(() => this.apagar(chave), espera);
        timer.unref?.();
        agendados.set(chave, { timer, interaction, tokenExpiraEm });
    }
    static estender(chave, atrasoMs) {
        const atual = agendados.get(chave);
        if (!atual)
            return;
        clearTimeout(atual.timer);
        const espera = Math.max(1000, Math.min(atrasoMs, atual.tokenExpiraEm - Date.now()));
        atual.timer = setTimeout(() => this.apagar(chave), espera);
        atual.timer.unref?.();
    }
    static async apagar(chave) {
        const item = agendados.get(chave);
        agendados.delete(chave);
        if (!item)
            return;
        // Se o jogador já dispensou a mensagem, o Discord retorna erro 10008 — ignorado
        await item.interaction.deleteReply().catch(() => null);
    }
    /** Cancela todos os timers (desligamento). */
    static parar() {
        for (const item of agendados.values())
            clearTimeout(item.timer);
        agendados.clear();
    }
    /** Quantidade de mensagens aguardando limpeza (diagnóstico/testes). */
    static pendentes() {
        return agendados.size;
    }
}
exports.EphemeralCleaner = EphemeralCleaner;
//# sourceMappingURL=ephemeralCleaner.js.map