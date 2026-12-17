const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RefGiat = sequelize.define('RefGiat', {
  kdgiat: { type: DataTypes.STRING(10), primaryKey: true },
  giat: DataTypes.STRING(45)
}, { tableName: 'tb_giat', timestamps: false });

// Menghapus kolom 'id' bawaan Sequelize
RefGiat.removeAttribute('id');

module.exports = RefGiat;
