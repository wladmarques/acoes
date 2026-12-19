"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const discord_js_1 = require("discord.js");
const client_1 = require("./discord/client");
const env_1 = require("./config/env");
const connection_1 = require("./database/connection");
const schema_1 = require("./database/schema");
const deployCommands_1 = require("./discord/deployCommands");
const notificacaoWorker_1 = require("./services/notificacaoWorker");
const backupService_1 = require("./services/backupService");
const painelService_1 = require("./services/painelService");
const gradeService_1 = require("./services/gradeService");
const ephemeralCleaner_1 = require("./discord/ephemeralCleaner");
const nomesService_1 = require("./services/nomesService");
const avisosService_1 = require("./services/avisosService");
const buttonHandler_1 = require("./discord/handlers/buttonHandler");
const selectHandler_1 = require("./discord/handlers/selectHandler");
const modalHandler_1 = require("./discord/handlers/modalHandler");
const server_1 = require("./web/server");
const logger_1 = require("./utils/logger");
const uploadEmojis_1 = require("./utils/uploadEmojis");
async function bootstrap() {
    logger_1.logger.info('================================================================');
    logger_1.logger.info('🚀 INICIANDO BOT DE GERENCIAMENTO DE AÇÕES - VANTUS');
    logger_1.logger.info('================================================================');
    try {
        // 1. Validação das variáveis de ambiente
        logger_1.logger.info('[INIT] Validando configurações de ambiente...');
        (0, env_1.validateEnv)(false); // Em boot local ou sem token permite validação amigável
        // 2. Inicialização do Banco de Dados SQLite Local Persistente
        logger_1.logger.info(`[INIT] Conectando ao SQLite em: ${env_1.env.DB_PATH}`);
        const db = await (0, connection_1.getDatabase)();
        // 3. Verificação de Integridade e Criação de Tabelas/Migrações
        await (0, schema_1.initDatabaseSchema)(db);
        const integridade = await (0, schema_1.checkDatabaseIntegrity)(db);
        logger_1.logger.info(`[INIT] Integridade do SQLite: ${integridade.ok ? 'SAUDÁVEL (OK)' : integridade.message}`);
        // 3.2. Configuração de 2 Discord (Polícia + cidade): alerta explícito se mal configurada
        if (env_1.env.DISCORD_GUILD_POLICIA_ID === env_1.env.DISCORD_GUILD_ID) {
            logger_1.logger.warn('================================================================');
            logger_1.logger.warn('[ENV] ⚠️ DISCORD_GUILD_POLICIA_ID não configurada (ou igual à guild principal)!');
            logger_1.logger.warn('[ENV] O bot não reconhece o Discord da Polícia: decisões feitas lá leem uma linha de');
            logger_1.logger.warn('[ENV] configuração DIFERENTE da que o Painel Web usa (o duplo anúncio de aprovadas/negadas não funciona).');
            logger_1.logger.warn('[ENV] Correção: defina DISCORD_GUILD_POLICIA_ID=<ID do servidor da Polícia> na Square Cloud e faça novo deploy.');
            logger_1.logger.warn('================================================================');
        }
        const linhasConfig = await db.all('SELECT guild_id FROM configuracoes');
        if (linhasConfig.length > 1) {
            logger_1.logger.warn(`[CONFIG] ⚠️ ${linhasConfig.length} linhas de configuração encontradas (esperada apenas a da guild principal): ${linhasConfig.map(l => l.guild_id).join(', ')}. Linhas extras costumam nascer de um período com DISCORD_GUILD_POLICIA_ID ausente.`);
        }
        // 3.1. Grade diária: abre as vagas do dia automaticamente e limpa as vencidas
        gradeService_1.GradeService.iniciar();
        // 4. Inicia o Painel Web Administrativo se habilitado
        if (env_1.env.WEB_ENABLED) {
            try {
                await (0, server_1.startWebServer)();
                logger_1.logger.info(`[INIT] Painel Web Administrativo online em http://0.0.0.0:${env_1.env.WEB_PORT}`);
                if (env_1.env.WEB_ADMIN_PASSWORD_GERADA) {
                    logger_1.logger.warn('================================================================');
                    logger_1.logger.warn('[SEGURANÇA] WEB_ADMIN_PASSWORD não foi definida nas variáveis de ambiente.');
                    logger_1.logger.warn(`[SEGURANÇA] Senha TEMPORÁRIA gerada para esta sessão: ${env_1.env.WEB_ADMIN_PASSWORD}`);
                    logger_1.logger.warn('[SEGURANÇA] Ela muda a cada reinício. Defina WEB_ADMIN_PASSWORD para fixá-la.');
                    logger_1.logger.warn('================================================================');
                }
            }
            catch (webErr) {
                logger_1.logger.error('[INIT] Falha ao iniciar Servidor Web:', webErr);
            }
        }
        // 5. Se o token do Discord estiver presente, conecta ao Discord
        if (!env_1.env.DISCORD_TOKEN) {
            logger_1.logger.warn('[INIT] DISCORD_TOKEN não fornecido. O bot continuará com o banco e Painel Web inicializados.');
            const encerrarSomenteWeb = async (signal) => {
                logger_1.logger.info(`[SHUTDOWN] Sinal ${signal} recebido. Encerrando com segurança...`);
                gradeService_1.GradeService.parar();
                backupService_1.BackupService.stopAutoBackup();
                await (0, connection_1.closeDatabase)();
                process.exit(0);
            };
            process.on('SIGINT', () => encerrarSomenteWeb('SIGINT'));
            process.on('SIGTERM', () => encerrarSomenteWeb('SIGTERM'));
            return;
        }
        const client = (0, client_1.createDiscordClient)();
        (0, server_1.setDiscordClient)(client);
        // 6. Configuração dos comandos slash em memória
        const commandsMap = new Map();
        for (const cmd of deployCommands_1.commandsList) {
            commandsMap.set(cmd.data.name, cmd);
        }
        // 7. Manipulação de eventos do Discord
        client.once(discord_js_1.Events.ClientReady, async (readyClient) => {
            logger_1.logger.info(`[DISCORD] Conectado com sucesso como ${readyClient.user.tag}!`);
            nomesService_1.NomesService.definirCliente(readyClient);
            // Registra ou sincroniza comandos slash
            try {
                await (0, deployCommands_1.deploySlashCommands)();
            }
            catch (cmdErr) {
                logger_1.logger.error('[INIT] Falha ao registrar comandos slash na API do Discord:', cmdErr);
            }
            // 8. Recupera e atualiza os painéis publicados nos servidores
            if (env_1.env.DISCORD_GUILD_ID) {
                logger_1.logger.info(`[INIT] Atualizando painel público na Guild ${env_1.env.DISCORD_GUILD_ID}...`);
                await painelService_1.PainelService.publicarOuAtualizarPainel(readyClient, env_1.env.DISCORD_GUILD_ID);
                // Embed com o botão "Enviar Aviso" no canal do painel de avisos da Polícia
                await avisosService_1.AvisosService.publicarOuAtualizarPainel(readyClient, env_1.env.DISCORD_GUILD_ID);
            }
            // Sempre que a grade diária abrir/remover vagas, o painel público é atualizado
            if (env_1.env.DISCORD_GUILD_ID) {
                gradeService_1.GradeService.definirAoAlterar(() => {
                    painelService_1.PainelService.publicarOuAtualizarPainel(readyClient, env_1.env.DISCORD_GUILD_ID).catch(() => null);
                    if (env_1.env.DISCORD_GUILD_VANTUS_ID) painelService_1.PainelService.publicarOuAtualizarPainel(readyClient, env_1.env.DISCORD_GUILD_VANTUS_ID).catch(() => null);
                });
            }
            // 8.1. Auto-atualização do painel: a cada 1 minuto o bot recalcula as
            // vagas por porte e republica o painel apenas se algo mudou
            // (vaga expirada pela antecedência, virada de data, mudança de status).
            if (env_1.env.DISCORD_GUILD_ID) {
                painelService_1.PainelService.iniciarAutoAtualizacao(readyClient, env_1.env.DISCORD_GUILD_ID, 60000);
                if (env_1.env.DISCORD_GUILD_VANTUS_ID) {
                    await painelService_1.PainelService.publicarOuAtualizarPainel(readyClient, env_1.env.DISCORD_GUILD_VANTUS_ID);
                    painelService_1.PainelService.iniciarAutoAtualizacao(readyClient, env_1.env.DISCORD_GUILD_VANTUS_ID, 60000);
                }
                logger_1.logger.info('[INIT] Auto-atualização do painel público ativa (a cada 1 min, republica só se mudar).');
            }
            // 9. Inicia os serviços em segundo plano (Workers)
            notificacaoWorker_1.NotificacaoWorker.start(readyClient, 5000);
            backupService_1.BackupService.startAutoBackup(env_1.env.BACKUP_INTERVAL_HOURS);
            logger_1.logger.info('================================================================');
            logger_1.logger.info('✅ SISTEMA TOTALMENTE OPERACIONAL NA SQUARE CLOUD (BOT + PAINEL WEB)!');
            logger_1.logger.info('================================================================');
        });
        // Roteamento central de interações
        client.on(discord_js_1.Events.InteractionCreate, async (interaction) => {
            ephemeralCleaner_1.EphemeralCleaner.instrumentar(interaction);
            try {
                if (interaction.isChatInputCommand()) {
                    const command = commandsMap.get(interaction.commandName);
                    if (!command) {
                        logger_1.logger.warn(`[INTERACTION] Comando desconhecido: ${interaction.commandName}`);
                        return;
                    }
                    await command.execute(interaction);
                    return;
                }
                if (interaction.isButton()) {
                    await buttonHandler_1.ButtonHandler.handle(interaction);
                    return;
                }
                if (interaction.isStringSelectMenu()) {
                    await selectHandler_1.SelectHandler.handle(interaction);
                    return;
                }
                if (interaction.isModalSubmit()) {
                    await modalHandler_1.ModalHandler.handle(interaction);
                    return;
                }
            }
            catch (error) {
                logger_1.logger.error('[INTERACTION] Erro não tratado durante interação:', error);
                const respostaErro = {
                    content: '❌ Ocorreu um erro interno ao processar esta ação. Tente novamente ou contate a administração.',
                    flags: discord_js_1.MessageFlags.Ephemeral
                };
                if (interaction.isRepliable()) {
                    if (interaction.replied || interaction.deferred) {
                        await interaction.followUp(respostaErro).catch(() => null);
                    }
                    else {
                        await interaction.reply(respostaErro).catch(() => null);
                    }
                }
            }
            finally {
                // Agenda a remoção automática das mensagens efêmeras do jogador (canal limpo)
                await ephemeralCleaner_1.EphemeralCleaner.aposInteracao(interaction);
            }
        });
        // 10. Login do bot
        logger_1.logger.info('[DISCORD] Conectando ao Gateway do Discord...');
        await client.login(env_1.env.DISCORD_TOKEN);
        // 10.5. Upload opcional do pack de emojis padrão (SUBIR_EMOJIS=1 no .env)
        if (String(env_1.env.SUBIR_EMOJIS || '').trim() === '1' || String(env_1.env.SUBIR_EMOJIS || '').trim().toLowerCase() === 'true') {
            const guildAlvo = env_1.env.SUBIR_EMOJIS_GUILD || env_1.env.DISCORD_GUILD_ID;
            if (!guildAlvo) {
                logger_1.logger.warn('[EMOJIS] SUBIR_EMOJIS ativo, mas nenhuma guild definida (SUBIR_EMOJIS_GUILD ou DISCORD_GUILD_ID). Upload pulado.');
            }
            else {
                try {
                    const resumo = await uploadEmojis_1.subirEmojis({ token: env_1.env.DISCORD_TOKEN, guildId: guildAlvo });
                    if (resumo.criou > 0) {
                        logger_1.logger.info('[EMOJIS] ===================== CÓDIGOS DOS EMOJIS (colar para configurar o bot) =====================');
                        for (const [nome, codigo] of Object.entries(resumo.tabela)) {
                            logger_1.logger.info(`[EMOJIS] ${nome} = ${codigo}`);
                        }
                        logger_1.logger.info('[EMOJIS] ===================== FIM DA TABELA =====================');
                        logger_1.logger.info('[EMOJIS] Upload concluído. Pode remover SUBIR_EMOJIS do .env (com tudo já subido, o boot só registra 1 linha).');
                    }
                    else if (resumo.falhou > 0) {
                        logger_1.logger.warn(`[EMOJIS] ${resumo.falhou} falhas no upload — veja os avisos acima. O bot continua operacional; rode de novo após corrigir (idempotente).`);
                    }
                    else {
                        logger_1.logger.info(`[EMOJIS] ${resumo.jaExiste} emojis já existiam — nada a fazer. Pode remover SUBIR_EMOJIS do .env.`);
                    }
                }
                catch (e) {
                    logger_1.logger.warn(`[EMOJIS] Upload não concluído: ${e.message || e}. O bot continua operacional.`);
                }
            }
        }
        // 11. Tratamento de desligamento gracioso (Graceful Shutdown)
        const gracefulShutdown = async (signal) => {
            logger_1.logger.info(`[SHUTDOWN] Sinal ${signal} recebido. Encerrando serviços com segurança...`);
            notificacaoWorker_1.NotificacaoWorker.stop();
            backupService_1.BackupService.stopAutoBackup();
            gradeService_1.GradeService.parar();
            ephemeralCleaner_1.EphemeralCleaner.parar();
            try {
                client.destroy();
                logger_1.logger.info('[DISCORD] Cliente Discord desconectado.');
            }
            catch { }
            await (0, connection_1.closeDatabase)();
            logger_1.logger.info('[SHUTDOWN] Processo finalizado com sucesso.');
            process.exit(0);
        };
        process.on('SIGINT', () => gracefulShutdown('SIGINT'));
        process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    }
    catch (fatalError) {
        logger_1.logger.error('[FATAL] Erro catastrófico na inicialização da aplicação:', fatalError);
        await (0, connection_1.closeDatabase)().catch(() => null);
        process.exit(1);
    }
}
// Inicia aplicação
bootstrap();
//# sourceMappingURL=index.js.map