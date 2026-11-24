const { DataTypes } = require("sequelize");
const sequelize = require("../config/bd");

const ActivityLog = sequelize.define("ActivityLog", {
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
    action: {
        type: DataTypes.STRING,
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    entityType: {
        type: DataTypes.STRING
    },
    entityId: {
        type: DataTypes.INTEGER
    },
    occurredAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    }
}, {
    tableName: "activity_logs",
    timestamps: false
});

module.exports = ActivityLog;