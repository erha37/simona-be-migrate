const { RefProgram, RefGiat, RefKro, RefRo, RefKomponen } = require('../models');

// Load semua tabel referensi nama sekali ke memory (ukurannya kecil: program 3,
// giat 4, kro 25, ro 56, komponen ~100-an baris) supaya enrich per baris cepat
// tanpa query berulang.
async function loadReferenceMaps() {
  const [programs, giats, kros, ros, komponens] = await Promise.all([
    RefProgram.findAll({ raw: true }),
    RefGiat.findAll({ raw: true }),
    RefKro.findAll({ raw: true }),
    RefRo.findAll({ raw: true }),
    RefKomponen.findAll({ raw: true })
  ]);

  const programMap = new Map(programs.map(p => [p.kdprogram, p.nm_program]));
  const giatMap = new Map(giats.map(g => [g.kdgiat, g.giat]));
  const kroMap = new Map(kros.map(k => [k.kdkro, k.nm_kro]));
  const roMap = new Map(ros.map(r => [`${r.kdgiat}.${r.kdkro}.${r.kdro}`, r.nm_ro]));
  const komponenMap = new Map(
    komponens.map(k => [`${k.kdgiat}.${k.kdkro}.${k.kdro}.${k.kdkmpnen}`, k.nm_komponen])
  );

  return { programMap, giatMap, kroMap, roMap, komponenMap };
}

module.exports = { loadReferenceMaps };
