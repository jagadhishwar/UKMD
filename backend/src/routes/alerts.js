import express from "express";
import { sendAlerts, getAlertsConfig, updateAlertsConfig, sendTestEmail, testWhatsApp, debugTwilio } from "../controllers/alertsController.js";

const router = express.Router();

router.get("/", sendAlerts);
router.get("/config", getAlertsConfig);
router.post("/config", updateAlertsConfig);
router.get("/test-email", sendTestEmail);
router.get("/test-whatsapp", testWhatsApp);
router.get("/debug-twilio", debugTwilio);

export default router;
