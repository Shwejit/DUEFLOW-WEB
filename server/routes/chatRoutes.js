const express = require("express");
const { chat } = require("../controllers/chatController");
const { authMiddleware } = require("../middlewares/authMiddleware");

const router = express.Router();
router.use(authMiddleware);
router.post("/", chat);

module.exports = router;

