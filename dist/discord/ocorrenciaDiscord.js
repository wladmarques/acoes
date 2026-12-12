"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TAMANHO_MAX_IMAGEM = exports.PREFIXO_MODAL_OCORRENCIA = exports.PREFIXO_BOTAO_OCORRENCIA = exports.PREFIXO_BOTAO_CANCELAR_POLICIA = exports.PREFIXO_BOTAO_CONFIRMAR_POLICIA = exports.PREFIXO_BOTAO_VOLTAR_POLICIA = void 0;
exports.botaoRegistrarOcorrencia = botaoRegistrarOcorrencia;
exports.botaoCancelarAcaoPolicia = botaoCancelarAcaoPolicia;
exports.linhaAprovacaoPolicia = linhaAprovacaoPolicia;
exports.linhaConfirmarCancelamentoPolicia = linhaConfirmarCancelamentoPolicia;
exports.modalOcorrencia = modalOcorrencia;
exports.validarImagem = validarImagem;
exports.nomeArquivoSeguro = nomeArquivoSeguro;
exports.embedOcorrencia = embedOcorrencia;
exports.embedAprovacaoCancelada = embedAprovacaoCancelada;
exports.linhaBotaoCancelada = linhaBotaoCancelada;
const discord_js_1 = require("discord.js");
const ocorrenciaService_1 = require("../services/ocorrenciaService");
const constants_1 = require("../config/constants");
const timeUtils_1 = require("../utils/timeUtils");
exports.PREFIXO_BOTAO_OCORRENCIA = 'ocorrencia_registrar_';
exports.PREFIXO_BOTAO_CANCELAR_POLICIA = 'policia_cancelar_acao_';
exports.PREFIXO_BOTAO_CONFIRMAR_POLICIA = 'policia_confirmar_cancelar_acao_';
exports.PREFIXO_BOTAO_VOLTAR_POLICIA = 'policia_voltar_cancelar_acao_';
exports.PREFIXO_MODAL_OCORRENCIA = 'modal_ocorrencia_';
const TIPOS_IMAGEM = /^image\/(png|jpe?g|gif|webp)$/i;
exports.TAMANHO_MAX_IMAGEM = 8 * 1024 * 1024; // 8 MB
/** Botão exibido na mensagem de ação aprovada. */
function botaoRegistrarOcorrencia(solicitacaoId) {
    return new discord_js_1.ButtonBuilder()
        .setCustomId(`${exports.PREFIXO_BOTAO_OCORRENCIA}${solicitacaoId}`)
        .setLabel('Registrar Ocorrência')
        .setEmoji('🚨')
        .setStyle(discord_js_1.ButtonStyle.Danger);
}
/** Botão exibido ao lado de "Registrar Ocorrência" no cartão da polícia: cancela a ação aprovada. */
function botaoCancelarAcaoPolicia(solicitacaoId) {
    return new discord_js_1.ButtonBuilder()
        .setCustomId(`${exports.PREFIXO_BOTAO_CANCELAR_POLICIA}${solicitacaoId}`)
        .setLabel('Cancelar Ação')
        .setEmoji('❌')
        .setStyle(discord_js_1.ButtonStyle.Secondary);
}
/** Linha completa do cartão da polícia em ação APROVADA (ocorrência + cancelamento). */
function linhaAprovacaoPolicia(solicitacaoId) {
    return new discord_js_1.ActionRowBuilder().addComponents(botaoRegistrarOcorrencia(solicitacaoId), botaoCancelarAcaoPolicia(solicitacaoId));
}
/** Linha de confirmação do cancelamento pela Polícia (passo 1 → passo 2). */
function linhaConfirmarCancelamentoPolicia(solicitacaoId) {
    return new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
        .setCustomId(`${exports.PREFIXO_BOTAO_CONFIRMAR_POLICIA}${solicitacaoId}`)
        .setLabel('Confirmar cancelamento')
        .setEmoji('❌')
        .setStyle(discord_js_1.ButtonStyle.Danger), new discord_js_1.ButtonBuilder()
        .setCustomId(`${exports.PREFIXO_BOTAO_VOLTAR_POLICIA}${solicitacaoId}`)
        .setLabel('Voltar')
        .setEmoji('↩️')
        .setStyle(discord_js_1.ButtonStyle.Secondary));
}
/** Formulário (modal) da ocorrência: motivo, descrição, envolvidos e print opcional. */
function modalOcorrencia(solicitacaoId, acaoNome) {
    const titulo = `Ocorrência — ${acaoNome || `Ação #${solicitacaoId}`}`.slice(0, 45);
    return new discord_js_1.ModalBuilder()
        .setCustomId(`${exports.PREFIXO_MODAL_OCORRENCIA}${solicitacaoId}`)
        .setTitle(titulo)
        .addLabelComponents(new discord_js_1.LabelBuilder()
        .setLabel('Motivo da ocorrência')
        .setDescription('Se a ação ainda estiver aprovada, ela será CANCELADA.')
        .setStringSelectMenuComponent(new discord_js_1.StringSelectMenuBuilder()
        .setCustomId('tipo')
        .setPlaceholder('Selecione o motivo...')
        .setRequired(true)
        .addOptions(Object.keys(ocorrenciaService_1.TIPOS_OCORRENCIA).map(tipo => new discord_js_1.StringSelectMenuOptionBuilder()
        .setLabel(ocorrenciaService_1.TIPOS_OCORRENCIA[tipo].rotulo)
        .setDescription(ocorrenciaService_1.TIPOS_OCORRENCIA[tipo].descricao)
        .setValue(tipo)
        .setEmoji(ocorrenciaService_1.TIPOS_OCORRENCIA[tipo].emoji)))), new discord_js_1.LabelBuilder()
        .setLabel('Descrição do ocorrido')
        .setTextInputComponent(new discord_js_1.TextInputBuilder()
        .setCustomId('descricao')
        .setStyle(discord_js_1.TextInputStyle.Paragraph)
        .setPlaceholder('Conte o que aconteceu (horário, atitudes, regras descumpridas...)')
        .setMinLength(5)
        .setMaxLength(1000)
        .setRequired(true)), new discord_js_1.LabelBuilder()
        .setLabel('Envolvidos (opcional)')
        .setTextInputComponent(new discord_js_1.TextInputBuilder()
        .setCustomId('envolvidos')
        .setStyle(discord_js_1.TextInputStyle.Short)
        .setPlaceholder('Nomes/IDs dos envolvidos')
        .setMaxLength(300)
        .setRequired(false)), new discord_js_1.LabelBuilder()
        .setLabel('Print / prova (opcional)')
        .setDescription('Imagem PNG, JPG, GIF ou WEBP de até 8 MB.')
        .setFileUploadComponent(new discord_js_1.FileUploadBuilder().setCustomId('evidencia').setMinValues(0).setMaxValues(1).setRequired(false)));
}
/** Valida um anexo de imagem enviado pelo modal. Retorna mensagem de erro ou null se estiver ok. */
function validarImagem(anexo) {
    if (!anexo)
        return null;
    if (!TIPOS_IMAGEM.test(anexo.contentType || ''))
        return 'O arquivo enviado não é uma imagem válida (use PNG, JPG, GIF ou WEBP).';
    if ((anexo.size || 0) > exports.TAMANHO_MAX_IMAGEM)
        return 'A imagem é muito grande (máximo de 8 MB).';
    return null;
}
/** Nome de arquivo seguro para reenviar o anexo (mantém a extensão). */
function nomeArquivoSeguro(anexo, base) {
    const ext = (anexo.name?.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    return `${base}.${ext}`;
}
/** Embed publicado no canal de ações aprovadas ao registrar a ocorrência. */
function embedOcorrencia(oc, acaoCancelada, nomeArquivo) {
    const tipo = ocorrenciaService_1.TIPOS_OCORRENCIA[oc.tipo];
    const embed = new discord_js_1.EmbedBuilder()
        .setColor(constants_1.CORES.REJEITADO)
        .setTitle(`🚨 OCORRÊNCIA #${oc.id} — ${oc.acao_nome.toUpperCase()}`)
        .setDescription(acaoCancelada
        ? `A Polícia registrou uma ocorrência e a ação foi **CANCELADA**.`
        : `A Polícia registrou uma ocorrência nesta ação.`)
        .addFields({ name: '📅 Ação', value: `${timeUtils_1.TimeUtils.formatDatePtBr(oc.horario_data)} às ${oc.horario_hora_inicio}`, inline: true }, { name: '👤 Solicitante', value: `<@${oc.jogador_id}>`, inline: true }, { name: '👮 Registrada por', value: `${oc.policial_tag}`, inline: true }, { name: '⚠️ Motivo', value: `${tipo.emoji} **${tipo.rotulo}**`, inline: false }, { name: '📝 Descrição', value: oc.descricao.slice(0, 1024), inline: false })
        .setFooter({ text: `Solicitação #${oc.solicitacao_id} • Registro oficial da Polícia` })
        .setTimestamp(new Date(oc.criado_em));
    if (oc.envolvidos)
        embed.addFields({ name: '👥 Envolvidos', value: oc.envolvidos.slice(0, 1024), inline: false });
    if (nomeArquivo)
        embed.setImage(`attachment://${nomeArquivo}`);
    return embed;
}
/** Atualiza o embed da ação aprovada após a ocorrência. */
function embedAprovacaoCancelada(original, oc) {
    const tipo = ocorrenciaService_1.TIPOS_OCORRENCIA[oc.tipo];
    const titulo = (original.data.title || '').replace('🟢 AÇÃO APROVADA', '🔴 AÇÃO CANCELADA');
    const campos = (original.data.fields || []).filter(f => !f.name.includes('Status'));
    return original
        .setColor(constants_1.CORES.REJEITADO)
        .setTitle(titulo || `🔴 AÇÃO CANCELADA — ${oc.acao_nome.toUpperCase()}`)
        .setFields(...campos, { name: '🛡️ Status', value: `🔴 **Cancelada — Ocorrência #${oc.id}**\n${tipo.emoji} ${tipo.rotulo}`, inline: false });
}
function linhaBotaoCancelada(ocorrenciaId) {
    return new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
        .setCustomId(`ocorrencia_feita_${ocorrenciaId}`)
        .setLabel(`Cancelada — Ocorrência #${ocorrenciaId}`)
        .setEmoji('🚨')
        .setStyle(discord_js_1.ButtonStyle.Secondary)
        .setDisabled(true));
}
//# sourceMappingURL=ocorrenciaDiscord.js.map