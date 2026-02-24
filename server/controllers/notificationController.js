const { pool } = require("../utils/db");

async function savePushSubscription(req, res) {
  const { endpoint, p256dh, auth } = req.body;
  if (!endpoint || !p256dh || !auth) return res.status(400).json({ message: "Invalid subscription" });

  try {
    await pool.query(`INSERT INTO notifications (user_id, type, endpoint, p256dh, auth) VALUES ($1, 'push_subscription', $2, $3, $4)`, [req.user.userId, endpoint, p256dh, auth]);
    return res.status(201).json({ message: "Subscription saved" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function unsubscribePush(req, res) {
  const { endpoint } = req.body;
  if (!endpoint) return res.status(400).json({ message: "Endpoint is required" });
  try {
    await pool.query(
      "DELETE FROM notifications WHERE user_id=$1 AND type='push_subscription' AND endpoint=$2",
      [req.user.userId, endpoint]
    );
    return res.json({ message: "Subscription removed" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function getPushStatus(req, res) {
  try {
    const result = await pool.query(
      "SELECT COUNT(*)::int AS count FROM notifications WHERE user_id=$1 AND type='push_subscription'",
      [req.user.userId]
    );
    return res.json({ enabled: Number(result.rows[0].count || 0) > 0 });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

module.exports = { savePushSubscription, unsubscribePush, getPushStatus };
