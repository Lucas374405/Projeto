const sequelizeBanco = require("./config/bd");

async function verificar() {
    try {
        await sequelizeBanco.authenticate();

        const [usuarios] = await sequelizeBanco.query(`
            SELECT id, nome, email, tipo, ativo,
                   LENGTH(senha) AS tamanho_senha
            FROM "Usuarios"
            ORDER BY id
        `);

        console.table(usuarios);

    } catch (erro) {
        console.log("Erro:", erro.message);
    } finally {
        await sequelizeBanco.close();
    }
}

verificar();
