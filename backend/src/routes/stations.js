import express from "express";
import { getStations, getStationStatus, exportStationStatus } from "../controllers/stationController.js";
const router = express.Router();

router.get("/", getStations);
router.get("/status", getStationStatus);
router.get("/export-status", exportStationStatus);

export default router;
