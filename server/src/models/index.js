const sequelize = require('../config/database');
const User = require('./User');
const Satker = require('./Satker');
const SpmProgram = require('./SpmProgram');
const SpmKegiatan = require('./SpmKegiatan');
const SpmUpload = require('./SpmUpload');
const RefProgram = require('./RefProgram');
const RefGiat = require('./RefGiat');
const RefKro = require('./RefKro');
const RefRo = require('./RefRo');
const RefKomponen = require('./RefKomponen');

module.exports = {
  sequelize, User, Satker, SpmProgram, SpmKegiatan, SpmUpload,
  RefProgram, RefGiat, RefKro, RefRo, RefKomponen
};
