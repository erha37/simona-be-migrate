const { fn, col } = require('sequelize');
const { SpmProgram } = require('.');

// Logic & nama kolom disamakan persis dengan app/Models/HomeModels.php (CodeIgniter asli):
// semua agregat dihitung dari tb_spm_program, filter pakai kolom kd_unit.
class HomeModels {
  async chartPagu(upt, tahun) {
    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const data = { pagu: [], realisasi: [], sisa: [] };

    for (const month of months) {
      const where = {
        tahun_anggaran: tahun,
        is_active: '1',
        bulan: String(month)
      };
      if (upt !== '000111') {
        where.kd_unit = upt;
      }

      try {
        const result = await SpmProgram.findOne({
          attributes: [
            [fn('SUM', col('pagu_revisi')), 'pagu'],
            [fn('SUM', col('realisasi_sd_periode')), 'realisasi'],
            [fn('SUM', col('sisa_anggaran')), 'sisa']
          ],
          where,
          raw: true
        });

        data.pagu.push(result?.pagu ? Number((result.pagu / 1_000_000_000).toFixed(2)) : 0);
        data.realisasi.push(result?.realisasi ? Number((result.realisasi / 1_000_000_000).toFixed(2)) : 0);
        data.sisa.push(result?.sisa ? Number((result.sisa / 1_000_000_000).toFixed(2)) : 0);
      } catch (err) {
        console.error('Query error:', err);
        data.pagu.push(0);
        data.realisasi.push(0);
        data.sisa.push(0);
      }
    }
    return data;
  }

  async chartRealisasi(upt, tahun) {
    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const data = { persen: [] };
    months.forEach(() => data.persen.push(0));

    const where = { tahun_anggaran: tahun, is_active: '1' };
    if (upt !== '000111') {
      where.kd_unit = upt;
    }

    try {
      const results = await SpmProgram.findAll({
        attributes: [
          'bulan',
          [fn('SUM', col('realisasi_sd_periode')), 'total_realisasi'],
          [fn('SUM', col('pagu_revisi')), 'total_pagu']
        ],
        where,
        group: ['bulan'],
        raw: true
      });

      results.forEach(row => {
        const monthIndex = parseInt(row.bulan, 10) - 1;
        const totalPagu = Number(row.total_pagu) || 0;
        const totalRealisasi = Number(row.total_realisasi) || 0;
        data.persen[monthIndex] = totalPagu > 0
          ? Math.round((totalRealisasi / totalPagu) * 100 * 100) / 100
          : 0;
      });
    } catch (err) {
      console.error('Query error:', err);
    }
    return data;
  }

  async getSummary(upt, tahun) {
    const where = { tahun_anggaran: tahun, is_active: '1' };
    if (upt !== '000111') {
      where.kd_unit = upt;
    }

    try {
      const agg = await SpmProgram.findOne({
        attributes: [
          [fn('SUM', col('pagu_revisi')), 'total_pagu'],
          [fn('SUM', col('realisasi_sd_periode')), 'total_realisasi'],
          [fn('COUNT', fn('DISTINCT', col('kd_unit'))), 'total_unit'],
          [fn('COUNT', fn('DISTINCT', col('kode'))), 'total_program']
        ],
        where,
        raw: true
      });

      return {
        total_pagu: agg?.total_pagu ? Number((agg.total_pagu / 1_000_000_000).toFixed(2)) : 0,
        total_realisasi: agg?.total_realisasi ? Number((agg.total_realisasi / 1_000_000_000).toFixed(2)) : 0,
        total_unit: Number(agg?.total_unit) || 0,
        total_program: Number(agg?.total_program) || 0
      };
    } catch (err) {
      console.error('Query error:', err);
      return { total_pagu: 0, total_realisasi: 0, total_unit: 0, total_program: 0 };
    }
  }

  async getTopKegiatan(upt, tahun, limit = 10) {
    const where = { tahun_anggaran: tahun, is_active: '1' };
    if (upt !== '000111') {
      where.kd_unit = upt;
    }

    try {
      const rows = await SpmProgram.findAll({
        attributes: [
          ['kd_unit', 'nm_unit'],
          [fn('SUM', col('pagu_revisi')), 'pagu'],
          [fn('SUM', col('realisasi_sd_periode')), 'realisasi']
        ],
        where,
        group: ['kd_unit'],
        order: [[fn('SUM', col('pagu_revisi')), 'DESC']],
        limit: Number(limit) || 10,
        raw: true
      });

      return rows.map(r => ({
        nm_unit: r.nm_unit,
        pagu: Number((Number(r.pagu) / 1_000_000_000).toFixed(2)),
        realisasi: Number((Number(r.realisasi) / 1_000_000_000).toFixed(2))
      }));
    } catch (err) {
      console.error('Query error:', err);
      return [];
    }
  }
}

module.exports = new HomeModels();
