const sqlite3 = require("sqlite3").verbose();

const {
    sequelize,
    Usuario,
    Profile,
    ActivityLog,
    Room
} = require("./models");

function abrirBanco(arquivo) {
    return new sqlite3.Database(
        arquivo,
        sqlite3.OPEN_READONLY
    );
}

function consultar(db, sql) {
    return new Promise((resolve, reject) => {
        db.all(sql, [], (erro, resultados) => {
            if (erro) {
                reject(erro);
            } else {
                resolve(resultados);
            }
        });
    });
}

function fecharBanco(db) {
    return new Promise((resolve, reject) => {
        db.close(erro => {
            if (erro) reject(erro);
            else resolve();
        });
    });
}

async function migrar() {
    const bancoPrincipal = abrirBanco("bd.sqlite");
    const bancoSalas = abrirBanco("salas.db");

    try {
        const usuarios = await consultar(
            bancoPrincipal,
            `SELECT * FROM Usuarios`
        );

        const perfis = await consultar(
            bancoPrincipal,
            `SELECT * FROM profiles`
        );

        const atividades = await consultar(
            bancoPrincipal,
            `SELECT * FROM activity_logs`
        );

        const salasAntigas = await consultar(
            bancoSalas,
            `SELECT id, nome FROM salas`
        );

        const transacao = await sequelize.transaction();

        try {
            await Usuario.bulkCreate(
                usuarios.map(usuario => ({
                    ...usuario,
                    ativo: usuario.ativo === 1 ||
                           usuario.ativo === true
                })),
                {
                    ignoreDuplicates: true,
                    transaction: transacao
                }
            );

            await Profile.bulkCreate(
                perfis.map(perfil => ({
                    id: perfil.id,
                    userId: perfil.userId,
                    telefone: perfil.telefone,
                    areaAtuacao: perfil.setor,
                    matricula: perfil.matricula
                })),
                {
                    ignoreDuplicates: true,
                    transaction: transacao
                }
            );

            await ActivityLog.bulkCreate(
                atividades,
                {
                    ignoreDuplicates: true,
                    transaction: transacao
                }
            );

            await Room.bulkCreate(
                salasAntigas.map(sala => ({
                    id: sala.id,
                    name: sala.nome,
                    type: sala.nome.startsWith("Laboratório")
                        ? "laboratorio"
                        : "sala",
                    block: null,
                    capacity: null
                })),
                {
                    ignoreDuplicates: true,
                    transaction: transacao
                }
            );

            const tabelas = [
                '"Usuarios"',
                '"profiles"',
                '"activity_logs"',
                '"rooms"'
            ];

            for (const tabela of tabelas) {
                await sequelize.query(`
                    SELECT setval(
                        pg_get_serial_sequence('${tabela}', 'id'),
                        COALESCE(MAX(id), 1),
                        MAX(id) IS NOT NULL
                    )
                    FROM ${tabela}
                `, {
                    transaction: transacao
                });
            }

            await transacao.commit();

        } catch (erro) {
            await transacao.rollback();
            throw erro;
        }

        console.log("Migração concluída!");

        console.log("Usuários:", usuarios.length);
        console.log("Perfis:", perfis.length);
        console.log("Atividades:", atividades.length);
        console.log("Salas:", salasAntigas.length);

    } finally {
        await fecharBanco(bancoPrincipal);
        await fecharBanco(bancoSalas);
        await sequelize.close();
    }
}

migrar().catch(erro => {
    console.error("Erro na migração:", erro.message);
});
