const express = require("express");
const { savePushSubscription, unsubscribePush, getPushStatus } = require("../controllers/notificationController");
const { authMiddleware } = require("../middlewares/authMiddleware");
const router = express.Router();
router.use(authMiddleware);
router.post("/subscribe", savePushSubscription);
router.post("/unsubscribe", unsubscribePush);
router.get("/status", getPushStatus);
module.exports = router;
