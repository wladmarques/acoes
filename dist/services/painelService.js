"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PainelService = void 0;
const acoesRepository_1 = require("../database/repositories/acoesRepository");
const horariosRepository_1 = require("../database/repositories/horariosRepository");
const gradeRepository_1 = require("../database/repositories/gradeRepository");
const configRepository_1 = require("../database/repositories/configRepository");
const painelEmbed_1 = require("../discord/embeds/painelEmbed");
const logger_1 = require("../utils/logger");
class PainelService {
    /**
     * Publica ou edita a mensagem persistente do painel público no canal configurado.
     */
    static async publicarOuAtualizarPainel(client, guildId) {
        try {
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            if (!config.canal_painel_publico_id) {
                logger_1.logger.warn(`[PAINEL] Canal do painel público não configurado na Guild ${guildId}.`);
                return false;
            }
            const canal = await client.channels.fetch(config.canal_painel_publico_id).catch(() => null);
            if (!canal || !(canal.isTextBased() && 'messages' in canal && canal.isSendable())) {
                logger_1.logger.error(`[PAINEL] Canal ${config.canal_painel_publico_id} não é de texto ou bot não tem acesso.`);
                return false;
            }
            const acoes = await acoesRepository_1.AcoesRepository.listarAtivas();
            const horarios = await horariosRepository_1.HorariosRepository.listarParaJogadores(config);
            const { embed, components } = painelEmbed_1.PainelEmbedBuilder.buildPainelPrincipal(acoes, horarios, config, await gradeRepository_1.GradeRepository.listar());
            let mensagemAtualizada = false;
            if (config.painel_publico_msg_id) {
                try {
                    const msg = await canal.messages.fetch(config.painel_publico_msg_id);
                    if (msg) {
                        await msg.edit({ embeds: [embed], components: components });
                        mensagemAtualizada = true;
                        logger_1.logger.info(`[PAINEL] Mensagem existente #${config.painel_publico_msg_id} atualizada com sucesso.`);
                    }
                }
                catch {
                    // Se não encontrou a mensagem antiga (ex: foi apagada), cria uma nova
                    logger_1.logger.info('[PAINEL] Mensagem antiga não encontrada. Publicando uma nova mensagem de painel...');
                }
            }
            if (!mensagemAtualizada) {
                const novaMsg = await canal.send({ embeds: [embed], components: components });
                await configRepository_1.ConfigRepository.atualizarConfig(guildId, { painel_publico_msg_id: novaMsg.id });
                logger_1.logger.info(`[PAINEL] Novo painel publicado com sucesso! ID da mensagem: ${novaMsg.id}`);
            }
            return true;
        }
        catch (err) {
            logger_1.logger.error('[PAINEL] Erro ao publicar ou atualizar painel público:', err);
            return false;
        }
    }
}
exports.PainelService = PainelService;
//# sourceMappingURL=painelService.js.map