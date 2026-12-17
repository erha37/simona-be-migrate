const XLSX = require('xlsx');
const fs = require('fs');
const { fn, col } = require('sequelize');
const { SpmUpload } = require('../models');
const { parseSpmUploadRow, isHeaderRow } = require('../utils/spmUploadParser');
const { decodeKodeCoa } = require('../utils/coaDecoder');
const { loadReferenceMaps } = require('../services/coaEnrichment');

class SpmUploadController {
  // User level 1 (admin/pusat) bisa lihat semua satker -> return null (tidak dibatasi).
  // Selain level 1, dibatasi ke kode_satker milik user sendiri. Username akun
  // non-admin di sistem ini MEMANG diisi dengan kode_satker-nya langsung
  // (bukan field `upt`, yang isinya cuma nama), jadi scoping dari `username`.
  // Kalau user non-admin tidak punya username ter-set (seharusnya tidak pernah
  // terjadi), dikasih scope yang sengaja tidak match apapun, bukan malah lolos
  // tanpa filter.
  _satkerScope(req) {
    if (String(req.user?.level) === '1') return null;
    return req.user?.username || '__no_satker__';
  }

  // Upload file "Realisasi FA Berdasarkan SP2D" (.xlsx isinya CSV per baris).
  // Periode (bulan & tahun anggaran) sekarang dipilih sendiri oleh user lewat
  // form upload, bukan diambil otomatis dari tanggal server.
  async upload(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ status: 'error', msg: 'File tidak ditemukan' });
      }

      const bulan = String(req.body.bulan || '').trim();
      const tahunAnggaran = String(req.body.tahun_anggaran || '').trim();

      if (!bulan || !/^([1-9]|1[0-2])$/.test(bulan)) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ status: 'error', msg: 'Bulan wajib dipilih (1-12)' });
      }
      if (!tahunAnggaran || !/^\d{4}$/.test(tahunAnggaran)) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ status: 'error', msg: 'Tahun anggaran wajib dipilih (format 4 digit)' });
      }

      const workbook = XLSX.readFile(req.file.path);
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];

      // Setiap baris excel cuma 1 kolom (A) berisi teks CSV lengkap
      const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false });

      const uploadedBy = req.user?.username || null;

      const records = [];
      let skipped = 0;

      for (const row of rawRows) {
        const line = row?.[0];
        if (!line || isHeaderRow(line)) continue;

        const parsed = parseSpmUploadRow(line);
        if (!parsed) {
          skipped++;
          continue;
        }

        records.push({
          ...parsed,
          bulan,
          tahun_anggaran: tahunAnggaran,
          uploaded_by: uploadedBy
        });
      }

      // Upload ini sifatnya snapshot per periode: kalau sudah pernah ada data
      // untuk bulan & tahun yang sama, hapus dulu supaya upload ulang (misal
      // perbaikan data / refresh realisasi hari ini) tidak jadi dobel baris.
      const deletedCount = await SpmUpload.destroy({
        where: { bulan, tahun_anggaran: tahunAnggaran }
      });

      if (records.length > 0) {
        // insert per-batch supaya aman untuk file besar (ribuan baris)
        const BATCH_SIZE = 1000;
        for (let i = 0; i < records.length; i += BATCH_SIZE) {
          await SpmUpload.bulkCreate(records.slice(i, i + BATCH_SIZE));
        }
      }

      // hapus file sementara setelah diproses
      fs.unlink(req.file.path, () => {});

      res.json({
        status: 'success',
        msg: deletedCount > 0
          ? `Data periode ${bulan}/${tahunAnggaran} diperbarui: ${deletedCount} baris lama diganti dengan ${records.length} baris baru`
          : `Berhasil mengimpor ${records.length} baris data`,
        data: {
          total_baris: records.length,
          baris_dilewati: skipped,
          baris_lama_dihapus: deletedCount,
          bulan,
          tahun_anggaran: tahunAnggaran
        }
      });
    } catch (err) {
      console.error('SPM upload error:', err);
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Lihat seluruh data yang sudah diupload (paginated + filter opsional)
  async index(req, res) {
    try {
      const page = parseInt(req.query.page, 10) || 1;
      const pageSize = parseInt(req.query.pageSize, 10) || 50;
      const where = {};

      const scope = this._satkerScope(req);
      if (scope) {
        // non-admin: paksa ke satker sendiri, abaikan percobaan lihat satker lain
        where.kode_satker = scope;
      } else if (req.query.kode_satker) {
        where.kode_satker = req.query.kode_satker;
      }
      if (req.query.bulan) where.bulan = req.query.bulan;
      if (req.query.tahun_anggaran) where.tahun_anggaran = req.query.tahun_anggaran;

      const { count, rows } = await SpmUpload.findAndCountAll({
        where,
        order: [['id', 'ASC']],
        limit: pageSize,
        offset: (page - 1) * pageSize,
        raw: true
      });

      res.json({
        status: 'success',
        data: rows,
        pagination: {
          page,
          pageSize,
          total: count,
          totalPages: Math.ceil(count / pageSize)
        }
      });
    } catch (err) {
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Rekap realisasi per satker. sort_by=pagu|realisasi (default pagu), limit opsional (utk top-N)
  // Default-nya SELALU satu periode saja (sama seperti dashboard), tidak pernah
  // menjumlahkan semua periode yang pernah diupload:
  // - bulan dikirim eksplisit -> pakai apa adanya
  // - cuma tahun_anggaran -> resolve ke bulan terakhir di tahun itu
  // - tidak ada keduanya -> resolve ke periode (bulan+tahun) terbaru yang ada datanya
  async perSatker(req, res) {
    try {
      const where = {};
      let periode = null;

      const scope = this._satkerScope(req);
      if (scope) where.kode_satker = scope; // non-admin: dibatasi ke satker sendiri

      if (req.query.bulan) {
        where.bulan = req.query.bulan;
        periode = { bulan: req.query.bulan, tahun_anggaran: req.query.tahun_anggaran || null };
        if (req.query.tahun_anggaran) where.tahun_anggaran = req.query.tahun_anggaran;
      } else {
        const resolved = await this._resolvePeriode(req.query.tahun_anggaran);
        if (!resolved.bulan) {
          return res.json({ status: 'success', data: [], periode: resolved });
        }
        where.bulan = resolved.bulan;
        where.tahun_anggaran = resolved.tahun_anggaran;
        periode = { bulan: resolved.bulan, tahun_anggaran: resolved.tahun_anggaran };
      }

      const sortField = req.query.sort_by === 'realisasi' ? 'realisasi' : 'pagu';
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : undefined;

      const rows = await SpmUpload.findAll({
        attributes: [
          'kode_satker',
          'deskripsi_satker',
          [fn('SUM', col('pagu')), 'total_pagu'],
          [fn('SUM', col('realisasi')), 'total_realisasi'],
          [fn('SUM', col('sisa_pagu')), 'total_sisa'],
          [fn('COUNT', col('id')), 'jumlah_baris']
        ],
        where,
        group: ['kode_satker', 'deskripsi_satker'],
        order: [[fn('SUM', col(sortField)), 'DESC']],
        limit,
        raw: true
      });

      const data = rows.map(r => {
        const totalPagu = Number(r.total_pagu) || 0;
        const totalRealisasi = Number(r.total_realisasi) || 0;
        return {
          kode_satker: r.kode_satker,
          deskripsi_satker: r.deskripsi_satker,
          total_pagu: totalPagu,
          total_realisasi: totalRealisasi,
          total_sisa: Number(r.total_sisa) || 0,
          persen_realisasi: totalPagu > 0
            ? Math.round((totalRealisasi / totalPagu) * 100 * 100) / 100
            : 0,
          jumlah_baris: Number(r.jumlah_baris) || 0
        };
      });

      res.json({ status: 'success', data, periode });
    } catch (err) {
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Rincian anggaran satu satker: Program > Kegiatan > KRO > RO > Komponen,
  // di-decode dari kode_coa dan diberi nama (dari tb_program/tb_giat/tb_kro/tb_ro/tb_komponen).
  // Kalau nama tidak ketemu di tabel referensi (kode baru yang belum ada namanya),
  // kodenya tetap ditampilkan apa adanya, tidak dikarang.
  async rincianSatker(req, res) {
    try {
      let { kode_satker } = req.query;
      if (!kode_satker) {
        return res.status(400).json({ status: 'error', msg: 'Parameter kode_satker wajib diisi' });
      }

      const scope = this._satkerScope(req);
      if (scope) {
        // non-admin: paksa ke satker sendiri, abaikan kalau mereka coba kirim kode_satker lain
        if (kode_satker !== scope) {
          return res.status(403).json({ status: 'error', msg: 'Tidak punya akses ke satker ini' });
        }
        kode_satker = scope;
      }

      const where = { kode_satker };
      if (req.query.bulan) where.bulan = req.query.bulan;
      if (req.query.tahun_anggaran) where.tahun_anggaran = req.query.tahun_anggaran;

      const rows = await SpmUpload.findAll({
        attributes: ['kode_coa', 'pagu', 'realisasi', 'sisa_pagu'],
        where,
        raw: true
      });

      const { programMap, giatMap, kroMap, roMap, komponenMap } = await loadReferenceMaps();

      // tree: program -> kegiatan -> kro -> ro -> komponen
      const tree = new Map();
      let skipped = 0;

      const getNode = (map, key, factory) => {
        if (!map.has(key)) map.set(key, factory());
        return map.get(key);
      };
      const addAmounts = (node, pagu, realisasi, sisa) => {
        node.pagu += pagu;
        node.realisasi += realisasi;
        node.sisa_pagu += sisa;
      };

      for (const row of rows) {
        const d = decodeKodeCoa(row.kode_coa);
        if (!d) { skipped++; continue; }

        const pagu = Number(row.pagu) || 0;
        const realisasi = Number(row.realisasi) || 0;
        const sisa = Number(row.sisa_pagu) || 0;

        const progNode = getNode(tree, d.kdprogram, () => ({
          kode: d.kdprogram,
          nama: programMap.get(d.kdprogram) || `Program ${d.kdprogram}`,
          pagu: 0, realisasi: 0, sisa_pagu: 0,
          children: new Map()
        }));
        addAmounts(progNode, pagu, realisasi, sisa);

        const giatNode = getNode(progNode.children, d.kdgiat, () => ({
          kode: d.kdgiat,
          nama: giatMap.get(d.kdgiat) || `Kegiatan ${d.kdgiat}`,
          pagu: 0, realisasi: 0, sisa_pagu: 0,
          children: new Map()
        }));
        addAmounts(giatNode, pagu, realisasi, sisa);

        const kroNode = getNode(giatNode.children, d.kdkro, () => ({
          kode: d.kdkro,
          nama: kroMap.get(d.kdkro) || `KRO ${d.kdkro}`,
          pagu: 0, realisasi: 0, sisa_pagu: 0,
          children: new Map()
        }));
        addAmounts(kroNode, pagu, realisasi, sisa);

        const roKey = `${d.kdgiat}.${d.kdkro}.${d.kdro}`;
        const roNode = getNode(kroNode.children, d.kdro, () => ({
          kode: d.kdro,
          nama: roMap.get(roKey) || `RO ${d.kdro}`,
          pagu: 0, realisasi: 0, sisa_pagu: 0,
          children: new Map()
        }));
        addAmounts(roNode, pagu, realisasi, sisa);

        const kmpKey = `${d.kdgiat}.${d.kdkro}.${d.kdro}.${d.kdkmpnen}`;
        const kmpNode = getNode(roNode.children, d.kdkmpnen, () => ({
          kode: d.kdkmpnen,
          nama: komponenMap.get(kmpKey) || `Komponen ${d.kdkmpnen}`,
          pagu: 0, realisasi: 0, sisa_pagu: 0
        }));
        addAmounts(kmpNode, pagu, realisasi, sisa);
      }

      // ubah Map jadi array + hitung persen realisasi, rekursif
      const withPersen = (node) => ({
        ...node,
        persen_realisasi: node.pagu > 0
          ? Math.round((node.realisasi / node.pagu) * 100 * 100) / 100
          : 0
      });
      // program -> kegiatan -> kro -> ro -> komponen (4 level anak, level terakhir tanpa children)
      const result = Array.from(tree.values()).map(prog => ({
        ...withPersen(prog),
        children: Array.from(prog.children.values()).map(giat => ({
          ...withPersen(giat),
          children: Array.from(giat.children.values()).map(kro => ({
            ...withPersen(kro),
            children: Array.from(kro.children.values()).map(ro => ({
              ...withPersen(ro),
              children: Array.from(ro.children.values())
                .map(withPersen)
                .sort((a, b) => b.pagu - a.pagu)
            })).sort((a, b) => b.pagu - a.pagu)
          })).sort((a, b) => b.pagu - a.pagu)
        })).sort((a, b) => b.pagu - a.pagu)
      })).sort((a, b) => b.pagu - a.pagu);

      res.json({
        status: 'success',
        data: result,
        meta: { baris_diproses: rows.length, baris_dilewati: skipped }
      });
    } catch (err) {
      console.error('Rincian satker error:', err);
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Semua periode (bulan+tahun_anggaran) yang datanya ada di tb_spm_upload,
  // untuk mengisi pilihan filter di dashboard. Diurutkan terbaru dulu.
  async _getAvailablePeriods() {
    const rows = await SpmUpload.findAll({
      attributes: ['bulan', 'tahun_anggaran'],
      group: ['bulan', 'tahun_anggaran'],
      raw: true
    });
    return rows
      .filter(r => r.bulan && r.tahun_anggaran)
      .sort((a, b) =>
        Number(b.tahun_anggaran) - Number(a.tahun_anggaran) ||
        Number(b.bulan) - Number(a.bulan)
      );
  }

  // Data realisasi bersifat kumulatif (s.d. bulan berjalan), jadi untuk laporan
  // per tahun anggaran yang relevan cuma bulan TERAKHIR yang ada datanya di
  // tahun itu (sudah mencakup akumulasi dari awal tahun). Method ini mencari
  // bulan terakhir tsb untuk satu tahun_anggaran tertentu (atau tahun terbaru
  // kalau tahun_anggaran tidak diberikan).
  async _resolvePeriode(tahunAnggaran) {
    const periods = await this._getAvailablePeriods(); // sudah terurut terbaru dulu
    if (periods.length === 0) return { bulan: null, tahun_anggaran: null, periods };

    if (tahunAnggaran) {
      const match = periods.find(p => p.tahun_anggaran === String(tahunAnggaran));
      if (match) return { bulan: match.bulan, tahun_anggaran: match.tahun_anggaran, periods };
      // tahun diminta tapi tidak ada datanya sama sekali
      return { bulan: null, tahun_anggaran: String(tahunAnggaran), periods };
    }

    return { bulan: periods[0].bulan, tahun_anggaran: periods[0].tahun_anggaran, periods };
  }

  async periods(req, res) {
    try {
      const periods = await this._getAvailablePeriods();
      const tahunTersedia = [...new Set(periods.map(p => p.tahun_anggaran))]
        .sort((a, b) => Number(b) - Number(a));
      res.json({ status: 'success', data: periods, tahun_tersedia: tahunTersedia });
    } catch (err) {
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Ringkasan KPI dashboard (Pagu, Realisasi, Sisa, % Realisasi, jumlah satker)
  // untuk satu tahun anggaran. Filter yang dipakai: tahun_anggaran saja (data
  // realisasi kumulatif per tahun, bukan per bulan) - bulan diresolve otomatis
  // ke bulan terakhir yang ada datanya di tahun tsb.
  async dashboardSummary(req, res) {
    try {
      const { bulan, tahun_anggaran } = await this._resolvePeriode(req.query.tahun_anggaran);

      if (!bulan) {
        const tahunTersedia = [...new Set((await this._getAvailablePeriods()).map(p => p.tahun_anggaran))]
          .sort((a, b) => Number(b) - Number(a));
        return res.json({
          status: 'success',
          data: {
            total_pagu: 0, total_realisasi: 0, total_sisa: 0,
            persen_realisasi: 0, jumlah_satker: 0, bulan: null, tahun_anggaran
          },
          tahun_tersedia: tahunTersedia
        });
      }

      const scope = this._satkerScope(req);
      const where = { bulan, tahun_anggaran };
      if (scope) where.kode_satker = scope; // non-admin: dibatasi ke satker sendiri

      const agg = await SpmUpload.findOne({
        attributes: [
          [fn('SUM', col('pagu')), 'total_pagu'],
          [fn('SUM', col('realisasi')), 'total_realisasi'],
          [fn('SUM', col('sisa_pagu')), 'total_sisa'],
          [fn('COUNT', fn('DISTINCT', col('kode_satker'))), 'jumlah_satker']
        ],
        where,
        raw: true
      });

      const totalPagu = Number(agg?.total_pagu) || 0;
      const totalRealisasi = Number(agg?.total_realisasi) || 0;
      const tahunTersedia = [...new Set((await this._getAvailablePeriods()).map(p => p.tahun_anggaran))]
        .sort((a, b) => Number(b) - Number(a));

      res.json({
        status: 'success',
        data: {
          total_pagu: totalPagu,
          total_realisasi: totalRealisasi,
          total_sisa: Number(agg?.total_sisa) || 0,
          persen_realisasi: totalPagu > 0
            ? Math.round((totalRealisasi / totalPagu) * 100 * 100) / 100
            : 0,
          jumlah_satker: Number(agg?.jumlah_satker) || 0,
          bulan, // bulan yang dipakai di balik layar (bulan terakhir di tahun ini)
          tahun_anggaran
        },
        tahun_tersedia: tahunTersedia
      });
    } catch (err) {
      console.error('Dashboard summary error:', err);
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Tren pagu/realisasi per bulan dalam satu tahun anggaran.
  async dashboardTrend(req, res) {
    try {
      let { tahun_anggaran } = req.query;
      if (!tahun_anggaran) {
        const periods = await this._getAvailablePeriods();
        tahun_anggaran = periods[0]?.tahun_anggaran || String(new Date().getFullYear());
      }

      const scope = this._satkerScope(req);
      const where = { tahun_anggaran };
      if (scope) where.kode_satker = scope; // non-admin: dibatasi ke satker sendiri

      const rows = await SpmUpload.findAll({
        attributes: [
          'bulan',
          [fn('SUM', col('pagu')), 'total_pagu'],
          [fn('SUM', col('realisasi')), 'total_realisasi'],
          [fn('SUM', col('sisa_pagu')), 'total_sisa']
        ],
        where,
        group: ['bulan'],
        raw: true
      });

      const data = rows
        .map(r => {
          const totalPagu = Number(r.total_pagu) || 0;
          const totalRealisasi = Number(r.total_realisasi) || 0;
          return {
            bulan: r.bulan,
            total_pagu: totalPagu,
            total_realisasi: totalRealisasi,
            total_sisa: Number(r.total_sisa) || 0,
            persen_realisasi: totalPagu > 0
              ? Math.round((totalRealisasi / totalPagu) * 100 * 100) / 100
              : 0
          };
        })
        .sort((a, b) => Number(a.bulan) - Number(b.bulan));

      res.json({ status: 'success', data, tahun_anggaran });
    } catch (err) {
      console.error('Dashboard trend error:', err);
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }

  // Breakdown "jenis kegiatan anggaran" = per Program (level tertinggi hierarki
  // anggaran: Program Dukungan Manajemen, Program Pengelolaan Perikanan dan
  // Kelautan, dst), di-decode dari kode_coa.
  async dashboardJenisKegiatan(req, res) {
    try {
      const { bulan, tahun_anggaran } = await this._resolvePeriode(req.query.tahun_anggaran);

      if (!bulan) {
        return res.json({ status: 'success', data: [] });
      }

      const where = { bulan, tahun_anggaran };
      const scope = this._satkerScope(req);
      if (scope) where.kode_satker = scope; // non-admin: dibatasi ke satker sendiri

      const rows = await SpmUpload.findAll({
        attributes: ['kode_coa', 'pagu', 'realisasi', 'sisa_pagu'],
        where,
        raw: true
      });

      const { programMap } = await loadReferenceMaps();
      const byProgram = new Map();

      for (const row of rows) {
        const d = decodeKodeCoa(row.kode_coa);
        if (!d) continue;

        if (!byProgram.has(d.kdprogram)) {
          byProgram.set(d.kdprogram, {
            kode: d.kdprogram,
            nama: programMap.get(d.kdprogram) || `Program ${d.kdprogram}`,
            pagu: 0, realisasi: 0, sisa_pagu: 0
          });
        }
        const node = byProgram.get(d.kdprogram);
        node.pagu += Number(row.pagu) || 0;
        node.realisasi += Number(row.realisasi) || 0;
        node.sisa_pagu += Number(row.sisa_pagu) || 0;
      }

      const data = Array.from(byProgram.values())
        .map(n => ({
          ...n,
          persen_realisasi: n.pagu > 0
            ? Math.round((n.realisasi / n.pagu) * 100 * 100) / 100
            : 0
        }))
        .sort((a, b) => b.pagu - a.pagu);

      res.json({ status: 'success', data });
    } catch (err) {
      console.error('Dashboard jenis kegiatan error:', err);
      res.status(500).json({ status: 'error', msg: err.message });
    }
  }
}

module.exports = new SpmUploadController();