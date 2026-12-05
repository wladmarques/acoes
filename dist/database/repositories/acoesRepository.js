"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AcoesRepository = void 0;
const connection_1 = require("../connection");
const mutex_1 = require("../../utils/mutex");
const env_1 = require("../../config/env");
const PORTES_VALIDOS = ['PEQUENO', 'MEDIO', 'GRANDE'];
const REGRAS_PADRAO = {
    min_criminosos: 1,
    max_criminosos: 1,
    min_policiais: 1,
    max_policiais: 1,
    proporcao: '',
    armamento_minimo: '',
    negociacao_obrigatoria: false,
    saida_liberada: false,
    veiculos_utilitarios: false,
    locais_proibidos: 'Nenhum',
    restricoes_especificas: '',
    regras_adicionais: ''
};
/** Data de hoje (YYYY-MM-DD) no fuso horário configurado da cidade. */
function hojeNoFuso() {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: env_1.env.TIMEZONE,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(new Date());
    }
    catch {
        return new Date().toISOString().slice(0, 10);
    }
}
class AcoesRepository {
    static async criar(dto) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        const regrasJson = JSON.stringify(dto.regras);
        const porte = dto.porte || 'MEDIO';
        const result = await db.run(`INSERT INTO acoes (nome, descricao, categoria, porte, imagem_url, regras, status, criado_por, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, 'ATIVA', ?, ?, ?)`, [
            dto.nome.trim(),
            dto.descricao.trim(),
            dto.categoria.trim(),
            porte,
            dto.imagem_url || null,
            regrasJson,
            dto.criado_por,
            agora,
            agora
        ]);
        const id = result.lastID;
        return (await this.buscarPorId(id));
    }
    static async buscarPorId(id) {
        const db = await (0, connection_1.getDatabase)();
        const acao = await db.get('SELECT * FROM acoes WHERE id = ?', [id]);
        return acao || null;
    }
    /** Normaliza nomes para comparação (maiúsculas/minúsculas com acentos e espaços extras). */
    static normalizarNome(nome) {
        return String(nome || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
    }
    /**
     * Busca por nome sem diferenciar maiúsculas/minúsculas — inclusive letras acentuadas
     * (o LOWER() nativo do SQLite só trata caracteres ASCII, ex.: "AÇÃO" ≠ "ação").
     */
    static async buscarPorNome(nome, ignorarId) {
        const db = await (0, connection_1.getDatabase)();
        const alvo = this.normalizarNome(nome);
        const todas = await db.all('SELECT * FROM acoes');
        return todas.find(a => a.id !== ignorarId && this.normalizarNome(a.nome) === alvo) || null;
    }
    static async listarAtivas() {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM acoes WHERE status = "ATIVA" ORDER BY nome ASC');
    }
    static async listarTodas() {
        const db = await (0, connection_1.getDatabase)();
        return db.all('SELECT * FROM acoes ORDER BY id ASC');
    }
    static async atualizarStatus(id, status) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date().toISOString();
        const result = await db.run('UPDATE acoes SET status = ?, atualizado_em = ? WHERE id = ?', [status, agora, id]);
        return (result.changes ?? 0) > 0;
    }
    static async atualizar(id, dados) {
        const db = await (0, connection_1.getDatabase)();
        const acaoAtual = await this.buscarPorId(id);
        if (!acaoAtual)
            return false;
        const agora = new Date().toISOString();
        const nome = dados.nome ? dados.nome.trim() : acaoAtual.nome;
        const descricao = dados.descricao !== undefined ? dados.descricao.trim() : acaoAtual.descricao;
        const categoria = dados.categoria !== undefined ? dados.categoria.trim() : acaoAtual.categoria;
        const porte = dados.porte !== undefined ? dados.porte : (acaoAtual.porte || 'MEDIO');
        const imagem_url = dados.imagem_url !== undefined ? dados.imagem_url : acaoAtual.imagem_url;
        const regrasJson = dados.regras ? JSON.stringify(dados.regras) : acaoAtual.regras;
        const result = await db.run(`UPDATE acoes 
       SET nome = ?, descricao = ?, categoria = ?, porte = ?, imagem_url = ?, regras = ?, atualizado_em = ?
       WHERE id = ?`, [nome, descricao, categoria, porte, imagem_url, regrasJson, agora, id]);
        return (result.changes ?? 0) > 0;
    }
    static async excluir(id) {
        const db = await (0, connection_1.getDatabase)();
        const acao = await this.buscarPorId(id);
        if (!acao) {
            return { sucesso: false, motivo: 'Ação não encontrada.' };
        }
        const solsAtivas = await db.get('SELECT COUNT(*) as total FROM solicitacoes WHERE acao_id = ? AND status IN ("PENDENTE", "APROVADA")', [id]);
        if ((solsAtivas?.total ?? 0) > 0) {
            return {
                sucesso: false,
                motivo: `Não é possível excluir esta ação pois ela possui ${solsAtivas?.total} solicitação(ões) pendente(s) ou agendada(s). Cancele ou conclua as solicitações primeiro.`
            };
        }
        await db.run('DELETE FROM horarios WHERE acao_id = ?', [id]);
        await db.run('DELETE FROM solicitacoes WHERE acao_id = ?', [id]);
        await db.run('DELETE FROM grade_horarios WHERE acao_id = ?', [id]);
        const res = await db.run('DELETE FROM acoes WHERE id = ?', [id]);
        return { sucesso: (res.changes ?? 0) > 0 };
    }
    /** Converte o JSON de regras salvo no banco em objeto, preenchendo campos ausentes. */
    static parseRegras(regrasJson) {
        try {
            return { ...REGRAS_PADRAO, ...JSON.parse(regrasJson || '{}') };
        }
        catch {
            return { ...REGRAS_PADRAO };
        }
    }
    /**
     * Valida os dados finais (já mesclados) de uma ação.
     * Retorna uma mensagem de erro em português ou null se estiver tudo correto.
     */
    static validarDados(dados) {
        if (!dados.nome || dados.nome.trim().length < 2)
            return 'O nome da ação deve ter pelo menos 2 caracteres.';
        if (dados.nome.trim().length > 80)
            return 'O nome da ação deve ter no máximo 80 caracteres.';
        if (!dados.categoria || !dados.categoria.trim())
            return 'A categoria é obrigatória.';
        if (!dados.descricao || !dados.descricao.trim())
            return 'A descrição é obrigatória.';
        if (!PORTES_VALIDOS.includes(dados.porte))
            return 'Porte inválido. Use PEQUENO, MEDIO ou GRANDE.';
        const r = dados.regras;
        const inteiros = [
            ['min_criminosos', 'Mínimo de criminosos'],
            ['max_criminosos', 'Máximo de criminosos'],
            ['min_policiais', 'Mínimo de policiais'],
            ['max_policiais', 'Máximo de policiais']
        ];
        for (const [campo, rotulo] of inteiros) {
            const v = r[campo];
            if (!Number.isInteger(v) || v < 0 || v > 500)
                return `${rotulo} deve ser um número inteiro entre 0 e 500.`;
        }
        if (r.min_criminosos > r.max_criminosos)
            return 'O mínimo de criminosos não pode ser maior que o máximo.';
        if (r.min_policiais > r.max_policiais)
            return 'O mínimo de policiais não pode ser maior que o máximo.';
        if (dados.imagem_url && !/^https?:\/\/\S+$/i.test(dados.imagem_url)) {
            return 'A URL da imagem deve começar com http:// ou https://';
        }
        return null;
    }
    /** Aplica alterações parciais sobre a ação atual (regras são mescladas campo a campo). */
    static mesclar(acaoAtual, dados) {
        const regrasAtuais = this.parseRegras(acaoAtual.regras);
        const regrasNovas = { ...regrasAtuais };
        if (dados.regras) {
            for (const [k, v] of Object.entries(dados.regras)) {
                if (v !== undefined && v !== null)
                    regrasNovas[k] = v;
            }
        }
        for (const campo of ['min_criminosos', 'max_criminosos', 'min_policiais', 'max_policiais']) {
            regrasNovas[campo] = Number(regrasNovas[campo]);
        }
        const texto = (v, atual) => (typeof v === 'string' ? v.trim() : atual);
        let imagem = acaoAtual.imagem_url;
        if (dados.imagem_url !== undefined) {
            imagem = typeof dados.imagem_url === 'string' && dados.imagem_url.trim() ? dados.imagem_url.trim() : null;
        }
        return {
            nome: texto(dados.nome, acaoAtual.nome).replace(/\s+/g, ' '),
            categoria: texto(dados.categoria, acaoAtual.categoria),
            descricao: texto(dados.descricao, acaoAtual.descricao),
            porte: (dados.porte || acaoAtual.porte || 'MEDIO'),
            imagem_url: imagem,
            regras: regrasNovas
        };
    }
    /**
     * Edita uma ação existente com validação completa e checagem de nome duplicado.
     * Horários e solicitações vinculados são preservados.
     */
    static async editar(id, dados) {
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const acaoAtual = await this.buscarPorId(id);
            if (!acaoAtual)
                return { sucesso: false, motivo: 'Ação não encontrada.' };
            const final = this.mesclar(acaoAtual, dados);
            const erro = this.validarDados(final);
            if (erro)
                return { sucesso: false, motivo: erro };
            const duplicada = await this.buscarPorNome(final.nome, id);
            if (duplicada) {
                return { sucesso: false, motivo: `Já existe outra ação chamada "${final.nome}" (ID #${duplicada.id}).` };
            }
            await db.run(`UPDATE acoes
         SET nome = ?, descricao = ?, categoria = ?, porte = ?, imagem_url = ?, regras = ?, atualizado_em = ?
         WHERE id = ?`, [final.nome, final.descricao, final.categoria, final.porte, final.imagem_url, JSON.stringify(final.regras), new Date().toISOString(), id]);
            return { sucesso: true, acao: (await this.buscarPorId(id)) };
        });
    }
    /** Gera um nome único para a cópia: "Nome (Cópia)", "Nome (Cópia 2)", ... */
    static async gerarNomeCopia(nomeOriginal) {
        const base = nomeOriginal.replace(/\s*\(Cópia(?: \d+)?\)$/i, '').trim();
        for (let i = 1; i < 1000; i++) {
            const candidato = i === 1 ? `${base} (Cópia)` : `${base} (Cópia ${i})`;
            if (!(await this.buscarPorNome(candidato)))
                return candidato.slice(0, 80);
        }
        return `${base} (Cópia ${Date.now()})`.slice(0, 80);
    }
    /**
     * Clona uma ação (regras, porte, imagem, descrição) em uma única transação atômica.
     * - Permite sobrescrever qualquer campo do clone antes de salvar.
     * - Opcionalmente copia os horários FUTUROS da ação original como DISPONÍVEIS
     *   (reservas, solicitações e históricos nunca são copiados).
     * - Por padrão a cópia nasce SUSPENSA para revisão antes de aparecer no painel público.
     */
    static async clonar(idOrigem, opcoes) {
        const origem = await this.buscarPorId(idOrigem);
        if (!origem)
            return { sucesso: false, motivo: 'Ação de origem não encontrada.' };
        const nomeSugerido = opcoes.nome && opcoes.nome.trim() ? opcoes.nome.trim() : await this.gerarNomeCopia(origem.nome);
        return mutex_1.dbTransactionMutex.runExclusive(async () => {
            const db = await (0, connection_1.getDatabase)();
            const final = this.mesclar(origem, { ...opcoes, nome: nomeSugerido });
            const erro = this.validarDados(final);
            if (erro)
                return { sucesso: false, motivo: erro };
            const duplicada = await this.buscarPorNome(final.nome);
            if (duplicada) {
                return { sucesso: false, motivo: `Já existe uma ação chamada "${final.nome}" (ID #${duplicada.id}). Escolha outro nome.` };
            }
            const agora = new Date().toISOString();
            const status = opcoes.ativar ? 'ATIVA' : 'SUSPENSA';
            await db.run('BEGIN IMMEDIATE TRANSACTION;');
            try {
                const ins = await db.run(`INSERT INTO acoes (nome, descricao, categoria, porte, imagem_url, regras, status, criado_por, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [final.nome, final.descricao, final.categoria, final.porte, final.imagem_url, JSON.stringify(final.regras), status, opcoes.criado_por, agora, agora]);
                const novoId = ins.lastID;
                let horariosCopiados = 0;
                if (opcoes.copiar_horarios) {
                    const r = await db.run(`INSERT OR IGNORE INTO horarios (acao_id, data, hora_inicio, duracao, status, solicitacao_ativa_id, observacoes, criado_em, atualizado_em)
             SELECT ?, data, hora_inicio, duracao, 'DISPONIVEL', NULL, observacoes, ?, ?
             FROM horarios
             WHERE acao_id = ? AND data >= ? AND grade_id IS NULL`, [novoId, agora, agora, idOrigem, hojeNoFuso()]);
                    horariosCopiados = r.changes ?? 0;
                    // Copia também a grade diária (horários fixos) da ação original
                    await db.run(`INSERT OR IGNORE INTO grade_horarios (acao_id, hora_inicio, duracao, dias_semana, observacoes, ativo, criado_em, atualizado_em)
             SELECT ?, hora_inicio, duracao, dias_semana, observacoes, ativo, ?, ?
             FROM grade_horarios WHERE acao_id = ?`, [novoId, agora, agora, idOrigem]);
                }
                await db.run('COMMIT;');
                return { sucesso: true, acao: (await this.buscarPorId(novoId)), horariosCopiados };
            }
            catch (err) {
                await db.run('ROLLBACK;').catch(() => null);
                if (String(err?.message || err).includes('UNIQUE')) {
                    return { sucesso: false, motivo: `Já existe uma ação chamada "${final.nome}".` };
                }
                throw err;
            }
        });
    }
}
exports.AcoesRepository = AcoesRepository;
//# sourceMappingURL=acoesRepository.js.map