"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PainelEmbedBuilder = void 0;
const discord_js_1 = require("discord.js");
const emojiCodes_1 = require("../../utils/emojiCodes");
/** Identidade da cidade no rodapé (mantida entre o painel público e o fluxo V2). */
const IDENTIDADE = 'Agendamento de Ações | VANTUS © 2026 Todos os direitos reservados';
class PainelEmbedBuilder {
    static getPorteEmoji(porte) {
        switch (porte) {
            case 'GRANDE':
                return emojiCodes_1.E('porte_grande');
            case 'PEQUENO':
                return emojiCodes_1.E('porte_pequeno');
            case 'MEDIO':
            default:
                return emojiCodes_1.E('porte_medio');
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
     * CARD PÚBLICO V2 — Components v2 (Container): TUDO dentro do card,
     * inclusive os botões (estilo da referência 1.png).
     *
     *   Título "Sistema de Agendamento de Ações" + passos numerados +
     *   logo (avatar do bot, canto superior direito) +
     *   ÚNICO botão "Agendar Ação" + "Minhas Solicitações" e "Atualizar".
     *
     * @param opts.avatarUrl URL do avatar do bot (logo da cidade no card).
     * @returns {{ container: ContainerBuilder, description: string }}
     *   (description é o texto do card, usado como fingerprint do auto-refresh)
     */
    static buildPainelPrincipal(acoes, horarios, config, grade = [], opts = {}) {
        const marcacaoAtiva = Number(config?.marcar_acoes_no_discord ?? 1) === 1;
        const avatar = typeof opts?.avatarUrl === 'string' && opts.avatarUrl ? opts.avatarUrl : null;
        const textoCard = [
            '**Sistema de Agendamento de Ações**',
            '',
            '1. Clique em **Agendar Ação**.',
            '2. Escolha o tipo de ação.',
            '3. Escolha a ação.',
            '4. Escolha o horário.',
            '5. Informe os dados (pessoas e reféns).',
            '6. Aguarde a aprovação da polícia.',
            '',
            marcacaoAtiva
                ? 'Consulte as regras de cada ação e agende em poucos cliques.'
                : '🚫 **AGENDAMENTOS PAUSADOS** — não é possível marcar ações no momento. O painel segue aberto para consulta.'
        ].join('\n');
        const container = new discord_js_1.ContainerBuilder().setAccentColor(0xEF4444);
        // Bloco principal: passos à esquerda + logo (avatar do bot) no canto superior direito
        if (avatar) {
            container.addSectionComponents(new discord_js_1.SectionBuilder()
                .addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(textoCard))
                .setThumbnailAccessory(new discord_js_1.ThumbnailBuilder().setURL(avatar)));
        }
        else {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(textoCard));
        }
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder().setDivider(true).setSpacing(2));
        // Linha 1: ÚNICO botão principal — inicia o fluxo V2 passo a passo
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('agendar_iniciar')
            .setLabel('Agendar Ação')
            .setEmoji(emojiCodes_1.E('calendario'))
            .setStyle(discord_js_1.ButtonStyle.Secondary)
            .setDisabled(!marcacaoAtiva)));
        // Linha 2: botões de consulta mantidos do painel antigo
        container.addActionRowComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
            .setCustomId('painel_meus_pedidos')
            .setLabel('Minhas Solicitações')
            .setEmoji(emojiCodes_1.E('clipboard'))
            .setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder()
            .setCustomId('painel_atualizar')
            .setLabel('Atualizar Painel')
            .setEmoji(emojiCodes_1.E('refresh'))
            .setStyle(discord_js_1.ButtonStyle.Secondary)));
        // Identidade da cidade no rodapé do card
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(`*${IDENTIDADE}*`));
        return { container, description: textoCard };
    }
}
exports.PainelEmbedBuilder = PainelEmbedBuilder;
//# sourceMappingURL=painelEmbed.js.map
