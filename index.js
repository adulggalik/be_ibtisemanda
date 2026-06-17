const express = require("express");
const cors = require("cors");

const app = express();

// ================= MIDDLEWARE =================
app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));
app.use(express.json());
app.use("/uploads", express.static("uploads"));
app.use("/api/dokumen-legal", require("./routes/dokumenLegalRoutes"));
// ================= ROUTES =================
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/booking", require("./routes/bookingRoutes"));
app.use("/api/unit", require("./routes/unitRoutes"));
app.use("/api/dokumen", require("./routes/dokumenRoutes"));
app.use("/api/survey", require("./routes/surveyRoutes"));
app.use("/api/pengeluaran", require("./routes/pengeluaranRoutes"));
app.use("/api/staff-auth", require("./routes/staffAuthRoutes"));
app.use("/api/perusahaan", require("./routes/perusahaanRoutes"));
app.use("/api/perumahan", require("./routes/perumahanRoutes"));
app.use("/api/public", require("./routes/publicRoutes"));
app.use("/api/arsip-penjualan", require("./routes/arsipPenjualanRoutes"));
app.use("/api/kunjungan", require("./routes/kunjunganRoutes"));

// ================= TEST =================
app.get("/", (req, res) => {
  res.send("API IBTI SEMANDA READY");
});

// ================= RUN =================
app.listen(4000, () => {
  console.log("Backend jalan di http://localhost:4000");
});