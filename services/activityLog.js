const { ActivityLog, Usuario } = require("../models");

async function registrarAtividade({
    userId,
    action,
    description,
    entityType = null,
    entityId = null
}) {
    try {
        if (!userId) {
            throw new Error("Usuário não identificado.");
        }

        const usuario = await Usuario.findByPk(userId);

        const atividade = await ActivityLog.create({
            userId,
            userName: usuario ? usuario.nome : "Usuário não encontrado",
            action,
            description,
            entityType,
            entityId,
            occurredAt: new Date()
        });

        return atividade;

    } catch (erro) {
        console.error("Erro ao registrar atividade:", erro);
        throw erro;
    }
}

module.exports = registrarAtividade;
