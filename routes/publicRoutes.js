const express = require("express");
const router = express.Router();

const publicController = require("../controllers/publicController");

// daftar semua perumahan untuk halaman utama
router.get("/perumahan", publicController.getAllPerumahanPublic);

// detail perumahan berdasarkan slug
router.get("/perumahan/:slug", publicController.getPerumahanBySlug);

// unit milik perumahan berdasarkan slug
router.get("/perumahan/:slug/unit", publicController.getUnitByPerumahanSlug);

module.exports = router;