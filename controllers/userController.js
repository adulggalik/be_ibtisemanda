const db = require("../config/db");
const bcrypt = require("bcryptjs");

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

const getIdPerusahaanLogin = (req) => {
  return (
    req.user?.id_perusahaan ||
    req.user?.idPerusahaan ||
    req.user?.perusahaan_id ||
    null
  );
};

const canManageUsers = (req) => {
  return isSuperadmin(req) || isOwner(req);
};

const roleButuhPerumahan = ["admin", "kepala_marketing"];

const allowedRolesSuperadmin = ["owner", "admin", "kepala_marketing"];
const allowedRolesOwner = ["admin", "kepala_marketing"];

// GET semua user/staff
exports.getUsers = async (req, res) => {
  try {
    if (!canManageUsers(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses melihat data user",
      });
    }

    let sql = `
      SELECT 
        u.id_user,
        u.nama_user,
        u.username,
        u.role,
        u.no_hp,
        u.status_aktif,
        u.id_perusahaan,
        u.id_perumahan,

        p.nama_perusahaan,
        pr.nama_perumahan
      FROM \`user\` u
      LEFT JOIN perusahaan p ON u.id_perusahaan = p.id_perusahaan
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
    `;

    const params = [];

    if (isOwner(req)) {
      const idPerusahaanLogin = getIdPerusahaanLogin(req);

      if (!idPerusahaanLogin) {
        return res.status(403).json({
          message: "ID perusahaan tidak ditemukan. Silakan login ulang.",
        });
      }

      sql += `
        WHERE u.id_perusahaan = ?
        AND u.role IN ('admin', 'kepala_marketing')
      `;
      params.push(idPerusahaanLogin);
    }

    sql += `
      ORDER BY u.id_user DESC
    `;

    const results = await query(sql, params);

    res.json(results);
  } catch (err) {
    console.error("Error get users:", err);
    res.status(500).json({
      message: "Gagal mengambil data user",
      error: err.sqlMessage || err.message,
    });
  }
};

// TAMBAH user/staff
exports.createUser = async (req, res) => {
  try {
    if (!canManageUsers(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses membuat user",
      });
    }

    const {
      nama_user,
      username,
      password,
      role,
      no_hp,
      id_perusahaan,
      id_perumahan,
    } = req.body;

    const roleFinal = normalizeRole(role);

    if (!nama_user || !username || !password || !roleFinal) {
      return res.status(400).json({
        message: "Nama, username, password, dan role wajib diisi",
      });
    }

    // Role survey sudah dihapus
    if (roleFinal === "survey") {
      return res.status(400).json({
        message: "Role survey tidak digunakan",
      });
    }

    // Superadmin boleh buat owner, admin, kepala_marketing
    if (isSuperadmin(req) && !allowedRolesSuperadmin.includes(roleFinal)) {
      return res.status(400).json({
        message: "Role tidak valid untuk superadmin",
      });
    }

    // Owner hanya boleh buat admin dan kepala_marketing
    if (isOwner(req) && !allowedRolesOwner.includes(roleFinal)) {
      return res.status(403).json({
        message: "Owner hanya boleh membuat akun admin dan kepala marketing",
      });
    }

    let idPerusahaanFinal = null;

    if (isSuperadmin(req)) {
      if (!id_perusahaan) {
        return res.status(400).json({
          message: "Perusahaan wajib dipilih",
        });
      }

      idPerusahaanFinal = Number(id_perusahaan);
    }

    if (isOwner(req)) {
      const idPerusahaanLogin = getIdPerusahaanLogin(req);

      if (!idPerusahaanLogin) {
        return res.status(403).json({
          message: "ID perusahaan owner tidak ditemukan. Silakan login ulang.",
        });
      }

      // Owner tidak boleh memilih PT lain, otomatis PT miliknya
      idPerusahaanFinal = Number(idPerusahaanLogin);
    }

    const idPerumahanFinal = roleButuhPerumahan.includes(roleFinal)
      ? Number(id_perumahan)
      : null;

    if (roleButuhPerumahan.includes(roleFinal) && !id_perumahan) {
      return res.status(400).json({
        message: "Perumahan wajib dipilih untuk role ini",
      });
    }

    // Cek perusahaan ada
    const cekPerusahaan = await query(
      `
      SELECT id_perusahaan 
      FROM perusahaan 
      WHERE id_perusahaan = ?
      `,
      [idPerusahaanFinal]
    );

    if (cekPerusahaan.length === 0) {
      return res.status(404).json({
        message: "Perusahaan tidak ditemukan",
      });
    }

    // Kalau admin / kepala marketing, perumahan wajib milik perusahaan itu
    if (roleButuhPerumahan.includes(roleFinal)) {
      const cekPerumahan = await query(
        `
        SELECT id_perumahan 
        FROM perumahan 
        WHERE id_perumahan = ? 
        AND id_perusahaan = ?
        `,
        [idPerumahanFinal, idPerusahaanFinal]
      );

      if (cekPerumahan.length === 0) {
        return res.status(400).json({
          message: "Perumahan tidak sesuai dengan perusahaan yang dipilih",
        });
      }
    }

    const hashPassword = await bcrypt.hash(password, 10);

    const sql = `
      INSERT INTO \`user\`
      (
        nama_user, 
        username, 
        password, 
        role, 
        no_hp, 
        status_aktif, 
        id_perusahaan,
        id_perumahan
      )
      VALUES (?, ?, ?, ?, ?, 'aktif', ?, ?)
    `;

    const result = await query(sql, [
      nama_user,
      username,
      hashPassword,
      roleFinal,
      no_hp || "-",
      idPerusahaanFinal,
      idPerumahanFinal,
    ]);

    res.status(201).json({
      message: "User berhasil dibuat",
      id_user: result.insertId,
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(400).json({
        message: "Username sudah digunakan",
      });
    }

    console.error("Error create user:", error);

    res.status(500).json({
      message: "Terjadi kesalahan server",
      error: error.sqlMessage || error.message,
    });
  }
};

// AKTIF / NONAKTIF user
exports.updateStatusUser = async (req, res) => {
  try {
    if (!canManageUsers(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses mengubah status user",
      });
    }

    const { id } = req.params;
    const { status_aktif } = req.body;

    if (!["aktif", "nonaktif"].includes(status_aktif)) {
      return res.status(400).json({
        message: "Status tidak valid",
      });
    }

    const rows = await query(
      `
      SELECT id_user, role, id_perusahaan 
      FROM \`user\` 
      WHERE id_user = ?
      `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "User tidak ditemukan",
      });
    }

    const targetUser = rows[0];
    const targetRole = normalizeRole(targetUser.role);

    if (targetRole === "superadmin") {
      return res.status(403).json({
        message: "Akun superadmin tidak boleh diubah",
      });
    }

    if (isOwner(req)) {
      const idPerusahaanLogin = getIdPerusahaanLogin(req);

      if (
        String(targetUser.id_perusahaan) !== String(idPerusahaanLogin) ||
        !allowedRolesOwner.includes(targetRole)
      ) {
        return res.status(403).json({
          message: "Owner hanya boleh mengubah staff dalam perusahaannya",
        });
      }
    }

    await query(
      `
      UPDATE \`user\` 
      SET status_aktif = ? 
      WHERE id_user = ?
      `,
      [status_aktif, id]
    );

    res.json({
      message: "Status user berhasil diupdate",
    });
  } catch (err) {
    console.error("Error update status user:", err);
    res.status(500).json({
      message: "Gagal update status user",
      error: err.sqlMessage || err.message,
    });
  }
};

// RESET password user
exports.resetPasswordUser = async (req, res) => {
  try {
    if (!canManageUsers(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses reset password user",
      });
    }

    const { id } = req.params;
    const { password } = req.body;

    if (!password || password.length < 4) {
      return res.status(400).json({
        message: "Password baru minimal 4 karakter",
      });
    }

    const rows = await query(
      `
      SELECT id_user, role, id_perusahaan 
      FROM \`user\` 
      WHERE id_user = ?
      `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "User tidak ditemukan",
      });
    }

    const targetUser = rows[0];
    const targetRole = normalizeRole(targetUser.role);

    if (targetRole === "superadmin") {
      return res.status(403).json({
        message: "Password superadmin tidak boleh direset dari dashboard",
      });
    }

    if (isOwner(req)) {
      const idPerusahaanLogin = getIdPerusahaanLogin(req);

      if (
        String(targetUser.id_perusahaan) !== String(idPerusahaanLogin) ||
        !allowedRolesOwner.includes(targetRole)
      ) {
        return res.status(403).json({
          message: "Owner hanya boleh reset password staff dalam perusahaannya",
        });
      }
    }

    const hashPassword = await bcrypt.hash(password, 10);

    await query(
      `
      UPDATE \`user\` 
      SET password = ? 
      WHERE id_user = ?
      `,
      [hashPassword, id]
    );

    res.json({
      message: "Password berhasil direset",
    });
  } catch (err) {
    console.error("Error reset password user:", err);
    res.status(500).json({
      message: "Gagal reset password",
      error: err.sqlMessage || err.message,
    });
  }
};

// HAPUS user
exports.deleteUser = async (req, res) => {
  try {
    if (!canManageUsers(req)) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses menghapus user",
      });
    }

    const { id } = req.params;

    const rows = await query(
      `
      SELECT id_user, role, id_perusahaan 
      FROM \`user\` 
      WHERE id_user = ?
      `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "User tidak ditemukan",
      });
    }

    const targetUser = rows[0];
    const targetRole = normalizeRole(targetUser.role);

    if (targetRole === "superadmin") {
      return res.status(403).json({
        message: "Akun superadmin tidak boleh dihapus",
      });
    }

    if (isOwner(req)) {
      const idPerusahaanLogin = getIdPerusahaanLogin(req);

      if (
        String(targetUser.id_perusahaan) !== String(idPerusahaanLogin) ||
        !allowedRolesOwner.includes(targetRole)
      ) {
        return res.status(403).json({
          message: "Owner hanya boleh menghapus staff dalam perusahaannya",
        });
      }
    }

    await query(
      `
      DELETE FROM \`user\` 
      WHERE id_user = ?
      `,
      [id]
    );

    res.json({
      message: "User berhasil dihapus",
    });
  } catch (err) {
    console.error("Error delete user:", err);
    res.status(500).json({
      message: "Gagal hapus user",
      error: err.sqlMessage || err.message,
    });
  }
};