
const { DataTypes } = require("sequelize");
const sequelize = require("../config/bd");

const User = sequelize.define("User", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    nome: {
        type: DataTypes.STRING,
        allowNull: false
    },

    email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },

    senha: {
        type: DataTypes.STRING,
        allowNull: false
    },

    tipo: {
        type: DataTypes.ENUM("coordenador", "professor"),
        allowNull: false,
        defaultValue: "professor"
    },

    ativo: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    }

}, {
    tableName: "users"
});

module.exports = User;
