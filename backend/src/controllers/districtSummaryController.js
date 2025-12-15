import db from '../db.js';

export async function getDistrictSummary(req, res) {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const rows = await db.query(`
      SELECT 
        district,
        AVG(daily_rainfall) as avg_rainfall,
        MIN(daily_rainfall) as min_rainfall,
        MAX(daily_rainfall) as max_rainfall,
        COUNT(*) as reporting_count
      FROM daily_rainfall_summary
      WHERE DATE(report_date) = ?
      GROUP BY district
      ORDER BY avg_rainfall DESC
    `, [date]);
    res.json(rows);
  } catch (err) {
    console.error('District summary error:', err);
    res.status(500).json({ error: err.message });
  }
}
