const db = require("../config/db");

// GET - Ambil dokumen legal by id_unit
exports.getByUnit = (req, res) => {
  const { id_unit } = req.params;
  const idPerusahaan = req.user.id_perusahaan;

  let sql = `
    SELECT dl.*
    FROM dokumen_legal dl
    JOIN unit_rumah ur ON dl.id_unit = ur.id_unit
    LEFT JOIN perumahan p ON ur.id_perumahan = p.id_perumahan
    WHERE dl.id_unit = ?
  `;

  const params = [id_unit];

  if (idPerusahaan) {
    sql += " AND p.id_perusahaan = ?";
    params.push(idPerusahaan);
  }

  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json(err);
    res.json(result);
  });
};
// PUT - Upload file dokumen legal (marketing)
exports.uploadFile = (req, res) => {
  const { id_dokumen } = req.params;

  if (!req.file)
    return res.status(400).json({ message: "File tidak ditemukan" });

  db.query(
    `UPDATE dokumen_legal 
     SET nama_file = ?, path_file = ?, tanggal_update = CURDATE()
     WHERE id_dokumen = ?`,
    [req.file.originalname, req.file.path, id_dokumen],
    (err, result) => {
      if (err) return res.status(500).json(err);
      if (result.affectedRows === 0)
        return res.status(404).json({ message: "Dokumen tidak ditemukan" });
      res.json({ message: "File berhasil diupload", nama_file: req.file.originalname });
    }
  );
};
// POST - Insert dokumen legal baru
exports.create = (req, res) => {
  const { id_unit, jenis_dokumen, nomor_dokumen, status_dokumen, lokasi_arsip } = req.body;
  db.query(
    `INSERT INTO dokumen_legal (id_unit, jenis_dokumen, nomor_dokumen, status_dokumen, lokasi_arsip, tanggal_update)
     VALUES (?, ?, ?, ?, ?, CURDATE())`,
    [id_unit, jenis_dokumen, nomor_dokumen || null, status_dokumen || "proses", lokasi_arsip || null],
    (err, result) => {
      if (err) return res.status(500).json(err);
      res.json({ message: "Dokumen legal berhasil ditambahkan", id_dokumen: result.insertId });
    }
  );
};

// PUT - Update info dokumen legal (nomor, status, lokasi arsip)
exports.updateInfo = (req, res) => {
  const { id_dokumen } = req.params;
  const { nomor_dokumen, status_dokumen, lokasi_arsip, tanggal_terbit, tahun_pajak, tanggal_jatuh_tempo, keterangan } = req.body;

  db.query(
    `UPDATE dokumen_legal 
     SET nomor_dokumen = ?, status_dokumen = ?, lokasi_arsip = ?, 
         tanggal_terbit = ?, tahun_pajak = ?, tanggal_jatuh_tempo = ?,
         keterangan = ?, tanggal_update = CURDATE()
     WHERE id_dokumen = ?`,
    [
      nomor_dokumen || null,
      status_dokumen,
      lokasi_arsip || null,
      tanggal_terbit || null,
      tahun_pajak || null,
      tanggal_jatuh_tempo || null,
      keterangan || null,
      id_dokumen,
    ],
    (err, result) => {
      if (err) return res.status(500).json(err);
      if (result.affectedRows === 0) return res.status(404).json({ message: "Dokumen tidak ditemukan" });
      res.json({ message: "Dokumen legal diupdate" });
    }
  );
};