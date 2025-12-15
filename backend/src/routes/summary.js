import express from "express";
import { getStationsList } from "../utils/stationConfig.js";

const router = express.Router();

// Returns total station count from JSON config (no station_master)
router.get("/stations", async (req, res) => {
  try {
    const stations = getStationsList();
    const total = stations.length;
    
    res.json({ 
      total,
      message: "Use /api/stations/status for detailed active/inactive/alert counts"
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
