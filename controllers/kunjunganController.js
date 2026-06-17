const db = require("../config/db");

const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });
};

const normalizeRole = (role) => {
  return String(role || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_");
};

const getIdPerusahaanLogin = (req) => {
  return (
    req.user?.id_perusahaan ||
    req.user?.idPerusahaan ||
    req.user?.perusahaan_id ||
    null
  );
};

const isSuperadmin = (req) => {
  return normalizeRole(req.user?.role) === "superadmin";
};

const checkScopePerusahaan = (req, res) => {
  const id_perusahaan = getIdPerusahaanLogin(req);

  if (!isSuperadmin(req) && !id_perusahaan) {
    res.status(403).json({
      message: "ID perusahaan tidak ditemukan. Silakan login ulang.",
    });
    return null;
  }

  return id_perusahaan;
};

// GET data pelanggan untuk dropdown kunjungan
// Catatan: sekarang kunjungan tidak wajib pilih pelanggan,
// jadi endpoint ini dibuat kosong supaya tidak bocor data pelanggan perusahaan lain.
exports.getPelangganOptions = async (req, res) => {
  try {
    res.json([]);
  } catch (error) {
    console.error("Error get pelanggan options:", error);
    res.status(500).json({
      message: "Gagal mengambil data pelanggan",
      error: error.sqlMessage || error.message,
    });
  }
};

// GET data unit rumah untuk dropdown kunjungan
exports.getUnitOptions = async (req, res) => {
  try {
    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    let sql = `
      SELECT 
        u.id_unit,
        u.kode_unit,
        u.tipe_rumah,
        u.luas_tanah,
        u.luas_bangunan,
        u.harga,
        u.status_unit,
        u.id_perumahan,
        pr.nama_perumahan,
        pr.id_perusahaan
      FROM unit_rumah u
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
    `;

    const params = [];

    if (!isSuperadmin(req)) {
      sql += `
        WHERE pr.id_perusahaan = ?
      `;
      params.push(id_perusahaan);
    }

    sql += `
      ORDER BY u.kode_unit ASC
    `;

    const data = await query(sql, params);

    res.json(data);
  } catch (error) {
    console.error("Error get unit options:", error);
    res.status(500).json({
      message: "Gagal mengambil data unit rumah",
      error: error.sqlMessage || error.message,
    });
  }
};

// GET semua kunjungan berdasarkan perusahaan login
exports.getKunjungan = async (req, res) => {
  try {
    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    let sql = `
      SELECT 
        k.id_kunjungan,
        k.id_pelanggan,
        k.nama_pengunjung,
        k.no_hp_pengunjung,
        k.email_pengunjung,
        k.alamat_pengunjung,
        k.id_unit,
        k.tanggal_kunjungan,
        k.hasil_kunjungan,
        k.id_user,

        p.nama_pelanggan,
        p.no_hp AS no_hp_pelanggan,
        p.email AS email_pelanggan,

        u.kode_unit,
        u.tipe_rumah,
        u.harga,
        u.status_unit,
        u.id_perumahan,

        pr.nama_perumahan,
        pr.id_perusahaan

      FROM kunjungan k
      LEFT JOIN pelanggan p ON k.id_pelanggan = p.id_pelanggan
      LEFT JOIN unit_rumah u ON k.id_unit = u.id_unit
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
    `;

    const params = [];

    if (!isSuperadmin(req)) {
      sql += `
        WHERE pr.id_perusahaan = ?
      `;
      params.push(id_perusahaan);
    }

    sql += `
      ORDER BY k.id_kunjungan DESC
    `;

    const data = await query(sql, params);

    res.json(data);
  } catch (error) {
    console.error("Error get kunjungan:", error);
    res.status(500).json({
      message: "Gagal mengambil data kunjungan",
      error: error.sqlMessage || error.message,
    });
  }
};

// POST tambah kunjungan
exports.createKunjungan = async (req, res) => {
  try {
    const {
      id_pelanggan,
      nama_pengunjung,
      no_hp_pengunjung,
      email_pengunjung,
      alamat_pengunjung,
      id_unit,
      tanggal_kunjungan,
      hasil_kunjungan,
    } = req.body;

    if (!nama_pengunjung) {
      return res.status(400).json({ message: "Nama pengunjung wajib diisi" });
    }

    if (!id_unit) {
      return res.status(400).json({ message: "Unit rumah wajib dipilih" });
    }

    if (!tanggal_kunjungan) {
      return res.status(400).json({ message: "Tanggal kunjungan wajib diisi" });
    }

    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    // Cek unit yang dipilih harus milik perusahaan login
    if (!isSuperadmin(req)) {
      const cekUnit = await query(
        `
        SELECT 
          u.id_unit
        FROM unit_rumah u
        LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
        WHERE u.id_unit = ? AND pr.id_perusahaan = ?
        `,
        [id_unit, id_perusahaan]
      );

      if (cekUnit.length === 0) {
        return res.status(403).json({
          message: "Unit ini bukan milik perusahaan Anda",
        });
      }
    }

    const id_user =
      req.user?.id_user ||
      req.user?.id_staff ||
      req.user?.id ||
      req.body.id_user ||
      null;

    await query(
      `
      INSERT INTO kunjungan
      (
        id_pelanggan,
        nama_pengunjung,
        no_hp_pengunjung,
        email_pengunjung,
        alamat_pengunjung,
        id_unit,
        tanggal_kunjungan,
        hasil_kunjungan,
        id_user
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        id_pelanggan || null,
        nama_pengunjung,
        no_hp_pengunjung || null,
        email_pengunjung || null,
        alamat_pengunjung || null,
        id_unit,
        tanggal_kunjungan,
        hasil_kunjungan || null,
        id_user,
      ]
    );

    res.status(201).json({
      message: "Data kunjungan berhasil ditambahkan",
    });
  } catch (error) {
    console.error("Error create kunjungan:", error);
    res.status(500).json({
      message: "Gagal menambahkan kunjungan",
      error: error.sqlMessage || error.message,
    });
  }
};

// PUT edit kunjungan
exports.updateKunjungan = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      id_pelanggan,
      nama_pengunjung,
      no_hp_pengunjung,
      email_pengunjung,
      alamat_pengunjung,
      id_unit,
      tanggal_kunjungan,
      hasil_kunjungan,
    } = req.body;

    if (!nama_pengunjung) {
      return res.status(400).json({ message: "Nama pengunjung wajib diisi" });
    }

    if (!id_unit) {
      return res.status(400).json({ message: "Unit rumah wajib dipilih" });
    }

    if (!tanggal_kunjungan) {
      return res.status(400).json({ message: "Tanggal kunjungan wajib diisi" });
    }

    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    if (!isSuperadmin(req)) {
      // Cek data kunjungan lama harus milik perusahaan login
      const cekKunjungan = await query(
        `
        SELECT 
          k.id_kunjungan
        FROM kunjungan k
        LEFT JOIN unit_rumah u ON k.id_unit = u.id_unit
        LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
        WHERE k.id_kunjungan = ? AND pr.id_perusahaan = ?
        `,
        [id, id_perusahaan]
      );

      if (cekKunjungan.length === 0) {
        return res.status(403).json({
          message: "Kunjungan ini bukan milik perusahaan Anda",
        });
      }

      // Cek unit baru juga harus milik perusahaan login
      const cekUnitBaru = await query(
        `
        SELECT 
          u.id_unit
        FROM unit_rumah u
        LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
        WHERE u.id_unit = ? AND pr.id_perusahaan = ?
        `,
        [id_unit, id_perusahaan]
      );

      if (cekUnitBaru.length === 0) {
        return res.status(403).json({
          message: "Unit ini bukan milik perusahaan Anda",
        });
      }
    }

    await query(
      `
      UPDATE kunjungan
      SET 
        id_pelanggan = ?,
        nama_pengunjung = ?,
        no_hp_pengunjung = ?,
        email_pengunjung = ?,
        alamat_pengunjung = ?,
        id_unit = ?,
        tanggal_kunjungan = ?,
        hasil_kunjungan = ?
      WHERE id_kunjungan = ?
      `,
      [
        id_pelanggan || null,
        nama_pengunjung,
        no_hp_pengunjung || null,
        email_pengunjung || null,
        alamat_pengunjung || null,
        id_unit,
        tanggal_kunjungan,
        hasil_kunjungan || null,
        id,
      ]
    );

    res.json({
      message: "Data kunjungan berhasil diperbarui",
    });
  } catch (error) {
    console.error("Error update kunjungan:", error);
    res.status(500).json({
      message: "Gagal memperbarui kunjungan",
      error: error.sqlMessage || error.message,
    });
  }
};

// DELETE kunjungan
exports.deleteKunjungan = async (req, res) => {
  try {
    const { id } = req.params;

    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    if (!isSuperadmin(req)) {
      const cekKunjungan = await query(
        `
        SELECT 
          k.id_kunjungan
        FROM kunjungan k
        LEFT JOIN unit_rumah u ON k.id_unit = u.id_unit
        LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
        WHERE k.id_kunjungan = ? AND pr.id_perusahaan = ?
        `,
        [id, id_perusahaan]
      );

      if (cekKunjungan.length === 0) {
        return res.status(403).json({
          message: "Kunjungan ini bukan milik perusahaan Anda",
        });
      }
    }

    await query("DELETE FROM kunjungan WHERE id_kunjungan = ?", [id]);

    res.json({
      message: "Data kunjungan berhasil dihapus",
    });
  } catch (error) {
    console.error("Error delete kunjungan:", error);
    res.status(500).json({
      message: "Gagal menghapus kunjungan",
      error: error.sqlMessage || error.message,
    });
  }
};