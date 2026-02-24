const webpush = require("web-push");
const { pool } = require("./db");

function initWebPush() {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  return true;
}

function toUtcDateOnly(value) {
  const d = new Date(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dayDiffFromToday(dateValue) {
  const target = toUtcDateOnly(dateValue);
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

async function getPushSubscriptions(userId) {
  const subs = await pool.query(
    `SELECT endpoint, p256dh, auth
     FROM notifications
     WHERE user_id=$1 AND type='push_subscription'`,
    [userId]
  );
  return subs.rows;
}

async function alreadySent(userId, reminderType) {
  const result = await pool.query(
    `SELECT 1
     FROM notifications
     WHERE user_id=$1 AND type=$2
     LIMIT 1`,
    [userId, reminderType]
  );
  return result.rows.length > 0;
}

async function sendPushToUser(userId, payload) {
  const subs = await getPushSubscriptions(userId);
  for (const sub of subs) {
    const subscription = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
    try {
      await webpush.sendNotification(subscription, payload);
    } catch (_err) {}
  }
}

async function runDailyReminderJob() {
  const enabled = initWebPush();
  if (!enabled) return;

  const dueBills = await pool.query(
    `SELECT b.id, b.user_id, b.name, b.due_date, COALESCE(b.reminder_days, 3) AS reminder_days
     FROM bills b
     WHERE b.status='unpaid'`
  );

  for (const bill of dueBills.rows) {
    const diff = dayDiffFromToday(bill.due_date);
    if (diff < 0 || diff > Number(bill.reminder_days)) continue;

    const reminderType = `reminder_sent_bill_${bill.id}_${bill.due_date}_${diff}`;
    if (await alreadySent(bill.user_id, reminderType)) continue;

    const dueText = diff === 0 ? "today" : `in ${diff} day(s)`;
    const payload = JSON.stringify({ title: "DueFlow Reminder", body: `${bill.name} (bill) is due ${dueText}.` });
    await sendPushToUser(bill.user_id, payload);
    await pool.query(
      `INSERT INTO notifications (user_id, bill_id, type, sent_at)
       VALUES ($1, $2, $3, NOW())`,
      [bill.user_id, bill.id, reminderType]
    );
  }

  // Subscriptions: remind for active manual-pay subscriptions (2, 1 and 0 days before due)
  const dueSubscriptions = await pool.query(
    `WITH subscription_due AS (
      SELECT
        s.id,
        s.user_id,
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
      WHERE s.status='active' AND COALESCE(s.is_autopay, false)=false
    )
    SELECT id, user_id, name, due_on
    FROM subscription_due`
  );

  for (const sub of dueSubscriptions.rows) {
    const diff = dayDiffFromToday(sub.due_on);
    if (![2, 1, 0].includes(diff)) continue;

    const reminderType = `reminder_sent_subscription_${sub.id}_${sub.due_on}_${diff}`;
    if (await alreadySent(sub.user_id, reminderType)) continue;

    const dueText = diff === 0 ? "today" : `in ${diff} day(s)`;
    const payload = JSON.stringify({ title: "DueFlow Reminder", body: `${sub.name} (subscription) renews ${dueText}.` });
    await sendPushToUser(sub.user_id, payload);
    await pool.query(
      `INSERT INTO notifications (user_id, type, sent_at)
       VALUES ($1, $2, NOW())`,
      [sub.user_id, reminderType]
    );
  }
}

module.exports = { runDailyReminderJob };
