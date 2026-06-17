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

const getIdPerumahanLogin = (req) => {
  return (
    req.user?.id_perumahan ||
    req.user?.idPerumahan ||
    req.user?.perumahan_id ||
    null
  );
};

const isSuperadmin = (req) => {
  return normalizeRole(req.user?.role) === "superadmin";
};

const isPerumahanStaff = (req) => {
  const role = normalizeRole(req.user?.role);

  return (
    role === "admin" ||
    role === "kepala_marketing" ||
    role === "marketing"
  );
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

// POST - Pelanggan booking unit
exports.create = async (req, res) => {
  try {
    const id_pelanggan = req.user.id;
    const { id_unit } = req.body;

    if (!id_unit) {
      return res.status(400).json({ message: "id_unit wajib diisi" });
    }

    const unit = await query(
      "SELECT status_unit FROM unit_rumah WHERE id_unit = ?",
      [id_unit]
    );

    if (unit.length === 0) {
      return res.status(404).json({ message: "Unit tidak ditemukan" });
    }

    if (unit[0].status_unit !== "tersedia") {
      return res.status(400).json({
        message: "Unit tidak tersedia untuk dibooking",
      });
    }

    const result = await query(
      `
      INSERT INTO booking 
      (id_pelanggan, id_unit, tanggal_booking, status_booking) 
      VALUES (?, ?, NOW(), 'menunggu')
      `,
      [id_pelanggan, id_unit]
    );

    await query(
      "UPDATE unit_rumah SET status_unit = 'dibooking' WHERE id_unit = ?",
      [id_unit]
    );

    res.status(201).json({
      message: "Booking berhasil",
      id_booking: result.insertId,
    });
  } catch (err) {
    console.error("Error create booking:", err);
    res.status(500).json({
      message: "Gagal membuat booking",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET - Semua booking sesuai scope role
exports.getAll = async (req, res) => {
  try {
    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    let sql = `
      SELECT 
        b.id_booking,
        b.id_pelanggan,
        b.id_unit,
        b.tanggal_booking,
        b.status_booking,

        p.nama_pelanggan,
        p.nik,
        p.no_hp,
        p.email,
        p.alamat,
        p.pekerjaan,

        u.kode_unit,
        u.tipe_rumah,
        u.harga,
        u.status_unit,
        u.id_perumahan,

        pr.nama_perumahan,
        pr.slug,
        pr.lokasi,
        pr.id_perusahaan
      FROM booking b
      JOIN pelanggan p ON b.id_pelanggan = p.id_pelanggan
      JOIN unit_rumah u ON b.id_unit = u.id_unit
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
    `;

    const params = [];

    // Superadmin lihat semua
    if (!isSuperadmin(req)) {
      sql += `
        WHERE pr.id_perusahaan = ?
      `;
      params.push(id_perusahaan);

      // Admin dan Kepala Marketing hanya lihat 1 perumahan
      if (isPerumahanStaff(req)) {
        const id_perumahan = getIdPerumahanLogin(req);

        if (!id_perumahan) {
          return res.status(403).json({
            message: "ID perumahan tidak ditemukan. Silakan login ulang.",
          });
        }

        sql += `
          AND pr.id_perumahan = ?
        `;
        params.push(id_perumahan);
      }
    }

    sql += `
      ORDER BY b.tanggal_booking DESC
    `;

    const result = await query(sql, params);

    res.json(result);
  } catch (err) {
    console.error("Error get booking:", err);
    res.status(500).json({
      message: "Gagal mengambil data booking",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET - Booking milik pelanggan yang login
exports.getMyBooking = async (req, res) => {
  try {
    const id_pelanggan = req.user.id;

    const sql = `
      SELECT 
        b.id_booking,
        b.id_unit,
        b.tanggal_booking,
        b.status_booking,

        u.kode_unit,
        u.tipe_rumah,
        u.harga,
        u.status_unit,
        u.id_perumahan,

        pr.nama_perumahan,
        pr.slug,
        pr.lokasi,
        pr.id_perusahaan
      FROM booking b
      JOIN unit_rumah u ON b.id_unit = u.id_unit
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
      WHERE b.id_pelanggan = ?
      ORDER BY b.tanggal_booking DESC
    `;

    const result = await query(sql, [id_pelanggan]);

    res.json(result);
  } catch (err) {
    console.error("Error get my booking:", err);
    res.status(500).json({
      message: "Gagal mengambil booking pelanggan",
      error: err.sqlMessage || err.message,
    });
  }
};

// PUT - Update status booking sesuai scope role
exports.updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status_booking } = req.body;

    const validStatus = ["menunggu", "diproses", "diterima", "ditolak"];

    if (!validStatus.includes(status_booking)) {
      return res.status(400).json({
        message: "Status tidak valid",
      });
    }

    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    let cekSql = `
      SELECT 
        b.id_booking,
        b.id_unit,
        pr.id_perusahaan,
        pr.id_perumahan
      FROM booking b
      JOIN unit_rumah u ON b.id_unit = u.id_unit
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
      WHERE b.id_booking = ?
    `;

    const cekParams = [id];

    // Superadmin boleh semua
    if (!isSuperadmin(req)) {
      cekSql += `
        AND pr.id_perusahaan = ?
      `;
      cekParams.push(id_perusahaan);

      // Admin dan Kepala Marketing cuma boleh update booking perumahan miliknya
      if (isPerumahanStaff(req)) {
        const id_perumahan = getIdPerumahanLogin(req);

        if (!id_perumahan) {
          return res.status(403).json({
            message: "ID perumahan tidak ditemukan. Silakan login ulang.",
          });
        }

        cekSql += `
          AND pr.id_perumahan = ?
        `;
        cekParams.push(id_perumahan);
      }
    }

    const cekBooking = await query(cekSql, cekParams);

    if (cekBooking.length === 0) {
      return res.status(403).json({
        message: "Booking ini bukan milik perumahan Anda",
      });
    }

    const id_unit = cekBooking[0].id_unit;

    const updateResult = await query(
      `
      UPDATE booking 
      SET status_booking = ? 
      WHERE id_booking = ?
      `,
      [status_booking, id]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).json({
        message: "Booking tidak ditemukan",
      });
    }

    // Kalau ditolak, unit balik tersedia
    if (status_booking === "ditolak") {
      await query(
        `
        UPDATE unit_rumah 
        SET status_unit = 'tersedia'
        WHERE id_unit = ?
        `,
        [id_unit]
      );
    }

    // Kalau diterima, buat row dokumen legal
    if (status_booking === "diterima") {
      const legalDocs = ["SHM", "IMB", "Pajak"];

      for (const jenis of legalDocs) {
        await query(
          `
          INSERT IGNORE INTO dokumen_legal 
          (id_unit, jenis_dokumen, status_dokumen, tanggal_update)
          VALUES (?, ?, 'proses', CURDATE())
          `,
          [id_unit, jenis]
        );
      }
    }

    res.json({
      message: "Status booking diupdate",
    });
  } catch (err) {
    console.error("Error update status booking:", err);
    res.status(500).json({
      message: "Gagal update status booking",
      error: err.sqlMessage || err.message,
    });
  }
};