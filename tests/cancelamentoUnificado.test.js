'use strict';
process.env.DISCORD_GUILD_ID = 'ilegal';
process.env.DISCORD_GUILD_POLICIA_ID = 'policia';
process.env.DISCORD_GUILD_VANTUS_ID = 'vantus';
const test = require('node:test');
const assert = require('node:assert/strict');
const { NotificacaoWorker } = require('../dist/services/notificacaoWorker');
const { NotificacoesRepository: fila } = require('../dist/database/repositories/notificacoesRepository');
const { SolicitacoesRepository: solicitacoes } = require('../dist/database/repositories/solicitacoesRepository');
const { ConfigRepository } = require('../dist/database/repositories/configRepository');
const config = { canal_notificacoes_decisoes_id: 'canal-ilegal', canal_notificacoes_decisoes_guild_policia_id: 'canal-policia', canal_aprovadas_vantus_id: 'canal-vantus' };
const sol = { id: 36, acao_nome: 'AMMUNATION PORTO', jogador_id: 'jogador', jogador_tag: 'Rafa', quantidade: 2, horario_data: '2026-12-19', horario_hora_inicio: '19:00', policial_id: 'oficial', status: 'CANCELADA', motivo_cancelamento: 'Cancelada pela Administração: teste', decidido_em: '2026-12-19T20:52:00Z', mensagem_aprovacao_id: 'msg-ilegal', mensagem_aprovacao_policia_id: 'msg-policia', mensagem_aprovacao_vantus_id: 'msg-vantus' };
ConfigRepository.obterConfig = async () => config;
solicitacoes.buscarCompletaPorId = async () => sol;

async function executar(destino, tipo, opts = {}) {
    let enviada = 0, editada = 0, marcada = 0, falhou = 0, exibido;
    fila.obterPendentes = async () => [{ id: 1, tipo: 'CANCELAMENTO', destinatario_tipo: 'CANAL', destinatario_id: destino, payload_json: JSON.stringify({ solicitacao: { ...sol, mensagem_aprovacao_id: null, mensagem_aprovacao_vantus_id: null, mensagem_aprovacao_policia_id: null }, cancelado_por_tipo: tipo, cancelado_por_tag: tipo === 'admin' ? 'Staff' : 'Rafa' }) }];
    fila.marcarEnviada = async () => { marcada++; };
    fila.registrarFalha = async () => { falhou++; };
    const guildId = destino === 'canal-policia' ? 'policia' : destino === 'canal-vantus' ? 'vantus' : 'ilegal';
    const canal = { id: destino, guild: { id: guildId }, isSendable: () => true,
        send: async p => { enviada++; exibido = p; },
        messages: { fetch: async id => {
            if (opts.erro) throw opts.erro;
            assert.equal(id, { 'canal-ilegal': 'msg-ilegal', 'canal-policia': 'msg-policia', 'canal-vantus': 'msg-vantus' }[destino]);
            return { edit: async p => { editada++; exibido = p; } };
        } }
    };
    await NotificacaoWorker.processarFila({ channels: { fetch: async () => canal } });
    return { enviada, editada, marcada, falhou, exibido };
}

test('cancelamento pelo jogador e pela staff edita o card de cada servidor, sem publicar outro', async () => {
    for (const tipo of ['jogador', 'admin']) for (const canal of ['canal-ilegal', 'canal-policia', 'canal-vantus']) {
        const r = await executar(canal, tipo);
        assert.equal(r.editada, 1); assert.equal(r.enviada, 0); assert.equal(r.marcada, 1);
        assert.deepEqual(r.exibido.components, []);
        const data = r.exibido.embeds[0].toJSON();
        assert.match(data.description, tipo === 'admin' ? /pela Administração/ : /pelo jogador/);
        assert.match(data.description, /Quantidade/); assert.match(data.description, /Motivo/);
    }
});
test('card apagado é substituído; falha temporária não gera duplicata', async () => {
    const apagado = await executar('canal-vantus', 'admin', { erro: { code: 10008 } });
    assert.equal(apagado.enviada, 1); assert.equal(apagado.editada, 0); assert.equal(apagado.marcada, 1);
    const falha = await executar('canal-vantus', 'admin', { erro: new Error('sem acesso') });
    assert.equal(falha.enviada, 0); assert.equal(falha.editada, 0); assert.equal(falha.marcada, 0); assert.equal(falha.falhou, 1);
});
