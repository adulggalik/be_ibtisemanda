const db = require("../config/db");

exports.create = (req, res) => {
  db.query(
    "INSERT INTO pengeluaran SET ?",
    req.body,
    () => res.json({ message: "Pengeluaran dicatat" })
  );
};
