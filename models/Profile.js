const { DataTypes } = require('sequelize');
const sequelize = require('../config/bd');

const Profile = sequelize.define('Profile', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true
    },
    telefone: {
        type: DataTypes.STRING,
        allowNull: true
    },
    areaAtuacao: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'setor'
    },
    matricula: {
        type: DataTypes.STRING,
        allowNull: true
    }
}, {
    tableName: 'profiles',
    timestamps: false
});

module.exports = Profile;
