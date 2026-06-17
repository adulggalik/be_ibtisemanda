const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

exports.register = async (req, res) => {
  const {
    nama_pelanggan,
    nik,
    alamat,
    no_hp,
    pekerjaan,
    email,
    password,
  } = req.body;

  if (!nik || !password) {
    return res.status(400).json({ message: "NIK & password wajib" });
  }

  const hashed = await bcrypt.hash(password, 10);

  db.query(
    `INSERT INTO pelanggan 
    (nama_pelanggan, nik, alamat, no_hp, pekerjaan, email, password) 
    VALUES (?,?,?,?,?,?,?)`,
    [nama_pelanggan, nik, alamat, no_hp, pekerjaan, email, hashed],
    (err, result) => {
      if (err) return res.status(500).json(err);

      res.json({
        message: "Register berhasil",
        id_pelanggan: result.insertId,
      });
    }
  );
};


exports.login = (req, res) => {
  const { nik, password } = req.body;

  db.query(
    "SELECT * FROM pelanggan WHERE nik = ?",
    [nik],
    async (err, rows) => {
      if (err) return res.status(500).json(err);
      if (rows.length === 0)
        return res.status(404).json({ message: "User tidak ditemukan" });

      const user = rows[0];

      const cocok = await bcrypt.compare(password, user.password);
      if (!cocok) return res.status(401).json({ message: "Password salah" });

      const token = jwt.sign(
        { id: user.id_pelanggan },
        "rahasia",
        { expiresIn: "1d" }
      );

      res.json({
        message: "Login berhasil",
        token,
      });
    }
  );
};
exports.me = (req, res) => {
  const id_pelanggan = req.user.id;
  db.query(
    "SELECT id_pelanggan, nama_pelanggan, nik, alamat, no_hp, pekerjaan, email FROM pelanggan WHERE id_pelanggan = ?",
    [id_pelanggan],
    (err, rows) => {
      if (err) return res.status(500).json(err);
      if (rows.length === 0) return res.status(404).json({ message: "User tidak ditemukan" });
      res.json(rows[0]);
    }
  );
};
