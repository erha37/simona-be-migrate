const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Tabel baru: tampung data upload Excel/CSV "Realisasi FA Berdasarkan SP2D" apa adanya
// (lihat server/database/migration_tb_spm_upload.sql untuk DDL-nya)
const SpmUpload = sequelize.define('SpmUpload', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  no_urut: DataTypes.INTEGER,
  kode_ba: DataTypes.STRING(10),
  kode_unit: DataTypes.STRING(10),
  kode_satker: DataTypes.STRING(20),
  deskripsi_satker: DataTypes.STRING(255),
  kode_akun: DataTypes.STRING(20),
  kode_output: DataTypes.STRING(20),
  kode_sumber_dana: DataTypes.STRING(20),
  kode_kewenangan: DataTypes.STRING(10),
  program: DataTypes.STRING(50),
  kode_coa: DataTypes.STRING(255),
  pagu: { type: DataTypes.BIGINT, defaultValue: 0 },
  realisasi: { type: DataTypes.BIGINT, defaultValue: 0 },
  sisa_pagu: { type: DataTypes.BIGINT, defaultValue: 0 },
  bulan: DataTypes.STRING(10),
  tahun_anggaran: DataTypes.STRING(10),
  uploaded_by: DataTypes.STRING(50)
}, {
  tableName: 'tb_spm_upload',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

module.exports = SpmUpload;
