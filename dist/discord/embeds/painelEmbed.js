"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PainelEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
/** Identidade da cidade no rodapé (mantida entre o painel público e o fluxo V2). */
const IDENTIDADE = 'Agendamento de Ações | VANTUS © 2026 Todos os direitos reservados';
class PainelEmbedBuilder {
    static getPorteEmoji(porte) {
        switch (porte) {
            case 'GRANDE':
                return '🔴';
            case 'PEQUENO':
                return '🟢';
            case 'MEDIO':
            default:
                return '🟡';
        }
    }
    static getPorteLabel(porte) {
        switch (porte) {
            case 'GRANDE':
                return 'Grande Porte';
            case 'PEQUENO':
                return 'Pequeno Porte';
            case 'MEDIO':
            default:
                return 'Médio Porte';
        }
    }
    /**
     * CARD PÚBLICO V2 — minimalista (referência 1.png):
     *   título "Sistema de Agendamento de Ações" + passos numerados +
     *   ÚNICO botão "Agendar Ação" (abre o fluxo passo a passo) +
     *   "Minhas Solicitações" e "Atualizar" mantidos abaixo.
     *
     * As informações de vagas/janela saíram do card e foram para dentro do
     * fluxo de passos (decisão de design). O logo é o avatar do bot (opts.avatarUrl)
     * — automaticamente atualizado, sem URL para manter no painel web.
     *
     * @param opts.avatarUrl URL do avatar do bot (logo da cidade no card).
     */
    static buildPainelPrincipal(acoes, horarios, config, grade = [], opts = {}) {
        const marcacaoAtiva = Number(config?.marcar_acoes_no_discord ?? 1) === 1;
        const SEPARADOR = '──────────────────────────';
        const descricao = [
            '1. Clique em **Agendar Ação**.',
            '2. Escolha o tipo de ação.',
            '3. Escolha a ação.',
            '4. Escolha o horário.',
            '5. Informe os dados (pessoas e reféns).',
            '6. Aguarde a aprovação da polícia.',
            '',
            SEPARADOR,
            marcacaoAtiva
                ? 'Consulte as regras de cada ação e agende em poucos cliques.'
                : '🚫 **AGENDAMENTOS PAUSADOS** — não é possível marcar ações no momento. O painel segue aberto para consulta.'
        ].join('\n');
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle('Sistema de Agendamento de Ações')
            .setDescription(descricao)
            .setFooter({ text: IDENTIDADE });
        // Logo da cidade = avatar do bot (thumbnail, canto superior direito do card)
        if (typeof opts?.avatarUrl === 'string' && opts.avatarUrl) {
            embed.setThumbnail(opts.avatarUrl);
        }
        const components = [];
        // Linha 1: ÚNICO botão principal — inicia o fluxo V2 passo a passo
        components.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('agendar_iniciar')
            .setLabel('Agendar Ação')
            .setEmoji('📅')
            .setStyle(discord_js_1.ButtonStyle.Secondary)
            .setDisabled(!marcacaoAtiva)));
        // Linha 2: botões de consulta mantidos do painel antigo
        components.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('painel_meus_pedidos')
            .setLabel('Minhas Solicitações')
            .setEmoji('📋')
            .setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder()
            .setCustomId('painel_atualizar')
            .setLabel('Atualizar Painel')
            .setEmoji('🔄')
            .setStyle(discord_js_1.ButtonStyle.Secondary)));
        return { embed, components };
    }
}
exports.PainelEmbedBuilder = PainelEmbedBuilder;
//# sourceMappingURL=painelEmbed.js.map
