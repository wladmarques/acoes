'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { identificarOrganizacao } = require('../dist/services/identificacaoOrganizacao');

function contexto(roles, erro) {
    return {
        guildId: 'ilegal', userId: 'pessoa',
        client: { guilds: { fetch: async id => {
            assert.equal(id, 'ilegal');
            return { members: { fetch: async opts => {
                assert.deepEqual(opts, { user: 'pessoa', force: true });
                if (erro) throw erro;
                return { roles: { cache: new Map(roles.map(role => [role, true])) } };
            } } };
        } } },
        organizacoes: { listar: async () => [{ id: 1, role_id: 'a' }, { id: 2, role_id: 'b' }] }
    };
}
test('identifica organização pelo cargo no servidor do ilegal', async () => {
    assert.equal((await identificarOrganizacao(contexto(['a']))).id, 1);
});
test('usuário sem cargo ou fora do servidor não tem organização', async () => {
    assert.equal(await identificarOrganizacao(contexto([])), null);
    assert.equal(await identificarOrganizacao(contexto([], { code: 10007 })), null);
});
test('falha de acesso e cargos ambíguos não são tratados como ausência de organização', async () => {
    await assert.rejects(identificarOrganizacao(contexto([], new Error('sem acesso'))), /sem acesso/);
    await assert.rejects(identificarOrganizacao(contexto(['a', 'b'])), /Mais de uma organização/);
});
