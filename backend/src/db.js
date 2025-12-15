import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();

let pool;

(async () => {
  try {
    pool = await mysql.createPool({
      host: process.env.MYSQL_HOST,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
    console.log("✅ MySQL pool created successfully");
  } catch (err) {
    console.error("❌ Error creating MySQL pool:", err.message);
  }
})();

export default {
  query: async (sql, params) => {
    if (!pool) throw new Error("MySQL pool not initialized");
    const [rows] = await pool.query(sql, params);
    return rows;
  }
};
