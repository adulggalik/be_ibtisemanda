const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const ctrl = require("../controllers/perumahanController");
const auth = require("../middleware/auth");

const uploadDir = path.join(__dirname, "../uploads/denah-perumahan");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `denah-${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${ext}`;

    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.mimetype)) {
    return cb(new Error("File denah harus berupa JPG, PNG, atau WEBP"), false);
  }

  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

router.use(auth);

router.get("/", ctrl.getAllPerumahan);
router.get("/:id", ctrl.getPerumahanById);
router.post("/", upload.single("gambar_denah"), ctrl.createPerumahan);
router.put("/:id", upload.single("gambar_denah"), ctrl.updatePerumahan);
router.delete("/:id", ctrl.deletePerumahan);

module.exports = router;