const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const SpmUploadController = require('../controllers/SpmUploadController');
const authMiddleware = require('../middleware/auth');
const requireLevel1 = require('../middleware/Level1');

const router = express.Router();

// Folder uploads/ dihitung relatif ke root project (server/../uploads),
// dibuat otomatis kalau belum ada supaya multer tidak ENOENT.
const uploadDir = path.join(__dirname, '../../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// Upload cuma boleh level 1 (admin/pusat)
router.post(
  '/spm-upload/upload',
  authMiddleware,
  requireLevel1,
  upload.single('file'),
  (req, res) => SpmUploadController.upload(req, res)
);

router.get('/spm-upload', authMiddleware, (req, res) => SpmUploadController.index(req, res));
router.get('/spm-upload/per-satker', authMiddleware, (req, res) => SpmUploadController.perSatker(req, res));
router.get('/spm-upload/rincian-satker', authMiddleware, (req, res) => SpmUploadController.rincianSatker(req, res));
router.get('/spm-upload/periods', authMiddleware, (req, res) => SpmUploadController.periods(req, res));
router.get('/spm-upload/dashboard-summary', authMiddleware, (req, res) => SpmUploadController.dashboardSummary(req, res));
router.get('/spm-upload/dashboard-trend', authMiddleware, (req, res) => SpmUploadController.dashboardTrend(req, res));
router.get('/spm-upload/dashboard-jenis-kegiatan', authMiddleware, (req, res) => SpmUploadController.dashboardJenisKegiatan(req, res));

module.exports = router;