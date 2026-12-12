"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const painelService_1 = require("../../services/painelService");
const gradeService_1 = require("../../services/gradeService");
const avisosService_1 = require("../../services/avisosService");
const configRepository_1 = require("../../database/repositories/configRepository");
const permissions_1 = require("../../utils/permissions");
const constants_1 = require("../../config/constants");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('configurar')
    .setDescription('Configuração geral do bot (Cargos, Canais e Parâmetros)')
    // SUBCOMMAND: CARGOS
    .addSubcommand(sub => sub
    .setName('cargos')
    .setDescription('Configura os cargos autorizados do servidor')
    .addRoleOption(opt => opt.setName('cargo_policia').setDescription('Cargo dos policiais autorizados a avaliar ações').setRequired(false))
    .addRoleOption(opt => opt.setName('cargo_admin').setDescription('Cargo da staff/administração com controle total').setRequired(false))
    .addRoleOption(opt => opt.setName('cargo_ilegal').setDescription('Cargo dos ilegais — mencionado no aviso de horário disponível').setRequired(false)))
    // SUBCOMMAND: CANAIS
    .addSubcommand(sub => sub
    .setName('canais')
    .setDescription('Configura os canais de texto do sistema')
    .addChannelOption(opt => opt.setName('painel_publico').setDescription('Canal onde o painel de ações ficará fixado').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false))
    .addChannelOption(opt => opt.setName('solicitacoes_policia').setDescription('Canal privado da polícia para aprovação/rejeição').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false))
    .addChannelOption(opt => opt.setName('notificacoes_decisoes').setDescription('Canal onde são anunciadas as ações aprovadas').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false))
    .addChannelOption(opt => opt.setName('horarios_livres').setDescription('Canal onde são anunciados horários disponíveis novamente').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false))
    .addChannelOption(opt => opt.setName('logs_auditoria').setDescription('Canal interno para logs de auditoria').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false))
    .addChannelOption(opt => opt.setName('acoes_negadas').setDescription('Canal onde as ações negadas são anunciadas marcando o jogador').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(false))
    .addChannelOption(opt => opt.setName('painel_avisos').setDescription('Canal do embed com o botão "Enviar Aviso" da Polícia').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false))
    .addChannelOption(opt => opt.setName('avisos_policia').setDescription('Canal onde os avisos da Polícia são publicados').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(false)))
    // SUBCOMMAND: PARAMETROS
    .addSubcommand(sub => sub
    .setName('parametros')
    .setDescription('Configura parâmetros de regras de agendamento e limites diários')
    .addStringOption(opt => opt.setName('timezone').setDescription('Fuso horário oficial (padrão: America/Belem)').setRequired(false))
    .addIntegerOption(opt => opt.setName('antecedencia_minutos').setDescription('Antecedência mínima para agendar (em minutos)').setRequired(false))
    .addIntegerOption(opt => opt.setName('max_dias').setDescription('Máximo de dias no futuro para permitir agendamentos').setRequired(false))
    .addIntegerOption(opt => opt.setName('intervalo_acoes').setDescription('Intervalo mínimo entre ações (em minutos)').setRequired(false))
    .addIntegerOption(opt => opt.setName('limite_grande').setDescription('Máximo de ações de GRANDE porte por dia (ex: 1)').setRequired(false))
    .addIntegerOption(opt => opt.setName('limite_medio').setDescription('Máximo de ações de MÉDIO porte por dia (ex: 2)').setRequired(false))
    .addIntegerOption(opt => opt.setName('limite_total').setDescription('Máximo total de ações por dia (ex: 3)').setRequired(false))
    .addIntegerOption(opt => opt
    .setName('grade_dias')
    .setDescription('Grade diária: abrir vagas de hoje + quantos dias (0 = só hoje, padrão 1)')
    .setMinValue(0)
    .setMaxValue(14)
    .setRequired(false))
    .addBooleanOption(opt => opt.setName('somente_hoje').setDescription('Jogadores só podem marcar ações para o dia de hoje? (padrão: sim)').setRequired(false))
    .addIntegerOption(opt => opt
    .setName('apagar_mensagens_seg')
    .setDescription('Apagar mensagens privadas do painel após X segundos sem uso (0 = nunca, padrão 60)')
    .setMinValue(0)
    .setMaxValue(840)
    .setRequired(false)))
    // SUBCOMMAND: STATUS
    .addSubcommand(sub => sub
    .setName('status')
    .setDescription('Exibe a configuração atual completa do servidor'));
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
    if (!isAdmin) {
        await interaction.reply({
            content: `${constants_1.EMOJIS.ERRO} Apenas administradores autorizados podem alterar as configurações do sistema.`,
            flags: discord_js_1.MessageFlags.Ephemeral
        });
        return;
    }
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    if (sub === 'cargos') {
        const cargoPol = interaction.options.getRole('cargo_policia');
        const cargoAdm = interaction.options.getRole('cargo_admin');
        const cargoIl = interaction.options.getRole('cargo_ilegal');
        const update = {};
        if (cargoPol)
            update.cargo_policia_id = cargoPol.id;
        if (cargoAdm)
            update.cargo_admin_id = cargoAdm.id;
        if (cargoIl)
            update.cargo_ilegal_id = cargoIl.id;
        if (Object.keys(update).length === 0) {
            await interaction.editReply({ content: '⚠️ Nenhum cargo foi informado para atualização.' });
            return;
        }
        await configRepository_1.ConfigRepository.atualizarConfig(guild.id, update);
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Cargos atualizados com sucesso!` });
        return;
    }
    if (sub === 'canais') {
        const chPainel = interaction.options.getChannel('painel_publico');
        const chPol = interaction.options.getChannel('solicitacoes_policia');
        const chDec = interaction.options.getChannel('notificacoes_decisoes');
        const chHor = interaction.options.getChannel('horarios_livres');
        const chLog = interaction.options.getChannel('logs_auditoria');
        const chNeg = interaction.options.getChannel('acoes_negadas');
        const chPainelAv = interaction.options.getChannel('painel_avisos');
        const chAvisos = interaction.options.getChannel('avisos_policia');
        const update = {};
        if (chPainel)
            update.canal_painel_publico_id = chPainel.id;
        if (chPol)
            update.canal_solicitacoes_policia_id = chPol.id;
        if (chDec)
            update.canal_notificacoes_decisoes_id = chDec.id;
        if (chHor)
            update.canal_horarios_livres_id = chHor.id;
        if (chLog)
            update.canal_logs_id = chLog.id;
        if (chNeg)
            update.canal_acoes_negadas_id = chNeg.id;
        if (chPainelAv)
            update.canal_painel_avisos_id = chPainelAv.id;
        if (chAvisos)
            update.canal_avisos_policia_id = chAvisos.id;
        if (Object.keys(update).length === 0) {
            await interaction.editReply({ content: '⚠️ Nenhum canal foi informado para atualização.' });
            return;
        }
        await configRepository_1.ConfigRepository.atualizarConfig(guild.id, update);
        if (chPainelAv || chAvisos) {
            // Republica o painel de avisos no canal novo (ou atualiza o texto com o novo canal de destino)
            if (chPainelAv)
                await configRepository_1.ConfigRepository.atualizarConfig(guild.id, { painel_avisos_msg_id: null });
            await avisosService_1.AvisosService.publicarOuAtualizarPainel(interaction.client, guild.id);
        }
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Canais atualizados com sucesso!` });
        return;
    }
    if (sub === 'parametros') {
        const tz = interaction.options.getString('timezone');
        const ant = interaction.options.getInteger('antecedencia_minutos');
        const maxD = interaction.options.getInteger('max_dias');
        const intA = interaction.options.getInteger('intervalo_acoes');
        const limG = interaction.options.getInteger('limite_grande');
        const limM = interaction.options.getInteger('limite_medio');
        const limT = interaction.options.getInteger('limite_total');
        const gradeDias = interaction.options.getInteger('grade_dias');
        const somenteHoje = interaction.options.getBoolean('somente_hoje');
        const apagarSeg = interaction.options.getInteger('apagar_mensagens_seg');
        const update = {};
        if (tz)
            update.timezone = tz.trim();
        if (ant !== null)
            update.antecedencia_minima_minutos = ant;
        if (maxD !== null)
            update.max_dias_agendamento = maxD;
        if (intA !== null)
            update.intervalo_min_acoes_minutos = intA;
        if (limG !== null)
            update.max_acoes_grande_dia = limG;
        if (limM !== null)
            update.max_acoes_medio_dia = limM;
        if (limT !== null)
            update.max_acoes_total_dia = limT;
        if (gradeDias !== null)
            update.grade_dias_antecedencia = gradeDias;
        if (somenteHoje !== null)
            update.agendamento_somente_hoje = somenteHoje ? 1 : 0;
        if (apagarSeg !== null)
            update.tempo_mensagens_efemeras_seg = apagarSeg;
        if (Object.keys(update).length === 0) {
            await interaction.editReply({ content: '⚠️ Nenhum parâmetro foi informado para alteração.' });
            return;
        }
        await configRepository_1.ConfigRepository.atualizarConfig(guild.id, update);
        await gradeService_1.GradeService.sincronizar(guild.id).catch(() => null);
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id).catch(() => null);
        const notaAntecedencia = ant !== null ? '\n⚠️ Obs.: a "antecedência mínima" geral deixou de ser usada no agendamento. A antecedência por porte (Pequeno/Médio/Grande) é configurada no Painel Web.' : '';
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Parâmetros operacionais e limites diários atualizados com sucesso!${notaAntecedencia}` });
        return;
    }
    if (sub === 'status') {
        const cfg = await configRepository_1.ConfigRepository.obterConfig(guild.id);
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.ADMIN)
            .setTitle(`⚙️ CONFIGURAÇÃO ATUAL DO SERVIDOR — ${guild.name}`)
            .setDescription('Confira abaixo as vinculações de cargos, canais e regras do bot:')
            .addFields({
            name: '🛡️ Cargos de Permissão',
            value: `• Polícia: ${cfg.cargo_policia_id ? `<@&${cfg.cargo_policia_id}>` : '*Não configurado*'}\n• Administrador: ${cfg.cargo_admin_id ? `<@&${cfg.cargo_admin_id}>` : '*Não configurado*'}`,
            inline: false
        }, {
            name: '📢 Canais Vinculados',
            value: `• Painel Público: ${cfg.canal_painel_publico_id ? `<#${cfg.canal_painel_publico_id}>` : '*Não configurado*'}\n` +
                `• Solicitações Polícia: ${cfg.canal_solicitacoes_policia_id ? `<#${cfg.canal_solicitacoes_policia_id}>` : '*Não configurado*'}\n` +
                `• Notificações de Decisões: ${cfg.canal_notificacoes_decisoes_id ? `<#${cfg.canal_notificacoes_decisoes_id}>` : '*Não configurado*'}\n` +
                `• Horários Liberados: ${cfg.canal_horarios_livres_id ? `<#${cfg.canal_horarios_livres_id}>` : '*Não configurado*'}\n` +
                `• Logs Administrativos: ${cfg.canal_logs_id ? `<#${cfg.canal_logs_id}>` : '*Não configurado*'}\n` +
                `• Ações Negadas: ${cfg.canal_acoes_negadas_id ? `<#${cfg.canal_acoes_negadas_id}>` : '*Não configurado*'}\n` +
                `• Painel de Avisos (botão): ${cfg.canal_painel_avisos_id ? `<#${cfg.canal_painel_avisos_id}>` : '*Não configurado*'}\n` +
                `• Avisos da Polícia: ${cfg.canal_avisos_policia_id ? `<#${cfg.canal_avisos_policia_id}>` : '*Não configurado*'}`,
            inline: false
        }, {
            name: '⏱️ Regras Operacionais',
            value: `• Fuso Horário: \`${cfg.timezone}\`\n` +
                `• Antecedência Mínima: 🟢 **${cfg.antecedencia_pequeno_minutos ?? 30} min** (Pequeno) • 🟡 **${cfg.antecedencia_medio_minutos ?? 60} min** (Médio) • 🔴 **${cfg.antecedencia_grande_minutos ?? 60} min** (Grande)\n` +
                `• Limite de Agendamento Futuro: **${cfg.max_dias_agendamento} dias**\n` +
                `• Grade Diária: vagas abertas para **hoje + ${cfg.grade_dias_antecedencia ?? 1} dia(s)**\n` +
                `• Agendamento: **${Number(cfg.agendamento_somente_hoje ?? 1) === 1 ? 'somente para o dia de hoje' : 'qualquer dia permitido'}**\n` +
                `• Mensagens privadas do painel: **${Number(cfg.tempo_mensagens_efemeras_seg ?? 60) > 0 ? `apagadas após ${cfg.tempo_mensagens_efemeras_seg}s sem uso` : 'não são apagadas'}**\n` +
                `• Intervalo Mínimo Entre Ações: **${cfg.intervalo_min_acoes_minutos} minutos**`,
            inline: false
        }, {
            name: '📊 Limites Diários por Porte',
            value: `• 🔴 Grande Porte: **${cfg.max_acoes_grande_dia ?? 1} / dia**\n` +
                `• 🟡 Médio Porte: **${cfg.max_acoes_medio_dia ?? 2} / dia**\n` +
                `• 🌐 Total Geral: **${cfg.max_acoes_total_dia ?? 3} / dia**`,
            inline: false
        })
            .setFooter({ text: 'Altere os valores usando /configurar cargos, /configurar canais, /configurar parametros ou no Painel Web (antecedência por porte)' })
            .setTimestamp();
        await interaction.editReply({ embeds: [embed] });
    }
}
//# sourceMappingURL=configurar.js.map