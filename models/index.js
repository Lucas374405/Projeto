const sequelize = require('../config/bd');

const Usuario = require('./Usuario.model');
const Room = require('./Room');
const UsageRecord = require('./UsageRecord');
const ActivityLog = require('./ActivityLog');
const Profile = require('./Profile');
const Reservation = require('./Reservation');

Usuario.hasMany(ActivityLog, {
    foreignKey: 'userId',
    onDelete: 'SET NULL'
});

ActivityLog.belongsTo(Usuario, {
    foreignKey: 'userId',
    onDelete: 'SET NULL'
});

Usuario.hasMany(UsageRecord, {
    foreignKey: 'userId',
    onDelete: 'SET NULL'
});

UsageRecord.belongsTo(Usuario, {
    foreignKey: 'userId',
    onDelete: 'SET NULL'
});

Room.hasMany(UsageRecord, {
    foreignKey: 'roomId'
});

UsageRecord.belongsTo(Room, {
    foreignKey: 'roomId'
});

Usuario.hasOne(Profile, {
    foreignKey: 'userId',
    onDelete: 'CASCADE'
});

Profile.belongsTo(Usuario, {
    foreignKey: 'userId',
    onDelete: 'CASCADE'
});

Usuario.hasMany(Reservation, {
    foreignKey: 'userId',
    onDelete: 'SET NULL'
});

Reservation.belongsTo(Usuario, {
    foreignKey: 'userId',
    onDelete: 'SET NULL'
});

Room.hasMany(Reservation, {
    foreignKey: 'roomId'
});

Reservation.belongsTo(Room, {
    foreignKey: 'roomId'
});

Usuario.belongsToMany(Room, {
    through: {
        model: Reservation,
        unique: false
    },
    foreignKey: 'userId',
    otherKey: 'roomId'
});

Room.belongsToMany(Usuario, {
    through: {
        model: Reservation,
        unique: false
    },
    foreignKey: 'roomId',
    otherKey: 'userId'
});

module.exports = {
    sequelize,
    Usuario,
    User: Usuario,
    Room,
    UsageRecord,
    ActivityLog,
    Profile,
    Reservation
};
