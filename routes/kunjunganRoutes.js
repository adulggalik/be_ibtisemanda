const express = require("express");
const router = express.Router();

const kunjunganController = require("../controllers/kunjunganController");
const auth = require("../middleware/auth");

router.use(auth);

// dropdown untuk form kunjungan
router.get("/options/pelanggan", kunjunganController.getPelangganOptions);
router.get("/options/unit", kunjunganController.getUnitOptions);

// CRUD kunjungan
router.get("/", kunjunganController.getKunjungan);
router.post("/", kunjunganController.createKunjungan);
router.put("/:id", kunjunganController.updateKunjungan);
router.delete("/:id", kunjunganController.deleteKunjungan);

module.exports = router;