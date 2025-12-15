console.log("[DEBUG] rainfall.js router loaded");
import express from "express";
import {
  getRainfallHeatmap,
  getRainfallTimeseries,
  getRainfallStatistics,
  exportRainfallData,
  getDistrictRainfallSummary,
  getDailyClosing,
  getDailyClosingTop,
  exportDailyCSV,
  getFifteenMinData,
  exportFifteenMinCSV,
  getThreeHourlyData,
  exportThreeHourlyCSV,
  getMonthlyCrosstab,
  exportMonthlyCrosstabCSV,
  getStatistics,
  exportStatisticsCSV,
  getTop10,
  exportTop10CSV,
  getSeasonComparison,
  exportSeasonComparisonCSV,
  exportThreeHourlyPDF,
  getRecentOverview
} from "../controllers/rainfallController.js";

const router = express.Router();

// Register the heatmap route
router.get("/heatmap", getRainfallHeatmap);
// Get time series data for a station
router.get("/timeseries", getRainfallTimeseries);
// Get statistics grouped by district/type
router.get("/statistics", getRainfallStatistics);
// Export rainfall data to CSV
router.get("/export", exportRainfallData);
// Get district-wise summary
router.get("/district-summary", getDistrictRainfallSummary);

// Daily closing of rainfall data
router.get("/daily-closing", getDailyClosing);
router.get("/daily-closing-top", getDailyClosingTop);
router.get("/export-daily", exportDailyCSV);

// 15-minute data for chosen station
router.get("/fifteen-min", getFifteenMinData);
router.get("/export-fifteen-min", exportFifteenMinCSV);

// Recent overview across all stations (last N minutes)
router.get("/overview-15min", getRecentOverview);

// 3-hourly data comparison
router.get("/three-hourly", getThreeHourlyData);
router.get("/export-three-hourly", exportThreeHourlyCSV);
router.get("/export-three-hourly-pdf", exportThreeHourlyPDF);

// Monthly crosstab (stations vs dates)
router.get("/monthly-crosstab", getMonthlyCrosstab);
router.get("/export-monthly-crosstab", exportMonthlyCrosstabCSV);

// Statistics at State/Division/District levels
router.get("/stats", getStatistics);
router.get("/export-stats", exportStatisticsCSV);

// Top 10 stations and daily weather stats
router.get("/top10", getTop10);
router.get("/export-top10", exportTop10CSV);

// Season comparison across two date ranges
router.get("/season-compare", getSeasonComparison);
router.get("/export-season-compare", exportSeasonComparisonCSV);

export default router;
