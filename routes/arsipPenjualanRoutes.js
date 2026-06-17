const express = require("express");
const router = express.Router();

const arsipPenjualanController = require("../controllers/arsipPenjualanController");
const auth = require("../middleware/auth");

// Semua route arsip wajib login
router.use(auth);

// Selesaikan booking + masuk arsip
router.post(
  "/selesai/:id_booking",
  arsipPenjualanController.selesaikanBooking
);

// Ambil semua arsip penjualan
router.get("/", arsipPenjualanController.getArsipPenjualan);

// Ambil detail arsip penjualan
router.get("/:id", arsipPenjualanController.getDetailArsipPenjualan);

module.exports = router;