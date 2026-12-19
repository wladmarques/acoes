'use strict';
process.env.DISCORD_GUILD_ID = 'ilegal';
process.env.DISCORD_GUILD_POLICIA_ID = 'policia';
process.env.DISCORD_GUILD_VANTUS_ID = 'vantus';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ModalHandler } = require('../dist/discord/handlers/modalHandler');
const { ConfigRepository } = require('../dist/database/repositories/configRepository');
const { OrganizacoesRepository } = require('../dist/database/repositories/organizacoesRepository');
const { AgendamentoService } = require('../dist/services/agendamentoService');
ConfigRepository.obterConfig = async () => ({ cargo_cidadao_vantus_id: 'cargo-permitido' });
OrganizacoesRepository.listar = async () => [{ id: 42, role_id: 'familia' }];
let reservas = [];
AgendamentoService.solicitarHorario = async (...args) => { reservas.push(args); return { sucesso: false, motivo: 'fim do teste' }; };
function interacao({ autorizado = true, roles = ['familia'], falha = null } = {}) {
    const replies = [];
    const interaction = {
        customId: 'modal_quantidade_12',
        guild: { id: 'vantus', members: { fetch: async () => ({ roles: { cache: new Map(autorizado ? [['cargo-permitido', true]] : []) } }) } },
        user: { id: 'usuario', username: 'Nome' }, member: { displayName: 'Apelido VANTUS' },
        client: { guilds: { fetch: async () => ({ members: { fetch: async () => { if (falha) throw falha; return { roles: { cache: new Map(roles.map(r => [r, true])) } }; } } }) } },
        fields: { getTextInputValue: name => name === 'grupo_livre' ? 'Meu grupo' : '3' },
        deferReply: async () => {}, editReply: async value => { replies.push(value); }
    };
    return { interaction, replies };
}
test('cargo VANTUS é exigido antes da criação', async () => {
    reservas = [];
    const { interaction, replies } = interacao({ autorizado: false });
    await ModalHandler.handle(interaction);
    assert.equal(reservas.length, 0);
    assert.match(replies[0].content, /cargo de cidadão/);
});
test('consulta cargos no ilegal e associa a família', async () => {
    reservas = [];
    const { interaction } = interacao();
    await ModalHandler.handle(interaction);
    assert.deepEqual(reservas[0], [12, 'usuario', 'Apelido VANTUS', 'vantus', 42, 3, 'Meu grupo']);
});
test('ausência de membro permite registro individual e erro de acesso impede', async () => {
    reservas = [];
    await ModalHandler.handle(interacao({ falha: { code: 10007 } }).interaction);
    assert.equal(reservas[0][4], null);
    reservas = [];
    const { interaction, replies } = interacao({ falha: new Error('sem acesso') });
    await ModalHandler.handle(interaction);
    assert.equal(reservas.length, 0);
    assert.match(replies[0].content, /confirmar sua organização/);
});
