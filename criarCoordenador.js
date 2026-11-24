const bcrypt = require("bcryptjs");
const { sequelize, Usuario } = require("./models");

async function criarCoordenador() {
    try {
        await sequelize.authenticate();

        const email = "coordenador@escola.com";

        const existente = await Usuario.findOne({
            where: { email }
        });

        if (existente) {
            console.log("Este coordenador já está cadastrado.");
            return;
        }

        const senha = await bcrypt.hash("12345678", 10);

        await Usuario.create({
            nome: "Coordenador",
            email,
            idade: 30,
            senha,
            tipo: "coordenador",
            ativo: true
        });

        console.log("Coordenador criado com sucesso!");

    } catch (erro) {
        console.error("Erro ao criar coordenador:", erro);
    } finally {
        await sequelize.close();
    }
}

criarCoordenador();
