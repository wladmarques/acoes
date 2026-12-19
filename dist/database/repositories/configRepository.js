"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigRepository = void 0;
const connection_1 = require("../connection");
const env_1 = require("../../config/env");
const CAMPOS_EDITAVEIS = [
    'cargo_policia_id',
    'cargo_admin_id',
    'cargo_policia_guild_policia_id',
    'cargo_ilegal_id',
    'cargo_cidadao_vantus_id',
    'canal_painel_publico_id',
    'canal_painel_vantus_id',
    'painel_vantus_msg_id',
    'canal_aprovadas_vantus_id',
    'canal_negadas_vantus_id',
    'canal_ocorrencias_vantus_id',
    'canal_solicitacoes_policia_id',
    'canal_notificacoes_decisoes_id',
    'canal_notificacoes_decisoes_guild_policia_id',
    'canal_horarios_livres_id',
    'canal_logs_id',
    'canal_acoes_negadas_id',
    'canal_acoes_negadas_guild_policia_id',
    'canal_ocorrencias_id',
    'canal_ocorrencias_guild_policia_id',
    'canal_painel_avisos_id',
    'canal_avisos_policia_id',
    'painel_avisos_msg_id',
    'timezone',
    'antecedencia_minima_minutos',
    'antecedencia_pequeno_minutos',
    'antecedencia_medio_minutos',
    'antecedencia_grande_minutos',
    'max_dias_agendamento',
    'intervalo_min_acoes_minutos',
    'max_acoes_grande_dia',
    'max_acoes_medio_dia',
    'max_acoes_total_dia',
    'grade_dias_antecedencia',
    'agendamento_somente_hoje',
    'marcar_acoes_no_discord',
    'tempo_mensagens_efemeras_seg',
    'painel_publico_msg_id'
];
class ConfigRepository {
    /**
     * Guild efetiva para configuração: interações vindas do Discord da Polícia
     * (DISCORD_GUILD_POLICIA_ID) usam a linha de config principal (guild da cidade).
     * Sem a variável configurada, o comportamento é idêntico ao original.
     */
    static guildEfetiva(guild_id) {
        if (guild_id && (guild_id === env_1.env.DISCORD_GUILD_POLICIA_ID || (env_1.env.DISCORD_GUILD_VANTUS_ID && guild_id === env_1.env.DISCORD_GUILD_VANTUS_ID))
            && env_1.env.DISCORD_GUILD_ID)
            return env_1.env.DISCORD_GUILD_ID;
        return guild_id;
    }
    /** Garante faixas válidas para campos numéricos sensíveis. */
    static normalizar(campo, valor) {
        const inteiro = (v, min, max, padrao) => {
            const n = Math.trunc(Number(v));
            return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
        };
        switch (campo) {
            case 'agendamento_somente_hoje':
                return valor === true || valor === 1 || valor === '1' || valor === 'true' ? 1 : 0;
            case 'marcar_acoes_no_discord':
                return valor === true || valor === 1 || valor === '1' || valor === 'true' ? 1 : 0;
            case 'tempo_mensagens_efemeras_seg':
                return inteiro(valor, 0, 840, 60);
            case 'grade_dias_antecedencia':
                return inteiro(valor, 0, 14, 1);
            case 'antecedencia_pequeno_minutos':
                return inteiro(valor, 0, 1440, 30);
            case 'antecedencia_medio_minutos':
                return inteiro(valor, 0, 1440, 60);
            case 'antecedencia_grande_minutos':
                return inteiro(valor, 0, 1440, 60);
            default:
                if (campo.startsWith('canal_') || campo.startsWith('cargo_')) {
                    const id = String(valor ?? '').trim();
                    return id === '' ? null : id;
                }
                return valor;
        }
    }
    /**
     * Antecedência mínima (em minutos) para o porte informado, lida da configuração
     * do servidor. Fonte única da regra "antecedência por porte" — usada tanto na
     * validação de agendamento quanto na filtragem das vagas oferecidas.
     * Padrões: PEQUENO = 30, MEDIO = 60, GRANDE = 60.
     */
    static antecedenciaParaPorte(config, porte) {
        if (!config)
            return porte === 'PEQUENO' ? 30 : 60;
        const valor = {
            'PEQUENO': config.antecedencia_pequeno_minutos,
            'MEDIO': config.antecedencia_medio_minutos,
            'GRANDE': config.antecedencia_grande_minutos
        }[porte || 'MEDIO'];
        const n = Math.trunc(Number(valor));
        if (Number.isFinite(n) && n >= 0)
            return n;
        return porte === 'PEQUENO' ? 30 : 60;
    }
    static async obterConfig(guild_id) {
        const db = await (0, connection_1.getDatabase)();
        const gid = this.guildEfetiva(guild_id);
        let config = await db.get('SELECT * FROM configuracoes WHERE guild_id = ?', [gid]);
        if (!config) {
            // Cria configuração inicial com os valores do .env
            await db.run(`INSERT INTO configuracoes (
          guild_id, cargo_policia_id, cargo_admin_id, 
          canal_painel_publico_id, canal_solicitacoes_policia_id, 
          canal_notificacoes_decisoes_id, canal_horarios_livres_id, 
          canal_logs_id, timezone, antecedencia_minima_minutos, 
          max_dias_agendamento, intervalo_min_acoes_minutos,
          max_acoes_grande_dia, max_acoes_medio_dia, max_acoes_total_dia,
          painel_publico_msg_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 2, 3, NULL)`, [
                gid,
                env_1.env.POLICIA_ROLE_ID || null,
                env_1.env.ADMIN_ROLE_ID || null,
                env_1.env.CANAL_PAINEL_PUBLICO_ID || null,
                env_1.env.CANAL_SOLICITACOES_POLICIA_ID || null,
                env_1.env.CANAL_NOTIFICACOES_DECISOES_ID || null,
                env_1.env.CANAL_HORARIOS_LIVRES_ID || null,
                env_1.env.CANAL_LOGS_ID || null,
                env_1.env.TIMEZONE || 'America/Belem',
                env_1.env.ANTECEDENCIA_MINIMA_MINUTOS || 30,
                env_1.env.MAX_DIAS_AGENDAMENTO || 7,
                env_1.env.INTERVALO_MIN_ACOES_MINUTOS || 15
            ]);
            config = (await db.get('SELECT * FROM configuracoes WHERE guild_id = ?', [gid]));
        }
        return config;
    }
    static async atualizarConfig(guild_id, campos) {
        const db = await (0, connection_1.getDatabase)();
        const gid = this.guildEfetiva(guild_id);
        await this.obterConfig(gid); // Garante que a linha existe
        // Somente colunas conhecidas podem ser alteradas (evita injeção via nomes de campos)
        const chaves = Object.keys(campos).filter(k => CAMPOS_EDITAVEIS.includes(k));
        if (chaves.length === 0) {
            return this.obterConfig(guild_id);
        }
        const setClauses = chaves.map(k => `${k} = ?`).join(', ');
        const valores = chaves.map(k => ConfigRepository.normalizar(k, campos[k]));
        valores.push(gid);
        await db.run(`UPDATE configuracoes SET ${setClauses} WHERE guild_id = ?`, valores);
        return this.obterConfig(gid);
    }
}
exports.ConfigRepository = ConfigRepository;
//# sourceMappingURL=configRepository.js.map