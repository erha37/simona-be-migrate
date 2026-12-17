const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RefKro = sequelize.define('RefKro', {
  kdkro: { type: DataTypes.STRING(3), primaryKey: true },
  nm_kro: DataTypes.STRING(155)
}, { tableName: 'tb_kro', timestamps: false });

// Menghapus kolom 'id' bawaan Sequelize
RefKro.removeAttribute('id');

module.exports = RefKro;
