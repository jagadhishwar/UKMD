import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import stationRoutes from "./src/routes/stations.js";
import weatherRoutes from "./src/routes/weather.js";
import alertsRoutes from "./src/routes/alerts.js";
import { startSchedulers } from "./src/scheduler.js";
import summaryRoutes from "./src/routes/summary.js";
import reportsRoutes from "./src/routes/reports.js";
import rainfallRoutes from "./src/routes/rainfall.js";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
app.use("/api/rainfall", rainfallRoutes);
console.log("[DEBUG] Registering rainfall router from ./src/routes/rainfall.js");
app.use("/api/stations", stationRoutes);
app.use("/api/weather", weatherRoutes);
app.use("/api/alerts", alertsRoutes);
app.use("/api/summary", summaryRoutes);
app.use("/api/reports", reportsRoutes);

// Basic health check
app.get("/api/health", (req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, "0.0.0.0", () => console.log(`Backend running on port ${PORT}`));

// Start background jobs
startSchedulers();
