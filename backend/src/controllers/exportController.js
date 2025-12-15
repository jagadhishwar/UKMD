import db from '../db.js';
import PDFDocument from 'pdfkit';

export async function exportDailyPDF(req, res) {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const rows = await db.query(`
      SELECT station_name, district, daily_rainfall
      FROM daily_rainfall_summary
      WHERE DATE(report_date) = ?
      ORDER BY district, station_name
    `, [date]);

    const doc = new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="daily_report_${date}.pdf"`);

    doc.pipe(res);
    doc.fontSize(18).text('Daily Rainfall Report', { align: 'center' });
    doc.fontSize(12).text(`Date: ${date}`, { align: 'center' });
    doc.moveDown();

    rows.forEach(row => {
      doc.fontSize(10).text(
        `${row.station_name} (${row.district}): ${row.daily_rainfall} mm`
      );
    });

    doc.end();
  } catch (err) {
    console.error('PDF export error:', err);
    res.status(500).json({ error: err.message });
  }
}
