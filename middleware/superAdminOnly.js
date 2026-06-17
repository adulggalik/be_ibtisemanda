module.exports = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      message: "Unauthorized. Token tidak ditemukan.",
    });
  }

  if (req.user.role !== "superadmin") {
    return res.status(403).json({
      message: "Akses ditolak. Hanya superadmin.",
    });
  }

  next();
};