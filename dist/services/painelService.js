"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PainelService = void 0;
const acoesRepository_1 = require("../database/repositories/acoesRepository");
const horariosRepository_1 = require("../database/repositories/horariosRepository");
const gradeRepository_1 = require("../database/repositories/gradeRepository");
const configRepository_1 = require("../database/repositories/configRepository");
const discord_js_1 = require("discord.js");
const painelEmbed_1 = require("../discord/embeds/painelEmbed");
const logger_1 = require("../utils/logger");
const env_1 = require("../config/env");
class PainelService {
    /** Descrição do último embed publicado, por guild (para detectar mudanças). */
    static ultimaDescricao = new Map();
    /** Guilds que já possuem o timer de auto-atualização ativo. */
    static autoTimerAtivo = new Set();
    /**
     * Monta o painel público (embed + componentes) SEM publicá-lo.
     * Retorna null quando o canal não está configurado ou o bot não tem acesso.
     */
    static async montarPainel(client, guildId) {
        const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
        const vantus = !!env_1.env.DISCORD_GUILD_VANTUS_ID && guildId === env_1.env.DISCORD_GUILD_VANTUS_ID;
        if (vantus) {
            config.canal_painel_publico_id = config.canal_painel_vantus_id;
            config.painel_publico_msg_id = config.painel_vantus_msg_id;
        }
        if (!config.canal_painel_publico_id) {
            logger_1.logger.warn(`[PAINEL] Canal do painel público não configurado na Guild ${guildId}.`);
            return null;
        }
        const canal = await client.channels.fetch(config.canal_painel_publico_id).catch(() => null);
        if (!canal || !(canal.isTextBased() && 'messages' in canal && canal.isSendable())) {
            logger_1.logger.error(`[PAINEL] Canal ${config.canal_painel_publico_id} não é de texto ou bot não tem acesso.`);
            return null;
        }
        const acoes = await acoesRepository_1.AcoesRepository.listarAtivas();
        const horarios = await horariosRepository_1.HorariosRepository.listarParaJogadores(config);
        // Logo da cidade no card V2 = avatar do bot (sem URL para manter no painel)
        const avatarUrl = (client?.user && typeof client.user.displayAvatarURL === 'function')
            ? client.user.displayAvatarURL()
            : undefined;
        // Card V2 em Components v2 (Container): botões dentro do card (ref 1.png)
        const { container, description } = painelEmbed_1.PainelEmbedBuilder.buildPainelPrincipal(acoes, horarios, config, await gradeRepository_1.GradeRepository.listar(), { avatarUrl });
        return { config, canal, container, description };
    }
    /**
     * Publica ou edita a mensagem persistente do painel público no canal configurado.
     */
    static async publicarOuAtualizarPainel(client, guildId) {
        try {
            const painel = await this.montarPainel(client, guildId);
            if (!painel)
                return false;
            await this._publicar(client, guildId, painel);
            return true;
        }
        catch (err) {
            logger_1.logger.error('[PAINEL] Erro ao publicar ou atualizar painel público:', err);
            return false;
        }
    }
    /** Publica (edita a mensagem existente ou envia uma nova) e registra o fingerprint. */
    static async _publicar(client, guildId, painel) {
        let mensagemAtualizada = false;
        if (painel.config.painel_publico_msg_id) {
            try {
                const msg = await painel.canal.messages.fetch(painel.config.painel_publico_msg_id);
                if (msg) {
                    await msg.edit({ components: [painel.container], flags: discord_js_1.MessageFlags.IsComponentsV2 });
                    mensagemAtualizada = true;
                    logger_1.logger.info(`[PAINEL] Mensagem existente #${painel.config.painel_publico_msg_id} atualizada com sucesso.`);
                }
            }
            catch {
                // Se não encontrou a mensagem antiga (ex: foi apagada), cria uma nova
                logger_1.logger.info('[PAINEL] Mensagem antiga não encontrada. Publicando uma nova mensagem de painel...');
            }
        }
        if (!mensagemAtualizada) {
            const novaMsg = await painel.canal.send({ components: [painel.container], flags: discord_js_1.MessageFlags.IsComponentsV2 });
            await configRepository_1.ConfigRepository.atualizarConfig(guildId, guildId === env_1.env.DISCORD_GUILD_VANTUS_ID ? { painel_vantus_msg_id: novaMsg.id } : { painel_publico_msg_id: novaMsg.id });
            logger_1.logger.info(`[PAINEL] Novo painel publicado com sucesso! ID da mensagem: ${novaMsg.id}`);
        }
        this.ultimaDescricao.set(guildId, painel.description);
    }
    /**
     * Auto-atualização: recalcula o painel e republica APENAS se algo mudou
     * (vaga expirada pela antecedência, virada de data, mudança de status de horário).
     * Também republica se a mensagem do painel foi apagada do canal (auto-cura).
     */
    static async atualizarPainelSeNecessario(client, guildId) {
        try {
            const painel = await this.montarPainel(client, guildId);
            if (!painel)
                return false;
            const descricao = painel.description;
            const anterior = this.ultimaDescricao.get(guildId);
            if (anterior !== undefined && anterior === descricao) {
                // Conteúdo idêntico: não reedita a mensagem à toa. Verifica apenas
                // se a mensagem ainda existe no canal (auto-cura se foi apagada).
                if (painel.config.painel_publico_msg_id) {
                    const existe = await painel.canal.messages.fetch(painel.config.painel_publico_msg_id)
                        .then(() => true)
                        .catch(() => false);
                    if (!existe) {
                        logger_1.logger.info('[PAINEL] Mensagem do painel não encontrada no canal. Republicando...');
                        await this._publicar(client, guildId, painel);
                        return true;
                    }
                }
                return false;
            }
            await this._publicar(client, guildId, painel);
            return true;
        }
        catch (err) {
            logger_1.logger.error('[PAINEL] Erro na auto-atualização do painel público:', err);
            return false;
        }
    }
    /**
     * Inicia a verificação periódica do painel público (padrão: a cada 1 minuto).
     * Idempotente por guild: chamar duas vezes não cria dois timers.
     */
    static iniciarAutoAtualizacao(client, guildId, intervaloMs = 60000) {
        if (!guildId || this.autoTimerAtivo.has(guildId))
            return;
        const timer = setInterval(() => {
            this.atualizarPainelSeNecessario(client, guildId).catch(() => null);
        }, intervaloMs);
        timer.unref(); // o timer sozinho não mantém o processo vivo
        this.autoTimerAtivo.add(guildId);
    }
}
exports.PainelService = PainelService;
//# sourceMappingURL=painelService.js.map
