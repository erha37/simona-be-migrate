const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Satker = sequelize.define('Satker', {
  id_upt: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kd_upt: DataTypes.STRING(4),
  kd_satker: DataTypes.STRING(6),
  kd_lokasi: DataTypes.STRING(2),
  kd_kabkota: DataTypes.STRING(2),
  upt: DataTypes.STRING(45)
}, { tableName: 'tb_satker', timestamps: false });

module.exports = Satker;
