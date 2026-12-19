"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setDiscordClient = setDiscordClient;
exports.createWebServer = createWebServer;
exports.startWebServer = startWebServer;
const express_1 = __importDefault(require("express"));
const discord_js_1 = require("discord.js");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const crypto_1 = __importDefault(require("crypto"));
const env_1 = require("../config/env");
const dashboardHtml_1 = require("./views/dashboardHtml");
const acoesRepository_1 = require("../database/repositories/acoesRepository");
const horariosRepository_1 = require("../database/repositories/horariosRepository");
const solicitacoesRepository_1 = require("../database/repositories/solicitacoesRepository");
const configRepository_1 = require("../database/repositories/configRepository");
const organizacoesRepository_1 = require("../database/repositories/organizacoesRepository");
const auditoriaRepository_1 = require("../database/repositories/auditoriaRepository");
const agendamentoService_1 = require("../services/agendamentoService");
const policiaService_1 = require("../services/policiaService");
const painelService_1 = require("../services/painelService");
const nomesService_1 = require("../services/nomesService");
const ocorrenciaService_1 = require("../services/ocorrenciaService");
const avisosService_1 = require("../services/avisosService");
const backupService_1 = require("../services/backupService");
const relatorioService_1 = require("../services/relatorioService");
const gradeService_1 = require("../services/gradeService");
const gradeRepository_1 = require("../database/repositories/gradeRepository");
const connection_1 = require("../database/connection");
const timeUtils_1 = require("../utils/timeUtils");
const logger_1 = require("../utils/logger");
let activeDiscordClient = null;
/** Atualiza o painel público do Discord em segundo plano (se o bot estiver conectado). */
function atualizarPainelDiscord() {
    if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
        painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
    }
}
const sessionTokens = new Set();
// Proteção de login contra força bruta (em memória; reinicia junto com o processo)
const MAX_TENTATIVAS_LOGIN = 5;
const JANELA_TENTATIVAS_MS = 10 * 60 * 1000;
const BLOQUEIO_LOGIN_MS = 5 * 60 * 1000;
const tentativasLogin = new Map();
function senhaConfere(informada) {
    const a = crypto_1.default.createHash('sha256').update(informada).digest();
    const b = crypto_1.default.createHash('sha256').update(env_1.env.WEB_ADMIN_PASSWORD.trim()).digest();
    return crypto_1.default.timingSafeEqual(a, b);
}
function setDiscordClient(client) {
    activeDiscordClient = client;
    nomesService_1.NomesService.definirCliente(client);
}
function createWebServer() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use(express_1.default.urlencoded({ extended: true }));
    // CORS e Headers de segurança compatíveis com iframes, previews e navegadores
    app.use((req, res, next) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Password');
        res.removeHeader('X-Frame-Options');
        res.setHeader('Content-Security-Policy', "frame-ancestors *;");
        if (req.method === 'OPTIONS') {
            res.sendStatus(200);
            return;
        }
        next();
    });
    // Página do Painel Web (HTML completo)
    app.get('/', (req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.removeHeader('X-Frame-Options');
        res.setHeader('Content-Security-Policy', "frame-ancestors *;");
        res.send((0, dashboardHtml_1.getDashboardHtml)());
    });
    // ROTA DE LOGIN (com proteção contra força bruta por IP)
    app.post('/api/login', (req, res) => {
        const ip = req.headers['x-forwarded-for']?.split(',').pop()?.trim() || req.ip || 'desconhecido';
        const agora = Date.now();
        const registro = tentativasLogin.get(ip);
        if (registro && registro.bloqueadoAte > agora) {
            const minutos = Math.ceil((registro.bloqueadoAte - agora) / 60000);
            res.status(429).json({
                sucesso: false,
                motivo: `Muitas tentativas incorretas. Tente novamente em ${minutos} minuto(s).`
            });
            return;
        }
        const rawPass = req.body?.password;
        const password = typeof rawPass === 'string' ? rawPass.trim() : '';
        if (password && senhaConfere(password)) {
            tentativasLogin.delete(ip);
            const hmac = crypto_1.default.createHmac('sha256', env_1.env.WEB_ADMIN_PASSWORD).update('admin_session').digest('hex');
            const token = `adm_${hmac}`;
            sessionTokens.add(token);
            logger_1.logger.info('[PAINEL WEB] Login autenticado com sucesso via API');
            res.json({ sucesso: true, token });
        }
        else {
            const falhas = (registro && registro.bloqueadoAte === 0 && agora - registro.primeiraFalha < JANELA_TENTATIVAS_MS)
                ? registro.falhas + 1
                : 1;
            tentativasLogin.set(ip, {
                falhas,
                primeiraFalha: falhas === 1 ? agora : registro.primeiraFalha,
                bloqueadoAte: falhas >= MAX_TENTATIVAS_LOGIN ? agora + BLOQUEIO_LOGIN_MS : 0
            });
            logger_1.logger.warn(`[PAINEL WEB] Tentativa de login rejeitada (IP: ${ip}, falhas: ${falhas})`);
            res.status(401).json({
                sucesso: false,
                motivo: 'Senha incorreta. Utilize a senha definida em WEB_ADMIN_PASSWORD.'
            });
        }
    });
    // Middleware de Autenticação para APIs
    const authMiddleware = (req, res, next) => {
        const authHeader = req.headers.authorization;
        const passHeader = req.headers['x-admin-password'];
        const queryToken = req.query?.token;
        const token = (authHeader ? authHeader.replace(/^Bearer\s+/i, '').trim() : '') ||
            (passHeader ? passHeader.trim() : '') ||
            (queryToken ? queryToken.trim() : '');
        if (!token) {
            res.status(401).json({ erro: 'Não autenticado' });
            return;
        }
        const hmac = crypto_1.default.createHmac('sha256', env_1.env.WEB_ADMIN_PASSWORD).update('admin_session').digest('hex');
        const validHmacToken = `adm_${hmac}`;
        if (sessionTokens.has(token) ||
            token === env_1.env.WEB_ADMIN_PASSWORD.trim() ||
            token === validHmacToken) {
            next();
            return;
        }
        res.status(401).json({ erro: 'Sessão inválida ou expirada' });
    };
    // API: ESTATÍSTICAS DO DASHBOARD
    app.get('/api/stats', authMiddleware, async (req, res) => {
        try {
            const acoes = await acoesRepository_1.AcoesRepository.listarAtivas();
            const cfgStats = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            const horariosLivres = (await horariosRepository_1.HorariosRepository.listarParaJogadores(cfgStats, { apenasDisponiveis: true })).length;
            const pendentes = await solicitacoesRepository_1.SolicitacoesRepository.listarPendentes();
            const agendadas = await solicitacoesRepository_1.SolicitacoesRepository.listarAgendadas();
            res.json({
                acoesAtivas: acoes.length,
                horariosLivres,
                solicitacoesPendentes: pendentes.length,
                acoesAgendadas: agendadas.length
            });
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: LISTAR AÇÕES
    app.get('/api/acoes', authMiddleware, async (req, res) => {
        try {
            const acoes = await acoesRepository_1.AcoesRepository.listarTodas();
            res.json(acoes);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: CRIAR AÇÃO
    app.post('/api/acoes', authMiddleware, async (req, res) => {
        try {
            const { nome, categoria, descricao, porte, regras, imagem_url } = req.body;
            if (!nome || !categoria || !descricao || !regras) {
                res.status(400).json({ sucesso: false, motivo: 'Dados obrigatórios ausentes.' });
                return;
            }
            const regrasCompletas = acoesRepository_1.AcoesRepository.parseRegras(JSON.stringify(regras));
            const erroValidacao = acoesRepository_1.AcoesRepository.validarDados({
                nome: String(nome).trim(),
                categoria: String(categoria).trim(),
                descricao: String(descricao).trim(),
                porte: porte || 'MEDIO',
                imagem_url: imagem_url || null,
                regras: regrasCompletas
            });
            if (erroValidacao) {
                res.status(400).json({ sucesso: false, motivo: erroValidacao });
                return;
            }
            const existente = await acoesRepository_1.AcoesRepository.buscarPorNome(nome);
            if (existente) {
                res.status(400).json({ sucesso: false, motivo: `Já existe uma ação chamada ${nome}.` });
                return;
            }
            const novaAcao = await acoesRepository_1.AcoesRepository.criar({
                nome,
                categoria,
                descricao,
                porte: porte || 'MEDIO',
                imagem_url: imagem_url || null,
                regras: regrasCompletas,
                criado_por: 'Painel Web Admin'
            });
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'CRIAR_ACAO_WEB',
                entidade: 'acoes',
                entidade_id: String(novaAcao.id),
                estado_posterior: novaAcao.status,
                justificativa: `Criação da ação ${novaAcao.nome} via Painel Web`
            });
            // Sincroniza Discord
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true, acao: novaAcao });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: EDITAR DETALHES DA AÇÃO (INCLUINDO PORTE E REGRAS) — horários e solicitações são preservados
    app.put('/api/acoes/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const acaoAtual = await acoesRepository_1.AcoesRepository.buscarPorId(id);
            if (!acaoAtual) {
                res.status(404).json({ sucesso: false, motivo: 'Ação não encontrada' });
                return;
            }
            const { nome, categoria, descricao, porte, imagem_url, regras } = req.body || {};
            const resultado = await acoesRepository_1.AcoesRepository.editar(id, { nome, categoria, descricao, porte, imagem_url, regras });
            if (!resultado.sucesso) {
                res.status(400).json(resultado);
                return;
            }
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'EDITAR_ACAO_WEB',
                entidade: 'acoes',
                entidade_id: String(id),
                estado_anterior: JSON.stringify(acaoAtual),
                estado_posterior: JSON.stringify(resultado.acao),
                justificativa: `Edição da ação #${id} (${acaoAtual.nome}) via Painel Web`
            });
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true, acao: resultado.acao });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: CLONAR AÇÃO (com sobrescrita opcional de campos e cópia de horários futuros)
    app.post('/api/acoes/:id/clonar', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const origem = await acoesRepository_1.AcoesRepository.buscarPorId(id);
            if (!origem) {
                res.status(404).json({ sucesso: false, motivo: 'Ação de origem não encontrada.' });
                return;
            }
            const { nome, categoria, descricao, porte, imagem_url, regras, copiar_horarios, ativar } = req.body || {};
            const resultado = await acoesRepository_1.AcoesRepository.clonar(id, {
                nome,
                categoria,
                descricao,
                porte,
                imagem_url,
                regras,
                copiar_horarios: copiar_horarios === true,
                ativar: ativar === true,
                criado_por: 'Painel Web Admin'
            });
            if (!resultado.sucesso || !resultado.acao) {
                res.status(400).json(resultado);
                return;
            }
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'CLONAR_ACAO_WEB',
                entidade: 'acoes',
                entidade_id: String(resultado.acao.id),
                estado_anterior: JSON.stringify({ origem_id: origem.id, origem_nome: origem.nome }),
                estado_posterior: JSON.stringify(resultado.acao),
                justificativa: `Clone da ação #${origem.id} (${origem.nome}) como #${resultado.acao.id} (${resultado.acao.nome}) — ${resultado.horariosCopiados || 0} horário(s) copiado(s)`
            });
            await gradeService_1.GradeService.sincronizar(env_1.env.DISCORD_GUILD_ID).catch(() => null);
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json(resultado);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: ALTERAR STATUS DA AÇÃO (ATIVAR / SUSPENDER)
    app.put('/api/acoes/:id/status', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const { status } = req.body;
            const acao = await acoesRepository_1.AcoesRepository.buscarPorId(id);
            if (!acao) {
                res.status(404).json({ sucesso: false, motivo: 'Ação não encontrada' });
                return;
            }
            await acoesRepository_1.AcoesRepository.atualizarStatus(id, status);
            await gradeService_1.GradeService.sincronizar(env_1.env.DISCORD_GUILD_ID).catch(() => null);
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'ALTERAR_STATUS_ACAO_WEB',
                entidade: 'acoes',
                entidade_id: String(id),
                estado_anterior: acao.status,
                estado_posterior: status,
                justificativa: `Alteração de status para ${status} via Painel Web`
            });
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: EXCLUIR AÇÃO PERMANENTEMENTE
    app.delete('/api/acoes/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const acao = await acoesRepository_1.AcoesRepository.buscarPorId(id);
            if (!acao) {
                res.status(404).json({ sucesso: false, motivo: 'Ação não encontrada.' });
                return;
            }
            const resultado = await acoesRepository_1.AcoesRepository.excluir(id);
            if (!resultado.sucesso) {
                res.status(400).json(resultado);
                return;
            }
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'EXCLUIR_ACAO_WEB',
                entidade: 'acoes',
                entidade_id: String(id),
                estado_anterior: JSON.stringify(acao),
                justificativa: `Exclusão permanente da ação #${id} (${acao.nome}) via Painel Web`
            });
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true, mensagem: `Ação "${acao.nome}" excluída com sucesso.` });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: HORÁRIOS
    // ?data=YYYY-MM-DD (padrão: hoje no fuso da cidade) &acao_id= &status=   |   ?todos=1 para a lista completa
    app.get('/api/horarios', authMiddleware, async (req, res) => {
        try {
            if (req.query.todos === '1') {
                res.json(await horariosRepository_1.HorariosRepository.listarTodosComAcao());
                return;
            }
            const cfg = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            const dataParam = String(req.query.data || '');
            const data = /^\d{4}-\d{2}-\d{2}$/.test(dataParam) ? dataParam : timeUtils_1.TimeUtils.hojeNoFuso(cfg.timezone);
            const horarios = await horariosRepository_1.HorariosRepository.listarPorDataComAcao(data, {
                acaoId: req.query.acao_id ? Number(req.query.acao_id) : undefined,
                status: req.query.status ? String(req.query.status) : undefined
            });
            res.json(horarios);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: RESUMO DE VAGAS POR DIA (navegação por datas)
    app.get('/api/horarios/dias', authMiddleware, async (req, res) => {
        try {
            const cfg = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            const hoje = timeUtils_1.TimeUtils.hojeNoFuso(cfg.timezone);
            const ate = timeUtils_1.TimeUtils.somarDias(hoje, Math.max(7, Number(cfg.max_dias_agendamento || 7)));
            const resumo = await horariosRepository_1.HorariosRepository.resumoPorDia(timeUtils_1.TimeUtils.somarDias(hoje, -7), ate);
            res.json({ hoje, agora: timeUtils_1.TimeUtils.horaAtualNoFuso(cfg.timezone), timezone: cfg.timezone, dias: resumo });
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: GRADE DIÁRIA (HORÁRIOS FIXOS)
    app.get('/api/grade', authMiddleware, async (req, res) => {
        try {
            const cfg = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            const grade = (await gradeRepository_1.GradeRepository.listar()).map(g => ({ ...g, dias_descricao: (0, gradeRepository_1.descreverDias)(g.dias_semana) }));
            res.json({ grade, dias_abertos: cfg.grade_dias_antecedencia ?? 1 });
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    app.post('/api/grade', authMiddleware, async (req, res) => {
        try {
            const { acao_id, hora_inicio, duracao, dias_semana, observacoes } = req.body || {};
            const r = await gradeRepository_1.GradeRepository.criar({ acao_id, hora_inicio, duracao, dias_semana, observacoes });
            if (!r.sucesso || !r.grade) {
                res.status(400).json(r);
                return;
            }
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'CRIAR_HORARIO_FIXO_WEB',
                entidade: 'grade_horarios',
                entidade_id: String(r.grade.id),
                estado_posterior: JSON.stringify(r.grade),
                justificativa: `Horário fixo ${r.grade.hora_inicio} (${(0, gradeRepository_1.descreverDias)(r.grade.dias_semana)}) adicionado à ação #${r.grade.acao_id}`
            });
            const sync = await gradeService_1.GradeService.sincronizar(env_1.env.DISCORD_GUILD_ID);
            atualizarPainelDiscord();
            res.json({ ...r, sincronizacao: sync });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    app.put('/api/grade/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const anterior = await gradeRepository_1.GradeRepository.buscarPorId(id);
            const { hora_inicio, duracao, dias_semana, observacoes, ativo } = req.body || {};
            const r = await gradeRepository_1.GradeRepository.atualizar(id, { hora_inicio, duracao, dias_semana, observacoes, ativo });
            if (!r.sucesso || !r.grade) {
                res.status(400).json(r);
                return;
            }
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'EDITAR_HORARIO_FIXO_WEB',
                entidade: 'grade_horarios',
                entidade_id: String(id),
                estado_anterior: JSON.stringify(anterior),
                estado_posterior: JSON.stringify(r.grade),
                justificativa: `Horário fixo #${id} alterado para ${r.grade.hora_inicio} (${(0, gradeRepository_1.descreverDias)(r.grade.dias_semana)})${r.grade.ativo ? '' : ' [PAUSADO]'}`
            });
            const sync = await gradeService_1.GradeService.sincronizar(env_1.env.DISCORD_GUILD_ID);
            atualizarPainelDiscord();
            res.json({ ...r, sincronizacao: sync });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    app.delete('/api/grade/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const anterior = await gradeRepository_1.GradeRepository.buscarPorId(id);
            const r = await gradeRepository_1.GradeRepository.remover(id);
            if (!r.sucesso) {
                res.status(400).json(r);
                return;
            }
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'REMOVER_HORARIO_FIXO_WEB',
                entidade: 'grade_horarios',
                entidade_id: String(id),
                estado_anterior: JSON.stringify(anterior),
                justificativa: `Horário fixo ${anterior?.hora_inicio} removido da ação #${anterior?.acao_id} (${r.vagasRemovidas} vaga(s) livre(s) apagada(s))`
            });
            atualizarPainelDiscord();
            res.json(r);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    app.post('/api/grade/sincronizar', authMiddleware, async (req, res) => {
        try {
            const sync = await gradeService_1.GradeService.sincronizar(env_1.env.DISCORD_GUILD_ID);
            atualizarPainelDiscord();
            res.json({ sucesso: true, ...sync });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: ADICIONAR HORÁRIO AVULSO (EXTRA, FORA DA GRADE)
    app.post('/api/horarios', authMiddleware, async (req, res) => {
        try {
            const { acao_id, data, hora_inicio, duracao, observacoes } = req.body;
            const hora = (0, gradeRepository_1.normalizarHora)(hora_inicio);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || '')) || !hora) {
                res.status(400).json({ sucesso: false, motivo: 'Informe data (AAAA-MM-DD) e horário (HH:MM) válidos.' });
                return;
            }
            const cfgAvulso = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            if (!timeUtils_1.TimeUtils.isVigente(data, hora, cfgAvulso.timezone)) {
                res.status(400).json({ sucesso: false, motivo: 'Não é possível criar um horário no passado.' });
                return;
            }
            const novo = await horariosRepository_1.HorariosRepository.criar({
                acao_id,
                data,
                hora_inicio: hora,
                duracao: duracao || 60,
                observacoes
            });
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true, horario: novo });
        }
        catch (err) {
            res.status(400).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: HORÁRIOS EM LOTE (RECORRÊNCIA)
    app.post('/api/horarios/recorrentes', authMiddleware, async (req, res) => {
        try {
            const { acao_id, hora_inicio, dias, duracao } = req.body;
            const qtdDias = Math.min(14, Math.max(1, Number(dias) || 7));
            const hoje = new Date();
            const lista = [];
            for (let i = 0; i < qtdDias; i++) {
                const d = new Date(hoje.getTime() + i * 24 * 60 * 60 * 1000);
                const dataFormatada = d.toISOString().split('T')[0];
                lista.push({
                    acao_id,
                    data: dataFormatada,
                    hora_inicio,
                    duracao: duracao || 60,
                    observacoes: 'Gerado via Painel Web em Lote'
                });
            }
            const totalInseridos = await horariosRepository_1.HorariosRepository.criarMultiplos(lista);
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true, totalInseridos });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: EXCLUIR HORÁRIO VAGO
    app.delete('/api/horarios/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const rem = await horariosRepository_1.HorariosRepository.removerSeDesocupado(id);
            if (rem.removido) {
                if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                    painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
                }
                res.json({ sucesso: true });
            }
            else {
                res.status(400).json({ sucesso: false, motivo: rem.motivo });
            }
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: LIBERAR HORÁRIO
    app.post('/api/horarios/:id/liberar', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const { motivo } = req.body;
            await horariosRepository_1.HorariosRepository.atualizarStatus(id, 'DISPONIVEL', null);
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'WEB_ADMIN',
                usuario_tag: 'Painel Web',
                operacao: 'LIBERAR_HORARIO_WEB',
                entidade: 'horarios',
                entidade_id: String(id),
                estado_posterior: 'DISPONIVEL',
                justificativa: motivo || 'Liberado manualmente pelo Painel Web'
            });
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            res.json({ sucesso: true });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: LISTAR SOLICITAÇÕES
    app.get('/api/solicitacoes', authMiddleware, async (req, res) => {
        try {
            const pendentes = await solicitacoesRepository_1.SolicitacoesRepository.listarPendentes();
            const agendadas = await solicitacoesRepository_1.SolicitacoesRepository.listarAgendadas();
            const todas = [...pendentes, ...agendadas];
            await nomesService_1.NomesService.aplicar(todas);
            res.json(todas);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: DECISÃO POLICIAL (APROVAR / REJEITAR)
    app.post('/api/solicitacoes/:id/decisao', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const { aprovada, motivo } = req.body;
            const guildId = env_1.env.DISCORD_GUILD_ID;
            const resultado = await policiaService_1.PoliciaService.processarDecisao({
                solicitacao_id: id,
                policial_id: 'WEB_POLICIA',
                policial_tag: 'Comando Policial (Web)',
                aprovada: Boolean(aprovada),
                motivo_rejeicao: motivo
            }, guildId);
            if (resultado.sucesso && activeDiscordClient && guildId) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, guildId).catch(() => null);
            }
            res.json(resultado);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: CANCELAR AGENDAMENTO
    app.post('/api/solicitacoes/:id/cancelar', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const { motivo } = req.body;
            const guildId = env_1.env.DISCORD_GUILD_ID;
            const resultado = await agendamentoService_1.AgendamentoService.cancelarPeloAdmin(id, 'WEB_ADMIN', 'Painel Web Admin', guildId, motivo || 'Cancelado via Painel Web', true);
            if (resultado.sucesso && activeDiscordClient && guildId) {
                await require('../services/sincronizarAprovacoes').sincronizarAprovacoesCanceladas(activeDiscordClient, guildId, id).catch(() => null);
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, guildId).catch(() => null);
            }
            res.json(resultado);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: CONFIGURAÇÕES
    app.get('/api/config', authMiddleware, async (req, res) => {
        try {
            const cfg = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            res.json(cfg);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    app.post('/api/config', authMiddleware, async (req, res) => {
        try {
            const cfg = await configRepository_1.ConfigRepository.atualizarConfig(env_1.env.DISCORD_GUILD_ID, req.body);
            // Trilha de auditoria: exatamente quais canais/cargos o painel gravou
            const camposCanais = Object.entries(req.body || {})
                .filter(([k]) => k.startsWith('canal_') || k.startsWith('cargo_'))
                .map(([k, v]) => `${k}=${v === null || v === undefined || String(v).trim() === '' ? '∅' : v}`);
            logger_1.logger.info(`[PAINEL WEB] Config salva → ${camposCanais.join(' | ') || 'sem campos canal/cargo no payload'}`);
            // A janela de dias da grade pode ter mudado
            await gradeService_1.GradeService.sincronizar(env_1.env.DISCORD_GUILD_ID).catch(() => null);
            atualizarPainelDiscord();
            res.json({ sucesso: true, config: cfg });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // Testa um canal pelo bot: confere se o bot o encontra, pode postar, e envia
    // um embed de teste. Diagnóstico rápido de ID errado ou permissão negada.
    app.post('/api/config/testar-canal', authMiddleware, async (req, res) => {
        try {
            const canalId = String(req.body?.canal_id || '').trim();
            if (!/^\d{15,25}$/.test(canalId)) {
                return res.json({ sucesso: false, motivo: 'ID inválido: cole o ID numérico do canal (17 a 20 dígitos).' });
            }
            if (!activeDiscordClient) {
                return res.json({ sucesso: false, motivo: 'Bot não conectado ao Discord no momento.' });
            }
            const channel = await activeDiscordClient.channels.fetch(canalId).catch(() => null);
            if (!channel) {
                return res.json({ sucesso: false, motivo: `Canal ${canalId} não encontrado: confira se o ID foi copiado certo e se o bot é membro do servidor desse canal.` });
            }
            if (!channel.isTextBased?.() || !channel.isSendable()) {
                return res.json({ sucesso: false, motivo: 'O bot não tem permissão de ver/enviar mensagens neste canal (veja as permissões de papéis do canal no Discord).' });
            }
            const servidor = channel.guild?.name || 'canal';
            await channel.send({
                embeds: [new discord_js_1.EmbedBuilder()
                    .setColor(0x57f287)
                    .setDescription(`🔎 **Teste de canal** — Painel de Ações\n✅ O bot está conectado e consegue postar aqui.\n_Servidor: ${servidor}_`)
                    .setTimestamp()]
            });
            res.json({ sucesso: true, motivo: `Mensagem de teste enviada com sucesso no canal (${servidor}).` });
        }
        catch (err) {
            res.json({ sucesso: false, motivo: `Erro ao tentar postar: ${err?.message || err}` });
        }
    });
    // Fila de Notificações: lista os itens mais recentes (diagnóstico de envios no painel)
    app.get('/api/notificacoes', authMiddleware, async (req, res) => {
        try {
            const limite = Math.min(50, Math.max(1, Number(req.query?.limite) || 20));
            const db = await (0, connection_1.getDatabase)();
            const lista = await db.all(`SELECT id, tipo, destinatario_tipo, destinatario_id, status,
                tentativas, max_tentativas, erro, solicitacao_id, criado_em
                FROM fila_notificacoes ORDER BY id DESC LIMIT ?`, [limite]);
            res.json(lista);
        }
        catch (err) { res.status(500).json({ erro: err?.message }); }
    });
    // Reenvia um item FALHA da fila (volta a tentar o envio na próxima passada do worker)
    app.post('/api/notificacoes/reenviar', authMiddleware, async (req, res) => {
        try {
            const id = Number(req.body?.id);
            if (!Number.isInteger(id) || id <= 0) { res.json({ sucesso: false, motivo: 'ID inválido.' }); return; }
            const db = await (0, connection_1.getDatabase)();
            const item = await db.get('SELECT id, status FROM fila_notificacoes WHERE id = ?', [id]);
            if (!item) { res.json({ sucesso: false, motivo: 'Notificação não encontrada.' }); return; }
            if (item.status !== 'FALHA') { res.json({ sucesso: false, motivo: `Só é possível reenviar itens com status FALHA (atual: ${item.status}).` }); return; }
            const agora = new Date().toISOString();
            await db.run(`UPDATE fila_notificacoes SET status = 'PENDENTE', tentativas = 0, erro = NULL, proxima_tentativa = ? WHERE id = ?`, [agora, id]);
            res.json({ sucesso: true, motivo: `Notificação #${id} voltou para a fila e será reenviada.` });
        }
        catch (err) { res.status(500).json({ sucesso: false, motivo: err?.message }); }
    });
    // API: MARCAR AÇÕES NO DISCORD (chave mestra do painel web)
    // Permite/bloqueia o jogador de marcar (agendar) ações pelo painel no Discord.
    app.get('/api/painel/marcar-acoes', authMiddleware, async (req, res) => {
        try {
            const cfg = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            res.json({ sucesso: true, ativo: Number(cfg.marcar_acoes_no_discord ?? 1) === 1 });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    app.post('/api/painel/marcar-acoes', authMiddleware, async (req, res) => {
        try {
            const cfgAntes = await configRepository_1.ConfigRepository.obterConfig(env_1.env.DISCORD_GUILD_ID);
            const antes = Number(cfgAntes.marcar_acoes_no_discord ?? 1) === 1;
            const ativoDesejado = req.body?.ativo === true || req.body?.ativo === 1 || req.body?.ativo === '1' || req.body?.ativo === 'true';
            const cfg = await configRepository_1.ConfigRepository.atualizarConfig(env_1.env.DISCORD_GUILD_ID, { marcar_acoes_no_discord: ativoDesejado ? 1 : 0 });
            const depois = Number(cfg.marcar_acoes_no_discord ?? 1) === 1;
            if (antes !== depois) {
                await auditoriaRepository_1.AuditoriaRepository.registrar({
                    usuario_id: 'painel-web',
                    usuario_tag: 'Painel Web',
                    operacao: 'ALTERNAR_MARCAR_ACOES_DISCORD',
                    entidade: 'configuracoes',
                    entidade_id: '0',
                    estado_anterior: antes ? 'ativa' : 'bloqueada',
                    estado_posterior: depois ? 'ativa' : 'bloqueada',
                    justificativa: `Marcação de ações no Discord ${depois ? 'ATIVADA' : 'BLOQUEADA'} via Painel Web (jogadores ${depois ? 'podem' : 'não podem'} agendar ações pelo painel).`
                });
                logger_1.logger.warn(`[PAINEL WEB] Marcação de ações no Discord ${depois ? 'ATIVADA' : 'BLOQUEADA'}.`);
            }
            // Reflete o estado no painel público na hora (aviso de pausa ou normal)
            atualizarPainelDiscord();
            res.json({ sucesso: true, ativo: depois });
        }
        catch (err) {
            logger_1.logger.error('[PAINEL WEB] Erro ao alternar marcação de ações no Discord:', err);
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: ORGANIZAÇÕES (limites diários de ações por porte)
    app.get('/api/organizacoes', authMiddleware, async (req, res) => {
        try {
            res.json(await organizacoesRepository_1.OrganizacoesRepository.listar());
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    app.post('/api/organizacoes', authMiddleware, async (req, res) => {
        try {
            const r = await organizacoesRepository_1.OrganizacoesRepository.criar(req.body || {});
            if (!r.sucesso)
                return res.status(400).json({ sucesso: false, motivo: r.motivo });
            res.status(201).json(r);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    app.put('/api/organizacoes/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const r = await organizacoesRepository_1.OrganizacoesRepository.atualizar(id, req.body || {});
            if (!r.sucesso)
                return res.status(r.motivo === 'Organização não encontrada.' ? 404 : 400).json({ sucesso: false, motivo: r.motivo });
            res.json(r);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    app.delete('/api/organizacoes/:id', authMiddleware, async (req, res) => {
        try {
            const id = parseInt(String(req.params.id), 10);
            const r = await organizacoesRepository_1.OrganizacoesRepository.excluir(id);
            if (!r.sucesso)
                return res.status(404).json({ sucesso: false, motivo: r.motivo });
            res.json(r);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: SINCRONIZAR PAINEL DISCORD
    app.post('/api/painel/sincronizar', authMiddleware, async (req, res) => {
        try {
            if (!activeDiscordClient) {
                res.json({ sucesso: false, motivo: 'Bot Discord não está conectado no momento.' });
                return;
            }
            const sucesso = await painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID);
            res.json({ sucesso });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: RELATÓRIOS GERAIS E ESTATÍSTICAS COMPLETAS
    app.get('/api/relatorios', authMiddleware, async (req, res) => {
        try {
            const filtros = {
                periodo: req.query.periodo || 'todos',
                status: req.query.status || 'TODOS',
                acao_id: req.query.acao_id ? parseInt(String(req.query.acao_id), 10) : undefined
            };
            const relatorio = await relatorioService_1.RelatorioService.gerarRelatorio(filtros);
            res.json(relatorio);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: EXPORTAÇÃO DE RELATÓRIO EM CSV (EXCEL)
    app.get('/api/relatorios/export-csv', authMiddleware, async (req, res) => {
        try {
            const filtros = {
                periodo: req.query.periodo || 'todos',
                status: req.query.status || 'TODOS',
                acao_id: req.query.acao_id ? parseInt(String(req.query.acao_id), 10) : undefined
            };
            const relatorio = await relatorioService_1.RelatorioService.gerarRelatorio(filtros);
            const csv = relatorioService_1.RelatorioService.gerarCSV(relatorio);
            const nomeArquivo = `relatorio_acoes_${filtros.periodo}_${Date.now()}.csv`;
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${nomeArquivo}"`);
            res.send(csv);
        }
        catch (err) {
            res.status(500).send(`Erro ao gerar CSV: ${err?.message}`);
        }
    });
    // API: BACKUPS & AUDITORIA
    app.get('/api/backups', authMiddleware, async (req, res) => {
        try {
            const backups = await backupService_1.BackupService.listarBackups();
            res.json(backups);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    app.post('/api/backup/criar', authMiddleware, async (req, res) => {
        try {
            const resBackup = await backupService_1.BackupService.criarBackup('PAINEL_WEB');
            res.json(resBackup);
        }
        catch (err) {
            res.status(500).json({ sucesso: false, erro: err?.message });
        }
    });
    app.get('/api/backup/download/:arquivo', (req, res) => {
        const nomeArquivo = path_1.default.basename(String(req.params.arquivo));
        const caminho = path_1.default.join(backupService_1.BackupService.getBackupDir(), nomeArquivo);
        if (fs_1.default.existsSync(caminho)) {
            res.download(caminho, nomeArquivo);
        }
        else {
            res.status(404).send('Arquivo de backup não encontrado.');
        }
    });
    app.get('/api/auditoria', authMiddleware, async (req, res) => {
        try {
            const logs = await auditoriaRepository_1.AuditoriaRepository.listarRecentes(30);
            // Apenas exibição: os logs de auditoria são imutáveis e não são reescritos no banco
            await nomesService_1.NomesService.aplicar(logs, [['usuario_id', 'usuario_tag']]).catch(() => null);
            res.json(logs);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: OCORRÊNCIAS REGISTRADAS PELA POLÍCIA
    app.get('/api/ocorrencias', authMiddleware, async (req, res) => {
        try {
            const acaoId = req.query.acao_id ? parseInt(String(req.query.acao_id), 10) : undefined;
            const lista = await ocorrenciaService_1.OcorrenciaService.listar({ acao_id: Number.isFinite(acaoId) ? acaoId : undefined });
            await nomesService_1.NomesService.aplicar(lista);
            res.json(lista.map(o => ({ ...o, tipo_rotulo: (0, ocorrenciaService_1.rotuloOcorrencia)(o.tipo) })));
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: REINICIAR REGISTROS (zona de perigo)
    // Apaga apenas os registros de uso (solicitações, ocorrências, avisos, fila de
    // notificações e auditoria) e devolve à DISPONIBILIDADE os horários travados por
    // esses registros. NÃO toca em ações, horários, grade fixa, organizações nem
    // configurações. Cria um backup automático antes do apagão. Exige a senha do painel.
    app.post('/api/reiniciar-registros', authMiddleware, async (req, res) => {
        try {
            const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
            if (!password || !senhaConfere(password)) {
                res.status(403).json({ sucesso: false, motivo: 'Senha do painel incorreta. Operação cancelada — nada foi alterado.' });
                return;
            }
            // 1. Backup de segurança antes de apagar qualquer coisa
            const resBackup = await backupService_1.BackupService.criarBackup('REINICIO');
            if (!resBackup?.sucesso) {
                res.status(500).json({ sucesso: false, motivo: `Não foi possível criar o backup de segurança (${resBackup?.motivo || 'erro desconhecido'}). Nada foi apagado.` });
                return;
            }
            const backupArquivo = resBackup.arquivo;
            // 2. Apagão transacional dos registros de uso
            const db = await (0, connection_1.getDatabase)();
            const agora = new Date().toISOString();
            const apagados = {};
            await db.run('BEGIN IMMEDIATE;');
            try {
                // Horários travados por registros que estão sumindo voltam a DISPONÍVEL
                const rLibera = await db.run(`UPDATE horarios SET status = 'DISPONIVEL', solicitacao_ativa_id = NULL, atualizado_em = ? WHERE status <> 'DISPONIVEL'`, [agora]);
                apagados.horarios_liberados = rLibera.changes ?? 0;
                for (const tabela of ['ocorrencias', 'solicitacoes', 'avisos_policia', 'fila_notificacoes', 'logs_auditoria']) {
                    const rDel = await db.run(`DELETE FROM ${tabela}`);
                    apagados[tabela] = rDel.changes ?? 0;
                }
                await db.run('COMMIT;');
            }
            catch (txErr) {
                await db.run('ROLLBACK;');
                throw txErr;
            }
            // 3. Registra o próprio reinício (a auditoria foi zerada, este é o novo primeiro registro)
            await auditoriaRepository_1.AuditoriaRepository.registrar({
                usuario_id: 'painel-web',
                usuario_tag: 'Painel Web',
                operacao: 'REINICIO_REGISTROS',
                entidade: 'sistema',
                entidade_id: '0',
                estado_anterior: 'registros de teste',
                estado_posterior: 'limpo para produção',
                justificativa: `Reinício de registros via Painel Web. Backup de segurança: ${backupArquivo}. Apagados: ${Object.entries(apagados).map(([t, n]) => `${t}=${n}`).join(', ')}.`
            });
            // 4. Republica o painel público para refletir o estado limpo
            if (activeDiscordClient && env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
            }
            logger_1.logger.warn(`[PAINEL WEB] REINÍCIO DE REGISTROS executado. Backup: ${backupArquivo}. Apagados: ${JSON.stringify(apagados)}`);
            res.json({
                sucesso: true,
                backup: backupArquivo,
                apagados,
                motivo: `Registros reiniciados. Backup de segurança criado: ${backupArquivo}.`
            });
        }
        catch (err) {
            logger_1.logger.error('[PAINEL WEB] Erro ao reiniciar registros:', err);
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    // API: AVISOS PUBLICADOS PELA POLÍCIA
    app.get('/api/avisos', authMiddleware, async (req, res) => {
        try {
            const lista = await avisosService_1.AvisosService.listarRecentes(50);
            await nomesService_1.NomesService.aplicar(lista, [['policial_id', 'policial_tag']]);
            res.json(lista);
        }
        catch (err) {
            res.status(500).json({ erro: err?.message });
        }
    });
    // API: PUBLICAR/ATUALIZAR O EMBED "ENVIAR AVISO" NO DISCORD
    app.post('/api/painel/avisos/publicar', authMiddleware, async (req, res) => {
        try {
            if (!activeDiscordClient) {
                res.json({ sucesso: false, motivo: 'Bot Discord não está conectado no momento.' });
                return;
            }
            const sucesso = await avisosService_1.AvisosService.publicarOuAtualizarPainel(activeDiscordClient, env_1.env.DISCORD_GUILD_ID);
            res.json({
                sucesso,
                motivo: sucesso ? undefined : 'Não foi possível publicar. Verifique o canal do painel de avisos e as permissões do bot.'
            });
        }
        catch (err) {
            res.status(500).json({ sucesso: false, motivo: err?.message });
        }
    });
    return app;
}
function startWebServer(discordClient, port = env_1.env.WEB_PORT) {
    if (discordClient) {
        setDiscordClient(discordClient);
    }
    const app = createWebServer();
    const host = '0.0.0.0';
    return new Promise((resolve, reject) => {
        const server = app.listen(port, host, () => {
            logger_1.logger.info(`[PAINEL WEB] Servidor Web ativo e ouvindo em http://${host}:${port}`);
            logger_1.logger.info(`[PAINEL WEB] Autenticação: ${env_1.env.WEB_ADMIN_PASSWORD_GERADA ? "senha temporária gerada (veja aviso de segurança abaixo)" : "senha definida via WEB_ADMIN_PASSWORD"}`);
            resolve(port);
        });
        server.on('error', (err) => {
            if (err.code === 'EACCES' && port === 80) {
                logger_1.logger.warn('[PAINEL WEB] Permissão negada para porta 80. Alternando automaticamente para a porta 3000...');
                server.close();
                const fallbackServer = app.listen(3000, host, () => {
                    logger_1.logger.info(`[PAINEL WEB] Servidor Web ativo na porta de contingência 3000: http://${host}:3000`);
                    resolve(3000);
                });
                fallbackServer.on('error', reject);
            }
            else {
                logger_1.logger.error('[PAINEL WEB] Erro no servidor web:', err);
                reject(err);
            }
        });
    });
}
//# sourceMappingURL=server.js.map