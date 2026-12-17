/**
 * Parser untuk file "Realisasi FA Berdasarkan SP2D" (export SAKTI).
 * File-nya .xlsx tapi isinya CSV yang ditaruh di satu kolom per baris:
 * NO,KODE BA,KODE UNIT,KODE SATKER,DESKRIPSI SATKER,KODE AKUN,KODE OUTPUT,
 * KODE SUMBER DANA,KODE KEWENANGAN,PROGRAM,KODE COA,PAGU,REALISASI,SISA PAGU
 */

const EXPECTED_COLUMNS = 14;

// Angka format Indonesia pakai titik sebagai pemisah ribuan, mis. "7.200.000" -> 7200000
function parseIndoNumber(str) {
  if (str === undefined || str === null || str === '') return 0;
  const cleaned = String(str).replace(/\./g, '').trim();
  const n = parseInt(cleaned, 10);
  return Number.isNaN(n) ? 0 : n;
}

// Excel nulis kode yang berawalan 0 sebagai formula teks: ="032" -> 032
function stripExcelTextWrapper(val) {
  if (typeof val !== 'string') return val;
  const m = val.match(/^="(.*)"$/);
  return m ? m[1] : val.trim();
}

function parseCsvLine(line) {
  return String(line).split(',');
}

// Parse satu baris data (bukan header) jadi object siap simpan ke tb_spm_upload.
// Return null kalau barisnya tidak sesuai format (misal jumlah kolom tidak 14).
function parseSpmUploadRow(line) {
  if (line === null || line === undefined) return null;
  const fields = parseCsvLine(line);
  if (fields.length !== EXPECTED_COLUMNS) return null;

  return {
    no_urut: parseInt(fields[0], 10) || null,
    kode_ba: stripExcelTextWrapper(fields[1]),
    kode_unit: stripExcelTextWrapper(fields[2]),
    kode_satker: fields[3]?.trim() || null,
    deskripsi_satker: fields[4]?.trim() || null,
    kode_akun: fields[5]?.trim() || null,
    kode_output: fields[6]?.trim() || null,
    kode_sumber_dana: fields[7]?.trim() || null,
    kode_kewenangan: fields[8]?.trim() || null,
    program: fields[9]?.trim() || null,
    kode_coa: fields[10]?.trim() || null,
    pagu: parseIndoNumber(fields[11]),
    realisasi: parseIndoNumber(fields[12]),
    sisa_pagu: parseIndoNumber(fields[13])
  };
}

// Deteksi baris header ("NO,KODE BA,...") supaya bisa di-skip.
function isHeaderRow(line) {
  if (typeof line !== 'string') return false;
  return line.trim().toUpperCase().startsWith('NO,KODE BA');
}

module.exports = {
  parseIndoNumber,
  stripExcelTextWrapper,
  parseCsvLine,
  parseSpmUploadRow,
  isHeaderRow,
  EXPECTED_COLUMNS
};
