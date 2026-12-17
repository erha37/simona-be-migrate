const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RefProgram = sequelize.define('RefProgram', {
  kdprogram: { type: DataTypes.STRING(3), primaryKey: true },
  nm_program: DataTypes.STRING(45)
}, { tableName: 'tb_program', timestamps: false });

RefProgram.removeAttribute('id');

module.exports = RefProgram;
