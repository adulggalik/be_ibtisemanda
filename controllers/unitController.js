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

const isSuperadmin = (req) => {
  return normalizeRole(req.user?.role) === "superadmin";
};

const isOwner = (req) => {
  return normalizeRole(req.user?.role) === "owner";
};

const isAdmin = (req) => {
  return normalizeRole(req.user?.role) === "admin";
};

const isPerumahanStaff = (req) => {
  const role = normalizeRole(req.user?.role);

  return (
    role === "admin" ||
    role === "kepala_marketing" ||
    role === "marketing"
  );
};

const canManageUnit = (req) => {
  return isSuperadmin(req) || isAdmin(req);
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

const checkScopeLogin = (req, res) => {
  const id_perusahaan = getIdPerusahaanLogin(req);
  const id_perumahan = getIdPerumahanLogin(req);

  if (isSuperadmin(req)) {
    return {
      id_perusahaan: null,
      id_perumahan: null,
    };
  }

  if (!id_perusahaan) {
    res.status(403).json({
      message: "ID perusahaan tidak ditemukan. Silakan login ulang.",
    });
    return null;
  }

  if (isPerumahanStaff(req) && !id_perumahan) {
    res.status(403).json({
      message: "ID perumahan tidak ditemukan. Silakan login ulang.",
    });
    return null;
  }

  return {
    id_perusahaan,
    id_perumahan,
  };
};

const checkUnitScope = async (req, id_unit) => {
  if (isSuperadmin(req)) {
    return await query(
      `
      SELECT 
        ur.id_unit,
        ur.id_perumahan,
        p.id_perusahaan
      FROM unit_rumah ur
      LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
      WHERE ur.id_unit = ?
      `,
      [id_unit]
    );
  }

  const id_perusahaan = getIdPerusahaanLogin(req);
  const id_perumahan = getIdPerumahanLogin(req);

  let sql = `
    SELECT 
      ur.id_unit,
      ur.id_perumahan,
      p.id_perusahaan
    FROM unit_rumah ur
    LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
    WHERE ur.id_unit = ?
    AND p.id_perusahaan = ?
  `;

  const params = [id_unit, id_perusahaan];

  if (isPerumahanStaff(req)) {
    sql += `
      AND ur.id_perumahan = ?
    `;
    params.push(id_perumahan);
  }

  return await query(sql, params);
};

const checkPerumahanScope = async (req, id_perumahan) => {
  if (!id_perumahan) return [];

  if (isSuperadmin(req)) {
    return await query(
      `
      SELECT id_perumahan, id_perusahaan
      FROM perumahan
      WHERE id_perumahan = ?
      `,
      [id_perumahan]
    );
  }

  const id_perusahaan = getIdPerusahaanLogin(req);
  const id_perumahan_login = getIdPerumahanLogin(req);

  let sql = `
    SELECT id_perumahan, id_perusahaan
    FROM perumahan
    WHERE id_perumahan = ?
    AND id_perusahaan = ?
  `;

  const params = [id_perumahan, id_perusahaan];

  if (isAdmin(req)) {
    sql += `
      AND id_perumahan = ?
    `;
    params.push(id_perumahan_login);
  }

  return await query(sql, params);
};
// GET semua unit untuk halaman public map / lokasi
// Bisa diakses tanpa login
exports.getPublicUnits = async (req, res) => {
  try {
    const sql = `
      SELECT 
        ur.*,
        p.nama_perumahan,
        p.lokasi,
        p.id_perusahaan,
        pr.nama_perusahaan
      FROM unit_rumah ur
      LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
      LEFT JOIN perusahaan pr ON p.id_perusahaan = pr.id_perusahaan
      WHERE ur.latitude IS NOT NULL
        AND ur.longitude IS NOT NULL
        AND ur.latitude != 0
        AND ur.longitude != 0
      ORDER BY p.nama_perumahan ASC, ur.nomor_kavling ASC, ur.id_unit DESC
    `;

    const results = await query(sql);

    res.json(results);
  } catch (err) {
    console.error("Error get public units:", err);
    res.status(500).json({
      message: "Gagal mengambil data unit public",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET detail unit public by id
// Bisa diakses tanpa login
exports.getPublicUnitById = async (req, res) => {
  try {
    const { id } = req.params;

    const sql = `
      SELECT 
        ur.*,
        p.nama_perumahan,
        p.lokasi,
        p.id_perusahaan,
        pr.nama_perusahaan
      FROM unit_rumah ur
      LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
      LEFT JOIN perusahaan pr ON p.id_perusahaan = pr.id_perusahaan
      WHERE ur.id_unit = ?
      LIMIT 1
    `;

    const results = await query(sql, [id]);

    if (results.length === 0) {
      return res.status(404).json({
        message: "Unit tidak ditemukan",
      });
    }

    res.json(results[0]);
  } catch (err) {
    console.error("Error get public unit detail:", err);
    res.status(500).json({
      message: "Gagal mengambil detail unit public",
      error: err.sqlMessage || err.message,
    });
  }
};
// GET semua unit sesuai scope login
exports.getAllUnit = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    let sql = `
      SELECT 
        ur.*,
        p.nama_perumahan,
        p.id_perusahaan
      FROM unit_rumah ur
      LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
    `;

    const params = [];

    if (!isSuperadmin(req)) {
      sql += `
        WHERE p.id_perusahaan = ?
      `;
      params.push(scope.id_perusahaan);

      if (isPerumahanStaff(req)) {
        sql += `
          AND ur.id_perumahan = ?
        `;
        params.push(scope.id_perumahan);
      }
    }

    sql += `
      ORDER BY ur.id_unit DESC
    `;

    const results = await query(sql, params);

    res.json(results);
  } catch (err) {
    console.error("Error get unit:", err);
    res.status(500).json({
      message: "Gagal mengambil data unit",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET unit by id sesuai scope login
exports.getUnitById = async (req, res) => {
  try {
    const { id } = req.params;

    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    let sql = `
      SELECT 
        ur.*,
        p.nama_perumahan,
        p.id_perusahaan
      FROM unit_rumah ur
      LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
      WHERE ur.id_unit = ?
    `;

    const params = [id];

    if (!isSuperadmin(req)) {
      sql += `
        AND p.id_perusahaan = ?
      `;
      params.push(scope.id_perusahaan);

      if (isPerumahanStaff(req)) {
        sql += `
          AND ur.id_perumahan = ?
        `;
        params.push(scope.id_perumahan);
      }
    }

    const results = await query(sql, params);

    if (results.length === 0) {
      return res.status(404).json({
        message: "Unit tidak ditemukan atau bukan milik akses Anda",
      });
    }

    res.json(results[0]);
  } catch (err) {
    console.error("Error get unit detail:", err);
    res.status(500).json({
      message: "Gagal mengambil detail unit",
      error: err.sqlMessage || err.message,
    });
  }
};

// POST tambah unit
// Hanya superadmin dan admin
exports.createUnit = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    if (!canManageUnit(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses menambah unit rumah",
      });
    }

    const {
      kode_unit,
      nomor_kavling,
      tipe_rumah,
      luas_tanah,
      luas_bangunan,
      harga,
      latitude,
      longitude,
      status,
      id_perumahan,
    } = req.body;

    const finalStatus = status || "tersedia";

    const finalIdPerumahan = isAdmin(req)
      ? scope.id_perumahan
      : id_perumahan;

    if (
      !kode_unit ||
      !tipe_rumah ||
      !harga ||
      latitude === undefined ||
      longitude === undefined
    ) {
      return res.status(400).json({
        message: "Field wajib tidak lengkap",
      });
    }

    if (!finalIdPerumahan) {
      return res.status(400).json({
        message: "Perumahan wajib dipilih",
      });
    }

    const cekPerumahan = await checkPerumahanScope(req, finalIdPerumahan);

    if (cekPerumahan.length === 0) {
      return res.status(403).json({
        message: "Perumahan ini bukan milik akses Anda",
      });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    const price = Number(harga);

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({
        message: "Latitude / Longitude harus angka",
      });
    }

    if (isNaN(price)) {
      return res.status(400).json({
        message: "Harga harus angka",
      });
    }

    const sql = `
      INSERT INTO unit_rumah
      (
        kode_unit,
        nomor_kavling,
        tipe_rumah,
        luas_tanah,
        luas_bangunan,
        harga,
        latitude,
        longitude,
        status_unit,
        id_perumahan
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const result = await query(sql, [
      kode_unit,
      nomor_kavling ? Number(nomor_kavling) : null,
      tipe_rumah,
      luas_tanah || null,
      luas_bangunan || null,
      price,
      lat,
      lng,
      finalStatus,
      Number(finalIdPerumahan),
    ]);

    res.status(201).json({
      message: "Unit berhasil ditambahkan",
      id_unit: result.insertId,
    });
  } catch (err) {
    console.error("Error create unit:", err);
    res.status(500).json({
      message: "Gagal menyimpan unit",
      error: err.sqlMessage || err.message,
    });
  }
};

// PUT update status unit
// Hanya superadmin dan admin
exports.updateStatusUnit = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    if (!canManageUnit(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses mengubah status unit rumah",
      });
    }

    const { id } = req.params;
    const { status_unit } = req.body;

    if (!status_unit) {
      return res.status(400).json({
        message: "Status wajib diisi",
      });
    }

    const validStatus = ["tersedia", "dibooking", "terjual", "maintenance"];

    if (!validStatus.includes(status_unit)) {
      return res.status(400).json({
        message: "Status unit tidak valid",
      });
    }

    const cekUnit = await checkUnitScope(req, id);

    if (cekUnit.length === 0) {
      return res.status(403).json({
        message: "Unit ini bukan milik akses Anda",
      });
    }

    const result = await query(
      `
      UPDATE unit_rumah 
      SET status_unit = ? 
      WHERE id_unit = ?
      `,
      [status_unit, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Unit tidak ditemukan",
      });
    }

    res.json({
      message: "Status unit berhasil diubah",
    });
  } catch (err) {
    console.error("Error update status unit:", err);
    res.status(500).json({
      message: "Gagal update status unit",
      error: err.sqlMessage || err.message,
    });
  }
};

// DELETE unit
// Hanya superadmin dan admin
exports.deleteUnit = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    if (!canManageUnit(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses menghapus unit rumah",
      });
    }

    const { id } = req.params;

    const cekUnit = await checkUnitScope(req, id);

    if (cekUnit.length === 0) {
      return res.status(403).json({
        message: "Unit ini bukan milik akses Anda",
      });
    }

    const result = await query(
      `
      DELETE FROM unit_rumah 
      WHERE id_unit = ?
      `,
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Unit tidak ditemukan",
      });
    }

    res.json({
      message: "Unit berhasil dihapus",
    });
  } catch (err) {
    console.error("Error delete unit:", err);
    res.status(500).json({
      message: "Gagal menghapus unit",
      error: err.sqlMessage || err.message,
    });
  }
};

// POST upload foto unit
// Hanya superadmin dan admin
exports.uploadFotoUnit = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    if (!canManageUnit(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses upload foto unit rumah",
      });
    }

    const { id_unit } = req.params;

    const cekUnit = await checkUnitScope(req, id_unit);

    if (cekUnit.length === 0) {
      return res.status(403).json({
        message: "Unit ini bukan milik akses Anda",
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        message: "Tidak ada foto yang diupload",
      });
    }

    const data = req.files.map((file) => [id_unit, file.filename]);

    await query(
      `
      INSERT INTO unit_foto 
      (id_unit, foto) 
      VALUES ?
      `,
      [data]
    );

    res.json({
      message: "Foto unit berhasil diupload",
      total: req.files.length,
    });
  } catch (err) {
    console.error("Error upload foto unit:", err);
    res.status(500).json({
      message: "Gagal upload foto unit",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET foto by id_unit
exports.getFotoByUnit = (req, res) => {
  const { id_unit } = req.params;

  const sql = `
    SELECT id_foto, foto 
    FROM unit_foto 
    WHERE id_unit = ?
  `;

  db.query(sql, [id_unit], (err, results) => {
    if (err) return res.status(500).json(err);
    res.json(results);
  });
};

// PUT update full unit
// Hanya superadmin dan admin
exports.updateUnit = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    if (!canManageUnit(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses mengupdate unit rumah",
      });
    }

    const { id } = req.params;

    const {
      kode_unit,
      nomor_kavling,
      tipe_rumah,
      luas_tanah,
      luas_bangunan,
      harga,
      latitude,
      longitude,
      status_unit,
      id_perumahan,
    } = req.body;

    if (!kode_unit || !tipe_rumah || !harga) {
      return res.status(400).json({
        message: "Field wajib tidak lengkap",
      });
    }

    const cekUnit = await checkUnitScope(req, id);

    if (cekUnit.length === 0) {
      return res.status(403).json({
        message: "Unit ini bukan milik akses Anda",
      });
    }

    const finalIdPerumahan = isAdmin(req)
      ? scope.id_perumahan
      : id_perumahan || cekUnit[0].id_perumahan;

    const cekPerumahan = await checkPerumahanScope(req, finalIdPerumahan);

    if (cekPerumahan.length === 0) {
      return res.status(403).json({
        message: "Perumahan tujuan bukan milik akses Anda",
      });
    }

    const price = Number(harga);
    const lat = latitude ? Number(latitude) : null;
    const lng = longitude ? Number(longitude) : null;

    if (isNaN(price)) {
      return res.status(400).json({
        message: "Harga harus angka",
      });
    }

    const result = await query(
      `
      UPDATE unit_rumah 
      SET 
        kode_unit = ?,
        nomor_kavling = ?,
        tipe_rumah = ?,
        luas_tanah = ?,
        luas_bangunan = ?,
        harga = ?,
        latitude = ?,
        longitude = ?,
        status_unit = ?,
        id_perumahan = ?
      WHERE id_unit = ?
      `,
      [
        kode_unit,
        nomor_kavling ? Number(nomor_kavling) : null,
        tipe_rumah,
        luas_tanah || null,
        luas_bangunan || null,
        price,
        lat,
        lng,
        status_unit || "tersedia",
        Number(finalIdPerumahan),
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Unit tidak ditemukan",
      });
    }

    res.json({
      message: "Unit berhasil diupdate",
      id_unit: id,
    });
  } catch (err) {
    console.error("Error update unit:", err);
    res.status(500).json({
      message: "Gagal mengupdate unit",
      error: err.sqlMessage || err.message,
    });
  }
};