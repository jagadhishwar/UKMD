import db from '../db.js';

export async function getAnomalies(req, res) {
  try {
    const today = new Date().toISOString().split('T')[0];
    const rows = await db.query(`
      SELECT 
        s.station_name,
        s.district,
        t.daily_rainfall as today_rainfall,
        a.avg_rainfall as week_avg
      FROM daily_rainfall_summary t
      LEFT JOIN (
        SELECT station_name, AVG(daily_rainfall) as avg_rainfall
        FROM daily_rainfall_summary
        WHERE report_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
        GROUP BY station_name
      ) a ON t.station_name = a.station_name
      LEFT JOIN stations s ON t.station_name = s.station_name
      WHERE t.report_date = ?
        AND ABS(t.daily_rainfall - COALESCE(a.avg_rainfall, 0)) > 20
      ORDER BY ABS(t.daily_rainfall - COALESCE(a.avg_rainfall, 0)) DESC
    `, [today]);
    res.json(rows);
  } catch (err) {
    console.error('Anomalies error:', err);
    res.status(500).json({ error: err.message });
  }
}
