"use strict";
/**
 * Upload automático do pack de emojis padrão (assets/emojis/) para um servidor
 * via API REST oficial do Discord (token do bot, permissão "Gerenciar Emojis").
 *
 * Usado no boot quando SUBIR_EMOJIS=1 no .env (ver index.js) e pelo script
 * standalone scripts/subir-emojis.js (mesma lógica, saída no terminal).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.subirEmojis = subirEmojis;
const fs = require("fs");
const path = require("path");
const logger_1 = require("./logger");
const emojiCodes_1 = require("./emojiCodes");
const API = 'https://discord.com/api/v10';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
/** Diretório padrão: <raiz do repo>/assets/emojis (a partir de dist/utils). */
function diretorioPadrao() {
    return path.resolve(__dirname, '..', '..', 'assets', 'emojis');
}
async function api(token, method, url, body) {
    const res = await fetch(`${API}${url}`, {
        method,
        headers: {
            Authorization: `Bot ${token}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
        const data = await res.json().catch(() => ({}));
        const espera = (Number(data.retry_after) || 1) * 1000 + 200;
        logger_1.logger.warn(`[EMOJIS] rate limit — aguardando ${(espera / 1000).toFixed(1)}s...`);
        await sleep(espera);
        return api(token, method, url, body);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const erro = new Error(data.message || `HTTP ${res.status}`);
        erro.status = res.status;
        throw erro;
    }
    return data;
}
/**
 * Sobe os emojis do diretório para o servidor (idempotente: pula nomes existentes).
 * @param {{token: string, guildId: string, diretorio?: string, forcar?: boolean}} opcoes
 * @returns totalArquivos, criou, jaExiste, falhou, tabela {nome: '<:nome:ID>'}, erros[]
 */
async function subirEmojis({ token, guildId, diretorio = diretorioPadrao(), forcar = false }) {
    const resultado = { totalArquivos: 0, criou: 0, jaExiste: 0, falhou: 0, tabela: {}, erros: [] };
    if (!fs.existsSync(diretorio)) {
        resultado.erros.push(`diretório não encontrado: ${diretorio}`);
        return resultado;
    }
    const arquivos = fs.readdirSync(diretorio).filter(f => ['.png', '.gif', '.webp'].includes(path.extname(f).toLowerCase()));
    resultado.totalArquivos = arquivos.length;
    if (!arquivos.length) {
        resultado.erros.push(`nenhum emoji em ${diretorio}`);
        return resultado;
    }
    logger_1.logger.info(`[EMOJIS] Subindo ${arquivos.length} emojis para o servidor ${guildId}${forcar ? ' (--forcar)' : ''}...`);
    let lista;
    try {
        lista = await api(token, 'GET', `/guilds/${guildId}/emojis`);
    }
    catch (e) {
        if (e.status === 404)
            throw new Error(`o bot não está no servidor ${guildId} (ou ID inválido) — convide o bot antes`);
        if (e.status === 401)
            throw new Error('token inválido (DISCORD_TOKEN)');
        throw e;
    }
    const existentes = new Map(lista.map(e => [e.name.toLowerCase(), e]));
    for (const arquivo of arquivos) {
        const nome = path.basename(arquivo, path.extname(arquivo));
        const chave = nome.toLowerCase();
        try {
            const jaTem = existentes.get(chave);
            if (jaTem && !forcar) {
                resultado.tabela[nome] = `<${jaTem.animated ? 'a' : ''}:${jaTem.name}:${jaTem.id}>`;
                resultado.jaExiste++;
                continue;
            }
            if (jaTem && forcar) {
                await api(token, 'DELETE', `/guilds/${guildId}/emojis/${jaTem.id}`);
            }
            const b64 = fs.readFileSync(path.join(diretorio, arquivo)).toString('base64');
            const tipo = arquivo.toLowerCase().endsWith('.gif') ? 'image/gif'
                : arquivo.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/png';
            const criado = await api(token, 'POST', `/guilds/${guildId}/emojis`, {
                name: nome,
                image: `data:${tipo};base64,${b64}`,
            });
            resultado.tabela[nome] = `<${criado.animated ? 'a' : ''}:${criado.name}:${criado.id}>`;
            resultado.criou++;
            logger_1.logger.info(`[EMOJIS] ✅ ${nome} = ${resultado.tabela[nome]}`);
            await sleep(250); // folga p/ não bater em rate limit
        }
        catch (e) {
            resultado.falhou++;
            if (e.status === 403) {
                throw new Error('permissão insuficiente: o bot precisa de "Gerenciar Emojis" + "Criar Expressões" (ou cargo de admin) neste servidor — conceda e rode de novo');
            }
            resultado.erros.push(`${nome}: ${e.message}`);
            logger_1.logger.warn(`[EMOJIS] ❌ ${nome}: ${e.message}`);
        }
    }
    logger_1.logger.info(`[EMOJIS] Resumo: ${resultado.criou} criados • ${resultado.jaExiste} já existiam • ${resultado.falhou} falhas`);
    if (Object.keys(resultado.tabela).length > 0 && emojiCodes_1.salvar(resultado.tabela)) {
        logger_1.logger.info(`[EMOJIS] Códigos persistidos em ${emojiCodes_1.caminhoJson()} — os cards do bot passam a usá-los.`);
    }
    return resultado;
}
//# sourceMappingURL=uploadEmojis.js.map
