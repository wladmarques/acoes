"use strict";

/**
 * Consulta os cargos do usuário no servidor do ilegal, independentemente do
 * servidor onde ele abriu o painel. Uma falha de acesso não significa que o
 * usuário não pertence a uma organização: o chamador deve interromper a operação.
 */
async function identificarOrganizacao({ client, guildId, userId, organizacoes }) {
    if (!guildId || !userId)
        throw new Error('Servidor do ilegal ou usuário não configurado.');
    const guild = await client.guilds.fetch(guildId);
    let member;
    try {
        member = await guild.members.fetch({ user: userId, force: true });
    }
    catch (error) {
        // Discord 10007: usuário não é membro do servidor.
        if (error?.code === 10007)
            return null;
        throw error;
    }
    const lista = await organizacoes.listar();
    const correspondentes = lista.filter(org => org.role_id && member.roles.cache.has(org.role_id));
    if (correspondentes.length > 1)
        throw new Error('Mais de uma organização foi identificada. Contate a administração para revisar os cargos.');
    return correspondentes[0] || null;
}

module.exports = { identificarOrganizacao };
