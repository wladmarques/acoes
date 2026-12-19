"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RelatorioService = void 0;
const connection_1 = require("../database/connection");
const timeUtils_1 = require("../utils/timeUtils");
const nomesService_1 = require("./nomesService");
const ocorrenciaService_1 = require("./ocorrenciaService");
const organizacoesRepository_1 = require("../database/repositories/organizacoesRepository");
class RelatorioService {
    static async gerarRelatorio(filtros = {}) {
        const db = await (0, connection_1.getDatabase)();
        const agora = new Date();
        let sql = `
      SELECT s.*, 
             a.nome as acao_nome, 
             a.categoria as acao_categoria, 
             a.imagem_url as acao_imagem_url,
             h.data as horario_data, 
             h.hora_inicio as horario_hora_inicio, 
             h.duracao as horario_duracao
      FROM solicitacoes s
      JOIN acoes a ON a.id = s.acao_id
      JOIN horarios h ON h.id = s.horario_id
      WHERE 1=1
    `;
        const params = [];
        // Filtro por Ação
        if (filtros.acao_id) {
            sql += ` AND s.acao_id = ?`;
            params.push(filtros.acao_id);
        }
        // Filtro por Status
        if (filtros.status && filtros.status !== 'TODOS') {
            sql += ` AND s.status = ?`;
            params.push(filtros.status);
        }
        // Filtro temporal (semana = últimos 7 dias, mês = últimos 30 dias)
        if (filtros.periodo === 'semana') {
            const dataLimite = new Date(agora.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
            sql += ` AND (s.solicitada_em >= ? OR h.data >= ?)`;
            params.push(dataLimite, dataLimite.split('T')[0]);
        }
        else if (filtros.periodo === 'mes') {
            const dataLimite = new Date(agora.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
            sql += ` AND (s.solicitada_em >= ? OR h.data >= ?)`;
            params.push(dataLimite, dataLimite.split('T')[0]);
        }
        sql += ` ORDER BY s.id DESC`;
        const todasSolicitacoes = await db.all(sql, params);
        // Ocorrências registradas pela Polícia no mesmo período/ação
        let desdeOcorrencias;
        if (filtros.periodo === 'semana')
            desdeOcorrencias = new Date(agora.getTime() - 7 * 86400000).toISOString();
        else if (filtros.periodo === 'mes')
            desdeOcorrencias = new Date(agora.getTime() - 30 * 86400000).toISOString();
        const ocorrencias = await ocorrenciaService_1.OcorrenciaService.listar({ desde: desdeOcorrencias, acao_id: filtros.acao_id });
        // Organizações solicitantes (vínculo por solicitação) e solicitações
        // que tiveram ao menos uma ocorrência/observação registrada
        const organizacoes = await organizacoesRepository_1.OrganizacoesRepository.listar();
        const nomePorOrganizacao = new Map(organizacoes.map(o => [o.id, o.nome]));
        const solsComOcorrencia = new Set(ocorrencias.map(o => o.solicitacao_id));
        // Nomes exibidos = apelido atual no servidor da Polícia (ex.: "Cel Marques"), não o usuário do Discord
        // Preserva o nome capturado no servidor de origem para os solicitantes.
        await nomesService_1.NomesService.aplicar(todasSolicitacoes, [['policial_id', 'policial_tag']]);
        await nomesService_1.NomesService.aplicar(ocorrencias);
        // Contagens globais de referência temporal para a semana e mês
        const limiteSemanaStr = new Date(agora.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const limiteMesStr = new Date(agora.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const countSemana = await db.get(`SELECT COUNT(*) as total FROM solicitacoes s 
       JOIN horarios h ON h.id = s.horario_id 
       WHERE s.status IN ('APROVADA', 'CONCLUIDA') AND (h.data >= ? OR s.solicitada_em >= ?)`, [limiteSemanaStr, limiteSemanaStr]);
        const countMes = await db.get(`SELECT COUNT(*) as total FROM solicitacoes s 
       JOIN horarios h ON h.id = s.horario_id 
       WHERE s.status IN ('APROVADA', 'CONCLUIDA') AND (h.data >= ? OR s.solicitada_em >= ?)`, [limiteMesStr, limiteMesStr]);
        // Cálculos dos KPIs
        let totalAprovadas = 0;
        let totalRejeitadas = 0;
        let totalCanceladas = 0;
        let totalPendentes = 0;
        let totalConcluidas = 0;
        let somaMinutosDecisao = 0;
        let totalDecididasComTempo = 0;
        const mapaAcoes = new Map();
        const mapaPoliciais = new Map();
        const mapaJogadores = new Map();
        const mapaMotivos = new Map();
        const mapaOrganizacoes = new Map();
        for (const sol of todasSolicitacoes) {
            if (sol.status === 'APROVADA')
                totalAprovadas++;
            else if (sol.status === 'REJEITADA')
                totalRejeitadas++;
            else if (sol.status === 'CANCELADA')
                totalCanceladas++;
            else if (sol.status === 'PENDENTE')
                totalPendentes++;
            else if (sol.status === 'CONCLUIDA') {
                totalConcluidas++;
                totalAprovadas++; // Concluída também conta como ação aceita realizada
            }
            // Tempo de decisão policial
            if (sol.decidido_em && sol.solicitada_em) {
                const diffMs = new Date(sol.decidido_em).getTime() - new Date(sol.solicitada_em).getTime();
                if (diffMs > 0) {
                    somaMinutosDecisao += Math.floor(diffMs / 60000);
                    totalDecididasComTempo++;
                }
            }
            // Agrupamento por Ação
            let estAcao = mapaAcoes.get(sol.acao_id);
            if (!estAcao) {
                estAcao = {
                    acao_id: sol.acao_id,
                    nome: sol.acao_nome,
                    categoria: sol.acao_categoria,
                    total: 0,
                    aprovadas: 0,
                    rejeitadas: 0,
                    concluidas: 0,
                    taxaAprovacao: '0%'
                };
                mapaAcoes.set(sol.acao_id, estAcao);
            }
            estAcao.total++;
            if (sol.status === 'APROVADA' || sol.status === 'CONCLUIDA')
                estAcao.aprovadas++;
            if (sol.status === 'REJEITADA')
                estAcao.rejeitadas++;
            if (sol.status === 'CONCLUIDA')
                estAcao.concluidas++;
            const totalDec = estAcao.aprovadas + estAcao.rejeitadas;
            estAcao.taxaAprovacao = totalDec > 0 ? `${((estAcao.aprovadas / totalDec) * 100).toFixed(1)}%` : '0%';
            // Agrupamento por Policial
            if (sol.policial_id) {
                const chavePol = String(sol.policial_id);
                let estPol = mapaPoliciais.get(chavePol);
                if (!estPol) {
                    estPol = {
                        policial_tag: sol.policial_tag || 'Oficial',
                        policial_id: sol.policial_id,
                        totalDecisoes: 0,
                        aprovadas: 0,
                        rejeitadas: 0,
                        ocorrencias: 0
                    };
                    mapaPoliciais.set(chavePol, estPol);
                }
                estPol.totalDecisoes++;
                if (sol.status === 'APROVADA' || sol.status === 'CONCLUIDA')
                    estPol.aprovadas++;
                if (sol.status === 'REJEITADA')
                    estPol.rejeitadas++;
            }
            // Agrupamento por Jogador
            const chaveJog = String(sol.jogador_id || sol.jogador_tag);
            let estJog = mapaJogadores.get(chaveJog);
            if (!estJog) {
                estJog = {
                    jogador_tag: sol.jogador_tag,
                    jogador_id: sol.jogador_id,
                    organizacao_id: sol.organizacao_id || null,
                    organizacao_nome: sol.organizacao_id ? (nomePorOrganizacao.get(sol.organizacao_id) || null) : null,
                    grupo_livre: sol.grupo_livre || null,
                    total: 0,
                    aprovadas: 0,
                    rejeitadas: 0,
                    canceladas: 0,
                    ocorrencias: 0
                };
                mapaJogadores.set(chaveJog, estJog);
            }
            // A atribuição exibida é a da solicitação mais recente, inclusive sem família.
            estJog.total++;
            if (sol.status === 'APROVADA' || sol.status === 'CONCLUIDA')
                estJog.aprovadas++;
            if (sol.status === 'REJEITADA')
                estJog.rejeitadas++;
            if (sol.status === 'CANCELADA')
                estJog.canceladas++;
            // Agrupamento por Organização (solicitações × decisões × observações)
            const chaveOrg = sol.organizacao_id != null ? String(sol.organizacao_id) : 'sem-org';
            let estOrg = mapaOrganizacoes.get(chaveOrg);
            if (!estOrg) {
                estOrg = {
                    org_id: sol.organizacao_id != null ? sol.organizacao_id : null,
                    org_nome: sol.organizacao_id != null ? (nomePorOrganizacao.get(sol.organizacao_id) || 'Organização removida') : 'Sem organização',
                    total: 0,
                    aprovadas: 0,
                    rejeitadas: 0,
                    com_observacao: 0
                };
                mapaOrganizacoes.set(chaveOrg, estOrg);
            }
            estOrg.total++;
            if (sol.status === 'APROVADA' || sol.status === 'CONCLUIDA')
                estOrg.aprovadas++;
            if (sol.status === 'REJEITADA')
                estOrg.rejeitadas++;
            if (solsComOcorrencia.has(sol.id))
                estOrg.com_observacao++;
            // Motivos de rejeição
            if (sol.status === 'REJEITADA' && sol.motivo_rejeicao) {
                const motivoNormalizado = sol.motivo_rejeicao.trim();
                mapaMotivos.set(motivoNormalizado, (mapaMotivos.get(motivoNormalizado) || 0) + 1);
            }
        }
        // Ocorrências por tipo, por policial que registrou e por jogador
        const mapaTipos = new Map();
        for (const oc of ocorrencias) {
            mapaTipos.set(oc.tipo, (mapaTipos.get(oc.tipo) || 0) + 1);
            let estPol = mapaPoliciais.get(String(oc.policial_id));
            if (!estPol) {
                estPol = { policial_tag: oc.policial_tag, policial_id: oc.policial_id, totalDecisoes: 0, aprovadas: 0, rejeitadas: 0, ocorrencias: 0 };
                mapaPoliciais.set(String(oc.policial_id), estPol);
            }
            estPol.ocorrencias++;
            const estJog = mapaJogadores.get(String(oc.jogador_id));
            if (estJog)
                estJog.ocorrencias++;
        }
        const ocorrenciasPorTipo = Array.from(mapaTipos.entries())
            .map(([tipo, total]) => ({ tipo, rotulo: (0, ocorrenciaService_1.rotuloOcorrencia)(tipo), total }))
            .sort((a, b) => b.total - a.total);
        const totalDecididas = totalAprovadas + totalRejeitadas;
        const taxaAprovacao = totalDecididas > 0 ? `${((totalAprovadas / totalDecididas) * 100).toFixed(1)}%` : '0%';
        const taxaRejeicao = totalDecididas > 0 ? `${((totalRejeitadas / totalDecididas) * 100).toFixed(1)}%` : '0%';
        const tempoMedio = totalDecididasComTempo > 0 ? Math.round(somaMinutosDecisao / totalDecididasComTempo) : 0;
        const motivosArray = Array.from(mapaMotivos.entries())
            .map(([motivo, ocorrencias]) => ({ motivo, ocorrencias }))
            .sort((a, b) => b.ocorrencias - a.ocorrencias);
        return {
            periodoFiltro: filtros.periodo || 'todos',
            geradoEm: new Date().toISOString(),
            kpis: {
                totalSolicitacoes: todasSolicitacoes.length,
                totalAprovadas,
                totalRejeitadas,
                totalCanceladas,
                totalPendentes,
                totalConcluidas,
                taxaAprovacao,
                taxaRejeicao,
                acoesEstaSemana: countSemana?.total || 0,
                acoesEsteMes: countMes?.total || 0,
                tempoMedioDecisaoMinutos: tempoMedio,
                totalOcorrencias: ocorrencias.length,
                acoesCanceladasPorOcorrencia: ocorrencias.filter(o => o.acao_cancelada === 1).length
            },
            porAcao: Array.from(mapaAcoes.values()).sort((a, b) => b.total - a.total),
            porPolicial: Array.from(mapaPoliciais.values()).sort((a, b) => b.totalDecisoes - a.totalDecisoes),
            porJogador: Array.from(mapaJogadores.values()).sort((a, b) => b.total - a.total),
            porOrganizacao: Array.from(mapaOrganizacoes.values()).sort((a, b) => b.total - a.total),
            motivosRejeicao: motivosArray,
            ocorrencias: ocorrencias.map(o => ({ ...o, tipo_rotulo: (0, ocorrenciaService_1.rotuloOcorrencia)(o.tipo) })),
            ocorrenciasPorTipo,
            itens: todasSolicitacoes
        };
    }
    static gerarCSV(relatorio) {
        // UTF-8 BOM para garantir acentos perfeitos no Microsoft Excel
        let csv = '\uFEFF';
        csv += 'ID;Ação;Categoria;Jogador;ID Jogador;Data da Ação;Horário Início;Duração (min);Status;Policial;Decidido Em;Motivo Rejeição;Motivo Cancelamento;Solicitada Em\n';
        for (const item of relatorio.itens) {
            const escape = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
            csv += [
                item.id,
                escape(item.acao_nome),
                escape(item.acao_categoria),
                escape(item.jogador_tag),
                escape(item.jogador_id),
                escape(timeUtils_1.TimeUtils.formatDatePtBr(item.horario_data)),
                escape(item.horario_hora_inicio),
                item.horario_duracao || 60,
                escape(item.status),
                escape(item.policial_tag || '-'),
                escape(item.decidido_em ? timeUtils_1.TimeUtils.formatDateTimePtBr(item.decidido_em) : '-'),
                escape(item.motivo_rejeicao || '-'),
                escape(item.motivo_cancelamento || '-'),
                escape(item.solicitada_em ? timeUtils_1.TimeUtils.formatDateTimePtBr(item.solicitada_em) : '-')
            ].join(';') + '\n';
        }
        // Seção de ocorrências registradas pela Polícia
        if (relatorio.ocorrencias && relatorio.ocorrencias.length > 0) {
            const esc = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
            csv += '\n';
            csv += 'OCORRÊNCIAS\n';
            csv += 'Nº Ocorrência;Solicitação;Ação;Data da Ação;Horário;Jogador;ID Jogador;Motivo;Descrição;Envolvidos;Registrada por;Ação Cancelada;Registrada em;Link no Discord\n';
            for (const oc of relatorio.ocorrencias) {
                csv += [
                    oc.id,
                    oc.solicitacao_id,
                    esc(oc.acao_nome),
                    esc(timeUtils_1.TimeUtils.formatDatePtBr(oc.horario_data)),
                    esc(oc.horario_hora_inicio),
                    esc(oc.jogador_tag),
                    esc(oc.jogador_id),
                    esc(oc.tipo_rotulo),
                    esc(oc.descricao),
                    esc(oc.envolvidos || '-'),
                    esc(oc.policial_tag),
                    oc.acao_cancelada ? 'Sim' : 'Não',
                    esc(timeUtils_1.TimeUtils.formatDateTimePtBr(oc.criado_em)),
                    esc(oc.mensagem_url || '-')
                ].join(';') + '\n';
            }
        }
        return csv;
    }
}
exports.RelatorioService = RelatorioService;
//# sourceMappingURL=relatorioService.js.map