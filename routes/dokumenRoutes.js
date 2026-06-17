const router = require("express").Router();
const multer = require("multer");
const auth = require("../middleware/auth");
const c = require("../controllers/dokumenController");

const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (req, file, cb) =>
    cb(null, Date.now() + "-" + file.originalname),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // max 5MB
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".jpg", ".jpeg", ".png"];
    const ext = require("path").extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error("Format file tidak didukung"));
  },
});

router.post("/", auth, upload.single("file"), c.upload);
router.get("/:id_booking", auth, c.getDokumen);
router.put("/:id_booking/:jenis_dokumen", auth, c.updateVerifikasi);

module.exports = router;