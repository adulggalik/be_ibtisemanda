const db = require("../config/db");
const util = require("util");

const query = util.promisify(db.query).bind(db);
const beginTransaction = util.promisify(db.beginTransaction).bind(db);
const commit = util.promisify(db.commit).bind(db);
const rollback = util.promisify(db.rollback).bind(db);

const normalizeRole = (role) => {
  return String(role || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_");
};

const getIdPerusahaanLogin = (req) => {
  return (
    req.user?.id_perusahaan ||
    req.user?.idPerusahaan ||
    req.user?.perusahaan_id ||
    null
  );
};

const isSuperadmin = (req) => {
  return normalizeRole(req.user?.role) === "superadmin";
};

const checkScopePerusahaan = (req, res) => {
  const id_perusahaan = getIdPerusahaanLogin(req);

  if (!isSuperadmin(req) && !id_perusahaan) {
    res.status(403).json({
      message: "ID perusahaan tidak ditemukan. Silakan login ulang.",
    });
    return null;
  }

  return id_perusahaan;
};

// ===============================
// SELESAIKAN BOOKING + MASUK ARSIP
// POST /api/arsip-penjualan/selesai/:id_booking
// ===============================
exports.selesaikanBooking = async (req, res) => {
  const { id_booking } = req.params;

  const {
    no_kk,
    tempat_lahir,
    tanggal_lahir,
    jenis_kelamin,
    status_pernikahan,
    penghasilan,
    alamat_ktp,
    alamat_domisili,
    nama_pasangan,
    pekerjaan_pasangan,
    kontak_darurat,
    hubungan_kontak_darurat,
    no_hp_darurat,

    metode_pembayaran,
    harga_deal,
    nominal_cash,
    nominal_dp,
    lama_cicilan_tahun,
    cicilan_per_bulan,
    total_cicilan,
    tanggal_deal,
    catatan,
  } = req.body;

  if (!metode_pembayaran || !harga_deal || !tanggal_deal) {
    return res.status(400).json({
      message: "Metode pembayaran, harga deal, dan tanggal deal wajib diisi",
    });
  }

  if (!["cash", "kredit"].includes(metode_pembayaran)) {
    return res.status(400).json({
      message: "Metode pembayaran harus cash atau kredit",
    });
  }

  if (metode_pembayaran === "cash" && !nominal_cash) {
    return res.status(400).json({
      message: "Nominal cash wajib diisi",
    });
  }

  if (
    metode_pembayaran === "kredit" &&
    (!nominal_dp || !lama_cicilan_tahun || !cicilan_per_bulan)
  ) {
    return res.status(400).json({
      message: "DP, lama cicilan, dan cicilan per bulan wajib diisi",
    });
  }

  const id_perusahaan_login = checkScopePerusahaan(req, res);
  if (!id_perusahaan_login && !isSuperadmin(req)) return;

  try {
    await beginTransaction();

    const bookingRows = await query(
      `
      SELECT 
        b.*,

        p.id_pelanggan,
        p.nama_pelanggan,
        p.nik,
        p.alamat,
        p.no_hp,
        p.pekerjaan,
        p.email,

        u.id_unit,
        u.kode_unit,
        u.tipe_rumah,
        u.harga AS harga_awal,
        u.id_perumahan,

        pr.id_perusahaan

      FROM booking b
      LEFT JOIN pelanggan p ON b.id_pelanggan = p.id_pelanggan
      LEFT JOIN unit_rumah u ON b.id_unit = u.id_unit
      LEFT JOIN perumahan pr ON u.id_perumahan = pr.id_perumahan
      WHERE b.id_booking = ?
      `,
      [id_booking]
    );

    if (bookingRows.length === 0) {
      await rollback();
      return res.status(404).json({
        message: "Booking tidak ditemukan",
      });
    }

    const booking = bookingRows[0];

    if (
      !isSuperadmin(req) &&
      String(booking.id_perusahaan) !== String(id_perusahaan_login)
    ) {
      await rollback();
      return res.status(403).json({
        message: "Booking ini bukan milik perusahaan Anda",
      });
    }

    if (booking.status_booking === "selesai") {
      await rollback();
      return res.status(400).json({
        message: "Booking ini sudah selesai dan sudah masuk arsip",
      });
    }

    if (booking.status_booking !== "diterima") {
      await rollback();
      return res.status(400).json({
        message: "Booking hanya bisa diselesaikan jika status sudah diterima",
      });
    }

    const cekArsip = await query(
      "SELECT id_arsip FROM arsip_penjualan WHERE id_booking = ?",
      [id_booking]
    );

    if (cekArsip.length > 0) {
      await rollback();
      return res.status(400).json({
        message: "Booking ini sudah ada di arsip penjualan",
      });
    }

    const dokumenPelanggan = await query(
      "SELECT * FROM verifikasi_dokumen WHERE id_booking = ?",
      [id_booking]
    );

    const dokumenLegal = await query(
      "SELECT * FROM dokumen_legal WHERE id_unit = ?",
      [booking.id_unit]
    );

    // ===============================
    // VALIDASI DOKUMEN LEGAL WAJIB
    // SHM, IMB, Pajak harus:
    // 1. Ada datanya
    // 2. Ada nama_file
    // 3. Ada path_file
    // 4. status_dokumen = ada
    // ===============================
    const requiredLegal = ["SHM", "IMB", "Pajak"];

    const dokumenLegalBelumLengkap = requiredLegal.filter((jenis) => {
      const doc = dokumenLegal.find(
        (d) =>
          String(d.jenis_dokumen || "").toLowerCase() ===
          String(jenis).toLowerCase()
      );

      return (
        !doc ||
        !doc.nama_file ||
        !doc.path_file ||
        String(doc.status_dokumen || "").toLowerCase() !== "ada"
      );
    });

    if (dokumenLegalBelumLengkap.length > 0) {
      await rollback();

      return res.status(400).json({
        message: `Booking belum bisa diselesaikan. Dokumen legal belum lengkap: ${dokumenLegalBelumLengkap.join(
          ", "
        )}. Upload file dan ubah status dokumen menjadi Ada terlebih dahulu.`,
      });
    }

    const insertArsip = await query(
      `
      INSERT INTO arsip_penjualan
      (
        id_booking,
        id_unit,
        id_perusahaan,
        id_pelanggan,

        nama_pelanggan,
        nik,
        no_kk,
        tempat_lahir,
        tanggal_lahir,
        jenis_kelamin,
        status_pernikahan,
        pekerjaan,
        penghasilan,
        no_hp,
        email,
        alamat_ktp,
        alamat_domisili,

        nama_pasangan,
        pekerjaan_pasangan,
        kontak_darurat,
        hubungan_kontak_darurat,
        no_hp_darurat,

        kode_unit,
        tipe_rumah,
        harga_awal,
        harga_deal,

        metode_pembayaran,
        nominal_cash,
        nominal_dp,
        lama_cicilan_tahun,
        cicilan_per_bulan,
        total_cicilan,

        tanggal_deal,
        catatan
      )
      VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        booking.id_booking,
        booking.id_unit,
        booking.id_perusahaan,
        booking.id_pelanggan || null,

        booking.nama_pelanggan || null,
        booking.nik || null,

        no_kk || null,
        tempat_lahir || null,
        tanggal_lahir || null,
        jenis_kelamin || null,
        status_pernikahan || null,

        booking.pekerjaan || null,

        penghasilan || 0,
        booking.no_hp || null,
        booking.email || null,

        alamat_ktp || booking.alamat || null,
        alamat_domisili || null,

        nama_pasangan || null,
        pekerjaan_pasangan || null,
        kontak_darurat || null,
        hubungan_kontak_darurat || null,
        no_hp_darurat || null,

        booking.kode_unit || null,
        booking.tipe_rumah || null,
        booking.harga_awal || 0,
        harga_deal || 0,

        metode_pembayaran,
        metode_pembayaran === "cash" ? nominal_cash || 0 : 0,
        metode_pembayaran === "kredit" ? nominal_dp || 0 : 0,
        metode_pembayaran === "kredit" ? lama_cicilan_tahun || null : null,
        metode_pembayaran === "kredit" ? cicilan_per_bulan || 0 : 0,
        metode_pembayaran === "kredit" ? total_cicilan || 0 : 0,

        tanggal_deal,
        catatan || null,
      ]
    );

    const id_arsip = insertArsip.insertId;

    for (const d of dokumenPelanggan) {
      await query(
        `
        INSERT INTO arsip_penjualan_dokumen_pelanggan
        (
          id_arsip,
          id_dokumen,
          jenis_dokumen,
          nama_file,
          path_file,
          status_verifikasi,
          catatan
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [
          id_arsip,
          d.id_dokumen ||
            d.id_verifikasi ||
            d.id_verifikasi_dokumen ||
            null,

          d.dokumen || d.jenis_dokumen || d.nama_dokumen || null,

          d.nama_file || null,
          d.path_file || d.file_path || d.file || null,
          d.status_verifikasi || d.status || null,
          d.catatan || null,
        ]
      );
    }

    for (const d of dokumenLegal) {
      await query(
        `
        INSERT INTO arsip_penjualan_dokumen_legal
        (
          id_arsip,
          id_dokumen,
          jenis_dokumen,
          nomor_dokumen,
          status_dokumen,
          nama_file,
          path_file,
          lokasi_arsip,
          tanggal_terbit,
          tahun_pajak,
          tanggal_jatuh_tempo,
          keterangan
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          id_arsip,
          d.id_dokumen || null,
          d.jenis_dokumen || null,
          d.nomor_dokumen || null,
          d.status_dokumen || "proses",
          d.nama_file || null,
          d.path_file || null,
          d.lokasi_arsip || null,
          d.tanggal_terbit || null,
          d.tahun_pajak || null,
          d.tanggal_jatuh_tempo || null,
          d.keterangan || null,
        ]
      );
    }

    await query(
      "UPDATE booking SET status_booking = 'selesai' WHERE id_booking = ?",
      [id_booking]
    );

    await query(
      "UPDATE unit_rumah SET status_unit = 'terjual' WHERE id_unit = ?",
      [booking.id_unit]
    );

    await commit();

    res.json({
      message: "Booking berhasil diselesaikan dan masuk arsip penjualan",
      id_arsip,
    });
  } catch (error) {
    await rollback();

    console.error("Error selesaikan booking:", error);

    res.status(500).json({
      message: "Gagal menyelesaikan booking",
      error: error.sqlMessage || error.message,
    });
  }
};

// ===============================
// GET SEMUA ARSIP PENJUALAN
// GET /api/arsip-penjualan
// ===============================
exports.getArsipPenjualan = async (req, res) => {
  try {
    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    let sql = `
      SELECT 
        a.*,
        p.nama_perusahaan
      FROM arsip_penjualan a
      LEFT JOIN perusahaan p ON a.id_perusahaan = p.id_perusahaan
    `;

    const params = [];

    if (!isSuperadmin(req)) {
      sql += `
        WHERE a.id_perusahaan = ?
      `;
      params.push(id_perusahaan);
    }

    sql += `
      ORDER BY a.id_arsip DESC
    `;

    const rows = await query(sql, params);

    res.json(rows);
  } catch (error) {
    console.error("Error get arsip penjualan:", error);

    res.status(500).json({
      message: "Gagal mengambil arsip penjualan",
      error: error.sqlMessage || error.message,
    });
  }
};

// ===============================
// GET DETAIL ARSIP PENJUALAN
// GET /api/arsip-penjualan/:id
// ===============================
exports.getDetailArsipPenjualan = async (req, res) => {
  const { id } = req.params;

  try {
    const id_perusahaan = checkScopePerusahaan(req, res);
    if (!id_perusahaan && !isSuperadmin(req)) return;

    let sql = `
      SELECT 
        a.*,
        p.nama_perusahaan
      FROM arsip_penjualan a
      LEFT JOIN perusahaan p ON a.id_perusahaan = p.id_perusahaan
      WHERE a.id_arsip = ?
    `;

    const params = [id];

    if (!isSuperadmin(req)) {
      sql += `
        AND a.id_perusahaan = ?
      `;
      params.push(id_perusahaan);
    }

    const arsipRows = await query(sql, params);

    if (arsipRows.length === 0) {
      return res.status(404).json({
        message: "Arsip penjualan tidak ditemukan atau bukan milik perusahaan Anda",
      });
    }

    const dokumenPelanggan = await query(
      "SELECT * FROM arsip_penjualan_dokumen_pelanggan WHERE id_arsip = ?",
      [id]
    );

    const dokumenLegal = await query(
      "SELECT * FROM arsip_penjualan_dokumen_legal WHERE id_arsip = ?",
      [id]
    );

    res.json({
      arsip: arsipRows[0],
      dokumen_pelanggan: dokumenPelanggan,
      dokumen_legal: dokumenLegal,
    });
  } catch (error) {
    console.error("Error detail arsip penjualan:", error);

    res.status(500).json({
      message: "Gagal mengambil detail arsip penjualan",
      error: error.sqlMessage || error.message,
    });
  }
};