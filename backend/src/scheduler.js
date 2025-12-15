import cron from "node-cron";
import { sendAlerts } from "./controllers/alertsController.js";

function startSchedulers() {
  // Every 15 minutes
  cron.schedule("*/15 * * * *", async () => {
    try {
      console.log("? [Scheduler] Running automatic alert check...");
      await sendAlerts({ body: {} }, { json: (x) => console.log("Auto-alert:", x) });
    } catch (e) {
      console.warn("?? [Scheduler] Alert job error:", e.message);
    }
  });
}

export { startSchedulers };
