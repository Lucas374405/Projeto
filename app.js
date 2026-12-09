const express = require("express");
const path = require("path");
const crypto = require("crypto");
const { engine } = require("express-handlebars");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const {
    Op
} = require("sequelize");

const {
    sequelize,
    Usuario,
    Room,
    ActivityLog,
    UsageRecord,
    Profile,
    Reservation
} = require("./models");

const passport = require("./config/passport");
const registrarAtividade = require("./services/activityLog");

const {
    verificarLogin,
    verificarCoordenador
} = require("./middlewares/autorizacao");

const app = express();

function verificarLoginAPI(req, res, next) {
    if (!req.isAuthenticated()) {
        return res.status(401).json({
            sucesso: false,
            mensagem: "Sua sessão expirou. Faça login novamente.",
            redirecionar: "/login"
        });
    }

    next();
}

function validarHorario(inicio, fim) {
    const formato = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        typeof inicio !== "string" ||
        typeof fim !== "string" ||
        !formato.test(inicio) ||
        !formato.test(fim)
    ) {
        return false;
    }

    const [horaInicio, minutoInicio] = inicio.split(":").map(Number);
    const [horaFim, minutoFim] = fim.split(":").map(Number);

    const totalInicio = horaInicio * 60 + minutoInicio;
    const totalFim = horaFim * 60 + minutoFim;

    return totalFim > totalInicio;
}

function validarData(data) {
    if (
        typeof data !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data)
    ) {
        return false;
    }

    const [ano, mes, dia] = data.split("-").map(Number);

    const dataVerificada = new Date(ano, mes - 1, dia);

    if (
        dataVerificada.getFullYear() !== ano ||
        dataVerificada.getMonth() !== mes - 1 ||
        dataVerificada.getDate() !== dia
    ) {
        return false;
    }

    const agora = new Date();

    const hoje =
        `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;

    return data >= hoje;
}

function criarDataReserva(data, horario) {
    return new Date(`${data}T${horario}:00-03:00`);
}

app.engine("handlebars", engine({
    helpers: {
        eq: (v1, v2) => v1 === v2
    }
}));

app.set("view engine", "handlebars");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET ||
        crypto.randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 1000 * 60 * 60 * 8
    }
}));

app.use(passport.initialize());
app.use(passport.session());

app.get("/batata.html", verificarLogin, (req, res) => {
    res.sendFile(path.join(__dirname, "public", "batata.html"));
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.render("login");
});

app.get("/login", (req, res) => {
    res.render("login");
});

app.get("/cadastro", (req, res) => {
    res.render("cadastrarUsuario", {
        podeEscolherTipo:
            req.isAuthenticated() &&
            req.user.tipo === "coordenador"
    });
});

app.post("/usuarios", async (req, res) => {
    try {
        const { nome, idade, senha } = req.body;
        const email = String(req.body.email || "").trim().toLowerCase();
        const coordenadorLogado =
            req.isAuthenticated() &&
            req.user.tipo === "coordenador";
        const tipo = coordenadorLogado
            ? req.body.tipo
            : "professor";

        if (!nome || !email || !idade || !senha) {
            return res.status(400).send("Preencha todos os campos.");
        }

        if (
            coordenadorLogado &&
            !["professor", "coordenador"].includes(tipo)
        ) {
            return res.status(400).send("Tipo de usuário inválido.");
        }

        if (!Number.isInteger(Number(idade)) || Number(idade) < 18) {
            return res.status(400).send("Informe uma idade válida.");
        }

        if (String(senha).length < 8) {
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
            nome: nome.trim(),
            email,
            idade: Number(idade),
            senha: senhaCriptografada,
            tipo,
            ativo: true
        });

        if (coordenadorLogado) {
            try {
                await registrarAtividade({
                    userId: req.session.usuarioId,
                    action: "USUARIO_CRIADO",
                    description:
                        `${req.session.usuario} cadastrou ${usuario.nome} como ${tipo}.`,
                    entityType: "Usuario",
                    entityId: usuario.id
                });
            } catch (erro) {
                console.error("Erro no histórico:", erro);
            }

            return res.redirect("/usuarios");
        }

        req.logIn(usuario, erro => {
            if (erro) {
                console.error("Erro ao autenticar novo usuário:", erro);
                return res.status(500).send(
                    "Erro ao iniciar sessão."
                );
            }

            req.session.usuario = usuario.nome;
            req.session.usuarioId = usuario.id;

            req.session.save(erroSalvar => {
                if (erroSalvar) {
                    return res.status(500).send(
                        "Erro ao iniciar sessão."
                    );
                }

                res.redirect("/horario");
            });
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
                attributes: [
                    "telefone",
                    "areaAtuacao"
                ]
            }],
            order: [["nome", "ASC"]]
        });

        res.render("usuarios", {
            usuarios: usuarios.map(usuario => usuario.toJSON())
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).send("Erro ao buscar usuários.");
    }
});

app.get("/usuarios/editar/:id", verificarCoordenador, async (req, res) => {
    try {
        const usuario = await Usuario.findByPk(req.params.id, {
            attributes: { exclude: ["senha"] }
        });

        if (!usuario) {
            return res.status(404).send("Usuário não encontrado.");
        }

        res.render("editarUsuario", {
            usuario: usuario.toJSON()
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).send("Erro ao buscar usuário.");
    }
});

app.post("/usuarios/editar", verificarCoordenador, async (req, res) => {
    try {
        const { id, nome, idade } = req.body;
        const email = String(req.body.email || "").trim().toLowerCase();

        if (!id || !nome || !email || !idade) {
            return res.status(400).send("Preencha todos os campos.");
        }

        if (!Number.isInteger(Number(idade)) || Number(idade) < 18) {
            return res.status(400).send("Informe uma idade válida.");
        }

        const usuario = await Usuario.findByPk(id);

        if (!usuario) {
            return res.status(404).send("Usuário não encontrado.");
        }

        const emailExistente = await Usuario.findOne({
            where: { email }
        });

        if (
            emailExistente &&
            Number(emailExistente.id) !== Number(id)
        ) {
            return res.status(400).send(
                "Este e-mail já está cadastrado."
            );
        }

        const nomeAnterior = usuario.nome;
        const emailAnterior = usuario.email;

        await usuario.update({
            nome: nome.trim(),
            email,
            idade: Number(idade)
        });

        if (Number(req.session.usuarioId) === Number(id)) {
            req.session.usuario = usuario.nome;
        }

        try {
            await registrarAtividade({
                userId: req.session.usuarioId,
                action: "USUARIO_EDITADO",
                description:
                    `${req.session.usuario} editou os dados de ${nomeAnterior}. Nome anterior: ${nomeAnterior}; novo nome: ${nome}; e-mail anterior: ${emailAnterior}; novo e-mail: ${email}.`,
                entityType: "Usuario",
                entityId: Number(id)
            });
        } catch (erro) {
            console.error("Erro no histórico:", erro);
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
            description:
                `${req.session.usuario} excluiu a conta de ${nomeUsuario}, e-mail ${emailUsuario}.`,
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

        await Reservation.update({
            userId: null,
            userName: nomeUsuario
        }, {
            where: { userId: idUsuario },
            transaction
        });

        await usuario.destroy({ transaction });

        await transaction.commit();

        if (excluindoPropriaConta) {
            return req.session.destroy(erro => {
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

        try {
            await registrarAtividade({
                userId: req.session.usuarioId,
                action: "TIPO_USUARIO_ALTERADO",
                description:
                    `${req.session.usuario} alterou o tipo de ${usuario.nome} de ${tipoAnterior} para ${tipo}.`,
                entityType: "Usuario",
                entityId: usuario.id
            });
        } catch (erro) {
            console.error("Erro no histórico:", erro);
        }

        res.redirect("/usuarios");

    } catch (erro) {
        console.error("Erro ao alterar tipo:", erro);
        res.status(500).send("Erro ao alterar tipo de usuário.");
    }
});

app.post("/login", (req, res, next) => {
    if (!req.body.email || !req.body.senha) {
        return res.status(400).send(
            "Informe o e-mail e a senha."
        );
    }

    passport.authenticate("local", (erro, usuario) => {
        if (erro) {
            console.error("Erro no login:", erro);
            return res.status(500).send("Erro ao realizar login.");
        }

        if (!usuario) {
            return res.status(401).send(
                "E-mail ou senha inválidos."
            );
        }

        req.logIn(usuario, erroLogin => {
            if (erroLogin) {
                console.error("Erro ao iniciar sessão:", erroLogin);
                return res.status(500).send(
                    "Erro ao iniciar sessão."
                );
            }

            req.session.usuario = usuario.nome;
            req.session.usuarioId = usuario.id;

            req.session.save(erroSalvar => {
                if (erroSalvar) {
                    return res.status(500).send(
                        "Erro ao salvar sessão."
                    );
                }

                res.redirect("/horario");
            });
        });
    })(req, res, next);
});

app.post("/logout", (req, res) => {
    req.logout(erro => {
        if (erro) {
            return res.status(500).send(
                "Erro ao encerrar sessão."
            );
        }

        req.session.destroy(erroDestroy => {
            if (erroDestroy) {
                return res.status(500).send(
                    "Erro ao encerrar sessão."
                );
            }

            res.redirect("/login");
        });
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
            areaAtuacao: req.body.areaAtuacao
        });

        res.redirect(303, "/perfil");

    } catch (erro) {
        console.error("Erro ao salvar perfil:", erro);
        res.status(500).send("Erro ao salvar perfil.");
    }
});

app.post("/sessao/horario", verificarLoginAPI, (req, res) => {
    const {
        objetivo,
        data,
        inicio,
        fim,
        observacao
    } = req.body;

    if (!validarData(data)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Data inválida."
        });
    }

    if (!validarHorario(inicio, fim)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Horário inválido."
        });
    }

    const inicioReserva = criarDataReserva(data, inicio);
    const fimReserva = criarDataReserva(data, fim);

    if (
        Number.isNaN(inicioReserva.getTime()) ||
        Number.isNaN(fimReserva.getTime()) ||
        inicioReserva <= new Date()
    ) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "O horário escolhido precisa ser futuro."
        });
    }

    req.session.data = data;
    req.session.inicio = inicio;
    req.session.fim = fim;
    req.session.objetivo = objetivo || "";
    req.session.observacao = observacao || "";

    req.session.save(erro => {
        if (erro) {
            return res.status(500).json({
                sucesso: false,
                mensagem: "Não foi possível salvar os horários."
            });
        }

        res.json({
            sucesso: true,
            mensagem: "Horário salvo na sessão."
        });
    });
});

app.get("/sessao", verificarLoginAPI, (req, res) => {
    res.json({
        usuario: req.session.usuario,
        usuarioId: req.session.usuarioId,
        tipo: req.user.tipo,
        data: req.session.data,
        inicio: req.session.inicio,
        fim: req.session.fim,
        objetivo: req.session.objetivo,
        observacao: req.session.observacao
    });
});

app.get("/salas", verificarLoginAPI, async (req, res) => {
    try {
        const salas = await Room.findAll({
            include: [{
                model: Reservation,
                where: {
                    status: "ativa",
                    endTime: {
                        [Op.gt]: new Date()
                    }
                },
                required: false,
                include: [{
                    model: Usuario,
                    attributes: ["id", "nome"],
                    required: false
                }]
            }],
            order: [["id", "ASC"]]
        });

        res.json(salas);

    } catch (erro) {
        console.error("Erro ao buscar salas:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao buscar salas."
        });
    }
});

app.post("/reservar", verificarLoginAPI, async (req, res) => {
    let transaction;

    try {
        const id = Number(req.body.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Sala inválida."
            });
        }

        const data = req.session.data;
        const inicio = req.session.inicio;
        const fim = req.session.fim;

        if (
            !validarData(data) ||
            !validarHorario(inicio, fim)
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Selecione uma data e um horário válido antes de reservar."
            });
        }

        const inicioReserva = criarDataReserva(data, inicio);
        const fimReserva = criarDataReserva(data, fim);

        if (
            inicioReserva <= new Date() ||
            fimReserva <= inicioReserva
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "O horário escolhido precisa ser futuro."
            });
        }

        transaction = await sequelize.transaction();

        const usuario = await Usuario.findByPk(req.session.usuarioId, {
            transaction,
            lock: transaction.LOCK.UPDATE
        });

        if (!usuario) {
            await transaction.rollback();
            transaction = null;

            return res.status(401).json({
                sucesso: false,
                mensagem: "Sua conta não foi encontrada. Faça login novamente."
            });
        }

        const sala = await Room.findByPk(id, {
            transaction,
            lock: transaction.LOCK.UPDATE
        });

        if (!sala) {
            await transaction.rollback();
            transaction = null;

            return res.status(404).json({
                sucesso: false,
                mensagem: "Sala não encontrada."
            });
        }

        const reservaDoUsuarioNoPeriodo = await Reservation.findOne({
            where: {
                userId: req.session.usuarioId,
                status: "ativa",
                startTime: {
                    [Op.lt]: fimReserva
                },
                endTime: {
                    [Op.gt]: inicioReserva
                }
            },
            transaction
        });

        if (reservaDoUsuarioNoPeriodo) {
            await transaction.rollback();
            transaction = null;

            return res.status(409).json({
                sucesso: false,
                mensagem: "Você já possui uma reserva em outro espaço nesse horário."
            });
        }

        const conflito = await Reservation.findOne({
            where: {
                roomId: id,
                status: "ativa",
                startTime: {
                    [Op.lt]: fimReserva
                },
                endTime: {
                    [Op.gt]: inicioReserva
                }
            },
            transaction
        });

        if (conflito) {
            await transaction.rollback();
            transaction = null;

            return res.status(409).json({
                sucesso: false,
                mensagem: "Essa sala já possui uma reserva nesse horário."
            });
        }

        const reserva = await Reservation.create({
            userId: req.session.usuarioId,
            userName: req.session.usuario,
            roomId: id,
            startTime: inicioReserva,
            endTime: fimReserva,
            status: "ativa",
            purpose: req.session.objetivo || "Reserva de sala",
            notes: req.session.observacao || ""
        }, { transaction });

        await transaction.commit();
        transaction = null;

        try {
            await registrarAtividade({
                userId: req.session.usuarioId,
                action: "RESERVA_CRIADA",
                description:
                    `${req.session.usuario} reservou ${sala.name}, em ${data}, das ${inicio} às ${fim}.`,
                entityType: "Reservation",
                entityId: reserva.id
            });
        } catch (erro) {
            console.error("Erro ao registrar reserva no histórico:", erro);
        }

        return res.status(201).json({
            sucesso: true,
            mensagem: "Reserva realizada com sucesso.",
            reserva
        });

    } catch (erro) {
        if (transaction && !transaction.finished) {
            await transaction.rollback();
        }

        console.error("Erro ao reservar:", erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao realizar reserva. Verifique o terminal."
        });
    }
});

app.post("/liberar", verificarLoginAPI, async (req, res) => {
    try {
        const id = Number(req.body.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Reserva inválida."
            });
        }

        const reserva = await Reservation.findByPk(id);

        if (!reserva || reserva.status !== "ativa") {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Reserva não encontrada ou já cancelada."
            });
        }

        const coordenador =
            req.user.tipo === "coordenador";

        const donoDaReserva =
            Number(reserva.userId) ===
            Number(req.session.usuarioId);

        if (!coordenador && !donoDaReserva) {
            return res.status(403).json({
                sucesso: false,
                mensagem: "Você só pode cancelar suas próprias reservas."
            });
        }

        const sala = await Room.findByPk(reserva.roomId);

        await reserva.update({
            status: "cancelada"
        });

        try {
            await registrarAtividade({
                userId: req.session.usuarioId,
                action: "RESERVA_CANCELADA",
                description:
                    `${req.session.usuario} cancelou a reserva da sala ${sala ? sala.name : reserva.roomId}, feita por ${reserva.userName}.`,
                entityType: "Reservation",
                entityId: reserva.id
            });
        } catch (erro) {
            console.error("Erro ao registrar cancelamento:", erro);
        }

        res.json({
            sucesso: true,
            mensagem: "Reserva cancelada com sucesso."
        });

    } catch (erro) {
        console.error("Erro ao cancelar reserva:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao cancelar reserva."
        });
    }
});

app.get("/horarios", verificarLoginAPI, async (req, res) => {
    try {
        const horarios = await Reservation.findAll({
            include: [
                {
                    model: Room,
                    attributes: ["id", "name", "type"]
                },
                {
                    model: Usuario,
                    attributes: ["id", "nome"],
                    required: false
                }
            ],
            order: [["startTime", "DESC"]]
        });

        res.json(horarios);

    } catch (erro) {
        console.error("Erro ao buscar horários:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao buscar horários."
        });
    }
});

app.get("/historico", verificarLoginAPI, async (req, res) => {
    try {
        const historico = await ActivityLog.findAll({
            where: req.user.tipo === "coordenador"
                ? {}
                : { userId: req.session.usuarioId },
            include: [{
                model: Usuario,
                attributes: ["nome", "email"],
                required: false
            }],
            order: [["occurredAt", "DESC"]]
        });

        res.json(historico);

    } catch (erro) {
        console.error("Erro ao consultar histórico:", erro);

        res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao consultar histórico."
        });
    }
});

app.get("/batata", verificarLogin, (req, res) => {
    res.sendFile(path.join(__dirname, "public", "batata.html"));
});

app.use(
    "/react",
    verificarLogin,
    express.static(path.join(__dirname, "frontend", "dist"))
);

app.use((req, res) => {
    res.status(404).send("Página não encontrada.");
});

async function iniciarServidor() {
    try {
        await sequelize.authenticate();
        await sequelize.sync();

        console.log("Conexão com Supabase realizada!");
        console.log("Modelos sincronizados!");

        app.listen(3000, () => {
            console.log("Servidor rodando em http://localhost:3000");
        });

    } catch (erro) {
        console.error("Erro ao iniciar o servidor:", erro);
        process.exit(1);
    }
}

iniciarServidor();
