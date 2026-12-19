'use strict';
process.env.DISCORD_GUILD_ID = 'ilegal';
process.env.DISCORD_GUILD_POLICIA_ID = 'policia';
process.env.DISCORD_GUILD_VANTUS_ID = 'vantus';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ModalHandler } = require('../dist/discord/handlers/modalHandler');
const { PermissionUtils } = require('../dist/utils/permissions');
const { ConfigRepository } = require('../dist/database/repositories/configRepository');
const { OcorrenciaService } = require('../dist/services/ocorrenciaService');
const { PainelService } = require('../dist/services/painelService');
const { NomesService } = require('../dist/services/nomesService');
PermissionUtils.isPolicia = async () => true;
NomesService.nomeDe = async () => 'Oficial';
PainelService.publicarOuAtualizarPainel = async () => true;
ConfigRepository.obterConfig = async () => ({ canal_ocorrencias_id: 'ilegal-c', canal_ocorrencias_guild_policia_id: 'policia-c', canal_ocorrencias_vantus_id: 'vantus-c' });
OcorrenciaService.registrar = async () => ({ sucesso: true, acaoCancelada: false, ocorrencia: { id: 5, solicitacao_id: 1, acao_nome: 'Teste', horario_data: '2099-01-01', horario_hora_inicio: '21:00', jogador_id: 'jogador', policial_tag: 'Oficial', tipo: 'OUTRO', descricao: 'Descrição', criado_em: new Date().toISOString() } });
OcorrenciaService.definirMensagemUrl = async () => {};
test('ocorrência é enviada aos três canais mesmo quando um falha', async () => {
    const enviados = [];
    const inter = {
        customId: 'modal_ocorrencia_1', guild: { id: 'policia' }, user: { id: 'policial', username: 'Oficial' }, member: {},
        fields: { getUploadedFiles: () => null, getStringSelectValues: () => ['OUTRO'], getTextInputValue: () => 'Descrição' },
        client: { channels: { fetch: async id => ({ id, isSendable: () => true, send: async () => { enviados.push(id); if (id === 'policia-c') throw new Error('sem permissão'); return { url: 'https://example.com/aviso' }; } }) } },
        deferReply: async () => {}, editReply: async () => {}
    };
    await ModalHandler.handle(inter);
    assert.deepEqual(enviados, ['policia-c', 'ilegal-c', 'vantus-c']);
});
