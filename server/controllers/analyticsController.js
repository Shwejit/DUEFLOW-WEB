const { pool } = require("../utils/db");

async function getAnalytics(req, res) {
  const userId = req.user.userId;
  try {
    const [monthlyTrend, paidVsUnpaid, paidUnpaidItems] = await Promise.all([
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
         ) x
         GROUP BY month
         ORDER BY month ASC`,
        [userId]
      ),
      pool.query(
        `SELECT status, SUM(count_value)::int AS count
         FROM (
           SELECT status, COUNT(*)::int AS count_value
           FROM bills
           WHERE user_id=$1
           GROUP BY status
           UNION ALL
           SELECT 'unpaid'::text AS status, COUNT(*)::int AS count_value
           FROM subscriptions
           WHERE user_id=$1 AND status='active'
         ) x
         GROUP BY status`,
        [userId]
      ),
      pool.query(
        `SELECT
           status,
           name,
           amount,
           due_on,
           type,
           paid_on
         FROM (
           SELECT
             b.status,
             b.name,
             b.amount::float AS amount,
             b.due_date::date AS due_on,
             'bill'::text AS type,
             last_pay.paid_on
           FROM bills b
           LEFT JOIN LATERAL (
             SELECT ph.paid_on
             FROM payments_history ph
             WHERE ph.bill_id = b.id
             ORDER BY ph.paid_on DESC
             LIMIT 1
           ) last_pay ON TRUE
           WHERE b.user_id = $1

           UNION ALL

           SELECT
             'unpaid'::text AS status,
             s.name,
             s.amount::float AS amount,
             s.renewal_date::date AS due_on,
             'subscription'::text AS type,
             NULL::timestamp AS paid_on
           FROM subscriptions s
           WHERE s.user_id = $1 AND s.status = 'active'
         ) items
         ORDER BY status ASC, due_on ASC, name ASC`,
        [userId]
      )
    ]);
    return res.json({
      monthlyTrend: monthlyTrend.rows,
      paidVsUnpaid: paidVsUnpaid.rows,
      paidUnpaidItems: paidUnpaidItems.rows
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

module.exports = { getAnalytics };
