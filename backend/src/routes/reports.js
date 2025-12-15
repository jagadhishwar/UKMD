import express from 'express';
import db from '../db.js';
import { Parser } from 'json2csv';
import { getStationsList } from '../utils/stationConfig.js';
const router = express.Router();

// Helper: password check for CSV download
function checkPassword(req, res, next) {
  const pass = req.query.password || req.body.password;
  if (pass !== process.env.CSV_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// 15-Min Data Report for ALL stations (JSON)
router.get('/fifteen-min-all', async (req, res) => {
  try {
  const minutes = Math.max(1, Math.min(1440, parseInt(req.query.minutes || '15', 10))); // default 15 minutes, cap 1 day
  const tablesResult = getStationsList();
    let awsRows = [], argRows = [], asgRows = [], badRows = [];
    const desiredCols = [
      'Station','District','Type','DateAndTime','ReportingTime','Status','AT','AT Max','AT Min','Battery','Pressure','Rain Daily','Rain Hourly','RH','Sun Duration','Wind Direction','Wind Speed','Source','WMOmsg'
    ];
    const timeColPriority = [
      'DateAndTime','DateTime','DATEANDTIME','dateandtime','Date_Time','DATE_TIME','DATETIME','datetime',
      'ReportingTime','reportingtime','ObservationTime','observationtime','ObsTime','obs_time','obsTime',
      'Timestamp','timestamp','TS','ts','Time','time','DT','dt'
    ];
  const dateColCandidates = ['Date','DATE','date'];
  const timePartCandidates = ['Time','TIME','time'];
    for (const meta of tablesResult) {
      try {
        const table = meta.table_name || meta.station_name;
        const columnsResult = await db.query(`SHOW COLUMNS FROM \`${table}\``);
        const columns = columnsResult.map(col => col.Field);
  const selectCols = desiredCols.filter(c => columns.includes(c));
        // Determine time expression present in this table
        const colsSet = new Set(columns);
  const timeCol = timeColPriority.find(c => colsSet.has(c));
  const timeColType = timeCol ? (columnsResult.find(c => c.Field === timeCol)?.Type || '').toLowerCase() : '';
        const dateCol = dateColCandidates.find(c => colsSet.has(c));
        const timePartCol = timePartCandidates.find(c => colsSet.has(c));
        let timeExpr = null; // SQL expression string
        let rows = [];
        const coalescePatterns = timeCol ? `COALESCE(
            STR_TO_DATE(\`${timeCol}\`, '%Y-%m-%d %H:%i:%s.%f'),
            STR_TO_DATE(\`${timeCol}\`, '%Y-%m-%d %H:%i:%s'),
            STR_TO_DATE(\`${timeCol}\`, '%Y-%m-%dT%H:%i:%s.%f'),
            STR_TO_DATE(\`${timeCol}\`, '%Y-%m-%dT%H:%i:%s'),
            STR_TO_DATE(\`${timeCol}\`, '%d-%m-%Y %H:%i:%s'),
            STR_TO_DATE(\`${timeCol}\`, '%d/%m/%Y %H:%i:%s'),
            STR_TO_DATE(\`${timeCol}\`, '%Y/%m/%d %H:%i:%s'),
            STR_TO_DATE(\`${timeCol}\`, '%d-%m-%Y %H:%i'),
            STR_TO_DATE(\`${timeCol}\`, '%Y-%m-%d %H:%i')
          )` : null;
        if (timeCol) {
          // If time column is textual, parse; otherwise use directly
          const isText = /(char|text|varchar)/.test(timeColType);
          const isNumeric = /(int|decimal|bigint|float|double)/.test(timeColType);
          if (isNumeric) {
            // Assume Unix epoch seconds or milliseconds
            timeExpr = `CASE WHEN \`${timeCol}\` > 2000000000 THEN FROM_UNIXTIME(\`${timeCol}\`/1000) ELSE FROM_UNIXTIME(\`${timeCol}\`) END`;
          } else {
            timeExpr = isText ? coalescePatterns : `\`${timeCol}\``;
          }
          const selectList = [...selectCols];
          // Ensure we select a DateAndTime alias for frontend if not present
          if (!selectCols.includes('DateAndTime')) {
            selectList.push(`${timeExpr} AS DateAndTime`);
          }
          if (selectList.length === 0) {
            // At least return DateAndTime so frontend can render time
            selectList.push(`${timeExpr} AS DateAndTime`);
          }
          const sql = `SELECT ${selectList.map(c => (c.includes(' AS ') ? c : `\`${c}\``)).join(', ')} FROM \`${table}\` WHERE ${timeExpr} >= NOW() - INTERVAL ${minutes} MINUTE AND ${timeExpr} <= NOW() ORDER BY ${timeExpr} DESC LIMIT 1`;
          rows = await db.query(sql);
        } else if (dateCol && timePartCol) {
          // Build a combined datetime expression
          // Try common formats for both date and time parts
          timeExpr = `COALESCE(
            STR_TO_DATE(CONCAT(\`${dateCol}\`, ' ', \`${timePartCol}\`), '%Y-%m-%d %H:%i:%s'),
            STR_TO_DATE(CONCAT(\`${dateCol}\`, ' ', \`${timePartCol}\`), '%d-%m-%Y %H:%i:%s'),
            STR_TO_DATE(CONCAT(\`${dateCol}\`, ' ', \`${timePartCol}\`), '%d/%m/%Y %H:%i:%s'),
            STR_TO_DATE(CONCAT(\`${dateCol}\`, ' ', \`${timePartCol}\`), '%Y/%m/%d %H:%i:%s')
          )`;
          const selectList = [...selectCols, `${timeExpr} AS DateAndTime`];
          const sql = `SELECT ${selectList.map(c => (c.includes(' AS ') ? c : `\`${c}\``)).join(', ')} FROM \`${table}\` WHERE ${timeExpr} >= NOW() - INTERVAL ${minutes} MINUTE AND ${timeExpr} <= NOW() ORDER BY ${timeExpr} DESC LIMIT 1`;
          rows = await db.query(sql);
        } else {
          // No recognizable time column, mark as bad
          rows = [];
        }
        if (rows.length === 0) {
          // No report in last 15 min, add to badRows
          let badRow = {
            Station: meta.station_name,
            District: meta.district,
            Type: meta.type
          };
          badRows.push(badRow);
        } else {
          // Only keep the latest one per station (rows already limited to 1 if selectCols > 0)
          const r = rows[0] || {};
          let rowObj = {
            Station: meta.station_name,
            District: meta.district,
            Type: meta.type
          };
          selectCols.forEach(c => {
            rowObj[c] = r[c];
          });
          // Ensure DateAndTime exists if our query aliased it
          if (r['DateAndTime'] && !rowObj['DateAndTime']) {
            rowObj['DateAndTime'] = r['DateAndTime'];
          }
          if (meta.type === 'AWS') awsRows.push(rowObj);
          else if (meta.type === 'ARG') argRows.push(rowObj);
          else if (meta.type === 'ASG') asgRows.push(rowObj);
        }
      } catch (err) {
        console.warn(`[15-min-all] Skipping ${meta.station_name}: ${err.message}`);
        // Count skipped stations as BAD so totals remain consistent
        badRows.push({
          Station: meta.station_name,
          District: meta.district,
          Type: meta.type,
          error: err.message
        });
      }
    }
    res.json({
      minutesUsed: minutes,
      AWS: { columns: desiredCols, data: awsRows },
      ARG: { columns: desiredCols, data: argRows },
      ASG: { columns: desiredCols, data: asgRows },
      BAD: { columns: ['Station','District','Type'], data: badRows }
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 15-Min Data Summary (JSON) - verification-friendly counts and details
router.get('/fifteen-min-summary', async (req, res) => {
  try {
    const minutes = Math.max(1, Math.min(1440, parseInt(req.query.minutes || '15', 10))); // default 15 minutes, cap 1 day
  const stations = getStationsList();
    const details = [];
    const skipped = [];
    let active = 0;
    let bad = 0;
    for (const meta of stations) {
      try {
        // Detect a usable time column
  const table = meta.table_name || meta.station_name;
  const columnsResult = await db.query(`SHOW COLUMNS FROM \`${table}\``);
        const columns = columnsResult.map(col => col.Field);
        const colsSet = new Set(columns);
        const timeColPriority = ['DateAndTime','DateTime','DATEANDTIME','dateandtime','Date_Time','ReportingTime','reportingtime','Timestamp','timestamp','Time','time'];
        const timeCol = timeColPriority.find(c => colsSet.has(c));
        let hasRecent = false;
        let lastDateTime = null;
        let lastAnyDateTime = null;
        let isFuture = false;
        if (timeCol) {
          const rows = await db.query(`SELECT \`${timeCol}\` AS ts FROM \`${table}\` WHERE \`${timeCol}\` >= NOW() - INTERVAL ${minutes} MINUTE AND \`${timeCol}\` <= NOW() ORDER BY \`${timeCol}\` DESC LIMIT 1`);
          hasRecent = Array.isArray(rows) && rows.length > 0;
          lastDateTime = hasRecent ? rows[0].ts : null;
          const anyRows = await db.query(`SELECT MAX(\`${timeCol}\`) AS ts_any FROM \`${table}\``);
          lastAnyDateTime = anyRows && anyRows[0] ? anyRows[0].ts_any : null;
          // mark if the most recent record is in the future
          if (lastAnyDateTime) {
            const [futureCheck] = await db.query(`SELECT CASE WHEN ? > NOW() THEN 1 ELSE 0 END AS is_future`, [lastAnyDateTime]);
            isFuture = Boolean(futureCheck && futureCheck.is_future === 1);
          }
        }
        details.push({
          station: meta.station_name,
          district: meta.district,
          type: meta.type,
          hasRecent,
          lastDateTime,
          hasLatLon: Boolean(meta.latitude && meta.longitude),
          timeCol: timeCol || null,
          lastAnyDateTime: typeof lastAnyDateTime !== 'undefined' ? lastAnyDateTime : null,
          isFuture
        });
        if (hasRecent) active++; else bad++;
      } catch (err) {
        skipped.push({ station: meta.station_name, error: err.message });
        bad++;
        details.push({
          station: meta.station_name,
          district: meta.district,
          type: meta.type,
          hasRecent: false,
          lastDateTime: null,
          hasLatLon: Boolean(meta.latitude && meta.longitude),
          error: err.message
        });
      }
    }
    res.json({
      minutesUsed: minutes,
      totals: { total: stations.length, active, bad },
      details,
      skipped
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Daily Rainfall Closing Report (JSON)
router.get('/daily-rain', async (req, res) => {
  try {
    const { station, table_name } = req.query;
    const table = table_name || station;
    if (!table) {
      return res.status(400).json({ error: 'Missing table_name or station parameter.' });
    }
    // Get columns for this station table
  const columnsResult = await db.query(`SHOW COLUMNS FROM \`${table}\``);
      const columns = columnsResult.map(col => col.Field);
    // Rainfall columns for AWS/ARG/Snow
    const rainfallCols = ['Rain Daily', 'Rain Hourly', 'Snowfall'];
    const selectCols = ['DateAndTime', ...rainfallCols.filter(c => columns.includes(c))];
    if (selectCols.length === 1) {
      return res.status(400).json({ error: 'No rainfall/snowfall columns found for this station.' });
    }
      // Determine a time ordering column
      const timeColPriority = ['DateAndTime','DateTime','DATEANDTIME','dateandtime','Date_Time','ReportingTime','Timestamp','Time','DT'];
      const timeCol = timeColPriority.find(c => columns.includes(c)) || 'DateAndTime';
      const sql = `SELECT ${selectCols.map(c => '`' + c + '`').join(', ')} FROM \`${table}\` ORDER BY \`${timeCol}\` DESC LIMIT 100`;
    const [rows] = await db.query(sql);
    res.json({ station: station || table, table, columns: selectCols, data: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Daily Rainfall Closing Report (CSV, password protected)
router.get('/daily-rain/csv', checkPassword, async (req, res) => {
  try {
    const { station, table_name } = req.query;
    const table = table_name || station;
    if (!table) {
      return res.status(400).json({ error: 'Missing table_name or station parameter.' });
    }
    // Get columns for this station table
  const columnsResult = await db.query(`SHOW COLUMNS FROM \`${table}\``);
  const columns = columnsResult.map(col => col.Field);
    // Rainfall columns for AWS/ARG/Snow
    const rainfallCols = ['Rain Daily', 'Rain Hourly', 'Snowfall'];
    const selectCols = ['DateAndTime', ...rainfallCols.filter(c => columns.includes(c))];
    if (selectCols.length === 1) {
      return res.status(400).json({ error: 'No rainfall/snowfall columns found for this station.' });
    }
  const sql = `SELECT ${selectCols.map(c => '`' + c + '`').join(', ')} FROM \`${station}\` ORDER BY DateAndTime DESC LIMIT 100`;
    const [rows] = await db.query(sql);
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment(`${station}_daily_rain.csv`);
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


// 15-Min Data Report (JSON)
router.get('/fifteen-min', async (req, res) => {
  try {
    const { station } = req.query;
    if (!station) {
      return res.status(400).json({ error: 'Missing station parameter.' });
    }
    const columnsResult = await db.query(`SHOW COLUMNS FROM \`${station}\``);
    const columns = columnsResult.map(col => col.Field);
    const ignored = ['id'];
    const selectCols = ['DateAndTime', ...columns.filter(c => c !== 'id' && c !== 'DateAndTime')];
      const timeColPriority = ['DateAndTime','DateTime','DATEANDTIME','dateandtime','Date_Time','ReportingTime','Timestamp','Time','DT'];
      const timeCol = timeColPriority.find(c => columns.includes(c)) || 'DateAndTime';
      const sql = `SELECT ${selectCols.map(c => '`' + c + '`').join(', ')} FROM \`${station}\` WHERE \`${timeCol}\` >= NOW() - INTERVAL 15 MINUTE AND \`${timeCol}\` <= NOW() ORDER BY \`${timeCol}\` DESC`;
    const rows = await db.query(sql);
    res.json({ station, columns: selectCols, data: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 15-Min Data Report (CSV)
router.get('/fifteen-min/csv', checkPassword, async (req, res) => {
  try {
    const { station } = req.query;
    if (!station) {
      return res.status(400).json({ error: 'Missing station parameter.' });
    }
    // Get columns for this station table
    const columnsResult = await db.query(`SHOW COLUMNS FROM \`${station}\``);
    const columns = columnsResult.map(col => col.Field);
    // Use Rain Hourly if available
    const selectCols = ['DateAndTime'];
    if (columns.includes('Rain Hourly')) selectCols.push('Rain Hourly');
    if (selectCols.length === 1) {
      return res.status(400).json({ error: 'No Rain Hourly column found for this station.' });
    }
    // Get last 15 minutes
  const sql = `SELECT ${selectCols.map(c => '`' + c + '`').join(', ')} FROM \`${table}\` WHERE DateAndTime >= NOW() - INTERVAL 15 MINUTE AND DateAndTime <= NOW() ORDER BY DateAndTime DESC`;
    const rows = await db.query(sql);
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment(`${table}_fifteen_min.csv`);
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 3-Hourly Data Report (JSON)
router.get('/three-hourly', async (req, res) => {
  try {
    const { station } = req.query;
    if (!station) {
      return res.status(400).json({ error: 'Missing station parameter.' });
    }
    // Get columns for this station table
    const columnsResult = await db.query(`SHOW COLUMNS FROM \`${station}\``);
    const columns = columnsResult.map(col => col.Field);
    if (!columns.includes('Rain Hourly')) {
      return res.status(400).json({ error: 'No Rain Hourly column found for this station.' });
    }
    // Group by 3-hour intervals for today
    const intervalExpr = "CONCAT(LPAD(HOUR(DateAndTime) - MOD(HOUR(DateAndTime),3),2,'0'), ':00-', LPAD(HOUR(DateAndTime) - MOD(HOUR(DateAndTime),3)+3,2,'0'), ':00')";
    const sql = `SELECT ${intervalExpr} AS \`interval\`, SUM(\`Rain Hourly\`) AS rain_hourly FROM \`${station}\` WHERE DateAndTime >= CURDATE() AND DateAndTime < CURDATE() + INTERVAL 1 DAY GROUP BY \`interval\` ORDER BY \`interval\``;
    const rows = await db.query(sql);
    res.json({ station, columns: ['interval', 'rain_hourly'], data: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 3-Hourly Data Report (CSV)
router.get('/three-hourly/csv', checkPassword, async (req, res) => {
  try {
    const { station } = req.query;
    if (!station) {
      return res.status(400).json({ error: 'Missing station parameter.' });
    }
    // Get columns for this station table
    const columnsResult = await db.query(`SHOW COLUMNS FROM \`${station}\``);
    const columns = columnsResult.map(col => col.Field);
    if (!columns.includes('Rain Hourly')) {
      return res.status(400).json({ error: 'No Rain Hourly column found for this station.' });
    }
    // Group by 3-hour intervals for today
    const intervalExpr = "CONCAT(LPAD(HOUR(DateAndTime) - MOD(HOUR(DateAndTime),3),2,'0'), ':00-', LPAD(HOUR(DateAndTime) - MOD(HOUR(DateAndTime),3)+3,2,'0'), ':00')";
    const sql = `SELECT ${intervalExpr} AS \`interval\`, SUM(\`Rain Hourly\`) AS rain_hourly FROM \`${station}\` WHERE DateAndTime >= CURDATE() AND DateAndTime < CURDATE() + INTERVAL 1 DAY GROUP BY \`interval\` ORDER BY \`interval\``;
    const rows = await db.query(sql);
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment(`${station}_three_hourly.csv`);
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Monthly Crosstab (JSON)
router.get('/monthly-crosstab', async (req, res) => {
  try {
    const { equipment, district, station } = req.query;
    let sql = `SELECT station_name as station, district, type as equipment, MONTH(updated_at) as month, SUM(rainfall) as rainfall
      FROM station_master WHERE updated_at >= DATE_SUB(CURDATE(), INTERVAL 1 MONTH)`;
    const params = [];
    if (equipment) { sql += ' AND type = ?'; params.push(equipment); }
    if (district) { sql += ' AND district = ?'; params.push(district); }
    if (station) { sql += ' AND station_name = ?'; params.push(station); }
    sql += ' GROUP BY station, month ORDER BY station, month';
    const rows = await db.query(sql, params);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Monthly Crosstab (CSV)
router.get('/monthly-crosstab/csv', checkPassword, async (req, res) => {
  try {
    const { equipment, district, station } = req.query;
    let sql = `SELECT station_name as station, district, type as equipment, MONTH(updated_at) as month, SUM(rainfall) as rainfall
      FROM station_master WHERE updated_at >= DATE_SUB(CURDATE(), INTERVAL 1 MONTH)`;
    const params = [];
    if (equipment) { sql += ' AND type = ?'; params.push(equipment); }
    if (district) { sql += ' AND district = ?'; params.push(district); }
    if (station) { sql += ' AND station_name = ?'; params.push(station); }
    sql += ' GROUP BY station, month ORDER BY station, month';
    const rows = await db.query(sql, params);
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment('monthly_crosstab.csv');
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Statistics (JSON)
router.get('/stats', async (req, res) => {
  try {
    const { level, equipment, district } = req.query;
    // For demo: aggregate by level (state/division/district)
    let groupBy = 'district', selectName = 'district';
    if (level === 'state') { groupBy = '1'; selectName = "'Uttarakhand'"; }
    if (level === 'division') { groupBy = 'division'; selectName = 'division'; }
    let sql = `SELECT ${selectName} as name, AVG(rainfall) as avg_rain, MAX(temperature) as max_temp, MIN(temperature) as min_temp
      FROM station_master WHERE 1=1`;
    const params = [];
    if (equipment) { sql += ' AND type = ?'; params.push(equipment); }
    if (district) { sql += ' AND district = ?'; params.push(district); }
    sql += ` GROUP BY ${groupBy}`;
    const rows = await db.query(sql, params);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Statistics (CSV)
router.get('/stats/csv', checkPassword, async (req, res) => {
  try {
    const { level, equipment, district } = req.query;
    let groupBy = 'district', selectName = 'district';
    if (level === 'state') { groupBy = '1'; selectName = "'Uttarakhand'"; }
    if (level === 'division') { groupBy = 'division'; selectName = 'division'; }
    let sql = `SELECT ${selectName} as name, AVG(rainfall) as avg_rain, MAX(temperature) as max_temp, MIN(temperature) as min_temp
      FROM station_master WHERE 1=1`;
    const params = [];
    if (equipment) { sql += ' AND type = ?'; params.push(equipment); }
    if (district) { sql += ' AND district = ?'; params.push(district); }
    sql += ` GROUP BY ${groupBy}`;
    const rows = await db.query(sql, params);
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment('stats.csv');
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Top 10 Rainfall/Temp (JSON)
router.get('/top10', async (req, res) => {
  try {
    const { type, equipment, district } = req.query;
    let field = type === 'temp' ? 'temperature' : 'rainfall';
    let sql = `SELECT station_name as station, district, type as equipment, ${field} as value
      FROM station_master WHERE 1=1`;
    const params = [];
    if (equipment) { sql += ' AND type = ?'; params.push(equipment); }
    if (district) { sql += ' AND district = ?'; params.push(district); }
    sql += ` ORDER BY ${field} DESC LIMIT 10`;
    const rows = await db.query(sql, params);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Top 10 Rainfall/Temp (CSV)
router.get('/top10/csv', checkPassword, async (req, res) => {
  try {
    const { type, equipment, district } = req.query;
    let field = type === 'temp' ? 'temperature' : 'rainfall';
    let sql = `SELECT station_name as station, district, type as equipment, ${field} as value
      FROM station_master WHERE 1=1`;
    const params = [];
    if (equipment) { sql += ' AND type = ?'; params.push(equipment); }
    if (district) { sql += ' AND district = ?'; params.push(district); }
    sql += ` ORDER BY ${field} DESC LIMIT 10`;
    const rows = await db.query(sql, params);
    const parser = new Parser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment('top10.csv');
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;






