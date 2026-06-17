const db = require("../config/db");
const fs = require("fs");
const path = require("path");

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

const isPerumahanStaff = (req) => {
  const role = normalizeRole(req.user?.role);

  return (
    role === "admin" ||
    role === "kepala_marketing" ||
    role === "marketing"
  );
};

const canManagePerumahan = (req) => {
  return isSuperadmin(req) || isOwner(req);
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
  if (isSuperadmin(req)) {
    return {
      id_perusahaan: null,
      id_perumahan: null,
    };
  }

  const id_perusahaan = getIdPerusahaanLogin(req);
  const id_perumahan = getIdPerumahanLogin(req);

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

const toNumberOrNull = (value) => {
  if (value === undefined || value === null || value === "") return null;
  return Number(value);
};

const createSlug = (text) => {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
};

const generateUniqueSlug = async (namaPerumahan, ignoreId = null) => {
  const baseSlug = createSlug(namaPerumahan) || "perumahan";
  let slug = baseSlug;
  let counter = 1;

  while (true) {
    let sql = "SELECT id_perumahan FROM perumahan WHERE slug = ?";
    const params = [slug];

    if (ignoreId) {
      sql += " AND id_perumahan != ?";
      params.push(ignoreId);
    }

    const rows = await query(sql, params);

    if (rows.length === 0) {
      return slug;
    }

    counter++;
    slug = `${baseSlug}-${counter}`;
  }
};

const deleteFileIfExists = (fileUrl) => {
  try {
    if (!fileUrl) return;

    const cleanPath = String(fileUrl).replace(/^\/+/, "");
    const fullPath = path.join(__dirname, "..", cleanPath);

    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (error) {
    console.log("Gagal hapus file lama:", error.message);
  }
};

// GET semua perumahan sesuai role
exports.getAllPerumahan = async (req, res) => {
  try {
    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    let sql = `
      SELECT 
        p.*,
        pt.nama_perusahaan,

        (
          SELECT COUNT(*) 
          FROM unit_rumah u 
          WHERE u.id_perumahan = p.id_perumahan
        ) AS unit_terinput,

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
      LEFT JOIN perusahaan pt ON p.id_perusahaan = pt.id_perusahaan
    `;

    const params = [];

    if (!isSuperadmin(req)) {
      sql += `
        WHERE p.id_perusahaan = ?
      `;
      params.push(scope.id_perusahaan);

      if (isPerumahanStaff(req)) {
        sql += `
          AND p.id_perumahan = ?
        `;
        params.push(scope.id_perumahan);
      }
    }

    sql += `
      ORDER BY p.id_perumahan DESC
    `;

    const results = await query(sql, params);

    const data = results.map((item) => ({
      ...item,
      link_promosi: item.slug ? `/perumahan/${item.slug}` : null,
    }));

    res.json(data);
  } catch (err) {
    console.error("Error get perumahan:", err);
    res.status(500).json({
      message: "Gagal mengambil data perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};

// GET perumahan by id sesuai role
exports.getPerumahanById = async (req, res) => {
  try {
    const { id } = req.params;

    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    let sql = `
      SELECT 
        p.*,
        pt.nama_perusahaan,

        (
          SELECT COUNT(*) 
          FROM unit_rumah u 
          WHERE u.id_perumahan = p.id_perumahan
        ) AS unit_terinput,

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
      LEFT JOIN perusahaan pt ON p.id_perusahaan = pt.id_perusahaan
      WHERE p.id_perumahan = ?
    `;

    const params = [id];

    if (!isSuperadmin(req)) {
      sql += `
        AND p.id_perusahaan = ?
      `;
      params.push(scope.id_perusahaan);

      if (isPerumahanStaff(req)) {
        sql += `
          AND p.id_perumahan = ?
        `;
        params.push(scope.id_perumahan);
      }
    }

    const results = await query(sql, params);

    if (results.length === 0) {
      return res.status(404).json({
        message: "Perumahan tidak ditemukan atau bukan milik akses Anda",
      });
    }

    res.json({
      ...results[0],
      link_promosi: results[0].slug ? `/perumahan/${results[0].slug}` : null,
    });
  } catch (err) {
    console.error("Error get detail perumahan:", err);
    res.status(500).json({
      message: "Gagal mengambil detail perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};

// POST tambah perumahan
// Hanya superadmin dan owner
exports.createPerumahan = async (req, res) => {
  try {
    if (!canManagePerumahan(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses menambah perumahan",
      });
    }

    const {
      nama_perumahan,
      lokasi,
      latitude,
      longitude,
      width,
      height,
      id_perusahaan,
      jumlah_kavling,
    } = req.body;

    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    const finalIdPerusahaan = isSuperadmin(req)
      ? id_perusahaan
      : scope.id_perusahaan;

    if (!nama_perumahan || !finalIdPerusahaan) {
      return res.status(400).json({
        message: "Nama perumahan dan perusahaan wajib diisi",
      });
    }

    const cekPerusahaan = await query(
      `
      SELECT id_perusahaan 
      FROM perusahaan 
      WHERE id_perusahaan = ?
      `,
      [Number(finalIdPerusahaan)]
    );

    if (cekPerusahaan.length === 0) {
      return res.status(404).json({
        message: "Perusahaan tidak ditemukan",
      });
    }

    const slug = await generateUniqueSlug(nama_perumahan);

    const gambarDenah = req.file
      ? `/uploads/denah-perumahan/${req.file.filename}`
      : null;

    const sql = `
      INSERT INTO perumahan 
      (
        nama_perumahan,
        slug,
        lokasi,
        latitude,
        longitude,
        denah,
        gambar_denah,
        jumlah_kavling,
        width,
        height,
        id_perusahaan
      ) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const result = await query(sql, [
      nama_perumahan,
      slug,
      lokasi || null,
      toNumberOrNull(latitude),
      toNumberOrNull(longitude),

      gambarDenah,
      gambarDenah,

      jumlah_kavling ? Number(jumlah_kavling) : 0,
      toNumberOrNull(width),
      toNumberOrNull(height),
      Number(finalIdPerusahaan),
    ]);

    res.status(201).json({
      message: "Perumahan berhasil ditambahkan",
      id_perumahan: result.insertId,
      slug,
      link_promosi: `/perumahan/${slug}`,
      gambar_denah: gambarDenah,
    });
  } catch (err) {
    console.error("Error create perumahan:", err);
    res.status(500).json({
      message: "Gagal menambahkan perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};

// PUT update perumahan
// Hanya superadmin dan owner
exports.updatePerumahan = async (req, res) => {
  try {
    if (!canManagePerumahan(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses mengupdate perumahan",
      });
    }

    const { id } = req.params;

    const {
      nama_perumahan,
      lokasi,
      latitude,
      longitude,
      width,
      height,
      id_perusahaan,
      jumlah_kavling,
    } = req.body;

    if (!nama_perumahan) {
      return res.status(400).json({
        message: "Nama perumahan wajib diisi",
      });
    }

    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    const oldRows = await query(
      `
      SELECT * 
      FROM perumahan 
      WHERE id_perumahan = ?
      `,
      [id]
    );

    if (oldRows.length === 0) {
      return res.status(404).json({
        message: "Perumahan tidak ditemukan",
      });
    }

    const oldData = oldRows[0];

    if (
      isOwner(req) &&
      String(oldData.id_perusahaan) !== String(scope.id_perusahaan)
    ) {
      return res.status(403).json({
        message: "Perumahan ini bukan milik perusahaan Anda",
      });
    }

    const finalIdPerusahaan = isSuperadmin(req)
      ? id_perusahaan || oldData.id_perusahaan
      : scope.id_perusahaan;

    if (isOwner(req) && String(finalIdPerusahaan) !== String(scope.id_perusahaan)) {
      return res.status(403).json({
        message: "Owner tidak boleh memindahkan perumahan ke perusahaan lain",
      });
    }

    const finalSlug =
      oldData.slug || (await generateUniqueSlug(nama_perumahan, id));

    const gambarDenahBaru = req.file
      ? `/uploads/denah-perumahan/${req.file.filename}`
      : oldData.gambar_denah || oldData.denah || null;

    if (req.file) {
      deleteFileIfExists(oldData.gambar_denah || oldData.denah);
    }

    const sql = `
      UPDATE perumahan 
      SET 
        nama_perumahan = ?,
        slug = ?,
        lokasi = ?,
        latitude = ?,
        longitude = ?,
        denah = ?,
        gambar_denah = ?,
        jumlah_kavling = ?,
        width = ?,
        height = ?,
        id_perusahaan = ?
      WHERE id_perumahan = ?
    `;

    const result = await query(sql, [
      nama_perumahan,
      finalSlug,
      lokasi || null,
      toNumberOrNull(latitude),
      toNumberOrNull(longitude),

      gambarDenahBaru,
      gambarDenahBaru,

      jumlah_kavling ? Number(jumlah_kavling) : 0,
      toNumberOrNull(width),
      toNumberOrNull(height),
      Number(finalIdPerusahaan),
      id,
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Perumahan tidak ditemukan",
      });
    }

    res.json({
      message: "Perumahan berhasil diupdate",
      slug: finalSlug,
      link_promosi: `/perumahan/${finalSlug}`,
      gambar_denah: gambarDenahBaru,
    });
  } catch (err) {
    console.error("Error update perumahan:", err);
    res.status(500).json({
      message: "Gagal mengupdate perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};

// DELETE perumahan
// Hanya superadmin dan owner
exports.deletePerumahan = async (req, res) => {
  try {
    if (!canManagePerumahan(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses menghapus perumahan",
      });
    }

    const { id } = req.params;

    const scope = checkScopeLogin(req, res);
    if (!scope) return;

    const oldRows = await query(
      `
      SELECT * 
      FROM perumahan 
      WHERE id_perumahan = ?
      `,
      [id]
    );

    if (oldRows.length === 0) {
      return res.status(404).json({
        message: "Perumahan tidak ditemukan",
      });
    }

    const oldData = oldRows[0];

    if (
      isOwner(req) &&
      String(oldData.id_perusahaan) !== String(scope.id_perusahaan)
    ) {
      return res.status(403).json({
        message: "Perumahan ini bukan milik perusahaan Anda",
      });
    }

    const result = await query(
      `
      DELETE FROM perumahan 
      WHERE id_perumahan = ?
      `,
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Perumahan tidak ditemukan",
      });
    }

    deleteFileIfExists(oldData.gambar_denah || oldData.denah);

    res.json({
      message: "Perumahan berhasil dihapus",
    });
  } catch (err) {
    console.error("Error delete perumahan:", err);

    if (err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(400).json({
        message:
          "Perumahan tidak bisa dihapus karena masih memiliki unit rumah",
      });
    }

    res.status(500).json({
      message: "Gagal menghapus perumahan",
      error: err.sqlMessage || err.message,
    });
  }
};