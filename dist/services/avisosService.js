"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AvisosService = exports.MODAL_AVISO = exports.BOTAO_NOVO_AVISO = void 0;
const mutex_1 = require("../utils/mutex");
const discord_js_1 = require("discord.js");
const connection_1 = require("../database/connection");
const configRepository_1 = require("../database/repositories/configRepository");
const auditoriaRepository_1 = require("../database/repositories/auditoriaRepository");
const constants_1 = require("../config/constants");
const logger_1 = require("../utils/logger");
exports.BOTAO_NOVO_AVISO = 'avisos_novo';
exports.MODAL_AVISO = 'modal_aviso';
class AvisosService {
    /** Embed fixo do canal de painel de avisos (com o botão "Enviar Aviso"). */
    static montarPainel(canalAvisosId) {
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PADRAO)
            .setTitle('📢 CENTRAL DE AVISOS DA POLÍCIA')
            .setDescription(`Use o botão abaixo para publicar um **aviso oficial** ${canalAvisosId ? `no canal <#${canalAvisosId}>` : 'no canal de avisos'}.\n\n` +
            `**Como funciona:**\n` +
            `1️⃣ Clique em **📢 Enviar Aviso**.\n` +
            `2️⃣ Preencha o título e a mensagem.\n` +
            `3️⃣ Se quiser, escolha quem será marcado e **anexe uma imagem**.\n` +
            `4️⃣ Envie — o aviso é publicado na hora com o seu nome.\n\n` +
            `🔒 Somente membros da Polícia podem enviar avisos. Todos os envios ficam registrados na auditoria.`)
            .setFooter({ text: 'Polícia • Sistema de Ações VANTUS' });
        const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(exports.BOTAO_NOVO_AVISO).setLabel('Enviar Aviso').setEmoji('📢').setStyle(discord_js_1.ButtonStyle.Primary));
        return { embeds: [embed], components: [row] };
    }
    /** Publica (ou atualiza) o embed do painel de avisos no canal configurado. */
    static async publicarOuAtualizarPainel(client, guildId) {
        try {
            const config = await configRepository_1.ConfigRepository.obterConfig(guildId);
            if (!config.canal_painel_avisos_id) {
                logger_1.logger.warn('[AVISOS] Canal do painel de avisos não configurado.');
                return false;
            }
            const canal = await client.channels.fetch(config.canal_painel_avisos_id).catch(() => null);
            if (!canal || !(canal.isTextBased() && 'messages' in canal && canal.isSendable())) {
                logger_1.logger.error(`[AVISOS] Canal ${config.canal_painel_avisos_id} não encontrado ou sem acesso de texto.`);
                return false;
            }
            const conteudo = this.montarPainel(config.canal_avisos_policia_id);
            if (config.painel_avisos_msg_id) {
                const msg = await canal.messages.fetch(config.painel_avisos_msg_id).catch(() => null);
                if (msg) {
                    await msg.edit(conteudo);
                    return true;
                }
            }
            const nova = await canal.send(conteudo);
            await configRepository_1.ConfigRepository.atualizarConfig(guildId, { painel_avisos_msg_id: nova.id });
            logger_1.logger.info(`[AVISOS] Painel de avisos publicado (mensagem ${nova.id}).`);
            return true;
        }
        catch (err) {
            logger_1.logger.error('[AVISOS] Erro ao publicar painel de avisos:', err);
            return false;
        }
    }
    /** Formulário do aviso (título, mensagem, menção e imagem opcional). */
    static montarModal() {
        return new discord_js_1.ModalBuilder()
            .setCustomId(exports.MODAL_AVISO)
            .setTitle('📢 Enviar Aviso da Polícia')
            .addLabelComponents(new discord_js_1.LabelBuilder()
            .setLabel('Título do aviso')
            .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('titulo').setStyle(discord_js_1.TextInputStyle.Short).setMinLength(3).setMaxLength(100).setRequired(true)), new discord_js_1.LabelBuilder()
            .setLabel('Mensagem')
            .setTextInputComponent(new discord_js_1.TextInputBuilder()
            .setCustomId('mensagem')
            .setStyle(discord_js_1.TextInputStyle.Paragraph)
            .setPlaceholder('Escreva o aviso completo...')
            .setMinLength(5)
            .setMaxLength(3500)
            .setRequired(true)), new discord_js_1.LabelBuilder()
            .setLabel('Marcar no aviso')
            .setStringSelectMenuComponent(new discord_js_1.StringSelectMenuBuilder()
            .setCustomId('mencao')
            .setPlaceholder('Ninguém (padrão)')
            .setRequired(false)
            .addOptions(new discord_js_1.StringSelectMenuOptionBuilder().setLabel('Ninguém').setValue('NENHUMA').setEmoji('🔕').setDefault(true), new discord_js_1.StringSelectMenuOptionBuilder().setLabel('Cargo da Polícia').setValue('POLICIA').setEmoji('👮'), new discord_js_1.StringSelectMenuOptionBuilder().setLabel('@everyone').setValue('EVERYONE').setEmoji('📣'), new discord_js_1.StringSelectMenuOptionBuilder().setLabel('@here (quem está online)').setValue('HERE').setEmoji('🟢'))), new discord_js_1.LabelBuilder()
            .setLabel('Imagem (opcional)')
            .setDescription('Anexe uma imagem PNG, JPG, GIF ou WEBP de até 8 MB.')
            .setFileUploadComponent(new discord_js_1.FileUploadBuilder().setCustomId('imagem').setMinValues(0).setMaxValues(1).setRequired(false)));
    }
    /** Monta a mensagem do aviso (conteúdo de menção + embed). Função pura, usada também nos testes. */
    static montarMensagemAviso(d) {
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.ADMIN)
            .setAuthor({ name: `👮 ${d.policialNome}`, iconURL: d.policialAvatarUrl || undefined })
            .setTitle(`📢 ${d.titulo}`.slice(0, 256))
            .setDescription(d.mensagem.slice(0, 4000))
            .setFooter({ text: `Aviso oficial publicado por ${d.policialNome}`.slice(0, 2048) })
            .setTimestamp();
        if (d.nomeImagem)
            embed.setImage(`attachment://${d.nomeImagem}`);
        let content;
        let allowedMentions = { parse: [] };
        if (d.mencao === 'POLICIA' && d.cargoPoliciaId) {
            content = `<@&${d.cargoPoliciaId}>`;
            allowedMentions = { roles: [d.cargoPoliciaId] };
        }
        else if (d.mencao === 'EVERYONE') {
            content = '@everyone';
            allowedMentions = { parse: ['everyone'] };
        }
        else if (d.mencao === 'HERE') {
            content = '@here';
            allowedMentions = { parse: ['everyone'] };
        }
        return { content, embeds: [embed], allowedMentions };
    }
    /** Registra o aviso no banco e na auditoria. */
    static async registrar(d) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const r = await db.run(`INSERT INTO avisos_policia (policial_id, policial_tag, titulo, mensagem, mencao, com_imagem, canal_id, mensagem_id, criado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [d.policialId, d.policialNome, d.titulo, d.mensagem, d.mencao, d.nomeImagem ? 1 : 0, d.canalId, d.mensagemId, new Date().toISOString()]);
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: d.policialId,
                    usuario_tag: d.policialNome,
                    operacao: 'PUBLICAR_AVISO_POLICIA',
                    entidade: 'avisos_policia',
                    entidade_id: String(r.lastID),
                    estado_posterior: JSON.stringify({ titulo: d.titulo, mencao: d.mencao, imagem: !!d.nomeImagem }),
                    justificativa: `Aviso "${d.titulo}" publicado no canal ${d.canalId}`
                });
                await db.run('COMMIT;');
                return r.lastID;
            }
            catch (err) {
                await db.run('ROLLBACK;').catch(() => null);
                throw err;
            }
        });
    }
    static async listarRecentes(limite = 50) {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM avisos_policia ORDER BY id DESC LIMIT ?', [limite]);
    }
}
exports.AvisosService = AvisosService;
//# sourceMappingURL=avisosService.js.map