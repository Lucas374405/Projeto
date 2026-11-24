const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const { engine } = require("express-handlebars");
const session = require("express-session");
const bcrypt = require("bcryptjs");

const {
    sequelize,
    Usuario,
    ActivityLog,
    UsageRecord,
    Profile
} = require("./models");

const registrarAtividade = require("./services/activityLog");

const {
    verificarLogin,
    verificarCoordenador
} = require("./middlewares/autorizacao");

const app = express();

app.engine("handlebars", engine({
    helpers: {
        eq: (v1, v2) => v1 === v2
    }
}));

app.set("view engine", "handlebars");
app.set("views", "./views");

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));

app.use(session({
    secret: process.env.SESSION_SECRET || "batata-secret",
    resave: false,
    saveUninitialized: false
}));

const db = new sqlite3.Database("./salas.db");

db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS salas(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT,
            usuario TEXT,
            horario TEXT
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS horarios(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario TEXT,
            sala TEXT,
            entrada TEXT,
            saida TEXT,
            duracao INTEGER,
            objetivo TEXT,
            observacao TEXT
        )
    `);
});

const salasPadrao = [];

for (let i = 1; i <= 16; i++) {
    salasPadrao.push(`Sala ${i}`);
}

for (let i = 1; i <= 8; i++) {
    salasPadrao.push(`Laboratório ${i}`);
}

db.get("SELECT COUNT(*) AS total FROM salas", (err, row) => {
    if (!err && row && row.total === 0) {
        const stmt = db.prepare(
            "INSERT INTO salas(nome, usuario, horario) VALUES(?, '', '')"
        );

        salasPadrao.forEach(nome => stmt.run(nome));
        stmt.finalize();
    }
});

(async () => {
    try {
        await sequelize.authenticate();
        await sequelize.sync();

        console.log("Banco Sequelize conectado!");
    } catch (erro) {
        console.error("Erro no banco Sequelize:", erro);
    }
})();

app.get("/", (req, res) => {
    res.render("login");
});

app.get("/cadastro", (req, res) => {
    res.render("cadastrarUsuario");
});

app.post("/usuarios", async (req, res) => {
    console.log("Cadastro recebido:", req.body);

    try {
        const { nome, email, idade, senha, tipo } = req.body;

        if (!nome || !email || !idade || !senha || !tipo) {
            return res.status(400).send("Preencha todos os campos.");
        }

        if (!["professor", "coordenador"].includes(tipo)) {
            return res.status(400).send("Tipo de usuário inválido.");
        }

        const totalCoordenadores = await Usuario.count({
            where: { tipo: "coordenador" }
        });

        const primeiroCoordenador = totalCoordenadores === 0;
        const coordenadorLogado = req.session.tipo === "coordenador";

        if (
            tipo === "coordenador" &&
            !primeiroCoordenador &&
            !coordenadorLogado
        ) {
            return res.status(403).send(
                "Somente um coordenador pode cadastrar outro coordenador."
            );
        }

        if (Number(idade) < 18 || !Number.isInteger(Number(idade))) {
            return res.status(400).send("Informe uma idade válida.");
        }

        if (senha.length < 8) {
            return res.status(400).send(
                "A senha deve ter pelo menos 8 caracteres."
            );
        }

        const emailExistente = await Usuario.findOne({
            where: { email }
        });

        if (emailExistente) {
            return res.status(400).send(
                "Este e-mail já está cadastrado."
            );
        }

        const senhaCriptografada = await bcrypt.hash(senha, 10);

        const usuario = await Usuario.create({
            nome,
            email,
            idade: Number(idade),
            senha: senhaCriptografada,
            tipo,
            ativo: true
        });

        console.log("Usuário cadastrado:", usuario.email);

        if (coordenadorLogado) {
            await registrarAtividade({
                userId: req.session.usuarioId,
                action: "USUARIO_CRIADO",
                description: `${req.session.usuario} cadastrou ${nome} como ${tipo}.`,
                entityType: "Usuario",
                entityId: usuario.id
            });

            return res.redirect("/usuarios");
        }

        req.session.usuario = usuario.nome;
        req.session.usuarioId = usuario.id;
        req.session.tipo = usuario.tipo;

        req.session.save((erro) => {
            if (erro) {
                console.error("Erro ao salvar sessão:", erro);
                return res.status(500).send("Erro ao iniciar sessão.");
            }

            res.redirect("/horario");
        });

    } catch (erro) {
        console.error("Erro ao cadastrar usuário:", erro);
        res.status(500).send("Erro ao cadastrar usuário.");
    }
});


app.get("/usuarios", verificarCoordenador, async (req, res) => {
    try {
        const usuarios = await Usuario.findAll({
            attributes: { exclude: ["senha"] },
            include: [{
                model: Profile,
                as: "Profile",
                attributes: [
                    "telefone",
                    "areaAtuacao",
                    "matricula"
                ]
            }],
            raw: true,
            nest: true
        });

        res.render("usuarios", { usuarios });

    } catch (erro) {
        console.error(erro);
        res.status(500).send("Erro ao buscar usuários.");
    }
});


app.get("/usuarios/editar/:id", verificarCoordenador, async (req, res) => {
    try {
        const usuario = await Usuario.findByPk(req.params.id, {
            attributes: { exclude: ["senha"] },
            raw: true
        });

        if (!usuario) {
            return res.status(404).send("Usuário não encontrado.");
        }

        res.render("editarUsuario", { usuario });

    } catch (erro) {
        console.error(erro);
        res.status(500).send("Erro ao buscar usuário.");
    }
});

app.post("/usuarios/editar", verificarCoordenador, async (req, res) => {
    try {
        const { id, nome, email, idade } = req.body;

        if (!id || !nome || !email || !idade) {
            return res.status(400).send("Preencha todos os campos.");
        }

        const usuario = await Usuario.findByPk(id);

        if (!usuario) {
            return res.status(404).send("Usuário não encontrado.");
        }

        const emailExistente = await Usuario.findOne({
            where: { email }
        });

        if (emailExistente && Number(emailExistente.id) !== Number(id)) {
            return res.status(400).send("Este e-mail já está cadastrado.");
        }

        const dadosAnteriores = {
            nome: usuario.nome,
            email: usuario.email,
            idade: usuario.idade
        };

        await usuario.update({
            nome,
            email,
            idade: Number(idade)
        });

        await registrarAtividade({
            userId: req.session.usuarioId,
            action: "USUARIO_EDITADO",
            description: `${req.session.usuario} editou os dados de ${dadosAnteriores.nome}. Nome anterior: ${dadosAnteriores.nome}; novo nome: ${nome}; e-mail anterior: ${dadosAnteriores.email}; novo e-mail: ${email}.`,
            entityType: "Usuario",
            entityId: Number(id)
        });

        if (Number(req.session.usuarioId) === Number(id)) {
            req.session.usuario = nome;
        }

        res.redirect("/usuarios");

    } catch (erro) {
        console.error("Erro ao editar usuário:", erro);
        res.status(500).send("Erro ao editar usuário.");
    }
});

app.post("/usuarios/remover/:id", verificarCoordenador, async (req, res) => {
    let transaction;

    try {
        transaction = await sequelize.transaction();

        const usuario = await Usuario.findByPk(req.params.id, {
            transaction
        });

        if (!usuario) {
            await transaction.rollback();
            return res.status(404).send("Usuário não encontrado.");
        }

        const idUsuario = usuario.id;
        const nomeUsuario = usuario.nome;
        const emailUsuario = usuario.email;

        const excluindoPropriaConta =
            Number(idUsuario) === Number(req.session.usuarioId);

        await ActivityLog.create({
            userId: req.session.usuarioId,
            userName: req.session.usuario,
            action: "USUARIO_EXCLUIDO",
            description: `${req.session.usuario} excluiu permanentemente a conta de ${nomeUsuario}, e-mail ${emailUsuario}.`,
            entityType: "Usuario",
            entityId: Number(idUsuario),
            occurredAt: new Date()
        }, { transaction });

        await ActivityLog.update({
            userId: null,
            userName: nomeUsuario
        }, {
            where: { userId: idUsuario },
            transaction
        });

        await UsageRecord.update({
            userId: null,
            userName: nomeUsuario
        }, {
            where: { userId: idUsuario },
            transaction
        });

        await usuario.destroy({ transaction });

        await transaction.commit();

        if (excluindoPropriaConta) {
            return req.session.destroy((erro) => {
                if (erro) {
                    return res.status(500).send(
                        "Conta excluída, mas houve erro ao encerrar a sessão."
                    );
                }

                res.redirect("/login");
            });
        }

        res.redirect("/usuarios");

    } catch (erro) {
        if (transaction && !transaction.finished) {
            await transaction.rollback();
        }

        console.error("Erro ao excluir usuário:", erro);
        res.status(500).send("Erro ao excluir usuário.");
    }
});

app.post("/usuarios/alterar-tipo/:id", verificarCoordenador, async (req, res) => {
    try {
        const { tipo } = req.body;
        const id = Number(req.params.id);

        if (!["professor", "coordenador"].includes(tipo)) {
            return res.status(400).send("Tipo de usuário inválido.");
        }

        if (id === Number(req.session.usuarioId)) {
            return res.status(400).send(
                "Você não pode alterar seu próprio tipo de usuário."
            );
        }

        const usuario = await Usuario.findByPk(id);

        if (!usuario) {
            return res.status(404).send("Usuário não encontrado.");
        }

        if (!usuario.ativo) {
            return res.status(400).send(
                "Não é possível alterar o tipo de um usuário desativado."
            );
        }

        if (usuario.tipo === tipo) {
            return res.redirect("/usuarios");
        }

        const tipoAnterior = usuario.tipo;

        await usuario.update({ tipo });

        await registrarAtividade({
            userId: req.session.usuarioId,
            action: "TIPO_USUARIO_ALTERADO",
            description: `${req.session.usuario} alterou o tipo de ${usuario.nome} de ${tipoAnterior} para ${tipo}.`,
            entityType: "Usuario",
            entityId: usuario.id
        });

        res.redirect("/usuarios");

    } catch (erro) {
        console.error("Erro ao alterar tipo:", erro);
        res.status(500).send("Erro ao alterar tipo de usuário.");
    }
});

app.get("/login", (req, res) => {
    res.render("login");
});

app.post("/login", async (req, res) => {
    try {
        const { email, senha } = req.body;

        const usuario = await Usuario.findOne({
            where: { email }
        });

        if (!usuario || !usuario.ativo || !usuario.senha) {
            return res.status(401).send("E-mail ou senha inválidos.");
        }

        const senhaValida = await bcrypt.compare(senha, usuario.senha);

        if (!senhaValida) {
            return res.status(401).send("E-mail ou senha inválidos.");
        }

        req.session.regenerate((erro) => {
            if (erro) {
                return res.status(500).send("Erro ao iniciar sessão.");
            }

            req.session.usuario = usuario.nome;
            req.session.usuarioId = usuario.id;
            req.session.tipo = usuario.tipo;

            req.session.save((erro) => {
                if (erro) {
                    return res.status(500).send("Erro ao salvar sessão.");
                }

                res.redirect("/horario");
            });
        });

    } catch (erro) {
        console.error("Erro no login:", erro);
        res.status(500).send("Erro ao realizar login.");
    }
});

app.post("/logout", (req, res) => {
    req.session.destroy((erro) => {
        if (erro) {
            return res.status(500).send("Erro ao encerrar sessão.");
        }

        res.redirect("/login");
    });
});

app.get("/horario", verificarLogin, (req, res) => {
    res.render("horario");
});

app.get("/perfil", verificarLogin, async (req, res) => {
    try {
        const [perfil] = await Profile.findOrCreate({
            where: {
                userId: req.session.usuarioId
            },
            defaults: {
                userId: req.session.usuarioId
            }
        });

        res.render("perfil", {
            perfil: perfil.toJSON()
        });

    } catch (erro) {
        console.error("Erro ao carregar perfil:", erro);
        res.status(500).send("Erro ao carregar perfil.");
    }
});

app.post("/perfil", verificarLogin, async (req, res) => {
    try {
        const [perfil] = await Profile.findOrCreate({
            where: {
                userId: req.session.usuarioId
            },
            defaults: {
                userId: req.session.usuarioId
            }
        });

        await perfil.update({
            telefone: req.body.telefone,
            areaAtuacao: req.body.areaAtuacao,
            matricula: req.body.matricula
        });

        console.log("Perfil salvo:", perfil.toJSON());

        return res.redirect(303, "/perfil");

    } catch (erro) {
        console.error("ERRO AO SALVAR PERFIL:", erro);
        res.status(500).send(erro.message);
    }
});

app.post("/sessao/horario", verificarLogin, (req, res) => {
    req.session.inicio = req.body.inicio;
    req.session.fim = req.body.fim;

    res.sendStatus(200);
});

app.get("/sessao", verificarLogin, (req, res) => {
    res.json({
        usuario: req.session.usuario,
        usuarioId: req.session.usuarioId,
        tipo: req.session.tipo,
        inicio: req.session.inicio,
        fim: req.session.fim
    });
});

app.get("/salas", verificarLogin, (req, res) => {
    db.all("SELECT * FROM salas ORDER BY id", (err, rows) => {
        if (err) {
            return res.status(500).send(err.message);
        }

        res.json(rows);
    });
});

app.post("/reservar", verificarLogin, (req, res) => {
    const { id } = req.body;

    const usuario = req.session.usuario;
    const usuarioId = req.session.usuarioId;
    const inicio = req.session.inicio;
    const fim = req.session.fim;

    if (!usuario || !inicio || !fim) {
        return res.status(400).send(
            "Selecione um horário antes de reservar."
        );
    }

    db.get(
        "SELECT * FROM salas WHERE usuario = ?",
        [usuario],
        (err, usuarioJaTemSala) => {

            if (err) {
                return res.status(500).send("Erro no banco de dados.");
            }

            if (usuarioJaTemSala) {
                return res.status(400).send(
                    "Você já possui uma sala reservada."
                );
            }

            db.get(
                "SELECT * FROM salas WHERE id = ?",
                [id],
                (err, sala) => {

                    if (err || !sala) {
                        return res.status(404).send(
                            "Sala não encontrada."
                        );
                    }

                    if (sala.usuario) {
                        return res.status(400).send("Sala ocupada.");
                    }

                    const horario = `${inicio} - ${fim}`;

                    db.run(
                        "UPDATE salas SET usuario = ?, horario = ? WHERE id = ?",
                        [usuario, horario, id],
                        function (err2) {

                            if (err2) {
                                return res.status(500).send(err2.message);
                            }

                            db.run(
                                `INSERT INTO horarios
                                (usuario, sala, entrada, saida, duracao, objetivo, observacao)
                                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                                [usuario, sala.nome, inicio, fim, 0, "Reserva", ""],
                                async function (err3) {

                                    if (err3) {
                                        return res.status(500).send(err3.message);
                                    }

                                    try {
                                        await registrarAtividade({
                                            userId: usuarioId,
                                            action: "RESERVA_CRIADA",
                                            description: `${usuario} reservou ${sala.nome}`,
                                            entityType: "Sala",
                                            entityId: Number(id)
                                        });

                                        res.sendStatus(200);

                                    } catch (erro) {
                                        console.error(erro);

                                        res.status(500).send(
                                            "Reserva realizada, mas houve erro ao registrar o histórico."
                                        );
                                    }
                                }
                            );
                        }
                    );
                }
            );
        }
    );
});

app.post("/liberar", verificarLogin, (req, res) => {
    const { id } = req.body;

    const usuario = req.session.usuario;
    const usuarioId = req.session.usuarioId;
    const tipo = req.session.tipo;

    db.get(
        "SELECT * FROM salas WHERE id = ?",
        [id],
        (err, sala) => {

            if (err || !sala) {
                return res.status(404).send("Sala não encontrada.");
            }

            if (!sala.usuario) {
                return res.status(400).send("Essa sala já está livre.");
            }

            if (
                tipo !== "coordenador" &&
                sala.usuario !== usuario
            ) {
                return res.status(403).send(
                    "Você só pode cancelar suas próprias reservas."
                );
            }

            const nomeResponsavel = usuario;

            db.run(
                "UPDATE salas SET usuario = '', horario = '' WHERE id = ?",
                [id],
                async (err2) => {

                    if (err2) {
                        return res.status(500).send(err2.message);
                    }

                    try {
                        await registrarAtividade({
                            userId: usuarioId,
                            action: "RESERVA_CANCELADA",
                            description: `${nomeResponsavel} cancelou a reserva de ${sala.nome}, feita por ${sala.usuario}`,
                            entityType: "Sala",
                            entityId: Number(id)
                        });

                        res.sendStatus(200);

                    } catch (erro) {
                        console.error(erro);

                        res.status(500).send(
                            "Reserva liberada, mas houve erro ao registrar o histórico."
                        );
                    }
                }
            );
        }
    );
});

app.get("/horarios", verificarLogin, (req, res) => {
    db.all(
        "SELECT * FROM horarios ORDER BY id DESC",
        (err, rows) => {
            if (err) {
                return res.status(500).send(err.message);
            }

            res.json(rows);
        }
    );
});

app.get("/historico", verificarLogin, async (req, res) => {
    try {
        const historico = await ActivityLog.findAll({
            where: req.session.tipo === "coordenador"
                ? {}
                : { userId: req.session.usuarioId },
            include: [{
                model: Usuario,
                attributes: ["nome", "email"]
            }],
            order: [["occurredAt", "DESC"]]
        });

        res.json(historico);

    } catch (erro) {
        console.error(erro);
        res.status(500).send("Erro ao consultar histórico.");
    }
});

app.get("/batata", (req, res) => {
    res.sendFile(__dirname + "/public/batata.html");
});

app.use((req, res) => {
    res.status(404).send("Página não encontrada.");
});

app.listen(3000, () => {
    console.log("Servidor rodando em http://localhost:3000");
});
