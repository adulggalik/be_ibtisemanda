const db = require("../config/db");

exports.upload = (req, res) => {
  const { id_booking, jenis_dokumen } = req.body;

  if (!id_booking || !jenis_dokumen)
    return res.status(400).json({ message: "id_booking dan jenis_dokumen wajib diisi" });

  if (!req.file)
    return res.status(400).json({ message: "File tidak ditemukan" });

  const validJenis = ["KTP", "KK", "Slip Gaji", "Rekening Koran"];
  if (!validJenis.includes(jenis_dokumen))
    return res.status(400).json({ message: "Jenis dokumen tidak valid" });

  const nama_file = req.file.originalname;
  const path_file = req.file.path;

  db.query(
    "SELECT id_verifikasi FROM verifikasi_dokumen WHERE id_booking = ? AND dokumen = ?",
    [id_booking, jenis_dokumen],
    (err, results) => {
      if (err) return res.status(500).json(err);

      if (results.length > 0) {
        db.query(
          "UPDATE verifikasi_dokumen SET nama_file = ?, path_file = ?, status_verifikasi = NULL, tanggal_verifikasi = NULL WHERE id_booking = ? AND dokumen = ?",
          [nama_file, path_file, id_booking, jenis_dokumen],
          (err) => {
            if (err) return res.status(500).json(err);
            res.json({ message: "Dokumen berhasil diperbarui", jenis_dokumen, nama_file });
          }
        );
      } else {
        db.query(
          "INSERT INTO verifikasi_dokumen (id_booking, dokumen, nama_file, path_file) VALUES (?, ?, ?, ?)",
          [id_booking, jenis_dokumen, nama_file, path_file],
          (err) => {
            if (err) return res.status(500).json(err);
            res.json({ message: "Dokumen berhasil diupload", jenis_dokumen, nama_file });
          }
        );
      }
    }
  );
};

exports.getDokumen = (req, res) => {
  const { id_booking } = req.params;

  db.query(
    "SELECT dokumen, nama_file, path_file, status_verifikasi, catatan, tanggal_verifikasi FROM verifikasi_dokumen WHERE id_booking = ?",
    [id_booking],
    (err, results) => {
      if (err) return res.status(500).json(err);
      res.json(results);
    }
  );
};
// PUT - Update status verifikasi per dokumen
exports.updateVerifikasi = (req, res) => {
  const { id_booking, jenis_dokumen } = req.params;
  const { status_verifikasi, catatan } = req.body;

  const validStatus = ["lengkap", "kurang"];
  if (!validStatus.includes(status_verifikasi))
    return res.status(400).json({ message: "Status tidak valid" });

  db.query(
    `UPDATE verifikasi_dokumen 
     SET status_verifikasi = ?, catatan = ?, tanggal_verifikasi = CURDATE()
     WHERE id_booking = ? AND dokumen = ?`,
    [status_verifikasi, catatan || null, id_booking, jenis_dokumen],
    (err, result) => {
      if (err) return res.status(500).json(err);
      if (result.affectedRows === 0)
        return res.status(404).json({ message: "Dokumen tidak ditemukan" });
      res.json({ message: "Verifikasi disimpan" });
    }
  );
};