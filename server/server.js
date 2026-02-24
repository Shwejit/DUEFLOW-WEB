const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const cron = require("node-cron");

const authRoutes = require("./routes/authRoutes");
const billRoutes = require("./routes/billRoutes");
const subscriptionRoutes = require("./routes/subscriptionRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const chatRoutes = require("./routes/chatRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const { runDailyReminderJob } = require("./utils/reminderJob");

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/bills", billRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);

cron.schedule("0 8 * * *", async () => {
  await runDailyReminderJob();
});

// Run reminder check hourly so users don't miss reminders if server starts after 8 AM.
cron.schedule("0 * * * *", async () => {
  await runDailyReminderJob();
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`DueFlow API running on port ${PORT}`);
  runDailyReminderJob().catch(() => {});
});
