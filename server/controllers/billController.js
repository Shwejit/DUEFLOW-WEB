const { pool } = require("../utils/db");

function normalizeFrequency(isRecurring, frequency) {
  if (!isRecurring) return null;
  return frequency === "yearly" ? "yearly" : "monthly";
}

function normalizeReminderDays(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 3;
  if (parsed < 0) return 0;
  if (parsed > 3) return 3;
  return parsed;
}

function getNextDueDate(dueDate, frequency) {
  const base = new Date(dueDate);
  if (frequency === "yearly") {
    base.setFullYear(base.getFullYear() + 1);
  } else {
    base.setMonth(base.getMonth() + 1);
  }
  return base.toISOString().slice(0, 10);
}

async function listBills(req, res) {
  try {
    const { month, status, search } = req.query;
    const values = [req.user.userId];
    const where = ["user_id = $1"];

    if (status) { values.push(status); where.push(`status = $${values.length}`); }
    if (search) { values.push(`%${search}%`); where.push(`LOWER(name) LIKE LOWER($${values.length})`); }
    if (month) { values.push(month); where.push(`TO_CHAR(due_date, 'YYYY-MM') = $${values.length}`); }

    const result = await pool.query(`SELECT * FROM bills WHERE ${where.join(" AND ")} ORDER BY due_date ASC`, values);
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function createBill(req, res) {
  const { name, amount, category, due_date, reminder_days, payment_method, is_recurring, frequency } = req.body;
  try {
    const recurring = Boolean(is_recurring);
    const normalizedFrequency = normalizeFrequency(recurring, frequency);
    const normalizedReminderDays = normalizeReminderDays(reminder_days);
    const result = await pool.query(
      `INSERT INTO bills (user_id, name, amount, category, due_date, reminder_days, payment_method, is_recurring, frequency) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [req.user.userId, name, amount, category, due_date, normalizedReminderDays, payment_method || null, recurring, normalizedFrequency]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function updateBill(req, res) {
  const { id } = req.params;
  const { name, amount, category, due_date, reminder_days, payment_method, is_recurring, frequency, status } = req.body;
  try {
    const recurring = Boolean(is_recurring);
    const normalizedFrequency = normalizeFrequency(recurring, frequency);
    const normalizedReminderDays = normalizeReminderDays(reminder_days);
    const result = await pool.query(
      `UPDATE bills SET name=$1, amount=$2, category=$3, due_date=$4, reminder_days=$5, payment_method=$6, is_recurring=$7, frequency=$8, status=$9 WHERE id=$10 AND user_id=$11 RETURNING *`,
      [name, amount, category, due_date, normalizedReminderDays, payment_method || null, recurring, normalizedFrequency, status, id, req.user.userId]
    );
    if (!result.rows.length) return res.status(404).json({ message: "Bill not found" });
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function deleteBill(req, res) {
  const { id } = req.params;
  try {
    const result = await pool.query("DELETE FROM bills WHERE id=$1 AND user_id=$2 RETURNING id", [id, req.user.userId]);
    if (!result.rows.length) return res.status(404).json({ message: "Bill not found" });
    return res.json({ message: "Deleted" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function markBillPaid(req, res) {
  const { id } = req.params;
  const { amount } = req.body;
  try {
    const billResult = await pool.query(
      "UPDATE bills SET status='paid' WHERE id=$1 AND user_id=$2 AND status!='paid' RETURNING *",
      [id, req.user.userId]
    );
    if (!billResult.rows.length) return res.status(400).json({ message: "Bill already paid or not found" });
    const bill = billResult.rows[0];
    await pool.query("INSERT INTO payments_history (bill_id, paid_on, amount) VALUES ($1, NOW(), $2)", [bill.id, amount || bill.amount]);

    if (bill.is_recurring) {
      const nextDueDate = getNextDueDate(bill.due_date, bill.frequency);
      const duplicate = await pool.query(
        `SELECT id FROM bills
         WHERE user_id=$1 AND name=$2 AND due_date=$3 AND is_recurring=true AND status='unpaid'
         LIMIT 1`,
        [req.user.userId, bill.name, nextDueDate]
      );

      if (!duplicate.rows.length) {
        await pool.query(
          `INSERT INTO bills (
            user_id, name, amount, category, due_date, reminder_days, payment_method, is_recurring, frequency, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8,'unpaid')`,
          [
            req.user.userId,
            bill.name,
            bill.amount,
            bill.category,
            nextDueDate,
            bill.reminder_days,
            bill.payment_method,
            bill.frequency || "monthly"
          ]
        );
      }
    }

    return res.json(bill);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

async function markBillUnpaid(req, res) {
  const { id } = req.params;
  try {
    const result = await pool.query(
      "UPDATE bills SET status='unpaid' WHERE id=$1 AND user_id=$2 RETURNING *",
      [id, req.user.userId]
    );
    if (!result.rows.length) return res.status(404).json({ message: "Bill not found" });
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

module.exports = { listBills, createBill, updateBill, deleteBill, markBillPaid, markBillUnpaid };
