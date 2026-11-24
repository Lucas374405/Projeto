const { DataTypes } = require('sequelize');
const sequelize = require('../config/bd');

const Reservation = sequelize.define('Reservation', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    userId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    userName: {
        type: DataTypes.STRING,
        allowNull: true
    },

    roomId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    startTime: {
        type: DataTypes.DATE,
        allowNull: false
    },

    endTime: {
        type: DataTypes.DATE,
        allowNull: false
    },

    status: {
        type: DataTypes.ENUM('ativa', 'cancelada', 'concluida'),
        allowNull: false,
        defaultValue: 'ativa'
    },

    purpose: {
        type: DataTypes.STRING,
        allowNull: false
    },

    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    }
}, {
    tableName: 'reservations',
    timestamps: false
});

module.exports = Reservation;
