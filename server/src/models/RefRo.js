const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RefRo = sequelize.define('RefRo', {
  kdgiat: DataTypes.STRING(4),
  kdkro: DataTypes.STRING(3),
  kdro: DataTypes.STRING(3),
  nm_ro: DataTypes.STRING(155),
  kdroc: DataTypes.STRING(15)
}, { 
  tableName: 'tb_ro', 
  timestamps: false 
});

// Menghapus kolom 'id' bawaan Sequelize
RefRo.removeAttribute('id');

module.exports = RefRo;
