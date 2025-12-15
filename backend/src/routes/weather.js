import express from "express";
import { getDailyRainfall, getStationHealth } from "../controllers/weatherController.js";
import * as districtSummaryController from '../controllers/districtSummaryController.js';
import * as anomaliesController from '../controllers/anomaliesController.js';
import * as exportController from '../controllers/exportController.js';

const router = express.Router();

router.get("/rainfall", getDailyRainfall);
router.get("/health", getStationHealth);
router.get('/district-summary', districtSummaryController.getDistrictSummary);
router.get('/anomalies', anomaliesController.getAnomalies);
router.get('/export/daily-pdf', exportController.exportDailyPDF);

export default router;
