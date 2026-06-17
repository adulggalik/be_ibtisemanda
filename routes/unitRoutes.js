const express = require("express");
const router = express.Router();

const unitController = require("../controllers/unitController");
const upload = require("../middleware/upload");
const auth = require("../middleware/auth");

// ===============================
// PUBLIC ROUTE
// Bisa diakses tanpa login
// ===============================

// Data unit untuk halaman lokasi / map public
router.get("/public", unitController.getPublicUnits);

// Detail unit public
router.get("/public/:id", unitController.getPublicUnitById);

// Foto unit public
router.get("/:id_unit/foto", unitController.getFotoByUnit);

// ===============================
// ROUTE DI BAWAH INI WAJIB LOGIN
// ===============================
router.use(auth);

// Upload foto unit tetap wajib login
router.post(
  "/:id_unit/foto",
  upload.array("foto", 10),
  unitController.uploadFotoUnit
);

// CRUD unit
router.get("/", unitController.getAllUnit);
router.get("/:id", unitController.getUnitById);
router.post("/", unitController.createUnit);
router.put("/:id", unitController.updateUnit);
router.put("/:id/status", unitController.updateStatusUnit);
router.delete("/:id", unitController.deleteUnit);

module.exports = router;