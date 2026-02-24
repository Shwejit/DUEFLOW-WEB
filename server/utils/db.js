require("dotenv").config();
const { Pool, types } = require("pg");

// Keep SQL DATE values as calendar-date strings (YYYY-MM-DD) to avoid timezone drift in API JSON.
types.setTypeParser(1082, (value) => value);

function normalizedConnectionString(raw) {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    url.searchParams.delete("sslmode");
    url.searchParams.delete("ssl");
    return url.toString();
  } catch (_err) {
    return raw;
  }
}

const connectionString = normalizedConnectionString(process.env.DATABASE_URL);

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

module.exports = { pool };
