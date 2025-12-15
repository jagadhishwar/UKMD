import PptxGenJS from "pptxgenjs";
import fs from "fs";

function addTitleSlide(ppt) {
  const slide = ppt.addSlide();
  slide.addText("USDMA Weather Portal - Functional Demo", { x: 0.5, y: 0.6, fontSize: 28, bold: true });
  slide.addText("Purpose: Simple overview for non-technical users", { x: 0.5, y: 1.3, fontSize: 18 });
  slide.addText("Covers: Dashboard, 15-min, Daily/3-hourly, Monthly Crosstab, Heatmap, Top-10, Stats, Alerts Config", { x: 0.5, y: 1.8, fontSize: 14 });
}

function addHowItWorksSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("How It Works (Simple)", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Stations send weather readings periodically (rain, battery, etc.)", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Portal collects recent data and shows freshness & alerts", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• You can browse summaries, trends, and export simple reports", { x: 0.6, y: 2.2, fontSize: 16 });
}

function addDashboardSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Home Dashboard", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Shows total stations, active/inactive, and alert counts", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Last Reporting Time indicates when the station last sent data", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• Hours Since tells how fresh the data is", { x: 0.6, y: 2.2, fontSize: 16 });
}

function addFifteenMinSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("15-Minute Overview", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Focuses on the last 15 minutes (or chosen window)", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Status: Operational / Warning / Critical based on alerts", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• Shows latest reading, sum rainfall in window, and freshness", { x: 0.6, y: 2.2, fontSize: 16 });
  slide.addText("• Map markers open detailed charts for that station", { x: 0.6, y: 2.7, fontSize: 16 });
}

function addDailyThreeHourlySlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Daily & 3-Hourly Tabs", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• View rainfall aggregated daily or in 3-hour blocks", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Helps see trends across a day, week, or month", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• Export simple CSV for sharing", { x: 0.6, y: 2.2, fontSize: 16 });
}

function addMonthlyCrosstabSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Monthly Crosstab", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Compares stations across days in a month", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Quickly spot days with high/low rainfall", { x: 0.6, y: 1.7, fontSize: 16 });
}

function addHeatmapSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Rainfall Heatmap", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Shows spatial intensity across Uttarakhand", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Time ranges: 1h, 6h, 24h, 7d, 30d", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• Helps visualize hotspots and overall spread", { x: 0.6, y: 2.2, fontSize: 16 });
}

function addTop10Slide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Top-10 Stations", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Lists stations with highest rainfall in chosen period", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Use for quick highlights in briefings", { x: 0.6, y: 1.7, fontSize: 16 });
}

function addStatsSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Statistics", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• District-wise or station-type summaries", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Average / Max / Total rainfall indicators", { x: 0.6, y: 1.7, fontSize: 16 });
}

function addAlertsConfigSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Alerts & Notifications", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Email and Telegram alerts based on thresholds", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Customize recipients and limits in Alerts Config tab", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• WhatsApp/SMS currently parked per policy", { x: 0.6, y: 2.2, fontSize: 16 });
}

function addWrapUpSlide(ppt){
  const slide = ppt.addSlide();
  slide.addText("Wrap-up", { x: 0.5, y: 0.5, fontSize: 24, bold: true });
  slide.addText("• Simple navigation: pick tab → choose time range → view summaries", { x: 0.6, y: 1.2, fontSize: 16 });
  slide.addText("• Use heatmap/top-10 for quick situational awareness", { x: 0.6, y: 1.7, fontSize: 16 });
  slide.addText("• Export CSVs for sharing", { x: 0.6, y: 2.2, fontSize: 16 });
}

async function main(){
  const ppt = new PptxGenJS();
  ppt.defineLayout({ name: "LAYOUT_WIDE", width: 13.33, height: 7.5 });
  ppt.layout = "LAYOUT_WIDE";

  addTitleSlide(ppt);
  addHowItWorksSlide(ppt);
  addDashboardSlide(ppt);
  addFifteenMinSlide(ppt);
  addDailyThreeHourlySlide(ppt);
  addMonthlyCrosstabSlide(ppt);
  addHeatmapSlide(ppt);
  addTop10Slide(ppt);
  addStatsSlide(ppt);
  addAlertsConfigSlide(ppt);
  addWrapUpSlide(ppt);

  const fileName = "USDMA_Weather_Portal_Demo.pptx";
  await ppt.writeFile({ fileName });
  console.log(`✅ Generated ${fileName}`);
}

main().catch(err => { console.error("❌ PPT generation failed:", err); process.exit(1); });
