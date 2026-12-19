'use strict';
const { EmbedBuilder } = require('discord.js');
const { ConfigRepository } = require('../database/repositories/configRepository');
const { SolicitacoesRepository } = require('../database/repositories/solicitacoesRepository');
const { logger } = require('../utils/logger');

/** Atualiza todos os espelhos conhecidos, independentemente do servidor onde ocorreu o cancelamento. */
async function sincronizarAprovacoesCanceladas(client, guildId, solicitacaoId) {
    const sol = await SolicitacoesRepository.buscarCompletaPorId(solicitacaoId);
    if (!sol || sol.status !== 'CANCELADA') return;
    const cfg = await ConfigRepository.obterConfig(guildId);
    const destinos = [
        [cfg.canal_notificacoes_decisoes_id, sol.mensagem_aprovacao_id],
        [cfg.canal_notificacoes_decisoes_guild_policia_id || cfg.canal_solicitacoes_policia_id, sol.mensagem_aprovacao_policia_id],
        [cfg.canal_aprovadas_vantus_id, sol.mensagem_aprovacao_vantus_id]
    ];
    const visitados = new Set();
    for (const [canalId, mensagemId] of destinos) {
        if (!canalId || !mensagemId || visitados.has(`${canalId}:${mensagemId}`)) continue;
        visitados.add(`${canalId}:${mensagemId}`);
        try {
            const canal = await client.channels.fetch(canalId);
            const mensagem = await canal.messages.fetch(mensagemId);
            const embed = mensagem.embeds?.[0] ? EmbedBuilder.from(mensagem.embeds[0]) : new EmbedBuilder();
            embed.setColor(0xE67E22).setTitle(`❌ AÇÃO CANCELADA — ${String(sol.acao_nome || 'AÇÃO').toUpperCase()}`.slice(0, 256))
                .setDescription(`A ação foi cancelada.\n\n**Motivo:** ${String(sol.motivo_cancelamento || 'Não informado').slice(0, 900)}`);
            await mensagem.edit({ embeds: [embed], components: [], allowedMentions: { parse: [] } });
        } catch (err) {
            logger.warn(`[APROVAÇÕES] Não foi possível atualizar ${canalId}/${mensagemId}: ${err.message}`);
        }
    }
}
module.exports = { sincronizarAprovacoesCanceladas };
