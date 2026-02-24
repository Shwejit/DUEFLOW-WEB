const { pool } = require("../utils/db");

function addCycle(dateValue, billingCycle) {
  const d = new Date(dateValue);
  if (billingCycle === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

async function processAutoPaySubscriptions(userId) {
  const result = await pool.query(
    `SELECT id, renewal_date, billing_cycle
     FROM subscriptions
     WHERE user_id=$1 AND status='active' AND is_autopay=true`,
    [userId]
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const sub of result.rows) {
    let nextDate = sub.renewal_date;
    let changed = false;
    while (new Date(nextDate) <= today) {
      nextDate = addCycle(nextDate, sub.billing_cycle || "monthly");
      changed = true;
    }
    if (changed) {
      await pool.query(
        "UPDATE subscriptions SET renewal_date=$1 WHERE id=$2 AND user_id=$3",
        [nextDate, sub.id, userId]
      );
    }
  }
}

async function listSubscriptions(req, res) {
  try {
    await processAutoPaySubscriptions(req.user.userId);
    const result = await pool.query("SELECT * FROM subscriptions WHERE user_id=$1 ORDER BY renewal_date ASC", [req.user.userId]);
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function createSubscription(req, res) {
  const { name, amount, renewal_date, status, is_autopay, billing_cycle } = req.body;
  try {
    const cycle = billing_cycle === "yearly" ? "yearly" : "monthly";
    const result = await pool.query(
      `INSERT INTO subscriptions (user_id, name, amount, renewal_date, last_used_date, status, is_autopay, billing_cycle)
       VALUES ($1,$2,$3,$4,CURRENT_DATE,$5,$6,$7) RETURNING *`,
      [req.user.userId, name, amount, renewal_date, status || "active", Boolean(is_autopay), cycle]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function updateSubscription(req, res) {
  const { id } = req.params;
  const { name, amount, renewal_date, status, is_autopay, billing_cycle } = req.body;
  try {
    const cycle = billing_cycle === "yearly" ? "yearly" : "monthly";
    const result = await pool.query(
      `UPDATE subscriptions
       SET name=$1, amount=$2, renewal_date=$3, status=$4, is_autopay=$5, billing_cycle=$6
       WHERE id=$7 AND user_id=$8 RETURNING *`,
      [name, amount, renewal_date, status, Boolean(is_autopay), cycle, id, req.user.userId]
    );
    if (!result.rows.length) return res.status(404).json({ message: "Subscription not found" });
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function deleteSubscription(req, res) {
  const { id } = req.params;
  try {
    const result = await pool.query("DELETE FROM subscriptions WHERE id=$1 AND user_id=$2 RETURNING id", [id, req.user.userId]);
    if (!result.rows.length) return res.status(404).json({ message: "Subscription not found" });
    return res.json({ message: "Deleted" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function paySubscription(req, res) {
  const { id } = req.params;
  try {
    await processAutoPaySubscriptions(req.user.userId);
    const result = await pool.query(
      "SELECT * FROM subscriptions WHERE id=$1 AND user_id=$2",
      [id, req.user.userId]
    );
    if (!result.rows.length) return res.status(404).json({ message: "Subscription not found" });
    const sub = result.rows[0];

    const today = new Date();
    let nextDate = sub.renewal_date;
    while (new Date(nextDate) <= today) {
      nextDate = addCycle(nextDate, sub.billing_cycle || "monthly");
    }

    const updated = await pool.query(
      "UPDATE subscriptions SET renewal_date=$1 WHERE id=$2 AND user_id=$3 RETURNING *",
      [nextDate, id, req.user.userId]
    );
    return res.json(updated.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

module.exports = { listSubscriptions, createSubscription, updateSubscription, deleteSubscription, paySubscription };
