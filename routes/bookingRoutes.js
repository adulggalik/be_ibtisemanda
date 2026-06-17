const express = require("express");
const router = express.Router();

const booking = require("../controllers/bookingController");
const auth = require("../middleware/auth");

router.post("/", auth, booking.create);
router.get("/", auth, booking.getAll);
router.get("/my", auth, booking.getMyBooking);
router.put("/:id/status", auth, booking.updateStatus);

module.exports = router;