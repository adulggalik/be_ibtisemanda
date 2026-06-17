const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

exports.login = (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({
      message: "Username & password wajib",
    });
  }

  db.query(
    "SELECT * FROM `user` WHERE username = ?",
    [username],
    async (err, rows) => {
      if (err) return res.status(500).json(err);

      if (rows.length === 0) {
        return res.status(404).json({
          message: "User tidak ditemukan",
        });
      }

      const user = rows[0];

      if (user.status_aktif !== "aktif") {
        return res.status(403).json({
          message: "Akun tidak aktif",
        });
      }

      let passwordValid = false;

      if (user.password && user.password.startsWith("$2")) {
        passwordValid = await bcrypt.compare(password, user.password);
      } else {
        passwordValid = password === user.password;
      }

      if (!passwordValid) {
        return res.status(401).json({
          message: "Password salah",
        });
      }

      const token = jwt.sign(
  {
    id: user.id_user,
    nama: user.nama_user,
    role: user.role,
    id_perusahaan: user.id_perusahaan,
    id_perumahan: user.id_perumahan,
  },
  "rahasia",
  { expiresIn: "1d" }
);

res.json({
  message: "Login staff berhasil",
  token,
  role: user.role,
  nama: user.nama_user,
  id_perusahaan: user.id_perusahaan,
  id_perumahan: user.id_perumahan,
});
    }
  );
};