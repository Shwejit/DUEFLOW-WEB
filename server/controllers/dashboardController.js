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
      await pool.query("UPDATE subscriptions SET renewal_date=$1 WHERE id=$2 AND user_id=$3", [
        nextDate,
        sub.id,
        userId
      ]);
    }
  }
}

async function getDashboard(req, res) {
  const userId = req.user.userId;
  try {
    await processAutoPaySubscriptions(userId);
    const [dueThisWeek, unpaidTotal, upcomingReminders, nextUpcomingPayment, nextReminder, monthlyTotals] = await Promise.all([
      pool.query(
        `WITH subscription_due AS (
          SELECT
            s.id,
            s.name,
            s.amount,
            (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (g.n || ' years')::interval)::date
                ELSE (s.renewal_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on,
            'subscription'::text AS type,
            FALSE AS is_overdue
          FROM subscriptions s
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (n || ' years')::interval)::date
                ELSE (s.renewal_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE s.user_id=$1 AND s.status='active'
        )
        SELECT * FROM (
          SELECT id, name, amount, due_date AS due_on, 'bill' AS type, (due_date < CURRENT_DATE) AS is_overdue
          FROM bills
          WHERE user_id=$1 AND status='unpaid' AND due_date <= CURRENT_DATE + INTERVAL '7 days'
          UNION ALL
          SELECT id, name, amount, due_on, type, is_overdue
          FROM subscription_due
          WHERE due_on BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days'
        ) x
        ORDER BY is_overdue DESC, due_on ASC`,
        [userId]
      ),
      pool.query(
        `SELECT
          (
            COALESCE((SELECT SUM(amount)::float FROM bills WHERE user_id=$1 AND status='unpaid'),0) +
            COALESCE((SELECT SUM(amount)::float FROM subscriptions WHERE user_id=$1 AND status='active'),0)
          ) AS total`,
        [userId]
      ),
      pool.query(
        `WITH recurring_bill_due AS (
          SELECT
            b.id,
            b.name,
            b.amount,
            b.reminder_days,
            (
              CASE
                WHEN b.frequency = 'yearly'
                  THEN (b.due_date + (g.n || ' years')::interval)::date
                ELSE (b.due_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on
          FROM bills b
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN b.frequency = 'yearly'
                  THEN (b.due_date + (n || ' years')::interval)::date
                ELSE (b.due_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE b.user_id=$1 AND b.status='unpaid' AND b.is_recurring=true
        ),
        subscription_due AS (
          SELECT
            s.id,
            s.name,
            (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (g.n || ' years')::interval)::date
                ELSE (s.renewal_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on
          FROM subscriptions s
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (n || ' years')::interval)::date
                ELSE (s.renewal_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE s.user_id=$1 AND s.status='active'
        )
        SELECT * FROM (
          SELECT
            name,
            due_date AS due_on,
            GREATEST((due_date - (reminder_days || ' days')::interval)::date, CURRENT_DATE) AS notify_on,
            'bill' AS type,
            FALSE AS is_recurring_cycle
          FROM bills
          WHERE user_id=$1 AND status='unpaid' AND COALESCE(is_recurring,false)=false
          UNION ALL
          SELECT
            name,
            due_on,
            GREATEST((due_on - (reminder_days || ' days')::interval)::date, CURRENT_DATE) AS notify_on,
            'bill' AS type,
            TRUE AS is_recurring_cycle
          FROM recurring_bill_due
          UNION ALL
          SELECT
            name,
            due_on,
            GREATEST((due_on - INTERVAL '3 days')::date, CURRENT_DATE) AS notify_on,
            'subscription' AS type,
            FALSE AS is_recurring_cycle
          FROM subscription_due
        ) r
        WHERE due_on >= CURRENT_DATE
          AND notify_on >= CURRENT_DATE
          AND notify_on <= CURRENT_DATE + INTERVAL '30 days'
        ORDER BY notify_on ASC
        LIMIT 5`,
        [userId]
      ),
      pool.query(
        `WITH recurring_bill_due AS (
          SELECT
            b.id,
            b.name,
            b.amount,
            (
              CASE
                WHEN b.frequency = 'yearly'
                  THEN (b.due_date + (g.n || ' years')::interval)::date
                ELSE (b.due_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on
          FROM bills b
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN b.frequency = 'yearly'
                  THEN (b.due_date + (n || ' years')::interval)::date
                ELSE (b.due_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE b.user_id=$1 AND b.status='unpaid' AND b.is_recurring=true
        ),
        subscription_due AS (
          SELECT
            s.id,
            s.name,
            s.amount,
            (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (g.n || ' years')::interval)::date
                ELSE (s.renewal_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on,
            'subscription'::text AS type
          FROM subscriptions s
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (n || ' years')::interval)::date
                ELSE (s.renewal_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE s.user_id=$1 AND s.status='active'
        )
        SELECT * FROM (
          SELECT id, name, amount, due_date AS due_on, 'bill' AS type
          FROM bills
          WHERE user_id=$1 AND status='unpaid' AND due_date >= CURRENT_DATE AND COALESCE(is_recurring,false)=false
          UNION ALL
          SELECT id, name, amount, due_on, 'bill' AS type
          FROM recurring_bill_due
          UNION ALL
          SELECT id, name, amount, due_on, type
          FROM subscription_due
        ) x
        ORDER BY due_on ASC
        LIMIT 1`,
        [userId]
      ),
      pool.query(
        `WITH recurring_bill_due AS (
          SELECT
            b.name,
            b.reminder_days,
            (
              CASE
                WHEN b.frequency = 'yearly'
                  THEN (b.due_date + (g.n || ' years')::interval)::date
                ELSE (b.due_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on
          FROM bills b
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN b.frequency = 'yearly'
                  THEN (b.due_date + (n || ' years')::interval)::date
                ELSE (b.due_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE b.user_id=$1 AND b.status='unpaid' AND b.is_recurring=true
        ),
        subscription_due AS (
          SELECT
            s.name,
            (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (g.n || ' years')::interval)::date
                ELSE (s.renewal_date + (g.n || ' months')::interval)::date
              END
            ) AS due_on
          FROM subscriptions s
          JOIN LATERAL (
            SELECT n
            FROM generate_series(0, 120) n
            WHERE (
              CASE
                WHEN s.billing_cycle = 'yearly'
                  THEN (s.renewal_date + (n || ' years')::interval)::date
                ELSE (s.renewal_date + (n || ' months')::interval)::date
              END
            ) >= CURRENT_DATE
            ORDER BY n
            LIMIT 1
          ) g ON TRUE
          WHERE s.user_id=$1 AND s.status='active'
        )
        SELECT * FROM (
          SELECT
            name,
            due_date AS due_on,
            GREATEST((due_date - (reminder_days || ' days')::interval)::date, CURRENT_DATE) AS notify_on,
            'bill' AS type,
            FALSE AS is_recurring_cycle
          FROM bills
          WHERE user_id=$1 AND status='unpaid' AND COALESCE(is_recurring,false)=false
          UNION ALL
          SELECT
            name,
            due_on,
            GREATEST((due_on - (reminder_days || ' days')::interval)::date, CURRENT_DATE) AS notify_on,
            'bill' AS type,
            TRUE AS is_recurring_cycle
          FROM recurring_bill_due
          UNION ALL
          SELECT
            name,
            due_on,
            GREATEST((due_on - INTERVAL '3 days')::date, CURRENT_DATE) AS notify_on,
            'subscription' AS type,
            FALSE AS is_recurring_cycle
          FROM subscription_due
        ) r
        WHERE due_on >= CURRENT_DATE
          AND notify_on >= CURRENT_DATE
          AND notify_on <= CURRENT_DATE + INTERVAL '30 days'
        ORDER BY notify_on ASC
        LIMIT 1`,
        [userId]
      ),
      pool.query(
        `SELECT month, COALESCE(SUM(total),0)::float AS total
        FROM (
          SELECT TO_CHAR(due_date, 'YYYY-MM') AS month, amount::float AS total
          FROM bills
          WHERE user_id=$1
          UNION ALL
          SELECT TO_CHAR(renewal_date, 'YYYY-MM') AS month, amount::float AS total
          FROM subscriptions
          WHERE user_id=$1 AND status='active'
        ) m
        GROUP BY month
        ORDER BY month ASC`,
        [userId]
      )
    ]);
    return res.json({
      dueThisWeek: dueThisWeek.rows,
      unpaidTotal: unpaidTotal.rows[0].total,
      upcomingReminders: upcomingReminders.rows,
      nextUpcomingPayment: nextUpcomingPayment.rows[0] || null,
      nextReminder: nextReminder.rows[0] || null,
      monthlyTotals: monthlyTotals.rows
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

module.exports = { getDashboard };
