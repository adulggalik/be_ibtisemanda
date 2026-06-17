const router = require("express").Router();
const auth = require("../middleware/auth");
const c = require("../controllers/pengeluaranController");

router.post("/", auth, c.create);
module.exports = router;
