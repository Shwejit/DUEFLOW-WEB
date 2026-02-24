require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { pool } = require("../utils/db");

(async () => {
  try {
    const sql = fs.readFileSync(path.join(__dirname, "../models/schema.sql"), "utf8");
    await pool.query(sql);
    console.log("Database schema created successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Failed to setup DB:", error.message || error);
    if (error && error.code) {
      console.error("Code:", error.code);
    }
    if (error && error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  }
})();
