"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const acoesRepository_1 = require("../../database/repositories/acoesRepository");
const horariosRepository_1 = require("../../database/repositories/horariosRepository");
const auditoriaRepository_1 = require("../../database/repositories/auditoriaRepository");
const painelService_1 = require("../../services/painelService");
const permissions_1 = require("../../utils/permissions");
const constants_1 = require("../../config/constants");
const gradeService_1 = require("../../services/gradeService");
const gradeRepository_1 = require("../../database/repositories/gradeRepository");
const nomesService_1 = require("../../services/nomesService");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('acao')
    .setDescription('Gerenciamento de ações e regras do FiveM (Admin)')
    // SUBCOMMAND: CRIAR
    .addSubcommand(sub => sub
    .setName('criar')
    .setDescription('Cadastra uma nova ação com suas regras completas')
    .addStringOption(opt => opt.setName('nome').setDescription('Nome da ação (ex: Joalheria)').setRequired(true))
    .addStringOption(opt => opt.setName('categoria').setDescription('Categoria (ex: Assalto Grande, Furto, etc.)').setRequired(true))
    .addStringOption(opt => opt.setName('descricao').setDescription('Descrição da ação e dinâmica').setRequired(true))
    .addStringOption(opt => opt
    .setName('porte')
    .setDescription('Porte da ação para limites diários (PEQUENO, MEDIO ou GRANDE)')
    .setRequired(true)
    .addChoices({ name: '🔴 Grande Porte', value: 'GRANDE' }, { name: '🟡 Médio Porte', value: 'MEDIO' }, { name: '🟢 Pequeno Porte', value: 'PEQUENO' }))
    .addIntegerOption(opt => opt.setName('min_criminosos').setDescription('Quantidade mínima de criminosos').setRequired(true))
    .addIntegerOption(opt => opt.setName('max_criminosos').setDescription('Quantidade máxima de criminosos').setRequired(true))
    .addIntegerOption(opt => opt.setName('min_policiais').setDescription('Quantidade mínima de policiais').setRequired(true))
    .addIntegerOption(opt => opt.setName('max_policiais').setDescription('Quantidade máxima de policiais').setRequired(true))
    .addStringOption(opt => opt.setName('armamento').setDescription('Armamento mínimo / obrigatório').setRequired(true))
    .addStringOption(opt => opt.setName('proporcao').setDescription('Regra de proporção (ex: 2 policiais a mais que criminosos)').setRequired(true))
    .addBooleanOption(opt => opt.setName('negociacao').setDescription('Negociação obrigatória? (True/False)').setRequired(true))
    .addBooleanOption(opt => opt.setName('saida_liberada').setDescription('Quem estiver dentro pode sair após início? (True/False)').setRequired(true))
    .addBooleanOption(opt => opt.setName('veiculos_utilitarios').setDescription('Permitido utilizar veículos utilitários? (True/False)').setRequired(true))
    .addStringOption(opt => opt.setName('locais_proibidos').setDescription('Locais e perímetros proibidos').setRequired(false))
    .addStringOption(opt => opt.setName('regras_adicionais').setDescription('Regras adicionais em texto livre').setRequired(false))
    .addStringOption(opt => opt.setName('imagem_url').setDescription('URL da imagem do perímetro ou foto da ação').setRequired(false)))
    // SUBCOMMAND: SUSPENDER
    .addSubcommand(sub => sub
    .setName('suspender')
    .setDescription('Suspende temporariamente uma ação')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da ação').setRequired(true))
    .addStringOption(opt => opt.setName('motivo').setDescription('Motivo da suspensão').setRequired(false)))
    // SUBCOMMAND: ATIVAR
    .addSubcommand(sub => sub
    .setName('ativar')
    .setDescription('Reativa uma ação suspensa')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da ação').setRequired(true)))
    // SUBCOMMAND: EXCLUIR
    .addSubcommand(sub => sub
    .setName('excluir')
    .setDescription('Exclui permanentemente uma ação cadastrada e seus horários')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da ação a ser excluída').setRequired(true)))
    // SUBCOMMAND: HORARIO-ADICIONAR
    // SUBCOMMAND: EDITAR (somente os campos informados são alterados)
    .addSubcommand(sub => sub
    .setName('editar')
    .setDescription('Edita uma ação existente (preencha só o que deseja alterar)')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da ação a editar').setRequired(true))
    .addStringOption(opt => opt.setName('nome').setDescription('Novo nome').setRequired(false))
    .addStringOption(opt => opt.setName('categoria').setDescription('Nova categoria').setRequired(false))
    .addStringOption(opt => opt.setName('descricao').setDescription('Nova descrição').setRequired(false))
    .addStringOption(opt => opt
    .setName('porte')
    .setDescription('Novo porte')
    .setRequired(false)
    .addChoices({ name: '🔴 Grande Porte', value: 'GRANDE' }, { name: '🟡 Médio Porte', value: 'MEDIO' }, { name: '🟢 Pequeno Porte', value: 'PEQUENO' }))
    .addIntegerOption(opt => opt.setName('min_criminosos').setDescription('Mínimo de criminosos').setRequired(false))
    .addIntegerOption(opt => opt.setName('max_criminosos').setDescription('Máximo de criminosos').setRequired(false))
    .addIntegerOption(opt => opt.setName('min_policiais').setDescription('Mínimo de policiais').setRequired(false))
    .addIntegerOption(opt => opt.setName('max_policiais').setDescription('Máximo de policiais').setRequired(false))
    .addStringOption(opt => opt.setName('armamento').setDescription('Armamento mínimo').setRequired(false))
    .addStringOption(opt => opt.setName('proporcao').setDescription('Regra de proporção').setRequired(false))
    .addBooleanOption(opt => opt.setName('negociacao').setDescription('Negociação obrigatória?').setRequired(false))
    .addBooleanOption(opt => opt.setName('saida_liberada').setDescription('Saída liberada após o início?').setRequired(false))
    .addBooleanOption(opt => opt.setName('veiculos_utilitarios').setDescription('Veículos utilitários permitidos?').setRequired(false))
    .addStringOption(opt => opt.setName('locais_proibidos').setDescription('Locais proibidos').setRequired(false))
    .addStringOption(opt => opt.setName('restricoes').setDescription('Restrições específicas').setRequired(false))
    .addStringOption(opt => opt.setName('regras_adicionais').setDescription('Regras adicionais').setRequired(false))
    .addStringOption(opt => opt.setName('imagem_url').setDescription('Nova URL da imagem').setRequired(false))
    .addBooleanOption(opt => opt.setName('remover_imagem').setDescription('Remover a imagem atual?').setRequired(false)))
    // SUBCOMMAND: CLONAR
    .addSubcommand(sub => sub
    .setName('clonar')
    .setDescription('Cria uma nova ação copiando regras, porte e imagem de outra')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID da ação de origem').setRequired(true))
    .addStringOption(opt => opt.setName('novo_nome').setDescription('Nome da cópia (padrão: "<nome> (Cópia)")').setRequired(false))
    .addBooleanOption(opt => opt.setName('copiar_horarios').setDescription('Copiar a grade diária e horários extras futuros? (padrão: não)').setRequired(false))
    .addBooleanOption(opt => opt.setName('ativar').setDescription('Ativar já? (padrão: nasce SUSPENSA para revisão)').setRequired(false)))
    .addSubcommand(sub => sub
    .setName('horario-adicionar')
    .setDescription('Adiciona um novo horário disponível para uma ação')
    .addIntegerOption(opt => opt.setName('acao_id').setDescription('ID da ação').setRequired(true))
    .addStringOption(opt => opt.setName('data').setDescription('Data no formato YYYY-MM-DD (ex: 2026-10-25)').setRequired(true))
    .addStringOption(opt => opt.setName('hora').setDescription('Hora no formato HH:MM (ex: 20:00)').setRequired(true))
    .addIntegerOption(opt => opt.setName('duracao').setDescription('Duração estimada em minutos (padrão: 60)').setRequired(false))
    .addStringOption(opt => opt.setName('observacoes').setDescription('Observações para este horário').setRequired(false)))
    // SUBCOMMAND: HORARIOS-RECORRENTES
    // SUBCOMMANDS: GRADE DIÁRIA (horários fixos que se repetem todos os dias)
    .addSubcommand(sub => sub
    .setName('grade-adicionar')
    .setDescription('Adiciona um horário fixo diário à ação (as vagas abrem sozinhas todo dia)')
    .addIntegerOption(opt => opt.setName('acao_id').setDescription('ID da ação').setRequired(true))
    .addStringOption(opt => opt.setName('hora').setDescription('Horário no formato HH:MM (ex: 20:00)').setRequired(true))
    .addIntegerOption(opt => opt.setName('duracao').setDescription('Duração em minutos (padrão: 60)').setRequired(false))
    .addStringOption(opt => opt
    .setName('dias')
    .setDescription('Em quais dias o horário vale (padrão: todos os dias)')
    .setRequired(false)
    .addChoices({ name: 'Todos os dias', value: '0,1,2,3,4,5,6' }, { name: 'Segunda a sexta', value: '1,2,3,4,5' }, { name: 'Fins de semana (sáb e dom)', value: '0,6' })))
    .addSubcommand(sub => sub
    .setName('grade-remover')
    .setDescription('Remove um horário fixo da grade diária (veja o ID em /acao grade-listar)')
    .addIntegerOption(opt => opt.setName('id').setDescription('ID do horário fixo').setRequired(true)))
    .addSubcommand(sub => sub
    .setName('grade-listar')
    .setDescription('Lista os horários fixos diários de todas as ações'));
async function execute(interaction) {
    const guild = interaction.guild;
    if (!guild)
        return;
    const isAdmin = await permissions_1.PermissionUtils.isAdmin(interaction.member, guild.id);
    if (!isAdmin) {
        await interaction.reply({
            content: `${constants_1.EMOJIS.ERRO} Apenas administradores autorizados podem gerenciar ações.`,
            flags: discord_js_1.MessageFlags.Ephemeral
        });
        return;
    }
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
    // 1. CRIAR AÇÃO
    if (sub === 'criar') {
        const nome = interaction.options.getString('nome', true).trim();
        const categoria = interaction.options.getString('categoria', true).trim();
        const descricao = interaction.options.getString('descricao', true).trim();
        const porte = interaction.options.getString('porte') || 'MEDIO';
        const minCrim = interaction.options.getInteger('min_criminosos', true);
        const maxCrim = interaction.options.getInteger('max_criminosos', true);
        const minPol = interaction.options.getInteger('min_policiais', true);
        const maxPol = interaction.options.getInteger('max_policiais', true);
        const armamento = interaction.options.getString('armamento', true).trim();
        const proporcao = interaction.options.getString('proporcao', true).trim();
        const negociacao = interaction.options.getBoolean('negociacao', true);
        const saidaLiberada = interaction.options.getBoolean('saida_liberada', true);
        const veiculosUtil = interaction.options.getBoolean('veiculos_utilitarios', true);
        const locaisProibidos = interaction.options.getString('locais_proibidos') || 'Nenhum';
        const regrasAdicionais = interaction.options.getString('regras_adicionais') || '';
        const imagemUrl = interaction.options.getString('imagem_url') || null;
        // Verifica se já existe ação com esse nome
        const existente = await acoesRepository_1.AcoesRepository.buscarPorNome(nome);
        if (existente) {
            await interaction.editReply({
                content: `${constants_1.EMOJIS.ERRO} Já existe uma ação cadastrada com o nome **${nome}** (ID #${existente.id}).`
            });
            return;
        }
        const regras = {
            min_criminosos: minCrim,
            max_criminosos: maxCrim,
            min_policiais: minPol,
            max_policiais: maxPol,
            proporcao,
            armamento_minimo: armamento,
            negociacao_obrigatoria: negociacao,
            saida_liberada: saidaLiberada,
            veiculos_utilitarios: veiculosUtil,
            locais_proibidos: locaisProibidos,
            restricoes_especificas: '',
            regras_adicionais: regrasAdicionais
        };
        const novaAcao = await acoesRepository_1.AcoesRepository.criar({
            nome,
            categoria,
            descricao,
            porte,
            imagem_url: imagemUrl,
            regras,
            criado_por: nomesService_1.NomesService.nomeDaInteracao(interaction)
        });
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'CRIAR_ACAO',
            entidade: 'acoes',
            entidade_id: String(novaAcao.id),
            estado_posterior: novaAcao.status,
            justificativa: `Criação da ação ${novaAcao.nome}`
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.DISPONIVEL)
            .setTitle(`✅ Ação Criada com Sucesso: ${novaAcao.nome}`)
            .setDescription(`A ação foi registrada no banco de dados SQLite e já está disponível para receber horários!\n\n` +
            `• **ID:** #${novaAcao.id}\n` +
            `• **Categoria:** \`${novaAcao.categoria}\`\n` +
            `• **Criminosos:** ${regras.min_criminosos} a ${regras.max_criminosos}\n` +
            `• **Polícia:** ${regras.min_policiais} a ${regras.max_policiais} (${regras.proporcao})\n` +
            `• **Armamento:** ${regras.armamento_minimo}\n\n` +
            `👉 Adicione horários com \`/acao horario-adicionar acao_id:${novaAcao.id}\``);
        if (novaAcao.imagem_url) {
            embed.setImage(novaAcao.imagem_url);
        }
        await interaction.editReply({ embeds: [embed] });
        return;
    }
    // 2. SUSPENDER
    if (sub === 'suspender') {
        const id = interaction.options.getInteger('id', true);
        const motivo = interaction.options.getString('motivo') || 'Suspenso pela administração';
        const acao = await acoesRepository_1.AcoesRepository.buscarPorId(id);
        if (!acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${id} não encontrada.` });
            return;
        }
        await acoesRepository_1.AcoesRepository.atualizarStatus(id, 'SUSPENSA');
        await gradeService_1.GradeService.sincronizar(guild.id).catch(() => null);
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'SUSPENDER_ACAO',
            entidade: 'acoes',
            entidade_id: String(id),
            estado_anterior: acao.status,
            estado_posterior: 'SUSPENSA',
            justificativa: motivo
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Ação **${acao.nome}** (#${id}) foi **SUSPENSA** com sucesso.` });
        return;
    }
    // 3. ATIVAR
    if (sub === 'ativar') {
        const id = interaction.options.getInteger('id', true);
        const acao = await acoesRepository_1.AcoesRepository.buscarPorId(id);
        if (!acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${id} não encontrada.` });
            return;
        }
        await acoesRepository_1.AcoesRepository.atualizarStatus(id, 'ATIVA');
        await gradeService_1.GradeService.sincronizar(guild.id).catch(() => null);
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'ATIVAR_ACAO',
            entidade: 'acoes',
            entidade_id: String(id),
            estado_anterior: acao.status,
            estado_posterior: 'ATIVA',
            justificativa: 'Reativação de ação'
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({ content: `${constants_1.EMOJIS.SUCESSO} Ação **${acao.nome}** (#${id}) foi **ATIVADA** com sucesso!` });
        return;
    }
    // 3.1. EXCLUIR
    if (sub === 'excluir') {
        const id = interaction.options.getInteger('id', true);
        const acao = await acoesRepository_1.AcoesRepository.buscarPorId(id);
        if (!acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${id} não encontrada no banco de dados.` });
            return;
        }
        const resultado = await acoesRepository_1.AcoesRepository.excluir(id);
        if (!resultado.sucesso) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.AVISO} ${resultado.motivo}` });
            return;
        }
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'EXCLUIR_ACAO',
            entidade: 'acoes',
            entidade_id: String(id),
            estado_anterior: JSON.stringify(acao),
            justificativa: `Exclusão permanente da ação ${acao.nome} (#${id})`
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({
            content: `${constants_1.EMOJIS.SUCESSO} Ação **#${id} — ${acao.nome}** e seus horários foram excluídos permanentemente!`
        });
        return;
    }
    // 3.2. EDITAR
    if (sub === 'editar') {
        const id = interaction.options.getInteger('id', true);
        const acaoAtual = await acoesRepository_1.AcoesRepository.buscarPorId(id);
        if (!acaoAtual) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${id} não encontrada.` });
            return;
        }
        const o = interaction.options;
        const regras = {};
        const setNum = (campo, opcao) => {
            const v = o.getInteger(opcao);
            if (v !== null)
                regras[campo] = v;
        };
        const setTxt = (campo, opcao) => {
            const v = o.getString(opcao);
            if (v !== null)
                regras[campo] = v.trim();
        };
        const setBool = (campo, opcao) => {
            const v = o.getBoolean(opcao);
            if (v !== null)
                regras[campo] = v;
        };
        setNum('min_criminosos', 'min_criminosos');
        setNum('max_criminosos', 'max_criminosos');
        setNum('min_policiais', 'min_policiais');
        setNum('max_policiais', 'max_policiais');
        setTxt('armamento_minimo', 'armamento');
        setTxt('proporcao', 'proporcao');
        setBool('negociacao_obrigatoria', 'negociacao');
        setBool('saida_liberada', 'saida_liberada');
        setBool('veiculos_utilitarios', 'veiculos_utilitarios');
        setTxt('locais_proibidos', 'locais_proibidos');
        setTxt('restricoes_especificas', 'restricoes');
        setTxt('regras_adicionais', 'regras_adicionais');
        let imagemUrl = o.getString('imagem_url') ?? undefined;
        if (o.getBoolean('remover_imagem'))
            imagemUrl = null;
        const alteracoes = {
            nome: o.getString('nome') ?? undefined,
            categoria: o.getString('categoria') ?? undefined,
            descricao: o.getString('descricao') ?? undefined,
            porte: o.getString('porte') ?? undefined,
            imagem_url: imagemUrl,
            regras: Object.keys(regras).length ? regras : undefined
        };
        const camposAlterados = [
            ...Object.entries(alteracoes).filter(([k, v]) => k !== 'regras' && v !== undefined).map(([k]) => k),
            ...Object.keys(regras)
        ];
        if (camposAlterados.length === 0) {
            await interaction.editReply({
                content: `${constants_1.EMOJIS.AVISO} Nenhum campo informado. Preencha pelo menos uma opção para alterar a ação **${acaoAtual.nome}**.`
            });
            return;
        }
        const resultado = await acoesRepository_1.AcoesRepository.editar(id, alteracoes);
        if (!resultado.sucesso || !resultado.acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} ${resultado.motivo}` });
            return;
        }
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'EDITAR_ACAO',
            entidade: 'acoes',
            entidade_id: String(id),
            estado_anterior: JSON.stringify(acaoAtual),
            estado_posterior: JSON.stringify(resultado.acao),
            justificativa: `Edição da ação ${acaoAtual.nome} (#${id}): ${camposAlterados.join(', ')}`
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        const r = acoesRepository_1.AcoesRepository.parseRegras(resultado.acao.regras);
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.DISPONIVEL)
            .setTitle(`✏️ Ação Atualizada: ${resultado.acao.nome}`)
            .setDescription(`• **ID:** #${resultado.acao.id}\n` +
            `• **Porte:** \`${resultado.acao.porte}\` | **Categoria:** \`${resultado.acao.categoria}\`\n` +
            `• **Criminosos:** ${r.min_criminosos} a ${r.max_criminosos}\n` +
            `• **Polícia:** ${r.min_policiais} a ${r.max_policiais} (${r.proporcao || '—'})\n` +
            `• **Armamento:** ${r.armamento_minimo || '—'}\n\n` +
            `📝 Campos alterados: \`${camposAlterados.join('`, `')}\`\n` +
            `Horários e reservas existentes foram mantidos.`);
        if (resultado.acao.imagem_url)
            embed.setThumbnail(resultado.acao.imagem_url);
        await interaction.editReply({ embeds: [embed] });
        return;
    }
    // 3.3. CLONAR
    if (sub === 'clonar') {
        const id = interaction.options.getInteger('id', true);
        const origem = await acoesRepository_1.AcoesRepository.buscarPorId(id);
        if (!origem) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${id} não encontrada.` });
            return;
        }
        const resultado = await acoesRepository_1.AcoesRepository.clonar(id, {
            nome: interaction.options.getString('novo_nome') ?? undefined,
            copiar_horarios: interaction.options.getBoolean('copiar_horarios') === true,
            ativar: interaction.options.getBoolean('ativar') === true,
            criado_por: nomesService_1.NomesService.nomeDaInteracao(interaction)
        });
        if (!resultado.sucesso || !resultado.acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} ${resultado.motivo}` });
            return;
        }
        const copia = resultado.acao;
        await gradeService_1.GradeService.sincronizar(guild.id).catch(() => null);
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'CLONAR_ACAO',
            entidade: 'acoes',
            entidade_id: String(copia.id),
            estado_anterior: JSON.stringify({ origem_id: origem.id, origem_nome: origem.nome }),
            estado_posterior: JSON.stringify(copia),
            justificativa: `Clone da ação ${origem.nome} (#${origem.id}) como ${copia.nome} (#${copia.id}) — ${resultado.horariosCopiados || 0} horário(s) copiado(s)`
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.DISPONIVEL)
            .setTitle(`📄 Ação Clonada: ${copia.nome}`)
            .setDescription(`Cópia criada a partir de **${origem.nome}** (#${origem.id}).\n\n` +
            `• **Novo ID:** #${copia.id}\n` +
            `• **Status:** \`${copia.status}\`\n` +
            `• **Horários copiados:** ${resultado.horariosCopiados || 0}\n\n` +
            `✏️ Ajuste com \`/acao editar id:${copia.id}\`` +
            (copia.status !== 'ATIVA' ? `\n✅ Quando estiver pronta, ative com \`/acao ativar id:${copia.id}\`` : ''));
        if (copia.imagem_url)
            embed.setThumbnail(copia.imagem_url);
        await interaction.editReply({ embeds: [embed] });
        return;
    }
    // 4. HORARIO ADICIONAR
    if (sub === 'horario-adicionar') {
        const acaoId = interaction.options.getInteger('acao_id', true);
        const dataStr = interaction.options.getString('data', true).trim();
        const horaStr = interaction.options.getString('hora', true).trim();
        const duracao = interaction.options.getInteger('duracao') || 60;
        const obs = interaction.options.getString('observacoes');
        const acao = await acoesRepository_1.AcoesRepository.buscarPorId(acaoId);
        if (!acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${acaoId} não encontrada.` });
            return;
        }
        try {
            const novoHorario = await horariosRepository_1.HorariosRepository.criar({
                acao_id: acaoId,
                data: dataStr,
                hora_inicio: horaStr,
                duracao,
                observacoes: obs
            });
            await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
            await interaction.editReply({
                content: `${constants_1.EMOJIS.SUCESSO} Horário adicionado com sucesso para a ação **${acao.nome}**!\n📅 Data: **${novoHorario.data}** às 🕒 **${novoHorario.hora_inicio}** (Duração: ${novoHorario.duracao} min) [ID: #${novoHorario.id}]`
            });
            return;
        }
        catch (err) {
            if (String(err).includes('UNIQUE')) {
                await interaction.editReply({
                    content: `${constants_1.EMOJIS.ERRO} Já existe um horário cadastrado para esta ação na data **${dataStr}** às **${horaStr}**.`
                });
                return;
            }
            throw err;
        }
    }
    // 5. GRADE DIÁRIA — ADICIONAR HORÁRIO FIXO
    if (sub === 'grade-adicionar') {
        const acaoId = interaction.options.getInteger('acao_id', true);
        const acao = await acoesRepository_1.AcoesRepository.buscarPorId(acaoId);
        if (!acao) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} Ação #${acaoId} não encontrada.` });
            return;
        }
        const dias = (interaction.options.getString('dias') || '0,1,2,3,4,5,6').split(',').map(Number);
        const r = await gradeRepository_1.GradeRepository.criar({
            acao_id: acaoId,
            hora_inicio: interaction.options.getString('hora', true),
            duracao: interaction.options.getInteger('duracao') ?? 60,
            dias_semana: dias
        });
        if (!r.sucesso || !r.grade) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} ${r.motivo}` });
            return;
        }
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'CRIAR_HORARIO_FIXO',
            entidade: 'grade_horarios',
            entidade_id: String(r.grade.id),
            estado_posterior: JSON.stringify(r.grade),
            justificativa: `Horário fixo ${r.grade.hora_inicio} (${(0, gradeRepository_1.descreverDias)(r.grade.dias_semana)}) na ação ${acao.nome}`
        });
        const sync = await gradeService_1.GradeService.sincronizar(guild.id);
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({
            content: `${constants_1.EMOJIS.SUCESSO} Horário fixo adicionado: **${acao.nome}** às **${r.grade.hora_inicio}** ` +
                `(${r.grade.duracao} min • ${(0, gradeRepository_1.descreverDias)(r.grade.dias_semana)}) [ID fixo: #${r.grade.id}]\n` +
                `🔁 As vagas são abertas automaticamente todos os dias. ${sync.criados} vaga(s) aberta(s) agora.`
        });
        return;
    }
    // 6. GRADE DIÁRIA — REMOVER HORÁRIO FIXO
    if (sub === 'grade-remover') {
        const id = interaction.options.getInteger('id', true);
        const anterior = await gradeRepository_1.GradeRepository.buscarPorId(id);
        const r = await gradeRepository_1.GradeRepository.remover(id);
        if (!r.sucesso || !anterior) {
            await interaction.editReply({ content: `${constants_1.EMOJIS.ERRO} ${r.motivo || 'Horário fixo não encontrado.'}` });
            return;
        }
        await auditoriaRepository_1.AuditoriaRepository.registrar({
            usuario_id: interaction.user.id,
            usuario_tag: nomesService_1.NomesService.nomeDaInteracao(interaction),
            operacao: 'REMOVER_HORARIO_FIXO',
            entidade: 'grade_horarios',
            entidade_id: String(id),
            estado_anterior: JSON.stringify(anterior),
            justificativa: `Horário fixo ${anterior.hora_inicio} removido da ação #${anterior.acao_id}`
        });
        await painelService_1.PainelService.publicarOuAtualizarPainel(interaction.client, guild.id);
        await interaction.editReply({
            content: `${constants_1.EMOJIS.SUCESSO} Horário fixo das **${anterior.hora_inicio}** removido da grade. ` +
                `${r.vagasRemovidas} vaga(s) livre(s) futura(s) apagada(s); reservas existentes foram mantidas.`
        });
        return;
    }
    // 7. GRADE DIÁRIA — LISTAR
    if (sub === 'grade-listar') {
        const grade = await gradeRepository_1.GradeRepository.listar();
        if (grade.length === 0) {
            await interaction.editReply({
                content: `${constants_1.EMOJIS.AVISO} Nenhum horário fixo cadastrado. Use \`/acao grade-adicionar\` para criar a grade diária.`
            });
            return;
        }
        const porAcao = new Map();
        for (const g of grade) {
            const chave = `**${g.acao_nome}** (#${g.acao_id})${g.acao_status !== 'ATIVA' ? ' — ⏸️ ação suspensa' : ''}`;
            const linha = `\`#${g.id}\` 🕒 **${g.hora_inicio}** • ${g.duracao} min • ${(0, gradeRepository_1.descreverDias)(g.dias_semana)}${g.ativo ? '' : ' • ⏸️ pausado'}`;
            porAcao.set(chave, [...(porAcao.get(chave) || []), linha]);
        }
        const descricao = Array.from(porAcao.entries())
            .map(([acao, linhas]) => `${acao}\n${linhas.join('\n')}`)
            .join('\n\n')
            .slice(0, 4000);
        const embed = new discord_js_1.EmbedBuilder()
            .setColor(constants_1.CORES.PADRAO)
            .setTitle('🔁 Grade Diária de Horários Fixos')
            .setDescription(descricao)
            .setFooter({ text: `Dias da semana: ${gradeRepository_1.NOMES_DIAS.join(' ')} • Remova com /acao grade-remover id:<ID>` });
        await interaction.editReply({ embeds: [embed] });
        return;
    }
}
//# sourceMappingURL=acao.js.map