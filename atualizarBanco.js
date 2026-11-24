
const { sequelize } = require("./models");
const { DataTypes } = require("sequelize");

async function atualizarBanco() {
    try {
        const queryInterface = sequelize.getQueryInterface();

        await queryInterface.changeColumn("activity_logs", "userId", {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: "Usuarios",
                key: "id"
            },
            onUpdate: "CASCADE",
            onDelete: "SET NULL"
        });

        await queryInterface.changeColumn("usage_records", "userId", {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: "Usuarios",
                key: "id"
            },
            onUpdate: "CASCADE",
            onDelete: "SET NULL"
        });

        console.log("Banco atualizado com sucesso!");

    } catch (erro) {
        console.error("Erro ao atualizar banco:", erro);
    } finally {
        await sequelize.close();
    }
}

atualizarBanco();
