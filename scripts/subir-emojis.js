#!/usr/bin/env node
/**
 * ================================================================
 *  SUBIR EMOJIS PADRÃO DO CARD (assets/emojis/) VIA API DO DISCORD
 * ================================================================
 *
 *  Uso:
 *    node scripts/subir-emojis.js                  -> usa DISCORD_GUILD_ID do .env
 *    node scripts/subir-emojis.js <guildId>        -> servidor específico
 *    node scripts/subir-emojis.js <guildId> --forcar  -> substitui emojis com o mesmo nome
 *
 *  Requisitos:
 *    - .env com DISCORD_TOKEN (o MESMO token do bot)
 *    - O bot precisa estar NO servidor de destino
 *    - O bot precisa da permissão "Gerenciar Emojis" (Manage Emojis)
 *      no servidor (ou cargo de administrador)
 *
 *  Comportamento:
 *    - Pula emojis que já existem com o mesmo nome (re-execução segura)
 *    - Com --forcar: remove o existente com o mesmo nome e cria de novo
 *    - Respeita rate limit (429) automaticamente
 *
 *  Saída:
 *    - Tabela no terminal: nome = <codigo>
 *    - Arquivo emoji-codes.json na raiz do repo (códigos prontos p/ o bot)
 */
'use strict';
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const API = 'https://discord.com/api/v10';
const TOKEN = process.env.DISCORD_TOKEN;
const DIR_EMOJIS = path.resolve(__dirname, '..', 'assets', 'emojis');

// ---------- argumentos ----------
let guildId = process.argv[2];
const forcar = process.argv.includes('--forcar');
if (guildId && guildId.startsWith('--')) guildId = null; // só a flag foi passada
if (!guildId) guildId = process.env.DISCORD_GUILD_ID;

if (!TOKEN) {
    console.error('ERRO: DISCORD_TOKEN não encontrado no .env (o mesmo token do bot).');
    process.exit(1);
}
if (!guildId || !/^\d{15,}$/.test(guildId)) {
    console.error('Uso: node scripts/subir-emojis.js <guildId> [--forcar]');
    console.error('     (ou configure DISCORD_GUILD_ID no .env e rode sem argumentos)');
    process.exit(1);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- cliente da API (com retry de rate limit) ----------
async function api(method, url, body) {
    const res = await fetch(`${API}${url}`, {
        method,
        headers: {
            Authorization: `Bot ${TOKEN}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
        const data = await res.json().catch(() => ({}));
        const espera = (Number(data.retry_after) || 1) * 1000 + 200;
        console.log(`  ⏳ rate limit — esperando ${(espera / 1000).toFixed(1)}s...`);
        await sleep(espera);
        return api(method, url, body);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const erro = new Error(data.message || `HTTP ${res.status}`);
        erro.status = res.status;
        throw erro;
    }
    return data;
}

// ---------- execução ----------
(async () => {
    let lista;
    try {
        lista = await api('GET', `/guilds/${guildId}/emojis`);
    }
    catch (e) {
        if (e.status === 404) {
            console.error(`ERRO: o bot não está no servidor ${guildId} (ou ID inválido). Convide o bot antes.`);
        }
        else if (e.status === 401) {
            console.error('ERRO: token inválido — confira o DISCORD_TOKEN no .env.');
        }
        else {
            throw e;
        }
        process.exit(1);
    }
    const existentes = new Map(lista.map(e => [e.name.toLowerCase(), e]));

    const exts = ['.png', '.gif', '.webp'];
    const arquivos = fs.readdirSync(DIR_EMOJIS).filter(f => exts.includes(path.extname(f).toLowerCase()));
    if (!arquivos.length) {
        console.error(`ERRO: nenhum emoji encontrado em ${DIR_EMOJIS}`);
        process.exit(1);
    }

    console.log(`\n📤 Subindo ${arquivos.length} emojis para o servidor ${guildId}${forcar ? '  (--forcar)' : ''}\n`);
    const resultado = {};
    let criou = 0, jaExiste = 0, falhou = 0;

    for (const arquivo of arquivos) {
        const nome = path.basename(arquivo, path.extname(arquivo));
        const chave = nome.toLowerCase();
        try {
            const jaTem = existentes.get(chave);
            if (jaTem && !forcar) {
                resultado[nome] = `<${jaTem.animated ? 'a' : ''}:${jaTem.name}:${jaTem.id}>`;
                jaExiste++;
                console.log(`  ⏭️  ${nome} — já existe, mantido`);
                continue;
            }
            if (jaTem && forcar) {
                await api('DELETE', `/guilds/${guildId}/emojis/${jaTem.id}`);
                console.log(`  🗑️  ${nome} — anterior removido (--forcar)`);
            }
            const b64 = fs.readFileSync(path.join(DIR_EMOJIS, arquivo)).toString('base64');
            const tipo = arquivo.toLowerCase().endsWith('.gif') ? 'image/gif'
                : arquivo.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/png';
            const criado = await api('POST', `/guilds/${guildId}/emojis`, {
                name: nome,
                image: `data:${tipo};base64,${b64}`,
            });
            resultado[nome] = `<${criado.animated ? 'a' : ''}:${criado.name}:${criado.id}>`;
            criou++;
            console.log(`  ✅ ${nome} = ${resultado[nome]}`);
            await sleep(250); // folga p/ não bater em rate limit
        }
        catch (e) {
            falhou++;
            if (e.status === 403) {
                console.error('\nERRO 403: permissão insuficiente neste servidor.');
                console.error('O bot precisa de "Gerenciar Emojis" + "Criar Expressões" (ou cargo de admin). Conceda e rode de novo.');
                process.exit(1);
            }
            console.error(`  ❌ ${nome}: ${e.message}`);
        }
    }

    console.log(`\n=== RESUMO: ${criou} criados • ${jaExiste} já existiam • ${falhou} falhas ===\n`);
    console.log('Códigos prontos para configurar o bot:\n');
    for (const [nome, codigo] of Object.entries(resultado)) {
        console.log(`${nome} = ${codigo}`);
    }

    fs.writeFileSync(
        path.resolve(__dirname, '..', 'emoji-codes.json'),
        JSON.stringify(resultado, null, 2)
    );
    console.log('\n💾 Códigos salvos em emoji-codes.json (raiz do repo).');
})().catch(e => {
    console.error('ERRO:', e.message);
    process.exit(1);
});
