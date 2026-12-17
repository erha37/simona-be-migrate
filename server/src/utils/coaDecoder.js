/**
 * Decode string `kode_coa` dari tb_spm_upload jadi bagian-bagian hierarki
 * anggaran: satker, akun, unit+program, kegiatan+KRO, sumber dana,
 * kewenangan, RO, komponen, sub-komponen.
 *
 * Struktur (divalidasi terhadap 11.576 baris data real + tb_ref_*):
 * [0] kd_satker        [1] ?                [2] kode_akun
 * [3] kd_unit+kdprogram (2 huruf terakhir)  [4] kdgiat(4)+kdkro(3)
 * [5] kode_sumber_dana  [6] 00000           [7] kode_kewenangan
 * [8] kd_lokasi+kd_kabkota (tidak selalu konsisten utk satker pusat, tidak dipakai)
 * [9] 2                [10],[11] 000000
 * [12] kdro            [13] kdkmpnen       [14] kdkmpnen_sub   [15] no urut
 */
function decodeKodeCoa(kodeCoa) {
  if (!kodeCoa) return null;
  const seg = String(kodeCoa).split('.');
  if (seg.length !== 16) return null;

  return {
    kd_satker: seg[0],
    kode_akun: seg[2],
    kd_unit: seg[3].slice(0, -2),
    kdprogram: seg[3].slice(-2),
    kdgiat: seg[4].slice(0, 4),
    kdkro: seg[4].slice(4),
    kode_sumber_dana: seg[5],
    kode_kewenangan: seg[7],
    kdro: seg[12],
    kdkmpnen: seg[13],
    kdkmpnen_sub: seg[14]
  };
}

module.exports = { decodeKodeCoa };
