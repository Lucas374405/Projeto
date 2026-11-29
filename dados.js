const sqlite3 = require("sqlite3").verbose();

const db = new sqlite3.Database(
    "salas.db",
    sqlite3.OPEN_READONLY
);

db.all(
    "SELECT id, nome, usuario_id, horario FROM salas",
    (erro, salas) => {
        if (erro) {
            console.log(erro.message);
            return;
        }

        console.log("SALAS:");
        console.table(salas);

        db.all(
            `SELECT id, usuario_id, sala, entrada, saida,
            duracao, objetivo, observacao FROM horarios`,
            (erro, horarios) => {
                if (erro) {
                    console.log(erro.message);
                    return;
                }

                console.log("HORÁRIOS:");
                console.table(horarios);

                db.close();
            }
        );
    }
);
