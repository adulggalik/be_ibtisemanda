const express = require("express");
const router = express.Router();

const auth = require("../middleware/auth");
const userController = require("../controllers/userController");

router.use(auth);

router.get("/", userController.getUsers);
router.post("/", userController.createUser);
router.put("/:id/status", userController.updateStatusUser);
router.put("/:id/password", userController.resetPasswordUser);
router.delete("/:id", userController.deleteUser);

module.exports = router;