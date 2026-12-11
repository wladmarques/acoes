"use strict";
/**
 * Códigos dos emojis padrão do card (pack de assets/emojis/).
 *
 * Os IDs de emoji são específicos de CADA servidor, então nunca entram no código:
 * - O upload (uploadEmojis — SUBIR_EMOJIS=1 no boot ou scripts/subir-emojis.js)
 *   grava a tabela de códigos em data/emoji-codes.json (persistente).
 * - E('nome') retorna o código customizado quando o arquivo existe, senão o
 *   emoji Unicode padrão (o bot funciona normalmente sem os emojis custom).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.EMOJI_PADRAO = void 0;
exports.caminhoJson = caminhoJson;
exports.tabela = tabela;
exports.E = E;
exports.salvar = salvar;
const fs = require("fs");
const path = require("path");
const logger_1 = require("./logger");
/** Nomes canônicos -> emoji Unicode padrão (fallback). */
const EMOJI_PADRAO = {
    calendario: '📅',
    porte_pequeno: '🟢',
    porte_medio: '🟡',
    porte_grande: '🔴',
    cronometro: '⏱',
    grafico: '📊',
    check: '✅',
    x_mark: '❌',
    osso: '💀',
    clipboard: '📋',
    alerta: '⚠️',
    info: 'ℹ️',
    relogio_horarios: '🕒',
    relogio_botao: '🕐',
    cadeado: '🔒',
    ampulheta: '⏳',
    paginas: '📄',
    voltar: '↩️',
    anterior: '◀️',
    proximo: '▶️',
    refresh: '🔄',
};
/** Arquivo persistido na mesma pasta do SQLite (data/emoji-codes.json). */
function caminhoJson() {
    const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'data/acoes.sqlite');
    return path.resolve(path.dirname(dbPath), 'emoji-codes.json');
}
/** Lê a tabela de códigos ({} se não existir/corrompido). Sem cache: arquivo minúsculo. */
function tabela() {
    try {
        const raw = fs.readFileSync(caminhoJson(), 'utf8');
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object')
            return obj;
    }
    catch { }
    return {};
}
/** Código do emoji: customizado (arquivo persistido) ou padrão Unicode. */
function E(nome) {
    const t = tabela();
    if (typeof t[nome] === 'string' && t[nome].startsWith('<'))
        return t[nome];
    return EMOJI_PADRAO[nome] || nome;
}
/** Persiste a tabela de códigos (chamado pelo módulo de upload). */
function salvar(tabelaNova) {
    try {
        fs.writeFileSync(caminhoJson(), JSON.stringify(tabelaNova, null, 2));
        return true;
    }
    catch (e) {
        logger_1.logger.warn(`[EMOJIS] Não consegui persistir os códigos em ${caminhoJson()}: ${e.message || e}`);
        return false;
    }
}
//# sourceMappingURL=emojiCodes.js.map
