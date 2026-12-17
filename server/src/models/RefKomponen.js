const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RefKomponen = sequelize.define('RefKomponen', {
  kdgiat: DataTypes.STRING(4),
  kdkro: DataTypes.STRING(3),
  kdro: DataTypes.STRING(3),
  kdkmpnen: DataTypes.STRING(3),
  nm_komponen: DataTypes.STRING(155),
  kdkmpnenc: DataTypes.STRING(17)
}, { tableName: 'tb_komponen', timestamps: false });

// Menghapus kolom 'id' bawaan Sequelize
RefKomponen.removeAttribute('id');

module.exports = RefKomponen;
