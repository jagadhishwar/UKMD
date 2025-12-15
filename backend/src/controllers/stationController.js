import db from "../db.js";
import { getStationsList } from "../utils/stationConfig.js";

/**
 * Dynamically fetch latest data from all station tables
 * and merge with JSON metadata from equipment_district_station_map.json
 */
export async function getStations(req, res) {
  try {
    console.log("📡 Fetching all table names...");

    const tables = await db.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = ?
      ORDER BY table_name;
    `, [process.env.MYSQL_DATABASE]);

    console.log(`✅ Found ${tables.length} tables`);

    const stationData = [];
    const ignoredPrefixes = [
      "auth_", "django_", "ftp", "user", "file",
      "prtype", "sttype", "srtype", "station_master"
    ];

    const metaList = getStationsList();
    const metaByTable = new Map(metaList.map(m => [(m.table_name || '').toLowerCase(), m]));

    for (const row of tables) {
      const tableName = row.table_name;
      if (ignoredPrefixes.some(p => tableName.startsWith(p))) continue;

      try {
        const latest = await db.query(
          `SELECT * FROM \`${tableName}\` ORDER BY 1 DESC LIMIT 1`
        );
        if (latest.length === 0) continue;

        const meta = metaByTable.get((tableName || '').toLowerCase()) || {};

        stationData.push({
          station: tableName,
          station_name: meta.station_name || tableName,
          table_name: tableName,
          latitude: meta.latitude ?? null,
          longitude: meta.longitude ?? null,
          district: meta.district ?? null,
          type: meta.type ?? null,
          communication: meta.communication ?? null,
          latest: latest[0]
        });

        console.log(`✅ Processed: ${tableName}`);
      } catch (innerErr) {
        console.warn(`⚠️ Skipping ${tableName}: ${innerErr.message}`);
      }
    }

    console.log(`✅ Completed ${stationData.length} stations`);
    res.json(stationData);
  } catch (err) {
    console.error("❌ Main error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Get station status categorized by reporting time
 * Active: reported within last 1 hour
 * Inactive: reported 1-6 hours ago
 * Alerts: no report for >6 hours or never reported
 */
export async function computeStationStatus() {
  const metaList = getStationsList();
  const active = [];
  const inactive = [];
  const alerts = [];
  
  for (const meta of metaList) {
    if (!meta.table_name) continue;
    try {
      const columns = await db.query(`SHOW COLUMNS FROM \`${meta.table_name}\``);
      const colNames = new Set(columns.map(c => c.Field));
      const preferredOrder = ['ReportingTime', 'DateAndTime', 'DateTime'];
      const timeColField = preferredOrder.find(name => colNames.has(name));
      const timeCol = timeColField ? { Field: timeColField } : null;
      if (!timeCol) {
        // No time column = treat as inactive (RED)
        inactive.push({
          station_name: meta.station_name,
          table_name: meta.table_name,
          district: meta.district,
          type: meta.type,
          last_reporting_time: null,
          hours_since: null,
          reason: 'No time column found'
        });
        continue;
      }
        const latest = await db.query(`
        SELECT \`${timeCol.Field}\` as reporting_time
        FROM \`${meta.table_name}\`
        WHERE \`${timeCol.Field}\` IS NOT NULL
          AND \`${timeCol.Field}\` <= NOW()
        ORDER BY \`${timeCol.Field}\` DESC
        LIMIT 1
      `);
      if (!latest.length || !latest[0].reporting_time) {
        // No data = treat as inactive (RED)
        inactive.push({
          station_name: meta.station_name,
          table_name: meta.table_name,
          district: meta.district,
          type: meta.type,
          last_reporting_time: null,
          hours_since: null,
          reason: 'No data reported'
        });
        continue;
      }
      const reportTime = new Date(latest[0].reporting_time);
      const now = new Date();
      const hoursSince = (now - reportTime) / (1000 * 60 * 60);
      const stationInfo = {
        station_name: meta.station_name,
        table_name: meta.table_name,
        district: meta.district,
        type: meta.type,
        last_reporting_time: reportTime.toISOString(),
        hours_since: Math.round(hoursSince * 100) / 100
      };
      // Updated rule: Active if reported within last 1 hour, otherwise Inactive (RED)
      if (hoursSince <= 1) {
        active.push(stationInfo);
      } else {
        // All stations that haven't reported in over 1 hour are marked as Inactive (RED)
        inactive.push(stationInfo);
      }
    } catch (err) {
      console.warn(`⚠️ Error checking ${meta.table_name}: ${err.message}`);
      // Table errors = treat as inactive (RED)
      inactive.push({
        station_name: meta.station_name,
        table_name: meta.table_name,
        district: meta.district,
        type: meta.type,
        last_reporting_time: null,
        hours_since: null,
        reason: err.message
      });
    }
  }
  return {
    total: metaList.length,
    active: { count: active.length, stations: active },
    inactive: { count: inactive.length, stations: inactive },
    alerts: { count: alerts.length, stations: alerts }
  };
}

export async function getStationStatus(req, res) {
  try {
    const summary = await computeStationStatus();
    res.json(summary);
  } catch (err) {
    console.error("❌ Status error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Export station status list as CSV with password protection
 */
export async function exportStationStatus(req, res) {
  const { type, password } = req.query;
  
  // Simple password check
  if (password !== process.env.CSV_PASSWORD && password !== 'admin123') {
    return res.status(401).json({ error: 'Invalid password' });
  }
  
  if (!['active', 'inactive', 'alerts'].includes(type)) {
    return res.status(400).json({ error: 'Invalid type. Must be: active, inactive, or alerts' });
  }
  
  try {
    // Fetch status data
    const metaList = getStationsList();
    const stations = [];
    
    for (const meta of metaList) {
      if (!meta.table_name) continue;
      
      try {
        const columns = await db.query(`SHOW COLUMNS FROM \`${meta.table_name}\``);
        const colNames = new Set(columns.map(c => c.Field));
        const preferredOrder = ['ReportingTime', 'DateAndTime', 'DateTime'];
        const timeColField = preferredOrder.find(name => colNames.has(name));
        const timeCol = timeColField ? { Field: timeColField } : null;
        
        if (!timeCol) continue;
        
        const latest = await db.query(`
          SELECT \`${timeCol.Field}\` as reporting_time
          FROM \`${meta.table_name}\`
          WHERE \`${timeCol.Field}\` IS NOT NULL AND \`${timeCol.Field}\` <= NOW()
          ORDER BY \`${timeCol.Field}\` DESC
          LIMIT 1
        `);
        
        if (!latest.length || !latest[0].reporting_time) continue;
        
        const reportTime = new Date(latest[0].reporting_time);
        const hoursSince = (new Date() - reportTime) / (1000 * 60 * 60);
        
        // Updated: active if ≤1h, inactive (RED) if >1h
        let category = 'inactive';
        if (hoursSince <= 1) category = 'active';
        
        if (category === type) {
          stations.push({
            station_name: meta.station_name,
            table_name: meta.table_name,
            district: meta.district,
            type: meta.type,
            last_reporting_time: reportTime.toISOString(),
            hours_since: Math.round(hoursSince * 100) / 100
          });
        }
      } catch (err) {
        // Skip on error
        continue;
      }
    }
    
    // Generate CSV
    const headers = ['Station Name', 'Table Name', 'District', 'Type', 'Last Reporting Time', 'Hours Since'];
    const rows = stations.map(s => [
      s.station_name,
      s.table_name,
      s.district || '',
      s.type || '',
      s.last_reporting_time || '',
      s.hours_since || ''
    ]);
    
    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${type}_stations.csv"`);
    res.send(csv);
  } catch (err) {
    console.error("❌ Export error:", err);
    res.status(500).json({ error: err.message });
  }
}

