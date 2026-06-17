const db = require('../config/db');

// GET semua perusahaan
exports.getAllPerusahaan = (req, res) => {
  db.query('SELECT * FROM perusahaan', (err, results) => {
    if (err) return res.status(500).json(err);
    res.json(results);
  });
};

// GET perusahaan by id
exports.getPerusahaanById = (req, res) => {
  const { id } = req.params;
  db.query('SELECT * FROM perusahaan WHERE id_perusahaan = ?', [id], (err, results) => {
    if (err) return res.status(500).json(err);
    if (results.length === 0) return res.status(404).json({ message: 'Perusahaan tidak ditemukan' });
    res.json(results[0]);
  });
};

// POST tambah perusahaan
exports.createPerusahaan = (req, res) => {
  const { nama_perusahaan, alamat, no_hp } = req.body;
  if (!nama_perusahaan) return res.status(400).json({ message: 'Nama perusahaan wajib diisi' });

  const sql = 'INSERT INTO perusahaan (nama_perusahaan, alamat, no_hp) VALUES (?, ?, ?)';
  db.query(sql, [nama_perusahaan, alamat || null, no_hp || null], (err, result) => {
    if (err) return res.status(500).json(err);
    res.status(201).json({ message: 'Perusahaan berhasil ditambahkan', id_perusahaan: result.insertId });
  });
};

// PUT update perusahaan
exports.updatePerusahaan = (req, res) => {
  const { id } = req.params;
  const { nama_perusahaan, alamat, no_hp } = req.body;
  if (!nama_perusahaan) return res.status(400).json({ message: 'Nama perusahaan wajib diisi' });

  const sql = 'UPDATE perusahaan SET nama_perusahaan = ?, alamat = ?, no_hp = ? WHERE id_perusahaan = ?';
  db.query(sql, [nama_perusahaan, alamat || null, no_hp || null, id], (err, result) => {
    if (err) return res.status(500).json(err);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Perusahaan tidak ditemukan' });
    res.json({ message: 'Perusahaan berhasil diupdate' });
  });
};

// DELETE perusahaan
exports.deletePerusahaan = (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM perusahaan WHERE id_perusahaan = ?', [id], (err) => {
    if (err) return res.status(500).json(err);
    res.json({ message: 'Perusahaan berhasil dihapus' });
  });
};