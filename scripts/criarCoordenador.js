const readline = require("readline/promises");
const { stdin: input, stdout: output } = require("process");
const bcrypt = require("bcryptjs");
const { sequelize, Usuario } = require("../models");

async function criarCoordenador() {
    const rl = readline.createInterface({ input, output });

    try {
       await sequelize.authenticate();

    await sequelize.sync();

    const existente = await Usuario.findOne({
    where: { tipo: "coordenador" }
    });

        if (existente) {
            console.log("Já existe um coordenador cadastrado.");
            return;
        }

        const nome = await rl.question("Nome do coordenador: ");
        const email = await rl.question("E-mail: ");
        const idade = await rl.question("Idade: ");
        const senha = await rl.question("Senha: ");

        if (!nome || !email || !idade || !senha) {
            console.log("Preencha todos os campos.");
            return;
        }

        if (senha.length < 8) {
            console.log("A senha precisa ter pelo menos 8 caracteres.");
            return;
        }

        const emailExistente = await Usuario.findOne({
            where: { email }
        });

        if (emailExistente) {
            console.log("Esse e-mail já está cadastrado.");
            return;
        }

        const senhaHash = await bcrypt.hash(senha, 10);

        await Usuario.create({
            nome,
            email,
            idade: Number(idade),
            senha: senhaHash,
            tipo: "coordenador",
            ativo: true
        });

        console.log("Coordenador cadastrado com sucesso!");

    } catch (erro) {
        console.error("Erro ao cadastrar coordenador:", erro);
    } finally {
        rl.close();
        await sequelize.close();
    }
}

criarCoordenador();
