import db from "../db.js";
import { getStationsList } from "../utils/stationConfig.js";

// 🌧 Daily Rainfall Summary
export async function getDailyRainfall(req, res) {
  try {
    // Use JSON config instead of station_master
    const stations = getStationsList();
    if (!stations.length) {
      return res.json([]);
    }
    
    // Query each station table for latest rainfall and aggregate by district
    const districtData = new Map();
    
    for (const st of stations) {
      if (!st.table_name || !st.district) continue;
      
      try {
        const latest = await db.query(`
          SELECT \`Rain Daily\` as rainfall
          FROM \`${st.table_name}\`
          ORDER BY 1 DESC
          LIMIT 1
        `);
        
        if (latest.length && latest[0].rainfall != null) {
          const district = st.district;
          if (!districtData.has(district)) {
            districtData.set(district, []);
          }
          districtData.get(district).push(parseFloat(latest[0].rainfall) || 0);
        }
      } catch (err) {
        // Skip tables without Rain Daily column
        continue;
      }
    }
    
    const rows = Array.from(districtData.entries()).map(([district, values]) => ({
      district,
      avg_rain: values.reduce((a, b) => a + b, 0) / values.length,
      max_rain: Math.max(...values)
    })).sort((a, b) => b.avg_rain - a.avg_rain);
    
    res.json(rows);
  } catch (err) {
    console.error("Rainfall API error:", err);
    res.status(500).json({ error: err.message });
  }
}

// ⚙️ Station Health Summary
export async function getStationHealth(req, res) {
  try {
    // Use JSON config instead of station_master
    const stations = getStationsList();
    const healthData = [];
    
    for (const st of stations) {
      if (!st.table_name) continue;
      
      try {
        const latest = await db.query(`
          SELECT \`Battery\`, \`DateAndTime\`
          FROM \`${st.table_name}\`
          ORDER BY 1 DESC
          LIMIT 1
        `);
        
        if (latest.length) {
          const row = latest[0];
          const battery = row.Battery != null ? parseFloat(row.Battery) : null;
          const updated_at = row.DateAndTime;
          
          let health_status = 'OK';
          if (battery != null && battery < 11.5) {
            health_status = 'Low Battery';
          } else if (updated_at) {
            const hoursDiff = (Date.now() - new Date(updated_at).getTime()) / (1000 * 60 * 60);
            if (hoursDiff > 3) {
              health_status = 'Stale';
            }
          }
          
          healthData.push({
            station_name: st.station_name,
            district: st.district,
            battery,
            updated_at,
            health_status
          });
        }
      } catch (err) {
        // Skip tables that don't have Battery or DateAndTime columns
        continue;
      }
    }
    
    healthData.sort((a, b) => {
      if (a.district !== b.district) return a.district.localeCompare(b.district);
      return a.station_name.localeCompare(b.station_name);
    });
    
    res.json(healthData);
  } catch (err) {
    console.error("Health API error:", err);
    res.status(500).json({ error: err.message });
  }
}
