const sqlite3 = require("sqlite3").verbose();

const arquivos = ["bd.sqlite", "salas.db"];

function abrirBanco(arquivo) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(
            arquivo,
            sqlite3.OPEN_READONLY,
            erro => {
                if (erro) return reject(erro);
                resolve(db);
            }
        );
    });
}

function consultar(db, sql) {
    return new Promise((resolve, reject) => {
        db.all(sql, (erro, resultados) => {
            if (erro) return reject(erro);
            resolve(resultados);
        });
    });
}

async function verificar() {
    for (const arquivo of arquivos) {
        console.log("BANCO:", arquivo);

        let db;

        try {
            db = await abrirBanco(arquivo);

            const tabelas = await consultar(db, `
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                AND name NOT LIKE 'sqlite_%'
            `);

            for (const tabela of tabelas) {
                const nome = tabela.name;

                const colunas = await consultar(
                    db,
                    `PRAGMA table_info("${nome}")`
                );

                const registros = await consultar(
                    db,
                    `SELECT COUNT(*) AS total FROM "${nome}"`
                );

                console.log("\nTabela:", nome);
                console.log("Registros:", registros[0].total);
                console.log(
                    "Colunas:",
                    colunas.map(c => c.name).join(", ")
                );
            }
        } catch (erro) {
            console.log("Erro:", erro.message);
        } finally {
            if (db) db.close();
        }
    }
}

verificar();
