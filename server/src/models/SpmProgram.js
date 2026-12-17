const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Kolom disamakan persis dengan app/Models/HomeModels.php (CodeIgniter asli)
const SpmProgram = sequelize.define('SpmProgram', {
  id_spm_program: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kd_unit: DataTypes.STRING(20),
  bulan: DataTypes.STRING(10),
  tahun_anggaran: DataTypes.STRING(10),
  kode: DataTypes.STRING(50),
  uraian: DataTypes.STRING(255),
  pagu_revisi: { type: DataTypes.DECIMAL(20, 2), defaultValue: 0 },
  realisasi_periode_lalu: { type: DataTypes.DECIMAL(20, 2), defaultValue: 0 },
  realisasi_periode_ini: { type: DataTypes.DECIMAL(20, 2), defaultValue: 0 },
  realisasi_sd_periode: { type: DataTypes.DECIMAL(20, 2), defaultValue: 0 },
  realisasi_persen: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  sisa_anggaran: { type: DataTypes.DECIMAL(20, 2), defaultValue: 0 },
  is_active: { type: DataTypes.STRING(5), defaultValue: '1' }
}, {
  tableName: 'tb_spm_program',
  timestamps: true,
  createdAt: 'created_date',
  updatedAt: false
});

module.exports = SpmProgram;
