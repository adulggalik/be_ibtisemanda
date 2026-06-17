const db = require("../config/db");

exports.create = (req, res) => {
  db.query(
    "INSERT INTO survey SET ?",
    req.body,
    () => res.json({ message: "Survey tersimpan" })
  );
};
