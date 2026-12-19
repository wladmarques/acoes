"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initDatabaseSchema = initDatabaseSchema;
exports.checkDatabaseIntegrity = checkDatabaseIntegrity;
const logger_1 = require("../utils/logger");
async function initDatabaseSchema(db) {
    logger_1.logger.info('[SCHEMA] Inicializando verificação e migrações do banco de dados...');
    // Tabela de controle de migrações
    await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
    // Tabelas essenciais
    await db.exec(`
    -- Ações Cadastradas
    CREATE TABLE IF NOT EXISTS acoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE,
      descricao TEXT NOT NULL,
      categoria TEXT NOT NULL,
      porte TEXT NOT NULL DEFAULT 'MEDIO',
      imagem_url TEXT,
      regras TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ATIVA',
      criado_por TEXT NOT NULL,
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL
    );

    -- Horários disponíveis e agendados
    CREATE TABLE IF NOT EXISTS horarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      acao_id INTEGER NOT NULL,
      data TEXT NOT NULL,
      hora_inicio TEXT NOT NULL,
      duracao INTEGER NOT NULL DEFAULT 60,
      status TEXT NOT NULL DEFAULT 'DISPONIVEL',
      solicitacao_ativa_id INTEGER,
      observacoes TEXT,
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL,
      FOREIGN KEY (acao_id) REFERENCES acoes(id) ON DELETE CASCADE,
      CONSTRAINT uq_acao_data_hora UNIQUE (acao_id, data, hora_inicio)
    );

    -- Ocorrências registradas pela Polícia em ações aprovadas (não comparecimento, desrespeito...)
    CREATE TABLE IF NOT EXISTS ocorrencias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitacao_id INTEGER NOT NULL,
      acao_id INTEGER NOT NULL,
      jogador_id TEXT NOT NULL,
      jogador_tag TEXT NOT NULL,
      tipo TEXT NOT NULL,
      descricao TEXT NOT NULL,
      envolvidos TEXT,
      policial_id TEXT NOT NULL,
      policial_tag TEXT NOT NULL,
      acao_cancelada INTEGER NOT NULL DEFAULT 0,
      status_anterior TEXT,
      evidencia_url TEXT,
      mensagem_url TEXT,
      criado_em TEXT NOT NULL,
      FOREIGN KEY (solicitacao_id) REFERENCES solicitacoes(id) ON DELETE CASCADE
    );

    -- Avisos publicados pela Polícia pelo painel de avisos
    CREATE TABLE IF NOT EXISTS avisos_policia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      policial_id TEXT NOT NULL,
      policial_tag TEXT NOT NULL,
      titulo TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      mencao TEXT,
      com_imagem INTEGER NOT NULL DEFAULT 0,
      canal_id TEXT,
      mensagem_id TEXT,
      criado_em TEXT NOT NULL
    );

    -- Grade diária: horários fixos de cada ação (as vagas do dia são geradas automaticamente)
    CREATE TABLE IF NOT EXISTS grade_horarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      acao_id INTEGER NOT NULL,
      hora_inicio TEXT NOT NULL,
      duracao INTEGER NOT NULL DEFAULT 60,
      dias_semana TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
      observacoes TEXT,
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL,
      FOREIGN KEY (acao_id) REFERENCES acoes(id) ON DELETE CASCADE,
      CONSTRAINT uq_grade_acao_hora UNIQUE (acao_id, hora_inicio)
    );

    -- Solicitações de Agendamento
    CREATE TABLE IF NOT EXISTS solicitacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      horario_id INTEGER NOT NULL,
      acao_id INTEGER NOT NULL,
      jogador_id TEXT NOT NULL,
      jogador_tag TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDENTE',
      solicitada_em TEXT NOT NULL,
      policial_id TEXT,
      policial_tag TEXT,
      decidido_em TEXT,
      motivo_rejeicao TEXT,
      motivo_cancelamento TEXT,
      mensagem_policia_id TEXT,
      historico TEXT NOT NULL DEFAULT '[]',
      organizacao_id INTEGER,
      quantidade INTEGER,
      grupo_livre TEXT,
      FOREIGN KEY (horario_id) REFERENCES horarios(id) ON DELETE CASCADE,
      FOREIGN KEY (acao_id) REFERENCES acoes(id) ON DELETE CASCADE
    );

    -- Organizações da cidade (limites diários de ações por porte)
    CREATE TABLE IF NOT EXISTS organizacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      role_id TEXT NOT NULL,
      limite_pequeno_dia INTEGER NOT NULL DEFAULT 0,
      limite_medio_dia INTEGER NOT NULL DEFAULT 0,
      limite_grande_dia INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL
    );

    -- Configurações por Servidor (Guild)
    CREATE TABLE IF NOT EXISTS configuracoes (
      guild_id TEXT PRIMARY KEY,
      cargo_policia_id TEXT,
      cargo_admin_id TEXT,
      cargo_ilegal_id TEXT,
      canal_painel_publico_id TEXT,
      canal_solicitacoes_policia_id TEXT,
      canal_notificacoes_decisoes_id TEXT,
      canal_horarios_livres_id TEXT,
      canal_logs_id TEXT,
      timezone TEXT NOT NULL DEFAULT 'America/Belem',
      antecedencia_minima_minutos INTEGER NOT NULL DEFAULT 30,
      max_dias_agendamento INTEGER NOT NULL DEFAULT 7,
      intervalo_min_acoes_minutos INTEGER NOT NULL DEFAULT 15,
      max_acoes_grande_dia INTEGER NOT NULL DEFAULT 1,
      max_acoes_medio_dia INTEGER NOT NULL DEFAULT 2,
      max_acoes_total_dia INTEGER NOT NULL DEFAULT 3,
      grade_dias_antecedencia INTEGER NOT NULL DEFAULT 1,
      agendamento_somente_hoje INTEGER NOT NULL DEFAULT 1,
      marcar_acoes_no_discord INTEGER NOT NULL DEFAULT 1,
      tempo_mensagens_efemeras_seg INTEGER NOT NULL DEFAULT 60,
      canal_acoes_negadas_id TEXT DEFAULT '1562836740429971521',
      canal_painel_avisos_id TEXT DEFAULT '1562836740429971518',
      canal_avisos_policia_id TEXT DEFAULT '1562836740429971523',
      painel_avisos_msg_id TEXT,
      painel_publico_msg_id TEXT
    );

    -- Logs de Auditoria Administrativa
    CREATE TABLE IF NOT EXISTS logs_auditoria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id TEXT NOT NULL,
      usuario_tag TEXT NOT NULL,
      operacao TEXT NOT NULL,
      entidade TEXT NOT NULL,
      entidade_id TEXT NOT NULL,
      estado_anterior TEXT,
      estado_posterior TEXT,
      data_hora TEXT NOT NULL,
      justificativa TEXT
    );

    -- Fila Persistente de Notificações
    CREATE TABLE IF NOT EXISTS fila_notificacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo TEXT NOT NULL,
      destinatario_tipo TEXT NOT NULL,
      destinatario_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      solicitacao_id INTEGER,
      status TEXT NOT NULL DEFAULT 'PENDENTE',
      tentativas INTEGER NOT NULL DEFAULT 0,
      max_tentativas INTEGER NOT NULL DEFAULT 5,
      proxima_tentativa TEXT NOT NULL,
      erro TEXT,
      idempotency_key TEXT UNIQUE NOT NULL,
      criado_em TEXT NOT NULL
    );

    -- Índices para alta performance
    CREATE INDEX IF NOT EXISTS idx_horarios_status ON horarios(status);
    CREATE INDEX IF NOT EXISTS idx_horarios_acao_data ON horarios(acao_id, data);
    CREATE INDEX IF NOT EXISTS idx_horarios_data_hora ON horarios(data, hora_inicio);
    CREATE INDEX IF NOT EXISTS idx_grade_acao ON grade_horarios(acao_id);
    CREATE INDEX IF NOT EXISTS idx_ocorrencias_solicitacao ON ocorrencias(solicitacao_id);
    CREATE INDEX IF NOT EXISTS idx_ocorrencias_criado ON ocorrencias(criado_em);
    CREATE INDEX IF NOT EXISTS idx_solicitacoes_jogador ON solicitacoes(jogador_id);
    CREATE INDEX IF NOT EXISTS idx_solicitacoes_status ON solicitacoes(status);
    CREATE INDEX IF NOT EXISTS idx_solicitacoes_horario ON solicitacoes(horario_id);
    CREATE INDEX IF NOT EXISTS idx_fila_status_tentativa ON fila_notificacoes(status, proxima_tentativa);
    CREATE INDEX IF NOT EXISTS idx_auditoria_entidade ON logs_auditoria(entidade, entidade_id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_organizacoes_nome ON organizacoes(lower(nome));
    CREATE UNIQUE INDEX IF NOT EXISTS uq_organizacoes_role ON organizacoes(role_id) WHERE role_id IS NOT NULL;
  `);
    // Migrações seguras incrementais em bancos de dados já existentes
    try {
        const colsAcoes = (await db.all('PRAGMA table_info(acoes)')).map(c => c.name);
        if (!colsAcoes.includes('porte')) {
            await db.exec("ALTER TABLE acoes ADD COLUMN porte TEXT NOT NULL DEFAULT 'MEDIO';");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'porte' adicionada à tabela acoes com sucesso.");
        }
        const colsConfig = (await db.all('PRAGMA table_info(configuracoes)')).map(c => c.name);
        if (!colsConfig.includes('cargo_cidadao_vantus_id')) await db.exec('ALTER TABLE configuracoes ADD COLUMN cargo_cidadao_vantus_id TEXT;');
        if (!colsConfig.includes('canal_painel_vantus_id')) await db.exec('ALTER TABLE configuracoes ADD COLUMN canal_painel_vantus_id TEXT;');
        if (!colsConfig.includes('painel_vantus_msg_id')) await db.exec('ALTER TABLE configuracoes ADD COLUMN painel_vantus_msg_id TEXT;');
        if (!colsConfig.includes('canal_aprovadas_vantus_id')) await db.exec('ALTER TABLE configuracoes ADD COLUMN canal_aprovadas_vantus_id TEXT;');
        if (!colsConfig.includes('canal_negadas_vantus_id')) await db.exec('ALTER TABLE configuracoes ADD COLUMN canal_negadas_vantus_id TEXT;');
        if (!colsConfig.includes('canal_ocorrencias_vantus_id')) await db.exec('ALTER TABLE configuracoes ADD COLUMN canal_ocorrencias_vantus_id TEXT;');
        if (!colsConfig.includes('max_acoes_grande_dia')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN max_acoes_grande_dia INTEGER NOT NULL DEFAULT 1;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'max_acoes_grande_dia' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('max_acoes_medio_dia')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN max_acoes_medio_dia INTEGER NOT NULL DEFAULT 2;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'max_acoes_medio_dia' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('max_acoes_total_dia')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN max_acoes_total_dia INTEGER NOT NULL DEFAULT 3;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'max_acoes_total_dia' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('grade_dias_antecedencia')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN grade_dias_antecedencia INTEGER NOT NULL DEFAULT 1;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'grade_dias_antecedencia' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('agendamento_somente_hoje')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN agendamento_somente_hoje INTEGER NOT NULL DEFAULT 1;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'agendamento_somente_hoje' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('marcar_acoes_no_discord')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN marcar_acoes_no_discord INTEGER NOT NULL DEFAULT 1;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'marcar_acoes_no_discord' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('cargo_policia_guild_policia_id')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN cargo_policia_guild_policia_id TEXT;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'cargo_policia_guild_policia_id' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('cargo_ilegal_id')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN cargo_ilegal_id TEXT;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'cargo_ilegal_id' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('canal_notificacoes_decisoes_guild_policia_id')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN canal_notificacoes_decisoes_guild_policia_id TEXT;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'canal_notificacoes_decisoes_guild_policia_id' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('canal_acoes_negadas_guild_policia_id')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN canal_acoes_negadas_guild_policia_id TEXT;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'canal_acoes_negadas_guild_policia_id' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('canal_ocorrencias_id')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN canal_ocorrencias_id TEXT;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'canal_ocorrencias_id' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('canal_ocorrencias_guild_policia_id')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN canal_ocorrencias_guild_policia_id TEXT;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'canal_ocorrencias_guild_policia_id' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('antecedencia_pequeno_minutos')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN antecedencia_pequeno_minutos INTEGER NOT NULL DEFAULT 30;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'antecedencia_pequeno_minutos' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('antecedencia_medio_minutos')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN antecedencia_medio_minutos INTEGER NOT NULL DEFAULT 60;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'antecedencia_medio_minutos' adicionada à tabela configuracoes.");
        }
        if (!colsConfig.includes('antecedencia_grande_minutos')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN antecedencia_grande_minutos INTEGER NOT NULL DEFAULT 60;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'antecedencia_grande_minutos' adicionada à tabela configuracoes.");
        }
        const novasColunasCanais = [
            ['canal_acoes_negadas_id', "TEXT DEFAULT '1562836740429971521'"],
            ['canal_painel_avisos_id', "TEXT DEFAULT '1562836740429971518'"],
            ['canal_avisos_policia_id', "TEXT DEFAULT '1562836740429971523'"],
            ['painel_avisos_msg_id', 'TEXT']
        ];
        for (const [coluna, definicao] of novasColunasCanais) {
            if (!colsConfig.includes(coluna)) {
                await db.exec(`ALTER TABLE configuracoes ADD COLUMN ${coluna} ${definicao};`);
                logger_1.logger.info(`[MIGRAÇÃO] Coluna '${coluna}' adicionada à tabela configuracoes.`);
            }
        }
        if (!colsConfig.includes('tempo_mensagens_efemeras_seg')) {
            await db.exec("ALTER TABLE configuracoes ADD COLUMN tempo_mensagens_efemeras_seg INTEGER NOT NULL DEFAULT 60;");
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'tempo_mensagens_efemeras_seg' adicionada à tabela configuracoes.");
        }
        const colsHorarios = (await db.all('PRAGMA table_info(horarios)')).map(c => c.name);
        if (!colsHorarios.includes('grade_id')) {
            await db.exec('ALTER TABLE horarios ADD COLUMN grade_id INTEGER;');
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'grade_id' adicionada à tabela horarios.");
        }
        await db.exec('CREATE INDEX IF NOT EXISTS idx_horarios_grade ON horarios(grade_id);');
        const colsSolicitacoes = (await db.all('PRAGMA table_info(solicitacoes)')).map(c => c.name);
        if (!colsSolicitacoes.includes('organizacao_id')) {
            await db.exec('ALTER TABLE solicitacoes ADD COLUMN organizacao_id INTEGER;');
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'organizacao_id' adicionada à tabela solicitacoes.");
        }
        await db.exec('CREATE INDEX IF NOT EXISTS idx_solicitacoes_organizacao ON solicitacoes(organizacao_id);');
        if (!colsSolicitacoes.includes('mensagem_aprovacao_vantus_id')) await db.exec('ALTER TABLE solicitacoes ADD COLUMN mensagem_aprovacao_vantus_id TEXT;');
        if (!colsSolicitacoes.includes('origem_guild_id')) await db.exec('ALTER TABLE solicitacoes ADD COLUMN origem_guild_id TEXT;');
        if (!colsSolicitacoes.includes('grupo_livre')) {
            await db.exec('ALTER TABLE solicitacoes ADD COLUMN grupo_livre TEXT;');
        }
        if (!colsSolicitacoes.includes('quantidade')) {
            await db.exec('ALTER TABLE solicitacoes ADD COLUMN quantidade INTEGER;');
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'quantidade' adicionada à tabela solicitacoes.");
        }
        if (!colsSolicitacoes.includes('mensagem_aprovacao_id')) {
            await db.exec('ALTER TABLE solicitacoes ADD COLUMN mensagem_aprovacao_id TEXT;');
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'mensagem_aprovacao_id' adicionada à tabela solicitacoes.");
        }
        if (!colsSolicitacoes.includes('mensagem_aprovacao_policia_id')) {
            await db.exec('ALTER TABLE solicitacoes ADD COLUMN mensagem_aprovacao_policia_id TEXT;');
            logger_1.logger.info("[MIGRAÇÃO] Coluna 'mensagem_aprovacao_policia_id' adicionada à tabela solicitacoes.");
        }
    }
    catch (migErr) {
        logger_1.logger.warn('[MIGRAÇÃO] Aviso ao verificar colunas incrementais:', migErr);
    }
    logger_1.logger.info('[SCHEMA] Tabelas e índices verificados/criados com sucesso.');
}
async function checkDatabaseIntegrity(db) {
    try {
        const result = await db.get('PRAGMA integrity_check;');
        const ok = result?.integrity_check === 'ok';
        return {
            ok,
            message: result?.integrity_check || 'Resposta desconhecida'
        };
    }
    catch (error) {
        return {
            ok: false,
            message: error?.message || String(error)
        };
    }
}
//# sourceMappingURL=schema.js.map