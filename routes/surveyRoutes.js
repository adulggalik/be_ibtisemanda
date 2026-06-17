const router = require("express").Router();
const auth = require("../middleware/auth");
const c = require("../controllers/surveyController");

router.post("/", auth, c.create);
module.exports = router;
