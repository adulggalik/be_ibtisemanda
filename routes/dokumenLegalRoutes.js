const router = require("express").Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const auth = require("../middleware/auth");
const c = require("../controllers/dokumenLegalController");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = "uploads/legal";
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); // ← ini yang fix
    cb(null, dir);
  },
  filename: (req, file, cb) =>
    cb(null, Date.now() + "-" + file.originalname),
});

const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });
router.post("/", auth, c.create);
router.put("/:id_dokumen/info", auth, c.updateInfo);
router.get("/:id_unit", auth, c.getByUnit);
router.put("/:id_dokumen/upload", auth, upload.single("file"), c.uploadFile);

module.exports = router;