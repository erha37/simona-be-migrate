// Middleware: hanya izinkan user dengan level '1' (admin/pusat) lewat.
// Dipakai khusus untuk aksi yang cuma boleh dilakukan admin, misal upload data.
module.exports = function requireLevel1(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ status: 'error', msg: 'Belum login' });
  }
  if (String(req.user.level) !== '1') {
    return res.status(403).json({
      status: 'error',
      msg: 'Hanya admin (level 1) yang bisa melakukan aksi ini'
    });
  }
  next();
};