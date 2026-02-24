const OpenAI = require("openai");
const { pool } = require("../utils/db");

function fmtMoney(v) {
  return `$${Number(v || 0).toFixed(2)}`;
}

function detectIntent(question) {
  const q = String(question || "").toLowerCase();
  if (q.includes("3-step payment plan") || q.includes("three step payment plan")) {
    return "plan_3step";
  }
  if (
    q.includes("which overdue bills are most urgent") ||
    (q.includes("overdue") && q.includes("urgent")) ||
    (q.includes("which") && q.includes("overdue") && q.includes("bill"))
  ) {
    return "pay_priority";
  }
  if (
    q.includes("what is increasing my spending") ||
    q.includes("increasing my spending the most") ||
    q.includes("largest spend")
  ) {
    return "spend_driver";
  }
  if (
    q.includes("what can i postpone safely") ||
    q.includes("postpone safely") ||
    q.includes("postpone")
  ) {
    return "postpone_plan";
  }
  if (
    q.includes("pay first") ||
    q.includes("which bill") ||
    q.includes("priority") ||
    q.includes("3-step payment plan")
  ) {
    return "pay_priority";
  }
  if (
    q.includes("reduce") ||
    q.includes("save") ||
    q.includes("cut") ||
    q.includes("postpone") ||
    q.includes("spending")
  ) {
    return "reduce_spend";
  }
  if (q.includes("risk") || q.includes("miss") || q.includes("overdue") || q.includes("late")) return "risk_check";
  if (q.includes("next 7 days") || q.includes("keep ready") || q.includes("how much should i keep")) return "cash_ready";
  if (q.includes("overdue bills are most urgent")) return "pay_priority";
  return "unsupported";
}

async function buildFinanceSummary(userId) {
  const [openCommitments, dueSoon, overdue, topCategories] = await Promise.all([
    pool.query(
      `SELECT
        (
          COALESCE((SELECT SUM(amount)::float FROM bills WHERE user_id=$1 AND status='unpaid'),0) +
          COALESCE((SELECT SUM(amount)::float FROM subscriptions WHERE user_id=$1 AND status='active'),0)
        ) AS total`,
      [userId]
    ),
    pool.query(
      `WITH subscription_due AS (
        SELECT
          s.name,
          s.amount,
          (s.renewal_date + (g.n || ' months')::interval)::date AS due_on,
          'subscription'::text AS type
        FROM subscriptions s
        JOIN LATERAL (
          SELECT n
          FROM generate_series(0, 120) n
          WHERE (s.renewal_date + (n || ' months')::interval)::date >= CURRENT_DATE
          ORDER BY n
          LIMIT 1
        ) g ON TRUE
        WHERE s.user_id=$1 AND s.status='active'
      )
      SELECT * FROM (
        SELECT name, amount::float AS amount, due_date AS due_on, 'bill'::text AS type
        FROM bills
        WHERE user_id=$1 AND status='unpaid' AND due_date <= CURRENT_DATE + INTERVAL '7 days'
        UNION ALL
        SELECT name, amount::float AS amount, due_on, type
        FROM subscription_due
        WHERE due_on <= CURRENT_DATE + INTERVAL '7 days'
      ) x
      ORDER BY due_on ASC
      LIMIT 6`,
      [userId]
    ),
    pool.query(
      `SELECT name, amount::float AS amount, due_date AS due_on
       FROM bills
       WHERE user_id=$1 AND status='unpaid' AND due_date < CURRENT_DATE
       ORDER BY due_date ASC
       LIMIT 6`,
      [userId]
    ),
    pool.query(
      `SELECT category, COALESCE(SUM(amount),0)::float AS total
       FROM bills
       WHERE user_id=$1
       GROUP BY category
       ORDER BY total DESC
       LIMIT 3`,
      [userId]
    )
  ]);

  return {
    openCommitments: Number(openCommitments.rows[0].total || 0),
    dueSoon: dueSoon.rows.map((x) => ({
      name: x.name,
      type: x.type,
      amount: Number(x.amount),
      dueOn: new Date(x.due_on).toISOString().slice(0, 10)
    })),
    overdueBills: overdue.rows.map((x) => ({
      name: x.name,
      amount: Number(x.amount),
      dueOn: new Date(x.due_on).toISOString().slice(0, 10)
    })),
    topCategories: topCategories.rows.map((x) => ({ category: x.category, total: Number(x.total) }))
  };
}

function fallbackReply(summary, question) {
  const intent = detectIntent(question);
  const dueSoonTotal = summary.dueSoon.reduce((acc, item) => acc + Number(item.amount), 0);
  const overdueTotal = summary.overdueBills.reduce((acc, item) => acc + Number(item.amount), 0);
  const topCategory = summary.topCategories[0];
  const dueSoonSorted = [...summary.dueSoon].sort((a, b) => new Date(a.dueOn) - new Date(b.dueOn));

  if (intent === "unsupported") {
    return "Please choose one of the suggested finance questions below so I can give a useful answer.";
  }

  if (intent === "cash_ready") {
    const nextDue = dueSoonSorted[0];
    return [
      `Keep ${fmtMoney(dueSoonTotal)} ready for the next 7 days.`,
      nextDue
        ? `Earliest due is ${nextDue.name} (${nextDue.type}) on ${nextDue.dueOn} for ${fmtMoney(nextDue.amount)}.`
        : "No payment is due in the next 7 days.",
      summary.overdueBills.length
        ? `Also clear overdue bills worth ${fmtMoney(overdueTotal)} to avoid extra penalties.`
        : "No overdue bills right now."
    ].join(" ");
  }

  if (intent === "plan_3step") {
    const steps = [];
    if (summary.overdueBills.length) {
      const first = summary.overdueBills[0];
      steps.push(`Step 1: Clear ${first.name} first (${fmtMoney(first.amount)}, due ${first.dueOn}) because it is overdue and highest risk.`);
    } else if (dueSoonSorted.length) {
      const first = dueSoonSorted[0];
      steps.push(`Step 1: Pay ${first.name} (${first.type}) first, due ${first.dueOn}, to avoid it becoming overdue.`);
    } else {
      steps.push("Step 1: No urgent dues this week, so review upcoming dates and lock a payment calendar.");
    }

    const reserveAmount = Math.max(0, dueSoonTotal);
    steps.push(`Step 2: Keep ${fmtMoney(reserveAmount)} ready to cover all payments due in the next 7 days.`);

    if (summary.overdueBills.length > 1 || dueSoonSorted.length > 1) {
      const next = dueSoonSorted[0];
      steps.push(
        next
          ? `Step 3: After Step 1, pay the next due item (${next.name} on ${next.dueOn}) and keep reminders enabled so nothing slips.`
          : "Step 3: After clearing overdue dues, turn on reminders and review again in 2 days."
      );
    } else {
      steps.push("Step 3: If any amount is left, keep it as a small buffer so next cycle payments do not get delayed.");
    }

    return steps.join("\n");
  }

  if (intent === "spend_driver") {
    if (!topCategory) {
      return "I need a few more bill entries to identify what is driving your spending most. Add more categorized bills and I will show the strongest cost driver.";
    }
    return `Your current spending is being driven most by ${topCategory.category}, which totals ${fmtMoney(topCategory.total)} so far. To bring this down next month, prioritize reducing this category first because it will create the biggest impact compared with smaller categories.`;
  }

  if (intent === "postpone_plan") {
    const dueSoonUnpaid = dueSoonSorted.filter((x) => x.type === "bill");
    const nextCritical = dueSoonUnpaid[0];
    if (!nextCritical && !summary.overdueBills.length) {
      return "You do not have an immediate high-risk due right now, so you can postpone non-essential spending this week. Keep reminders active and review again after your next bill gets closer.";
    }
    return `Postpone optional purchases, but do not postpone overdue bills or near-term essentials. ${
      summary.overdueBills.length
        ? `You already have overdue bills worth ${fmtMoney(overdueTotal)}, so clear those first to avoid extra charges.`
        : ""
    } ${nextCritical ? `Your next critical bill is ${nextCritical.name} due ${nextCritical.dueOn}, so keep funds ready for that before anything discretionary.` : ""}`.trim();
  }

  if (intent === "pay_priority") {
    if (summary.overdueBills.length) {
      const first = summary.overdueBills[0];
      return `Pay ${first.name} first because it is overdue (due ${first.dueOn}) and adds the highest risk right now. Your total overdue amount is ${fmtMoney(overdueTotal)} across ${summary.overdueBills.length} bill(s), so clearing this first will reduce penalty risk before handling upcoming dues.`;
    }
    if (dueSoonSorted.length) {
      const next = dueSoonSorted[0];
      return `Start with ${next.name} (${next.type}), due on ${next.dueOn} for ${fmtMoney(next.amount)}. Overall, keep ${fmtMoney(dueSoonTotal)} ready for upcoming payments in the next 7 days so you can stay on track without delays.`;
    }
    return "You have no overdue or near-term dues right now, so you can prioritize saving and prepare for the next billing cycle.";
  }

  if (intent === "reduce_spend") {
    const categoryLine = topCategory
      ? `Your highest spending category is ${topCategory.category} at ${fmtMoney(topCategory.total)}, so reducing this first will give the strongest savings effect.`
      : "Add more categorized bills so I can identify the strongest savings target.";
    return `To reduce next month's expenses, first control your largest cost bucket and avoid new optional spends until dues are stabilized. ${categoryLine} ${
      summary.dueSoon.length
        ? `Also keep ${fmtMoney(dueSoonTotal)} ready for the next 7 days so late fees do not increase your total cost.`
        : ""
    } Consider pausing or downgrading one low-value subscription this cycle and redirecting that amount to dues.`;
  }

  if (intent === "risk_check") {
    const riskScore = (summary.overdueBills.length ? 2 : 0) + (summary.dueSoon.length >= 3 ? 1 : 0);
    const level = riskScore >= 2 ? "High" : riskScore === 1 ? "Medium" : "Low";
    return `Your current missed-payment risk is ${level}. ${
      summary.overdueBills.length
        ? `You have ${summary.overdueBills.length} overdue bill(s) totaling ${fmtMoney(overdueTotal)}, which is the main risk driver.`
        : "You have no overdue bills right now."
    } ${
      summary.dueSoon.length
        ? `You also have ${summary.dueSoon.length} payment(s) due in the next 7 days totaling ${fmtMoney(dueSoonTotal)}.`
        : "There are no dues in the next 7 days."
    } Focus on clearing overdue items first and keep reminder alerts active for upcoming dates.`;
  }

  return `Your open commitments are ${fmtMoney(summary.openCommitments)}. ${
    summary.dueSoon.length
      ? `In the next 7 days, you have ${summary.dueSoon.length} payment(s) totaling ${fmtMoney(dueSoonTotal)}.`
      : "You have no payments due in the next 7 days."
  } ${
    summary.overdueBills.length
      ? `You also have overdue bills totaling ${fmtMoney(overdueTotal)}.`
      : "You currently have no overdue bills."
  } ${topCategory ? `Your largest spend category is ${topCategory.category} (${fmtMoney(topCategory.total)}).` : ""}`.trim();
}

async function chat(req, res) {
  const { message, history = [] } = req.body;
  if (!message || typeof message !== "string") {
    return res.status(400).json({ message: "Chat message is required" });
  }

  try {
    const summary = await buildFinanceSummary(req.user.userId);
    const intent = detectIntent(message);
    if (intent === "unsupported") {
      return res.json({ reply: fallbackReply(summary, message), source: "fallback" });
    }
    const apiKey = process.env.OPENAI_API_KEY;
    const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";

    if (!apiKey) {
      return res.json({ reply: fallbackReply(summary, message), source: "fallback" });
    }

    const client = new OpenAI({ apiKey });
    const compactHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((h) => `${h.role === "assistant" ? "Assistant" : "User"}: ${String(h.content || "").slice(0, 300)}`)
          .join("\n")
      : "";

    const prompt = [
      "You are DueFlow Finance Assistant.",
      "Provide concise, practical money-planning help based only on the supplied summary and the user's exact question.",
      "Answer must be specific to the question intent and not repeat generic boilerplate.",
      "Respond in 2-4 short paragraphs, not bullet points or numbered lists.",
      "Different question intents must produce clearly different answers.",
      "If user asks outside the provided data, say what is missing and suggest the next best action.",
      "",
      "FINANCE SUMMARY:",
      JSON.stringify(summary),
      "",
      compactHistory ? `RECENT CHAT:\n${compactHistory}` : "",
      `USER QUESTION: ${message}`
    ]
      .filter(Boolean)
      .join("\n");

    const timeoutMs = Number(process.env.OPENAI_CHAT_TIMEOUT_MS || 3000);
    const responsePromise = client.responses.create({
      model,
      input: prompt,
      temperature: 0.3,
      max_output_tokens: 320
    });
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("chat_timeout")), timeoutMs));
    const response = await Promise.race([responsePromise, timeoutPromise]);
    const reply = (response.output_text || "").trim();

    if (!reply) {
      return res.json({ reply: fallbackReply(summary, message), source: "fallback" });
    }
    return res.json({ reply, source: "openai" });
  } catch (_error) {
    const summary = await buildFinanceSummary(req.user.userId).catch(() => null);
    const reply = summary ? fallbackReply(summary, message) : "I could not load your finance data right now. Please try again.";
    return res.json({ reply, source: "fallback" });
  }
}

module.exports = { chat };
