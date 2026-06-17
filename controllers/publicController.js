const db = require("../config/db");

const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });
};

// GET semua perumahan untuk publik
exports.getAllPerumahanPublic = async (req, res) => {
  try {
    const sql = `
      SELECT 
        p.id_perumahan,
        p.id_perusahaan,
        p.nama_perumahan,
        p.slug,
        p.lokasi,
        p.latitude,
        p.longitude,
        p.denah,
        p.gambar_denah,
        p.jumlah_kavling,
        pr.nama_perusahaan,

        (
          SELECT COUNT(*) 
          FROM unit_rumah u 
          WHERE u.id_perumahan = p.id_perumahan
        ) AS total_unit,

        (
          SELECT COUNT(*) 
          FROM unit_rumah u 
          WHERE u.id_perumahan = p.id_perumahan
          AND u.status_unit = 'tersedia'
        ) AS unit_tersedia,

        GREATEST(
          COALESCE(p.jumlah_kavling, 0) -
          (
            SELECT COUNT(*) 
            FROM unit_rumah u 
            WHERE u.id_perumahan = p.id_perumahan
          ),
          0
        ) AS sisa_kavling

      FROM perumahan p
      LEFT JOIN perusahaan pr ON p.id_perusahaan = pr.id_perusahaan
      ORDER BY p.id_perumahan DESC
    `;

    const results = await query(sql);

    res.json(results);
  } catch (err) {
    console.error("Error get public perumahan:", err);
    res.status(500).json({
      message: "Gagal mengambil data perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET detail perumahan berdasarkan slug
exports.getPerumahanBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const sql = `
      SELECT 
        p.id_perumahan,
        p.id_perusahaan,
        p.nama_perumahan,
        p.slug,
        p.lokasi,
        p.latitude,
        p.longitude,
        p.denah,
        p.gambar_denah,
        p.jumlah_kavling,
        pr.nama_perusahaan,
        pr.alamat AS alamat_perusahaan,
        pr.no_hp AS no_hp_perusahaan,

        (
          SELECT COUNT(*) 
          FROM unit_rumah u 
          WHERE u.id_perumahan = p.id_perumahan
        ) AS total_unit,

        (
          SELECT COUNT(*) 
          FROM unit_rumah u 
          WHERE u.id_perumahan = p.id_perumahan
          AND u.status_unit = 'tersedia'
        ) AS unit_tersedia,

        GREATEST(
          COALESCE(p.jumlah_kavling, 0) -
          (
            SELECT COUNT(*) 
            FROM unit_rumah u 
            WHERE u.id_perumahan = p.id_perumahan
          ),
          0
        ) AS sisa_kavling

      FROM perumahan p
      LEFT JOIN perusahaan pr ON p.id_perusahaan = pr.id_perusahaan
      WHERE p.slug = ?
      LIMIT 1
    `;

    const results = await query(sql, [slug]);

    if (results.length === 0) {
      return res.status(404).json({
        message: "Perumahan tidak ditemukan",
      });
    }

    res.json(results[0]);
  } catch (err) {
    console.error("Error get detail public perumahan:", err);
    res.status(500).json({
      message: "Gagal mengambil detail perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET unit berdasarkan slug perumahan
exports.getUnitByPerumahanSlug = (req, res) => {
  const { slug } = req.params;

  const sql = `
    SELECT
      u.id_unit,
      u.id_perumahan,
      u.kode_unit,
      u.nomor_kavling,
      u.tipe_rumah,
      u.harga,
      u.luas_tanah,
      u.luas_bangunan,
      u.latitude,
      u.longitude,
      u.status_unit,

      p.nama_perumahan,
      p.slug,

      pr.nama_perusahaan

    FROM unit_rumah u
    JOIN perumahan p ON u.id_perumahan = p.id_perumahan
    LEFT JOIN perusahaan pr ON p.id_perusahaan = pr.id_perusahaan
    WHERE p.slug = ?
    ORDER BY
      CASE
        WHEN u.nomor_kavling IS NULL THEN 999999
        ELSE u.nomor_kavling
      END ASC,
      u.id_unit ASC
  `;

  db.query(sql, [slug], (err, results) => {
    if (err) {
      console.error("Error get unit public:", err);
      return res.status(500).json({
        message: "Gagal mengambil unit perumahan",
        error: err.sqlMessage || err.message,
      });
    }

    res.json(results);
  });
};