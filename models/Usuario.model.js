const { DataTypes } = require('sequelize');
const sequelize = require('../config/bd');

const Usuario = sequelize.define('Usuario', {
    nome: {
        type: DataTypes.STRING,
        allowNull: false
    },

    email: {
        type: DataTypes.STRING,
        allowNull: false
    },

    idade: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    senha: {
        type: DataTypes.STRING,
        allowNull: true
    },

    tipo: {
        type: DataTypes.ENUM('coordenador', 'professor'),
        allowNull: false,
        defaultValue: 'professor'
    },

    ativo: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    }
});

module.exports = Usuario;
