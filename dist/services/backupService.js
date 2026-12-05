"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BackupService = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const connection_1 = require("../database/connection");
const schema_1 = require("../database/schema");
const env_1 = require("../config/env");
const logger_1 = require("../utils/logger");
class BackupService {
    static timer = null;
    static getBackupDir() {
        const dir = env_1.env.BACKUP_DIR;
        if (!fs_1.default.existsSync(dir)) {
            fs_1.default.mkdirSync(dir, { recursive: true });
        }
        return dir;
    }
    static async criarBackup(motivo = 'MANUAL') {
        const db = await (0, connection_1.getDatabase)();
        const dir = this.getBackupDir();
        try {
            // 1. Verifica integridade antes do backup
            const integridade = await (0, schema_1.checkDatabaseIntegrity)(db);
            if (!integridade.ok) {
                throw new Error(`Integridade do banco comprometida antes do backup: ${integridade.message}`);
            }
            // 2. Garante que WAL foi descarregado
            await db.exec('PRAGMA wal_checkpoint(PASSIVE);');
            const agora = new Date();
            const timestamp = agora.toISOString().replace(/[:.]/g, '-');
            const nomeArquivo = `backup_acoes_${timestamp}_${motivo.toLowerCase()}.sqlite`;
            const caminhoDestino = path_1.default.join(dir, nomeArquivo);
            // 3. Usa VACUUM INTO para gerar uma cópia atômica, consistente e compacta
            // Compatível com SQLite 3.27+
            await db.run(`VACUUM INTO ?;`, [caminhoDestino]);
            const stats = fs_1.default.statSync(caminhoDestino);
            logger_1.logger.info(`[BACKUP] Backup criado com sucesso: ${nomeArquivo} (${(stats.size / 1024).toFixed(2)} KB)`);
            // 4. Executa rotação de backups
            await this.rotacionarBackups(env_1.env.MAX_BACKUPS_RETAINED);
            return {
                sucesso: true,
                arquivo: nomeArquivo,
                caminhoCompleto: caminhoDestino,
                tamanhoBytes: stats.size
            };
        }
        catch (err) {
            logger_1.logger.error('[BACKUP] Erro ao criar backup:', err);
            return {
                sucesso: false,
                erro: err?.message || String(err)
            };
        }
    }
    static async listarBackups() {
        const dir = this.getBackupDir();
        if (!fs_1.default.existsSync(dir))
            return [];
        const arquivos = fs_1.default.readdirSync(dir).filter(f => f.endsWith('.sqlite'));
        const lista = [];
        for (const arq of arquivos) {
            const fullPath = path_1.default.join(dir, arq);
            const stats = fs_1.default.statSync(fullPath);
            lista.push({
                nome: arq,
                caminho: fullPath,
                tamanhoBytes: stats.size,
                tamanhoFormatado: `${(stats.size / 1024).toFixed(2)} KB`,
                criadoEm: stats.birthtime || stats.mtime
            });
        }
        // Ordena do mais recente para o mais antigo
        return lista.sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
    }
    static async rotacionarBackups(maxRetidos = env_1.env.MAX_BACKUPS_RETAINED) {
        const backups = await this.listarBackups();
        let removidos = 0;
        if (backups.length > maxRetidos) {
            const paraRemover = backups.slice(maxRetidos);
            for (const b of paraRemover) {
                try {
                    fs_1.default.unlinkSync(b.caminho);
                    removidos++;
                    logger_1.logger.info(`[BACKUP] Rotação: backup antigo removido: ${b.nome}`);
                }
                catch (e) {
                    logger_1.logger.warn(`[BACKUP] Não foi possível remover backup antigo ${b.nome}:`, e);
                }
            }
        }
        return removidos;
    }
    static async restaurarBackup(caminhoBackup) {
        if (!fs_1.default.existsSync(caminhoBackup)) {
            return { sucesso: false, erro: 'Arquivo de backup não encontrado no caminho especificado.' };
        }
        try {
            // Identifica o arquivo realmente em uso ANTES de fechar a conexão
            const dbAtual = (0, connection_1.getCurrentDbPath)();
            // Fecha a conexão ativa com o banco
            await (0, connection_1.closeDatabase)();
            // Faz backup temporário do banco atual antes de substituir
            const backupEmergencia = path_1.default.join(this.getBackupDir(), `backup_acoes_${new Date().toISOString().replace(/[:.]/g, '-')}_pre_restauracao.sqlite`);
            if (fs_1.default.existsSync(dbAtual)) {
                fs_1.default.copyFileSync(dbAtual, backupEmergencia);
            }
            // Remove arquivos WAL/SHM residuais (já descarregados pelo checkpoint TRUNCATE)
            for (const sufixo of ['-wal', '-shm']) {
                if (fs_1.default.existsSync(dbAtual + sufixo))
                    fs_1.default.unlinkSync(dbAtual + sufixo);
            }
            // Substitui o banco
            fs_1.default.copyFileSync(caminhoBackup, dbAtual);
            // Reabre conexão com o banco restaurado
            const novoDb = await (0, connection_1.getDatabase)(dbAtual);
            const check = await (0, schema_1.checkDatabaseIntegrity)(novoDb);
            if (!check.ok) {
                // Reverte se a integridade falhar
                await (0, connection_1.closeDatabase)();
                if (fs_1.default.existsSync(backupEmergencia)) {
                    fs_1.default.copyFileSync(backupEmergencia, dbAtual);
                }
                await (0, connection_1.getDatabase)(dbAtual);
                throw new Error(`Restauração falhou no teste de integridade: ${check.message}`);
            }
            logger_1.logger.info(`[BACKUP] Restauração concluída com sucesso a partir de: ${caminhoBackup}`);
            return { sucesso: true };
        }
        catch (err) {
            logger_1.logger.error('[BACKUP] Erro crítico na restauração:', err);
            return { sucesso: false, erro: err?.message || String(err) };
        }
    }
    static startAutoBackup(intervaloHoras = env_1.env.BACKUP_INTERVAL_HOURS) {
        if (this.timer)
            return;
        const ms = Math.max(1, intervaloHoras) * 60 * 60 * 1000;
        logger_1.logger.info(`[BACKUP] Agendador de backup automático iniciado (Intervalo: ${intervaloHoras}h).`);
        this.timer = setInterval(async () => {
            logger_1.logger.info('[BACKUP] Executando ciclo de backup automático periódico...');
            await this.criarBackup('AUTO');
        }, ms);
    }
    static stopAutoBackup() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}
exports.BackupService = BackupService;
//# sourceMappingURL=backupService.js.map