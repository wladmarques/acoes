"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NomesService = exports.PARES_NOME = void 0;
const connection_1 = require("../database/connection");
const mutex_1 = require("../utils/mutex");
const env_1 = require("../config/env");
const logger_1 = require("../utils/logger");
/**
 * NOMES NO SERVIDOR DA POLÍCIA
 *
 * Os relatórios devem mostrar o nome que a pessoa usa no Discord da Polícia (apelido do servidor,
 * ex.: "Cel Marques") e não o nome de usuário global do Discord (ex.: "wlad").
 *
 * - No momento da decisão/ação, o nome é capturado do membro do servidor (apelido → nome de exibição → usuário).
 * - Nos relatórios do Painel Web, os nomes são revalidados com o Discord (cache de 10 minutos). Assim,
 *   registros antigos e mudanças de patente/apelido aparecem corretamente; o banco é atualizado em seguida.
 */
const CACHE_TTL_MS = 10 * 60 * 1000;
const SNOWFLAKE = /^\d{15,22}$/;
/** Pares (coluna de ID → coluna de nome) reconhecidos nas listagens. */
exports.PARES_NOME = [
    ['policial_id', 'policial_tag'],
    ['jogador_id', 'jogador_tag'],
    ['usuario_id', 'usuario_tag']
];
class NomesService {
    static client = null;
    static cache = new Map();
    /** Permite substituir a busca no Discord (testes). */
    static resolvedorPersonalizado = null;
    static definirCliente(client) {
        this.client = client;
    }
    static guildPolicia() {
        return env_1.env.DISCORD_GUILD_POLICIA_ID || env_1.env.DISCORD_GUILD_ID || '';
    }
    /** Nome do membro a partir de uma interação (apelido do servidor). */
    static nomeDaInteracao(interaction) {
        const membro = interaction.member;
        const nome = (membro && typeof membro.displayName === 'string' && membro.displayName) ||
            membro?.nick ||
            interaction.user.globalName ||
            interaction.user.username;
        return String(nome).slice(0, 80);
    }
    /**
     * Nome de quem executou a interação no servidor da Polícia.
     * Se a interação ocorreu no próprio servidor da Polícia, usa o apelido do membro diretamente.
     */
    static async nomeDe(interaction) {
        const local = this.nomeDaInteracao(interaction);
        const guildPol = this.guildPolicia();
        if (!guildPol || interaction.guildId === guildPol) {
            this.registrar(interaction.user.id, local);
            return local;
        }
        const mapa = await this.resolver([interaction.user.id]).catch(() => new Map());
        return mapa.get(interaction.user.id) || local;
    }
    static registrar(id, nome) {
        if (id && nome)
            this.cache.set(id, { nome, expira: Date.now() + CACHE_TTL_MS });
    }
    static limparCache() {
        this.cache.clear();
    }
    /** Resolve os nomes atuais de vários IDs no servidor da Polícia (IDs não encontrados ficam de fora). */
    static async resolver(ids) {
        const unicos = Array.from(new Set(ids.filter(id => id && SNOWFLAKE.test(String(id)))));
        const resultado = new Map();
        const faltando = [];
        const agora = Date.now();
        for (const id of unicos) {
            const c = this.cache.get(id);
            if (c && c.expira > agora)
                resultado.set(id, c.nome);
            else
                faltando.push(id);
        }
        if (faltando.length === 0)
            return resultado;
        let encontrados = new Map();
        if (this.resolvedorPersonalizado) {
            encontrados = await this.resolvedorPersonalizado(faltando);
        }
        else if (this.client?.isReady()) {
            const guild = await this.client.guilds.fetch(this.guildPolicia()).catch(() => null);
            if (guild) {
                // Busca em lotes pequenos para respeitar os limites da API do Discord
                for (let i = 0; i < faltando.length; i += 10) {
                    const lote = faltando.slice(i, i + 10);
                    const membros = await Promise.all(lote.map(id => guild.members.cache.get(id) ?? guild.members.fetch(id).catch(() => null)));
                    membros.forEach((m, idx) => {
                        if (m)
                            encontrados.set(lote[idx], m.displayName);
                    });
                }
            }
        }
        for (const [id, nome] of encontrados) {
            this.registrar(id, nome);
            resultado.set(id, nome);
        }
        return resultado;
    }
    /**
     * Substitui, em uma lista de registros, os nomes armazenados pelos nomes atuais do servidor da Polícia.
     * Retorna a lista (mesmos objetos) e, em segundo plano, atualiza o banco com os nomes novos.
     */
    static async aplicar(itens, pares = exports.PARES_NOME) {
        if (!Array.isArray(itens) || itens.length === 0)
            return itens;
        const ids = [];
        for (const item of itens) {
            for (const [colId] of pares)
                if (item[colId])
                    ids.push(String(item[colId]));
        }
        let mapa;
        try {
            mapa = await this.resolver(ids);
        }
        catch {
            return itens;
        }
        if (mapa.size === 0)
            return itens;
        const alterados = new Map();
        for (const item of itens) {
            for (const [colId, colNome] of pares) {
                const id = item[colId] ? String(item[colId]) : '';
                const preservarNomeVantus = colId === 'jogador_id' && env_1.env.DISCORD_GUILD_VANTUS_ID && item.origem_guild_id === env_1.env.DISCORD_GUILD_VANTUS_ID;
                const novo = id && !preservarNomeVantus ? mapa.get(id) : undefined;
                if (novo && item[colNome] !== novo) {
                    item[colNome] = novo;
                    alterados.set(id, novo);
                }
            }
        }
        if (alterados.size > 0) {
            this.persistir(alterados).catch(err => logger_1.logger.warn('[NOMES] Falha ao atualizar nomes no banco:', err));
        }
        return itens;
    }
    /** Grava os nomes atualizados no banco (dentro do mutex de transações). */
    static async persistir(nomes) {
        await mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                for (const [id, nome] of nomes) {
                    await db.run('UPDATE solicitacoes SET policial_tag = ? WHERE policial_id = ?', [nome, id]);
                    await db.run('UPDATE solicitacoes SET jogador_tag = ? WHERE jogador_id = ? AND (origem_guild_id IS NULL OR origem_guild_id <> ?)', [nome, id, env_1.env.DISCORD_GUILD_VANTUS_ID || '']);
                    await db.run('UPDATE ocorrencias SET policial_tag = ? WHERE policial_id = ?', [nome, id]);
                    await db.run('UPDATE ocorrencias SET jogador_tag = ? WHERE jogador_id = ? AND solicitacao_id IN (SELECT id FROM solicitacoes WHERE origem_guild_id IS NULL OR origem_guild_id <> ?)', [nome, id, env_1.env.DISCORD_GUILD_VANTUS_ID || '']);
                    await db.run('UPDATE avisos_policia SET policial_tag = ? WHERE policial_id = ?', [nome, id]);
                }
                await db.run('COMMIT;');
            }
            catch (err) {
                await db.run('ROLLBACK;').catch(() => null);
                throw err;
            }
        });
    }
}
exports.NomesService = NomesService;
//# sourceMappingURL=nomesService.js.map