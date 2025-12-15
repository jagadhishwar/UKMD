import db from "../db.js";
import { getStationsList } from "../utils/stationConfig.js";
import { loadAlertsConfig } from "../utils/configStore.js";
import PDFDocument from "pdfkit";

/**
 * Get rainfall heatmap data aggregated by time range
 * Supports multiple time ranges: 1hr, 6hr, 24hr, 7days, 30days
 */
export async function getRainfallHeatmap(req, res) {
  try {
    console.log("[DEBUG] getRainfallHeatmap endpoint called");
    const { timeRange = '24hr', dataType = 'hourly', district = null } = req.query;
    
    // Calculate time window
    const timeWindows = {
      '1hr': 1,
      '6hr': 6,
      '24hr': 24,
      '7days': 168,
      '30days': 720
    };
    
    const hoursBack = timeWindows[timeRange] || 24;
    let metaList = getStationsList();
    
    // Filter by district if provided (case-insensitive)
    if (district) {
      metaList = metaList.filter(s => s.district && s.district.toLowerCase() === district.toLowerCase());
      console.log(`🔍 Filtered to ${metaList.length} stations in district: ${district}`);
    }
    
    const heatmapData = [];
    
    console.log(`📊 Generating heatmap for last ${hoursBack} hours, dataType: ${dataType}`);
    console.log(`📍 Total stations from config: ${metaList.length}`);

    // Helper function to calculate intensity category
    const calculateIntensity = (rainfall) => {
      if (rainfall === 0) return 'none';
      if (rainfall < 2.5) return 'light';
      if (rainfall < 7.5) return 'moderate';
      if (rainfall < 35.5) return 'heavy';
      return 'very_heavy';
    };

    // Helper function to find the correct rainfall column for a station table
    async function getRainfallColumn(tableName) {
      try {
        const columns = await db.query(`SHOW COLUMNS FROM \`${tableName}\``);
        const columnNames = columns.map(c => c.Field);
        
        // Check for rainfall columns in order of preference
        if (columnNames.includes('Rain_Hourly')) return 'Rain_Hourly';
        if (columnNames.includes('Rain Hourly')) return 'Rain Hourly';
        if (columnNames.includes('Rain_Daily')) return 'Rain_Daily';
        if (columnNames.includes('Rain Dailiy')) return 'Rain Dailiy';
        if (columnNames.includes('Rain Daily')) return 'Rain Daily';
        
        return null; // No rainfall column found
      } catch (err) {
        return null; // Table doesn't exist or other error
      }
    }

    // Process each station
    for (const station of metaList) {
      if (!station.latitude || !station.longitude || !station.table_name) continue;

      // Try different rainfall column names
      const rainColumns = ['Rain_Hourly', 'Rain Hourly', 'Rain_Daily', 'Rain Dailiy', 'Rain Daily'];
      
      for (const rainfallColumn of rainColumns) {
        try {
          // Query rainfall data within time window
          const query = `
            SELECT 
              AVG(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as avg_rainfall,
              MAX(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as max_rainfall,
              MIN(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as min_rainfall,
              COUNT(*) as data_points,
              MAX(ReportingTime) as last_report
            FROM \`${station.table_name}\`
            WHERE ReportingTime >= DATE_SUB(NOW(), INTERVAL ${hoursBack} HOUR)
              AND \`${rainfallColumn}\` IS NOT NULL
              AND \`${rainfallColumn}\` != ''
              AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
          `;

          const result = await db.query(query);
          
          if (result.length > 0 && result[0].avg_rainfall !== null) {
            heatmapData.push({
              station_name: station.station_name,
              table_name: station.table_name,
              latitude: parseFloat(station.latitude),
              longitude: parseFloat(station.longitude),
              district: station.district,
              type: station.type,
              avg_rainfall: parseFloat(result[0].avg_rainfall) || 0,
              max_rainfall: parseFloat(result[0].max_rainfall) || 0,
              min_rainfall: parseFloat(result[0].min_rainfall) || 0,
              data_points: result[0].data_points,
              last_report: result[0].last_report,
              intensity: calculateIntensity(parseFloat(result[0].avg_rainfall))
            });
            break; // Success with this column, move to next station
          }
        } catch (err) {
          // This column doesn't exist, try next one
          continue;
        }
      }
    }

    console.log(`✅ Generated heatmap with ${heatmapData.length} stations`);
    
    res.json({
      timeRange,
      dataType,
      district: district || 'All',
      generatedAt: new Date().toISOString(),
      totalStations: heatmapData.length,
      data: heatmapData
    });
  } catch (err) {
    console.error("❌ Heatmap error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Get rainfall time series data for animation/playback
 */
export async function getRainfallTimeseries(req, res) {
  try {
    const { station, hours = 24, interval = 1 } = req.query;
    
    if (!station) {
      return res.status(400).json({ error: "station parameter required" });
    }

    const query = `
      SELECT 
        ReportingTime,
        DateAndTime,
        Rain_Hourly,
        Rain_Daily,
        AT as temperature,
        Battery,
        Status
      FROM \`${station}\`
      WHERE ReportingTime >= DATE_SUB(NOW(), INTERVAL ${hours} HOUR)
      ORDER BY ReportingTime ASC
    `;

    const data = await db.query(query);
    
    res.json({
      station,
      hours: parseInt(hours),
      dataPoints: data.length,
      data: data.map(row => ({
        time: row.ReportingTime,
        dateTime: row.DateAndTime,
        rainfall_hourly: parseFloat(row.Rain_Hourly) || 0,
        rainfall_daily: parseFloat(row.Rain_Daily) || 0,
        temperature: parseFloat(row.temperature) || null,
        battery: row.Battery,
        status: row.Status
      }))
    });
  } catch (err) {
    console.error("❌ Timeseries error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Get rainfall statistics by district and time range
 */
export async function getRainfallStatistics(req, res) {
  try {
    const { timeRange = '24hr', groupBy = 'district' } = req.query;
    
    const timeWindows = {
      '1hr': 1,
      '6hr': 6,
      '24hr': 24,
      '7days': 168,
      '30days': 720
    };
    
    const hoursBack = timeWindows[timeRange] || 24;
    const metaList = getStationsList();
    const statistics = {};

    for (const station of metaList) {
      if (!station.table_name) continue;

      const groupKey = groupBy === 'district' 
        ? station.district || 'Unknown'
        : station.type || 'Unknown';

      if (!statistics[groupKey]) {
        statistics[groupKey] = {
          name: groupKey,
          stations: [],
          totalRainfall: 0,
          avgRainfall: 0,
          maxRainfall: 0,
          minRainfall: Infinity,
          stationCount: 0
        };
      }

      try {
        const query = `
          SELECT 
            AVG(CAST(Rain_Hourly AS DECIMAL(10,2))) as avg_rainfall,
            MAX(CAST(Rain_Hourly AS DECIMAL(10,2))) as max_rainfall,
            SUM(CAST(Rain_Hourly AS DECIMAL(10,2))) as total_rainfall
          FROM \`${station.table_name}\`
          WHERE ReportingTime >= DATE_SUB(NOW(), INTERVAL ${hoursBack} HOUR)
            AND Rain_Hourly IS NOT NULL
            AND Rain_Hourly != ''
            AND CAST(Rain_Hourly AS DECIMAL(10,2)) >= 0
        `;

        const result = await db.query(query);
        
        if (result.length > 0 && result[0].avg_rainfall !== null) {
          const avg = parseFloat(result[0].avg_rainfall) || 0;
          const max = parseFloat(result[0].max_rainfall) || 0;
          const total = parseFloat(result[0].total_rainfall) || 0;

          statistics[groupKey].stations.push({
            name: station.station_name,
            table_name: station.table_name,
            avg_rainfall: avg,
            max_rainfall: max,
            total_rainfall: total
          });

          statistics[groupKey].totalRainfall += total;
          statistics[groupKey].maxRainfall = Math.max(statistics[groupKey].maxRainfall, max);
          statistics[groupKey].minRainfall = Math.min(statistics[groupKey].minRainfall, avg);
          statistics[groupKey].stationCount++;
        }
      } catch (err) {
        console.warn(`⚠️ Stats error for ${station.table_name}: ${err.message}`);
      }
    }

    // Calculate averages
    Object.values(statistics).forEach(group => {
      if (group.stationCount > 0) {
        group.avgRainfall = group.totalRainfall / group.stationCount;
      }
      if (group.minRainfall === Infinity) {
        group.minRainfall = 0;
      }
    });

    res.json({
      timeRange,
      groupBy,
      generatedAt: new Date().toISOString(),
      statistics: Object.values(statistics).sort((a, b) => b.totalRainfall - a.totalRainfall)
    });
  } catch (err) {
    console.error("❌ Statistics error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Export rainfall data to CSV with password protection
 */
export async function exportRainfallData(req, res) {
  try {
    const { timeRange = '24hr', password, district, format = 'csv' } = req.query;

    // Verify password
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: "Invalid password" });
    }

    const timeWindows = {
      '1hr': 1,
      '6hr': 6,
      '24hr': 24,
      '7days': 168,
      '30days': 720
    };
    
    const hoursBack = timeWindows[timeRange] || 24;
    const metaList = getStationsList();
    const exportData = [];

    console.log(`📥 Exporting rainfall data for ${timeRange}, district: ${district || 'all'}`);

    for (const station of metaList) {
      // Filter by district if specified
      if (district && station.district !== district) continue;
      if (!station.table_name) continue;

      try {
        const query = `
          SELECT 
            ReportingTime,
            DateAndTime,
            Rain_Hourly,
            Rain_Daily,
            AT,
            Battery,
            Status,
            Pressure,
            Snowfall
          FROM \`${station.table_name}\`
          WHERE ReportingTime >= DATE_SUB(NOW(), INTERVAL ${hoursBack} HOUR)
          ORDER BY ReportingTime DESC
        `;

        const data = await db.query(query);
        
        data.forEach(row => {
          exportData.push({
            Station_Name: station.station_name,
            Table_Name: station.table_name,
            District: station.district,
            Type: station.type,
            Latitude: station.latitude,
            Longitude: station.longitude,
            Reporting_Time: row.ReportingTime,
            Date_And_Time: row.DateAndTime,
            Rain_Hourly: row.Rain_Hourly,
            Rain_Daily: row.Rain_Daily,
            Temperature: row.AT,
            Battery: row.Battery,
            Status: row.Status,
            Pressure: row.Pressure,
            Snowfall: row.Snowfall
          });
        });
      } catch (err) {
        console.warn(`⚠️ Export error for ${station.table_name}: ${err.message}`);
      }
    }

    if (format === 'csv') {
      // Generate CSV
      const headers = Object.keys(exportData[0] || {});
      let csv = headers.join(',') + '\n';
      
      exportData.forEach(row => {
        csv += headers.map(h => {
          const val = row[h] || '';
          return typeof val === 'string' && val.includes(',') ? `"${val}"` : val;
        }).join(',') + '\n';
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="rainfall_${timeRange}_${Date.now()}.csv"`);
      res.send(csv);
    } else {
      // Return JSON
      res.json({
        timeRange,
        district: district || 'all',
        recordCount: exportData.length,
        data: exportData
      });
    }

    console.log(`✅ Exported ${exportData.length} records`);
  } catch (err) {
    console.error("❌ Export error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Get district-wise rainfall summary
 */
export async function getDistrictRainfallSummary(req, res) {
  try {
    const { timeRange = '24hr' } = req.query;
    
    const timeWindows = {
      '1hr': 1,
      '6hr': 6,
      '24hr': 24,
      '7days': 168,
      '30days': 720
    };
    
    const hoursBack = timeWindows[timeRange] || 24;
    const metaList = getStationsList();
    const districtMap = new Map();

    for (const station of metaList) {
      if (!station.district || !station.table_name) continue;

      if (!districtMap.has(station.district)) {
        districtMap.set(station.district, {
          district: station.district,
          stations: [],
          totalRainfall: 0,
          avgRainfall: 0,
          maxRainfall: 0,
          activeStations: 0
        });
      }

      try {
        const query = `
          SELECT 
            AVG(CAST(Rain_Hourly AS DECIMAL(10,2))) as avg_rainfall,
            MAX(CAST(Rain_Hourly AS DECIMAL(10,2))) as max_rainfall,
            SUM(CAST(Rain_Hourly AS DECIMAL(10,2))) as total_rainfall,
            COUNT(*) as records
          FROM \`${station.table_name}\`
          WHERE ReportingTime >= DATE_SUB(NOW(), INTERVAL ${hoursBack} HOUR)
            AND Rain_Hourly IS NOT NULL
            AND Rain_Hourly != ''
            AND CAST(Rain_Hourly AS DECIMAL(10,2)) >= 0
        `;

        const result = await db.query(query);
        
        if (result.length > 0 && result[0].records > 0) {
          const districtData = districtMap.get(station.district);
          const avg = parseFloat(result[0].avg_rainfall) || 0;
          const max = parseFloat(result[0].max_rainfall) || 0;
          const total = parseFloat(result[0].total_rainfall) || 0;

          districtData.stations.push({
            name: station.station_name,
            avg_rainfall: avg,
            max_rainfall: max
          });
          districtData.totalRainfall += total;
          districtData.maxRainfall = Math.max(districtData.maxRainfall, max);
          districtData.activeStations++;
        }
      } catch (err) {
        console.warn(`⚠️ District summary error for ${station.table_name}: ${err.message}`);
      }
    }

    // Calculate averages
    const summary = Array.from(districtMap.values()).map(d => ({
      ...d,
      avgRainfall: d.activeStations > 0 ? d.totalRainfall / d.activeStations : 0
    })).sort((a, b) => b.totalRainfall - a.totalRainfall);

    res.json({
      timeRange,
      generatedAt: new Date().toISOString(),
      totalDistricts: summary.length,
      summary
    });
  } catch (err) {
    console.error("❌ District summary error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Daily Closing of Rainfall Data
 * Get daily rainfall stats for a specific station
 */
export async function getDailyClosing(req, res) {
  try {
    const { equipment, district, station, date } = req.query;
    const metaList = getStationsList();
    let filteredStations = metaList;
    
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    if (station) filteredStations = filteredStations.filter(s => s.table_name === station);
    
    if (filteredStations.length === 0) {
      return res.json({ total_rainfall: 0, avg_rainfall: 0, max_rainfall: 0, min_rainfall: 0, data_points: 0 });
    }

    const targetDate = date || new Date().toISOString().split('T')[0];

    // If station is not specified, aggregate across all filtered stations (no single-station default like Dewal)
    if (!station) {
      const aggregated = await aggregateDailyClosing(filteredStations, targetDate, equipment, district);
      return res.json(aggregated);
    }

    // Explicit station: pick best matching table and return its stats
    const { station: targetStation, rainfallColumn } = await pickBestStation(filteredStations, targetDate);

    // Get aggregate statistics
    const statsQuery = `
      SELECT 
        SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
        AVG(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as avg_rainfall,
        MAX(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as max_rainfall,
        MIN(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as min_rainfall,
        COUNT(*) as data_points,
        MAX(ReportingTime) as last_updated
      FROM \`${targetStation.table_name}\`
      WHERE DATE(ReportingTime) = ?
        AND \`${rainfallColumn}\` IS NOT NULL
        AND \`${rainfallColumn}\` != ''
        AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
    `;

    const statsResult = await db.query(statsQuery, [targetDate]);

    // Get hourly breakdown for chart
    const hourlyQuery = `
      SELECT 
        HOUR(ReportingTime) as hour,
        SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rainfall,
        COUNT(*) as readings
      FROM \`${targetStation.table_name}\`
      WHERE DATE(ReportingTime) = ?
        AND \`${rainfallColumn}\` IS NOT NULL
        AND \`${rainfallColumn}\` != ''
        AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
      GROUP BY HOUR(ReportingTime)
      ORDER BY hour
    `;

    const hourlyResult = await db.query(hourlyQuery, [targetDate]);

    // Format hourly data with all 24 hours (fill missing with 0)
    const hourlyData = Array.from({ length: 24 }, (_, i) => {
      const hourData = hourlyResult.find(h => h.hour === i);
      return {
        hour: i,
        rainfall: hourData ? parseFloat(hourData.rainfall) || 0 : 0,
        readings: hourData ? hourData.readings : 0
      };
    });

    // Calculate rainfall intensity classification (IMD standards)
    const totalRainfall = parseFloat(statsResult[0].total_rainfall) || 0;
    let intensity = 'No Rain';
    if (totalRainfall > 0 && totalRainfall < 2.5) intensity = 'Very Light';
    else if (totalRainfall >= 2.5 && totalRainfall < 15.5) intensity = 'Light';
    else if (totalRainfall >= 15.5 && totalRainfall < 64.5) intensity = 'Moderate';
    else if (totalRainfall >= 64.5 && totalRainfall < 115.5) intensity = 'Heavy';
    else if (totalRainfall >= 115.5 && totalRainfall < 204.4) intensity = 'Very Heavy';
    else if (totalRainfall >= 204.4) intensity = 'Extremely Heavy';
    
    res.json({
      station_name: targetStation.station_name,
      latitude: targetStation.latitude,
      longitude: targetStation.longitude,
      district: targetStation.district,
      type: targetStation.type,
      total_rainfall: totalRainfall,
      avg_rainfall: parseFloat(statsResult[0].avg_rainfall) || 0,
      max_rainfall: parseFloat(statsResult[0].max_rainfall) || 0,
      min_rainfall: parseFloat(statsResult[0].min_rainfall) || 0,
      data_points: statsResult[0].data_points || 0,
      last_updated: statsResult[0].last_updated,
      intensity: intensity,
      date: targetDate,
      hourly_data: hourlyData
    });
  } catch (err) {
    console.error("❌ Daily closing error:", err);
    res.status(500).json({ error: err.message });
  }
}

// Top 10 stations by daily closing (default: previous day, closed at 20:00 IST)
export async function getDailyClosingTop(req, res) {
  try {
    const { equipment, district, date } = req.query;
    let stations = getStationsList();

    if (equipment) stations = stations.filter(s => s.type === equipment);
    if (district) stations = stations.filter(s => s.district && s.district.toLowerCase() === district.toLowerCase());

    const targetDate = date || getISTDateString(-1); // previous day by default
    const rows = [];

    for (const st of stations) {
      if (!st.table_name) continue;
      const rainfallColumn = await detectRainColumn(st.table_name);
      if (!rainfallColumn) continue;

      const query = `
        SELECT 
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
          COUNT(*) as data_points
        FROM \`${st.table_name}\`
        WHERE DATE(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
          AND \`${rainfallColumn}\` != ''
          AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
      `;

      try {
        const result = await db.query(query, [targetDate]);
        const total = parseFloat(result[0].total_rainfall) || 0;
        const peak = await getPeakRainfall(st.table_name, rainfallColumn, targetDate);
        rows.push({
          station_name: st.station_name,
          table_name: st.table_name,
          district: st.district,
          type: st.type,
          latitude: st.latitude,
          longitude: st.longitude,
          total_rainfall: total,
          max_rainfall: peak.max_rainfall,
          max_time: peak.max_time,
          data_points: result[0].data_points || 0
        });
      } catch (err) {
        continue;
      }
    }

    const top10 = rows.sort((a, b) => (b.total_rainfall || 0) - (a.total_rainfall || 0)).slice(0, 10);

    res.json({
      date: targetDate,
      closedAt: '20:00 IST',
      totalStationsConsidered: rows.length,
      top10
    });
  } catch (err) {
    console.error("❌ Daily closing top10 error:", err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * Export Daily Rainfall Data as CSV (password protected)
 */
export async function exportDailyCSV(req, res) {
  try {
    const { password } = req.query;
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    // Reuse daily closing logic to get data
    const data = await getDailyClosingData(req.query);
    
    const csv = `Station,District,Date,Total Rainfall (mm),Avg Rainfall (mm),Max Rainfall (mm),Min Rainfall (mm),Data Points\n${data.station_name},${data.district},${req.query.date},${data.total_rainfall},${data.avg_rainfall},${data.max_rainfall},${data.min_rainfall},${data.data_points}`;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="daily-rainfall-${req.query.date}.csv"`);
    res.send(csv);
  } catch (err) {
    console.error("❌ CSV export error:", err);
    res.status(500).json({ error: err.message });
  }
}

// Helper function for daily closing data
async function getDailyClosingData(params) {
  const { equipment, district, station, date } = params;
  const metaList = getStationsList();
  let filteredStations = metaList;
  
  if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
  if (district) filteredStations = filteredStations.filter(s => s.district === district);
  if (station) filteredStations = filteredStations.filter(s => s.table_name === station);
  
  const targetDate = date || new Date().toISOString().split('T')[0];
  const { station: targetStation, rainfallColumn } = await pickBestStation(filteredStations, targetDate);

  const query = `
    SELECT 
      SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
      AVG(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as avg_rainfall,
      MAX(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as max_rainfall,
      MIN(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as min_rainfall,
      COUNT(*) as data_points
    FROM \`${targetStation.table_name}\`
    WHERE DATE(ReportingTime) = ?
      AND \`${rainfallColumn}\` IS NOT NULL
      AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
  `;
  
  const result = await db.query(query, [targetDate]);
  
  return {
    station_name: targetStation.station_name,
    district: targetStation.district,
    total_rainfall: parseFloat(result[0].total_rainfall) || 0,
    avg_rainfall: parseFloat(result[0].avg_rainfall) || 0,
    max_rainfall: parseFloat(result[0].max_rainfall) || 0,
    min_rainfall: parseFloat(result[0].min_rainfall) || 0,
    data_points: result[0].data_points || 0
  };
}

async function aggregateDailyClosing(stations, targetDate, equipment, district) {
  let total = 0;
  let dataPoints = 0;
  let maxRain = 0;
  let minRain = Infinity;
  let lastUpdated = null;
  const hourlyTotals = Array.from({ length: 24 }, () => ({ rainfall: 0, readings: 0 }));

  for (const st of stations) {
    if (!st.table_name) continue;
    const rainfallColumn = await detectRainColumn(st.table_name);
    if (!rainfallColumn) continue;

    const statsQuery = `
      SELECT 
        SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
        AVG(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as avg_rainfall,
        MAX(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as max_rainfall,
        MIN(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as min_rainfall,
        COUNT(*) as data_points,
        MAX(ReportingTime) as last_updated
      FROM \`${st.table_name}\`
      WHERE DATE(ReportingTime) = ?
        AND \`${rainfallColumn}\` IS NOT NULL
        AND \`${rainfallColumn}\` != ''
        AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
    `;

    try {
      const stats = await db.query(statsQuery, [targetDate]);
      const stationTotal = parseFloat(stats[0].total_rainfall) || 0;
      const stationMax = parseFloat(stats[0].max_rainfall) || 0;
      const stationMin = stats[0].min_rainfall !== null ? parseFloat(stats[0].min_rainfall) : Infinity;
      const stationPoints = stats[0].data_points || 0;
      const stationLast = stats[0].last_updated;

      total += stationTotal;
      dataPoints += stationPoints;
      maxRain = Math.max(maxRain, stationMax);
      if (stationMin !== Infinity) minRain = Math.min(minRain, stationMin);
      if (stationLast && (!lastUpdated || new Date(stationLast) > new Date(lastUpdated))) {
        lastUpdated = stationLast;
      }

      const hourlyQuery = `
        SELECT 
          HOUR(ReportingTime) as hour,
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rainfall,
          COUNT(*) as readings
        FROM \`${st.table_name}\`
        WHERE DATE(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
          AND \`${rainfallColumn}\` != ''
          AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
        GROUP BY HOUR(ReportingTime)
        ORDER BY hour
      `;

      const hourlyResult = await db.query(hourlyQuery, [targetDate]);
      hourlyResult.forEach(hr => {
        const hourIdx = hr.hour;
        hourlyTotals[hourIdx].rainfall += parseFloat(hr.rainfall) || 0;
        hourlyTotals[hourIdx].readings += hr.readings || 0;
      });
    } catch (err) {
      continue;
    }
  }

  const hourly_data = hourlyTotals.map((h, i) => ({ hour: i, rainfall: h.rainfall, readings: h.readings }));
  const avgRainfall = dataPoints > 0 ? total / dataPoints : 0;
  const minRainfall = minRain === Infinity ? 0 : minRain;

  let intensity = 'No Rain';
  if (total > 0 && total < 2.5) intensity = 'Very Light';
  else if (total >= 2.5 && total < 15.5) intensity = 'Light';
  else if (total >= 15.5 && total < 64.5) intensity = 'Moderate';
  else if (total >= 64.5 && total < 115.5) intensity = 'Heavy';
  else if (total >= 115.5 && total < 204.4) intensity = 'Very Heavy';
  else if (total >= 204.4) intensity = 'Extremely Heavy';

  return {
    station_name: 'All Stations',
    latitude: null,
    longitude: null,
    district: district || 'All',
    type: equipment || 'All',
    total_rainfall: total,
    avg_rainfall: avgRainfall,
    max_rainfall: maxRain,
    min_rainfall: minRainfall,
    data_points: dataPoints,
    last_updated: lastUpdated,
    intensity,
    date: targetDate,
    hourly_data
  };
}

async function pickBestStation(stations, targetDate) {
  let best = null;

  for (const station of stations) {
    if (!station.table_name) continue;
    const rainfallColumn = await detectRainColumn(station.table_name);
    if (!rainfallColumn) continue;

    const query = `
      SELECT 
        SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
        COUNT(*) as data_points
      FROM \`${station.table_name}\`
      WHERE DATE(ReportingTime) = ?
        AND \`${rainfallColumn}\` IS NOT NULL
        AND \`${rainfallColumn}\` != ''
        AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
    `;

    try {
      const result = await db.query(query, [targetDate]);
      const total = parseFloat(result[0].total_rainfall) || 0;
      const points = result[0].data_points || 0;
      if (!best || total > best.total || (total === best.total && points > best.points)) {
        best = { station, rainfallColumn, total, points };
      }
    } catch (err) {
      continue;
    }
  }

  // If all stations failed, default to first with detected column
  if (!best) {
    const fallbackStation = stations[0];
    const rainfallColumn = await detectRainColumn(fallbackStation.table_name) || 'Rain Hourly';
    best = { station: fallbackStation, rainfallColumn, total: 0, points: 0 };
  }

  return best;
}

async function detectRainColumn(tableName) {
  try {
    const columns = await db.query(`SHOW COLUMNS FROM \`${tableName}\``);
    const columnNames = columns.map(c => c.Field);
    if (columnNames.includes('Rain Hourly')) return 'Rain Hourly';
    if (columnNames.includes('Rain_Hourly')) return 'Rain_Hourly';
    if (columnNames.includes('Rain_Daily')) return 'Rain_Daily';
    if (columnNames.includes('Rain Dailiy')) return 'Rain Dailiy';
    if (columnNames.includes('Rain Daily')) return 'Rain Daily';
    return null;
  } catch (err) {
    return null;
  }
}

function getISTDateString(offsetDays = 0) {
  const tzOffsetMs = 5.5 * 60 * 60 * 1000;
  const targetMs = Date.now() + tzOffsetMs + offsetDays * 24 * 60 * 60 * 1000;
  const d = new Date(targetMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function getPeakRainfall(tableName, rainfallColumn, targetDate) {
  const peakQuery = `
    SELECT 
      CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) as val,
      ReportingTime as ts
    FROM \`${tableName}\`
    WHERE DATE(ReportingTime) = ?
      AND \`${rainfallColumn}\` IS NOT NULL
      AND \`${rainfallColumn}\` != ''
      AND CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) >= 0
    ORDER BY CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) DESC
    LIMIT 1
  `;

  try {
    const result = await db.query(peakQuery, [targetDate]);
    if (result.length === 0) return { max_rainfall: 0, max_time: null };
    return { max_rainfall: parseFloat(result[0].val) || 0, max_time: result[0].ts };
  } catch (err) {
    return { max_rainfall: 0, max_time: null };
  }
}

/**
 * Calculate rainfall intensity category
 */
function calculateIntensity(rainfall) {
  if (rainfall === 0) return 'none';
  if (rainfall < 2.5) return 'light';
  if (rainfall < 10) return 'moderate';
  if (rainfall < 50) return 'heavy';
  return 'very_heavy';
}

/**
 * Get 15-minute data for chosen station
 */
export async function getFifteenMinData(req, res) {
  try {
    const { station, startDate, endDate } = req.query;
    const metaList = getStationsList();
    
    if (!station) {
      return res.status(400).json({ error: 'Station parameter is required' });
    }
    
    const targetStation = metaList.find(s => s.table_name === station);
    if (!targetStation) {
      return res.status(404).json({ error: 'Station not found' });
    }
    
    const start = startDate || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    // Get alert thresholds
    const alertsConfig = loadAlertsConfig();
    // Use nullish coalescing so zero values remain valid
    const rainfallThreshold = alertsConfig?.thresholds?.rainfall ?? 80;
    const staleHours = alertsConfig?.thresholds?.staleHours ?? 3;
    const batteryThreshold = alertsConfig?.thresholds?.battery ?? 11.5;
    
    // Detect column names dynamically for this station
    let rainfallColumn = 'Rain Hourly';
    let temperatureColumn = null;
    let humidityColumn = null;
    let windSpeedColumn = null;
    let batteryColumn = null;
    
    try {
      const columns = await db.query(`SHOW COLUMNS FROM \`${targetStation.table_name}\``);
      const columnNames = columns.map(c => c.Field);
      
      // Detect rainfall column
      if (columnNames.includes('Rain Hourly')) rainfallColumn = 'Rain Hourly';
      else if (columnNames.includes('Rain_Hourly')) rainfallColumn = 'Rain_Hourly';
      
      // Detect temperature column
      if (columnNames.includes('Temperature (°C)')) temperatureColumn = 'Temperature (°C)';
      else if (columnNames.includes('Temperature')) temperatureColumn = 'Temperature';
      else if (columnNames.includes('Temp')) temperatureColumn = 'Temp';
      
      // Detect humidity column
      if (columnNames.includes('Humidity (%)')) humidityColumn = 'Humidity (%)';
      else if (columnNames.includes('Humidity')) humidityColumn = 'Humidity';
      
      // Detect wind speed column
      if (columnNames.includes('Wind Speed (kmph)')) windSpeedColumn = 'Wind Speed (kmph)';
      else if (columnNames.includes('Wind Speed')) windSpeedColumn = 'Wind Speed';
      else if (columnNames.includes('WindSpeed')) windSpeedColumn = 'WindSpeed';
      
      // Detect battery column
      if (columnNames.includes('Battery (V)')) batteryColumn = 'Battery (V)';
      else if (columnNames.includes('Battery')) batteryColumn = 'Battery';
      
    } catch (err) {
      console.warn('Could not detect column names:', err.message);
    }
    
    // Build dynamic SELECT clause
    const temperatureSelect = temperatureColumn ? `\`${temperatureColumn}\` as temperature` : 'NULL as temperature';
    const humiditySelect = humidityColumn ? `\`${humidityColumn}\` as humidity` : 'NULL as humidity';
    const windSpeedSelect = windSpeedColumn ? `\`${windSpeedColumn}\` as wind_speed` : 'NULL as wind_speed';
    const batterySelect = batteryColumn ? `\`${batteryColumn}\` as battery` : 'NULL as battery';
    
    const query = `
      SELECT 
        ReportingTime as timestamp,
        CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) as rainfall,
        ${temperatureSelect},
        ${humiditySelect},
        ${windSpeedSelect},
        ${batterySelect}
      FROM \`${targetStation.table_name}\`
      WHERE DATE(ReportingTime) BETWEEN ? AND ?
      ORDER BY ReportingTime DESC
      LIMIT 500
    `;
    
    const data = await db.query(query, [start, end]);
    
    // Calculate statistics and alerts
    let totalRainfall = 0;
    let maxRainfall = 0;
    let alerts = [];
    const now = new Date();
    
    const processedData = data.map((row, idx) => {
      const rainfall = parseFloat(row.rainfall) || 0;
      const battery = parseFloat(row.battery) || null;
      const timestamp = new Date(row.timestamp);
      const hoursAgo = (now - timestamp) / (1000 * 60 * 60);
      
      totalRainfall += rainfall;
      if (rainfall > maxRainfall) maxRainfall = rainfall;
      
      // Detect alerts for this row
      const rowAlerts = [];
      if (rainfall >= rainfallThreshold) {
        rowAlerts.push({ type: 'high_rainfall', severity: 'danger', message: `High rainfall: ${rainfall.toFixed(1)} mm` });
      } else if (rainfall >= rainfallThreshold * 0.7) {
        rowAlerts.push({ type: 'moderate_rainfall', severity: 'warning', message: `Moderate rainfall: ${rainfall.toFixed(1)} mm` });
      }
      
      if (battery !== null && battery < batteryThreshold) {
        rowAlerts.push({ type: 'low_battery', severity: 'warning', message: `Low battery: ${battery.toFixed(1)} V` });
      }
      
      if (idx === 0 && hoursAgo > staleHours) {
        rowAlerts.push({ type: 'stale_data', severity: 'warning', message: `Data is ${hoursAgo.toFixed(1)} hours old` });
      }
      
      return {
        timestamp: row.timestamp,
        rainfall: rainfall,
        temperature: parseFloat(row.temperature) || null,
        humidity: parseFloat(row.humidity) || null,
        wind_speed: parseFloat(row.wind_speed) || null,
        battery: battery,
        alerts: rowAlerts
      };
    });
    
    // Station-level alerts
    if (data.length > 0) {
      const latestTimestamp = new Date(data[0].timestamp);
      const hoursAgo = (now - latestTimestamp) / (1000 * 60 * 60);
      
      if (hoursAgo > staleHours) {
        alerts.push({ 
          type: 'stale_data', 
          severity: 'warning', 
          message: `Station data is ${hoursAgo.toFixed(1)} hours old. Last update: ${latestTimestamp.toLocaleString()}` 
        });
      }
      
      if (maxRainfall >= rainfallThreshold) {
        alerts.push({ 
          type: 'high_rainfall', 
          severity: 'danger', 
          message: `High rainfall detected: ${maxRainfall.toFixed(1)} mm (Threshold: ${rainfallThreshold} mm)` 
        });
      }
      
      const latestBattery = parseFloat(data[0].battery) || null;
      if (latestBattery !== null && latestBattery < batteryThreshold) {
        alerts.push({ 
          type: 'low_battery', 
          severity: 'warning', 
          message: `Low battery: ${latestBattery.toFixed(1)} V (Threshold: ${batteryThreshold} V)` 
        });
      }
    }
    
    res.json({
      station_name: targetStation.station_name,
      district: targetStation.district,
      type: targetStation.type,
      latitude: targetStation.latitude,
      longitude: targetStation.longitude,
      date_range: { start, end },
      statistics: {
        total_records: data.length,
        total_rainfall: parseFloat(totalRainfall.toFixed(2)),
        max_rainfall: parseFloat(maxRainfall.toFixed(2)),
        avg_rainfall: data.length > 0 ? parseFloat((totalRainfall / data.length).toFixed(2)) : 0,
        latest_reading: data.length > 0 ? data[0].timestamp : null,
        data_freshness_hours: data.length > 0 ? parseFloat(((now - new Date(data[0].timestamp)) / (1000 * 60 * 60)).toFixed(2)) : null
      },
      alerts: alerts,
      data: processedData
    });
  } catch (error) {
    console.error('Error fetching 15-min data:', error);
    res.status(500).json({ error: 'Failed to fetch 15-minute data' });
  }
}

/**
 * Overview of recent data across all stations for last N minutes (default 15)
 * Returns per-station latest reading within window, sum rainfall in window,
 * station-level alerts, and global summary statistics.
 */
export async function getRecentOverview(req, res) {
  try {
    const { window = '15' } = req.query;
    const windowMinutes = Math.max(1, Math.min(parseInt(window, 10) || 15, 720)); // clamp 1..720
    const alertsConfig = loadAlertsConfig();
    const rainfallThreshold = alertsConfig?.thresholds?.rainfall || 80;
    const staleHours = alertsConfig?.thresholds?.staleHours || 3;
    const batteryThreshold = alertsConfig?.thresholds?.battery || 11.5;

    const metaList = getStationsList();
    const now = new Date();
    const startTime = new Date(now.getTime() - windowMinutes * 60 * 1000);

  const stations = [];
    let totalStations = 0;
    let activeStations = 0;
    let staleStations = 0;
    let totalRainfallAll = 0;
    let maxRainfallAll = 0;
    let maxStation = null;
  let alertCount = { high_rainfall: 0, moderate_rainfall: 0, low_battery: 0, stale_data: 0 };
  // Sensor coverage counters
  let sensorsCoverage = { temperature: 0, humidity: 0, wind: 0, battery: 0 };
  const freshnessList = [];

    // Helper to detect columns for a station
    async function detectColumns(tableName) {
      try {
        const columns = await db.query(`SHOW COLUMNS FROM \`${tableName}\``);
        const names = columns.map(c => c.Field);
        const rainfall = names.includes('Rain Hourly') ? 'Rain Hourly' : (names.includes('Rain_Hourly') ? 'Rain_Hourly' : null);
        const temperature = names.includes('Temperature (°C)') ? 'Temperature (°C)' : (names.includes('Temperature') ? 'Temperature' : (names.includes('Temp') ? 'Temp' : null));
        const humidity = names.includes('Humidity (%)') ? 'Humidity (%)' : (names.includes('Humidity') ? 'Humidity' : null);
        const wind = names.includes('Wind Speed (kmph)') ? 'Wind Speed (kmph)' : (names.includes('Wind Speed') ? 'Wind Speed' : (names.includes('WindSpeed') ? 'WindSpeed' : null));
        const battery = names.includes('Battery (V)') ? 'Battery (V)' : (names.includes('Battery') ? 'Battery' : null);
        return { rainfall, temperature, humidity, wind, battery };
      } catch (e) {
        return { rainfall: null, temperature: null, humidity: null, wind: null, battery: null };
      }
    }

    for (const meta of metaList) {
      totalStations += 1;
      const table = meta.table_name;
      const cols = await detectColumns(table);
      if (!cols.rainfall) {
        // Skip stations without a recognizable rainfall column
        continue;
      }
      if (cols.temperature) sensorsCoverage.temperature += 1;
      if (cols.humidity) sensorsCoverage.humidity += 1;
      if (cols.wind) sensorsCoverage.wind += 1;
      if (cols.battery) sensorsCoverage.battery += 1;

      // Sum rainfall in window and count
      const sumQuery = `
        SELECT 
          SUM(CAST(\`${cols.rainfall}\` AS DECIMAL(10,2))) AS sum_rainfall,
          COUNT(*) AS records
        FROM \`${table}\`
        WHERE ReportingTime >= ?
      `;
      const sumRows = await db.query(sumQuery, [startTime.toISOString().slice(0, 19).replace('T', ' ')]);
      const sumRainfall = parseFloat(sumRows?.[0]?.sum_rainfall) || 0;
      const records = sumRows?.[0]?.records || 0;

      // Latest reading (prefer within window; if none, fetch absolute latest to check staleness)
      const latestSelectParts = [
        'ReportingTime as timestamp',
        `CAST(\`${cols.rainfall}\` AS DECIMAL(10,2)) as rainfall`,
        cols.temperature ? `\`${cols.temperature}\` as temperature` : 'NULL as temperature',
        cols.humidity ? `\`${cols.humidity}\` as humidity` : 'NULL as humidity',
        cols.wind ? `\`${cols.wind}\` as wind_speed` : 'NULL as wind_speed',
        cols.battery ? `\`${cols.battery}\` as battery` : 'NULL as battery'
      ].join(', ');

      const latestInWindowQuery = `
        SELECT ${latestSelectParts}
        FROM \`${table}\`
        WHERE ReportingTime >= ?
        ORDER BY ReportingTime DESC
        LIMIT 1`;
      let latest = (await db.query(latestInWindowQuery, [startTime.toISOString().slice(0, 19).replace('T', ' ')]))?.[0] || null;

      if (!latest) {
        const latestAnyQuery = `
          SELECT ${latestSelectParts}
          FROM \`${table}\`
          ORDER BY ReportingTime DESC
          LIMIT 1`;
        latest = (await db.query(latestAnyQuery, []))?.[0] || null;
      }

      let alerts = [];
      let status = 'ok';
      let latestTs = latest ? new Date(latest.timestamp) : null;
      let freshnessHrs = latestTs ? (now - latestTs) / (1000 * 60 * 60) : null;

      if (freshnessHrs !== null) {
        freshnessList.push(freshnessHrs);
        if (freshnessHrs > staleHours) {
          alerts.push({ type: 'stale_data', severity: 'warning', message: `Last update ${freshnessHrs.toFixed(1)} hours ago` });
          alertCount.stale_data += 1;
        } else {
          activeStations += 1;
        }
      } else {
        staleStations += 1;
      }

      // No data in selected window -> mark as critical to match alerts emails
      if (records === 0) {
        alerts.push({ type: 'no_data_15min', severity: 'danger', message: `No data in last ${windowMinutes} min` });
      }

      const latestRain = latest ? (parseFloat(latest.rainfall) || 0) : 0;
      if (latestRain >= rainfallThreshold) {
        alerts.push({ type: 'high_rainfall', severity: 'danger', message: `High rainfall: ${latestRain.toFixed(1)} mm` });
        alertCount.high_rainfall += 1;
      } else if (latestRain >= rainfallThreshold * 0.7) {
        alerts.push({ type: 'moderate_rainfall', severity: 'warning', message: `Moderate rainfall: ${latestRain.toFixed(1)} mm` });
        alertCount.moderate_rainfall += 1;
      }

      const batt = latest && latest.battery != null ? parseFloat(latest.battery) : null;
      if (batt !== null && batt < batteryThreshold) {
        alerts.push({ type: 'low_battery', severity: 'warning', message: `Low battery: ${batt.toFixed(1)} V` });
        alertCount.low_battery += 1;
      }

  if (alerts.some(a => a.severity === 'danger')) status = 'danger';
      else if (alerts.length > 0) status = 'warning';

      totalRainfallAll += sumRainfall;
      if (sumRainfall > maxRainfallAll) {
        maxRainfallAll = sumRainfall;
        maxStation = meta.station_name;
      }

      stations.push({
        table_name: meta.table_name,
        station_name: meta.station_name,
        district: meta.district,
        type: meta.type,
        latitude: meta.latitude,
        longitude: meta.longitude,
        latest: latest ? {
          timestamp: latest.timestamp,
          rainfall: latestRain,
          temperature: latest.temperature != null ? parseFloat(latest.temperature) : null,
          humidity: latest.humidity != null ? parseFloat(latest.humidity) : null,
          wind_speed: latest.wind_speed != null ? parseFloat(latest.wind_speed) : null,
          battery: batt
        } : null,
        records,
        sum_rainfall: parseFloat(sumRainfall.toFixed(2)),
        freshness_hours: freshnessHrs !== null ? parseFloat(freshnessHrs.toFixed(2)) : null,
        alerts,
        status
      });
    }

    // Derived totals
    const reportingStations = stations.filter(s => s.records > 0).length;
    const rainfallStations = stations.filter(s => (s.sum_rainfall || 0) > 0).length;
    const avgRainfallPerActive = activeStations ? parseFloat((totalRainfallAll / activeStations).toFixed(2)) : 0;
    freshnessList.sort((a,b)=>a-b);
    function percentile(p){
      if (freshnessList.length === 0) return null;
      const idx = Math.ceil((p/100)*freshnessList.length)-1;
      return parseFloat(freshnessList[Math.max(0, Math.min(idx, freshnessList.length-1))].toFixed(2));
    }
    const p50 = percentile(50);
    const p95 = percentile(95);

    // Top stations by rainfall in window
    const topStations = stations
      .slice()
      .sort((a,b)=> (b.sum_rainfall||0) - (a.sum_rainfall||0))
      .slice(0,5)
      .map(s => ({
        station_name: s.station_name,
        district: s.district,
        table_name: s.table_name,
        sum_rainfall: s.sum_rainfall,
        latest_time: s.latest ? s.latest.timestamp : null
      }));

    const response = {
      window: {
        minutes: windowMinutes,
        start: startTime.toISOString(),
        end: now.toISOString()
      },
      totals: {
        stations: totalStations,
        active: activeStations,
        stale: totalStations - activeStations,
        alerts: alertCount,
        total_rainfall: parseFloat(totalRainfallAll.toFixed(2)),
        max_rainfall: parseFloat(maxRainfallAll.toFixed(2)),
        max_station: maxStation,
        reporting: reportingStations,
        rainfall_stations: rainfallStations,
        avg_rainfall_per_active: avgRainfallPerActive,
        freshness_p50: p50,
        freshness_p95: p95,
        sensors: sensorsCoverage
      },
      stations: stations.sort((a, b) => b.sum_rainfall - a.sum_rainfall),
      top_stations: topStations
    };

    res.json(response);
  } catch (error) {
    console.error('Error building recent overview:', error);
    res.status(500).json({ error: 'Failed to build recent overview' });
  }
}

/**
 * Export 15-minute data as CSV
 */
export async function exportFifteenMinCSV(req, res) {
  try {
    const { station, startDate, endDate, password } = req.query;
    
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const metaList = getStationsList();
    const targetStation = metaList.find(s => s.table_name === station);
    
    const start = startDate || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    let rainfallColumn = 'Rain Hourly';
    const query = `
      SELECT 
        ReportingTime,
        CAST(\`${rainfallColumn}\` AS DECIMAL(10,2)) as Rainfall,
        \`Temperature (°C)\`,
        \`Humidity (%)\`,
        \`Wind Speed (kmph)\`
      FROM \`${targetStation.table_name}\`
      WHERE DATE(ReportingTime) BETWEEN ? AND ?
      ORDER BY ReportingTime DESC
    `;
    
    const data = await db.query(query, [start, end]);
    
    const csv = [
      ['Station', 'Timestamp', 'Rainfall (mm)', 'Temperature (°C)', 'Humidity (%)', 'Wind Speed (kmph)'],
      ...data.map(row => [
        targetStation.station_name,
        row.ReportingTime,
        row.Rainfall || 0,
        row['Temperature (°C)'] || '',
        row['Humidity (%)'] || '',
        row['Wind Speed (kmph)'] || ''
      ])
    ].map(row => row.join(',')).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=fifteen-min-data-${station}-${start}-${end}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting 15-min CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
}

/**
 * Get 3-hourly rainfall comparison data
 */
export async function getThreeHourlyData(req, res) {
  try {
    const { equipment, district, date } = req.query;
    const metaList = getStationsList();
    
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const targetDate = date || new Date().toISOString().split('T')[0];
    const results = [];
    
    for (const station of filteredStations.slice(0, 50)) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          HOUR(ReportingTime) as hour,
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rainfall
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
        GROUP BY HOUR(ReportingTime)
        ORDER BY hour
      `;
      
      try {
        const data = await db.query(query, [targetDate]);
        
        // Group into 3-hour intervals
        const intervals = {
          '00-03': 0, '03-06': 0, '06-09': 0, '09-12': 0,
          '12-15': 0, '15-18': 0, '18-21': 0, '21-24': 0
        };
        
        data.forEach(row => {
          const h = row.hour;
          const rain = parseFloat(row.rainfall) || 0;
          if (h >= 0 && h < 3) intervals['00-03'] += rain;
          else if (h >= 3 && h < 6) intervals['03-06'] += rain;
          else if (h >= 6 && h < 9) intervals['06-09'] += rain;
          else if (h >= 9 && h < 12) intervals['09-12'] += rain;
          else if (h >= 12 && h < 15) intervals['12-15'] += rain;
          else if (h >= 15 && h < 18) intervals['15-18'] += rain;
          else if (h >= 18 && h < 21) intervals['18-21'] += rain;
          else if (h >= 21 && h < 24) intervals['21-24'] += rain;
        });
        
        results.push({
          station_name: station.station_name,
          district: station.district,
          intervals: intervals,
          total: Object.values(intervals).reduce((a, b) => a + b, 0)
        });
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    res.json({ date: targetDate, stations: results });
  } catch (error) {
    console.error('Error fetching 3-hourly data:', error);
    res.status(500).json({ error: 'Failed to fetch 3-hourly data' });
  }
}

/**
 * Export 3-hourly data as CSV
 */
export async function exportThreeHourlyCSV(req, res) {
  try {
    const { equipment, district, date, password } = req.query;
    
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const metaList = getStationsList();
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const targetDate = date || new Date().toISOString().split('T')[0];
    const csvRows = [['Station', 'District', '00-03', '03-06', '06-09', '09-12', '12-15', '15-18', '18-21', '21-24', 'Total']];
    
    for (const station of filteredStations.slice(0, 50)) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          HOUR(ReportingTime) as hour,
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rainfall
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
        GROUP BY HOUR(ReportingTime)
      `;
      
      try {
        const data = await db.query(query, [targetDate]);
        const intervals = { '00-03': 0, '03-06': 0, '06-09': 0, '09-12': 0, '12-15': 0, '15-18': 0, '18-21': 0, '21-24': 0 };
        
        data.forEach(row => {
          const h = row.hour;
          const rain = parseFloat(row.rainfall) || 0;
          if (h >= 0 && h < 3) intervals['00-03'] += rain;
          else if (h >= 3 && h < 6) intervals['03-06'] += rain;
          else if (h >= 6 && h < 9) intervals['06-09'] += rain;
          else if (h >= 9 && h < 12) intervals['09-12'] += rain;
          else if (h >= 12 && h < 15) intervals['12-15'] += rain;
          else if (h >= 15 && h < 18) intervals['15-18'] += rain;
          else if (h >= 18 && h < 21) intervals['18-21'] += rain;
          else if (h >= 21 && h < 24) intervals['21-24'] += rain;
        });
        
        const total = Object.values(intervals).reduce((a, b) => a + b, 0);
        csvRows.push([
          station.station_name,
          station.district,
          intervals['00-03'].toFixed(2),
          intervals['03-06'].toFixed(2),
          intervals['06-09'].toFixed(2),
          intervals['09-12'].toFixed(2),
          intervals['12-15'].toFixed(2),
          intervals['15-18'].toFixed(2),
          intervals['18-21'].toFixed(2),
          intervals['21-24'].toFixed(2),
          total.toFixed(2)
        ]);
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    const csv = csvRows.map(row => row.join(',')).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=three-hourly-${targetDate}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting 3-hourly CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
}

/**
 * Export 3-hourly data as PDF
 */
export async function exportThreeHourlyPDF(req, res) {
  try {
    const { equipment, district, date, password } = req.query;
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    const metaList = getStationsList();
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    const targetDate = date || new Date().toISOString().split('T')[0];

    // Collect data similar to CSV
    const results = [];
    for (const station of filteredStations.slice(0, 50)) {
      if (!station.table_name) continue;
      const rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT HOUR(ReportingTime) as hour,
               SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rainfall
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
        GROUP BY HOUR(ReportingTime)
        ORDER BY hour
      `;
      try {
        const data = await db.query(query, [targetDate]);
        const intervals = { '00-03': 0, '03-06': 0, '06-09': 0, '09-12': 0, '12-15': 0, '15-18': 0, '18-21': 0, '21-24': 0 };
        data.forEach(row => {
          const h = row.hour;
          const rain = parseFloat(row.rainfall) || 0;
          if (h >= 0 && h < 3) intervals['00-03'] += rain;
          else if (h >= 3 && h < 6) intervals['03-06'] += rain;
          else if (h >= 6 && h < 9) intervals['06-09'] += rain;
          else if (h >= 9 && h < 12) intervals['09-12'] += rain;
          else if (h >= 12 && h < 15) intervals['12-15'] += rain;
          else if (h >= 15 && h < 18) intervals['15-18'] += rain;
          else if (h >= 18 && h < 21) intervals['18-21'] += rain;
          else if (h >= 21 && h < 24) intervals['21-24'] += rain;
        });
        const total = Object.values(intervals).reduce((a, b) => a + b, 0);
        results.push({
          station_name: station.station_name,
          district: station.district,
          intervals,
          total
        });
      } catch (err) {
        console.warn(`PDF query error for ${station.table_name}: ${err.message}`);
      }
    }

    // Build PDF
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const filename = `three-hourly-${targetDate}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    doc.pipe(res);

    // Header
    doc.fontSize(16).text('Uttarakhand State Disaster Management Authority', { align: 'center' });
    doc.moveDown(0.2);
    doc.fontSize(12).text('3-Hourly Rainfall Report', { align: 'center' });
    doc.moveDown(0.2);
    const subtitle = [`Date: ${targetDate}`];
    if (equipment) subtitle.push(`Equipment: ${equipment}`);
    if (district) subtitle.push(`District: ${district}`);
    doc.text(subtitle.join(' | '), { align: 'center' });
    doc.moveDown(1);

    // Table header
    const cols = ['Station', 'District', '00-03', '03-06', '06-09', '09-12', '12-15', '15-18', '18-21', '21-24', 'Total'];
    const colWidths = [140, 80, 45,45,45,45,45,45,45,45, 55];
    const startX = doc.x;
    function drawRow(values, bold=false) {
      let x = startX;
      values.forEach((v, i) => {
        if (bold) doc.font('Helvetica-Bold'); else doc.font('Helvetica');
        doc.text(String(v), x, doc.y, { width: colWidths[i], continued: false });
        x += colWidths[i] + 6;
      });
      doc.moveDown(0.5);
    }
    drawRow(cols, true);

    // Rows
    results.forEach(r => {
      drawRow([
        r.station_name,
        r.district || '-',
        r.intervals['00-03'].toFixed(2),
        r.intervals['03-06'].toFixed(2),
        r.intervals['06-09'].toFixed(2),
        r.intervals['09-12'].toFixed(2),
        r.intervals['12-15'].toFixed(2),
        r.intervals['15-18'].toFixed(2),
        r.intervals['18-21'].toFixed(2),
        r.intervals['21-24'].toFixed(2),
        r.total.toFixed(2)
      ]);
    });

    // Summary
    doc.moveDown(1);
    const overall = results.reduce((acc, r) => acc + r.total, 0);
    doc.font('Helvetica-Bold').text(`Overall Total Rainfall: ${overall.toFixed(2)} mm`);
    // Add a simple intervals bar chart (aggregated across stations)
    try {
      const intervalsOrder = ['00-03','03-06','06-09','09-12','12-15','15-18','18-21','21-24'];
      const agg = intervalsOrder.reduce((o, k) => (o[k] = 0, o), {});
      results.forEach(r => intervalsOrder.forEach(k => { agg[k] += r.intervals[k] || 0; }));
      doc.moveDown(0.5);
      const chartTitle = 'Aggregated 3-Hour Intervals Chart';
      doc.font('Helvetica-Bold').text(chartTitle);

      const marginX = 20;
      const chartX = doc.x;
      const chartY = doc.y + 10;
      const chartW = doc.page.width - doc.page.margins.left - doc.page.margins.right - marginX;
      const chartH = 160;

      // Box
      doc.rect(chartX, chartY, chartW, chartH).stroke('#e5e7eb');

      const values = intervalsOrder.map(k => agg[k]);
      const maxV = Math.max(1, ...values);
      const barW = chartW / (intervalsOrder.length * 1.5);
      const gap = barW / 2;
      let x = chartX + gap;

      intervalsOrder.forEach((label, idx) => {
        const v = agg[label];
        const h = (v / maxV) * (chartH - 40);
        const barX = x + idx * (barW + gap);
        const barY = chartY + chartH - 20 - h;
        doc.save();
        doc.rect(barX, barY, barW, h).fill('#3b82f6');
        doc.restore();
        // label
        doc.fontSize(8).fillColor('#111827').text(label, barX - 6, chartY + chartH - 18, { width: barW + 12, align: 'center' });
      });

      // y-axis max label
      doc.fontSize(8).fillColor('#6b7280').text(`${maxV.toFixed(1)} mm`, chartX + 2, chartY + 2);
      doc.moveDown(1);
    } catch (e) {
      // Chart is optional; proceed if drawing fails
      console.warn('PDF chart draw error:', e.message);
    }

    doc.end();
  } catch (error) {
    console.error('Error exporting 3-hourly PDF:', error);
    res.status(500).json({ error: 'Failed to export PDF' });
  }
}

/**
 * Get monthly crosstab data (stations vs dates)
 */
export async function getMonthlyCrosstab(req, res) {
  try {
    const { equipment, district, month, year } = req.query;
    const metaList = getStationsList();
    
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const targetYear = year || new Date().getFullYear();
    const targetMonth = month || (new Date().getMonth() + 1);
    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    
    const results = [];
    
    for (const station of filteredStations.slice(0, 30)) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          DAY(ReportingTime) as day,
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as daily_rainfall
        FROM \`${station.table_name}\`
        WHERE YEAR(ReportingTime) = ? AND MONTH(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
        GROUP BY DAY(ReportingTime)
        ORDER BY day
      `;
      
      try {
        const data = await db.query(query, [targetYear, targetMonth]);
        const dailyData = {};
        data.forEach(row => {
          dailyData[row.day] = parseFloat(row.daily_rainfall) || 0;
        });
        
        results.push({
          station_name: station.station_name,
          district: station.district,
          daily_data: dailyData
        });
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    res.json({
      year: targetYear,
      month: targetMonth,
      days_in_month: daysInMonth,
      stations: results
    });
  } catch (error) {
    console.error('Error fetching monthly crosstab:', error);
    res.status(500).json({ error: 'Failed to fetch monthly crosstab' });
  }
}

/**
 * Export monthly crosstab as CSV
 */
export async function exportMonthlyCrosstabCSV(req, res) {
  try {
    const { equipment, district, month, year, password } = req.query;
    
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const metaList = getStationsList();
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const targetYear = year || new Date().getFullYear();
    const targetMonth = month || (new Date().getMonth() + 1);
    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    
    const header = ['Station', 'District', ...Array.from({ length: daysInMonth }, (_, i) => `Day ${i + 1}`), 'Total'];
    const csvRows = [header];
    
    for (const station of filteredStations.slice(0, 30)) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          DAY(ReportingTime) as day,
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as daily_rainfall
        FROM \`${station.table_name}\`
        WHERE YEAR(ReportingTime) = ? AND MONTH(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
        GROUP BY DAY(ReportingTime)
      `;
      
      try {
        const data = await db.query(query, [targetYear, targetMonth]);
        const dailyData = {};
        data.forEach(row => {
          dailyData[row.day] = parseFloat(row.daily_rainfall) || 0;
        });
        
        const row = [station.station_name, station.district];
        let total = 0;
        for (let day = 1; day <= daysInMonth; day++) {
          const rainfall = dailyData[day] || 0;
          row.push(rainfall.toFixed(2));
          total += rainfall;
        }
        row.push(total.toFixed(2));
        csvRows.push(row);
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    const csv = csvRows.map(row => row.join(',')).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=monthly-crosstab-${targetYear}-${targetMonth}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting monthly crosstab CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
}

/**
 * Get statistics at State/Division/District levels
 */
export async function getStatistics(req, res) {
  try {
    const { level, division, district, startDate, endDate } = req.query;
    const metaList = getStationsList();
    
    let filteredStations = metaList;
    if (division) filteredStations = filteredStations.filter(s => s.division === division);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    const stats = {
      state: { total_rainfall: 0, avg_rainfall: 0, max_rainfall: 0, station_count: 0 },
      districts: {},
      divisions: {}
    };
    
    for (const station of filteredStations) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
          AVG(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as avg_rainfall,
          MAX(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as max_rainfall
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) BETWEEN ? AND ?
          AND \`${rainfallColumn}\` IS NOT NULL
      `;
      
      try {
        const result = await db.query(query, [start, end]);
        const total = parseFloat(result[0].total_rainfall) || 0;
        const avg = parseFloat(result[0].avg_rainfall) || 0;
        const max = parseFloat(result[0].max_rainfall) || 0;
        
        // State level
        stats.state.total_rainfall += total;
        stats.state.avg_rainfall += avg;
        stats.state.max_rainfall = Math.max(stats.state.max_rainfall, max);
        stats.state.station_count++;
        
        // District level
        const dist = station.district || 'Unknown';
        if (!stats.districts[dist]) {
          stats.districts[dist] = { total_rainfall: 0, avg_rainfall: 0, max_rainfall: 0, station_count: 0 };
        }
        stats.districts[dist].total_rainfall += total;
        stats.districts[dist].avg_rainfall += avg;
        stats.districts[dist].max_rainfall = Math.max(stats.districts[dist].max_rainfall, max);
        stats.districts[dist].station_count++;
        
        // Division level
        const div = station.division || 'Unknown';
        if (!stats.divisions[div]) {
          stats.divisions[div] = { total_rainfall: 0, avg_rainfall: 0, max_rainfall: 0, station_count: 0 };
        }
        stats.divisions[div].total_rainfall += total;
        stats.divisions[div].avg_rainfall += avg;
        stats.divisions[div].max_rainfall = Math.max(stats.divisions[div].max_rainfall, max);
        stats.divisions[div].station_count++;
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    // Calculate averages
    if (stats.state.station_count > 0) {
      stats.state.avg_rainfall /= stats.state.station_count;
    }
    Object.keys(stats.districts).forEach(dist => {
      if (stats.districts[dist].station_count > 0) {
        stats.districts[dist].avg_rainfall /= stats.districts[dist].station_count;
      }
    });
    Object.keys(stats.divisions).forEach(div => {
      if (stats.divisions[div].station_count > 0) {
        stats.divisions[div].avg_rainfall /= stats.divisions[div].station_count;
      }
    });
    
    res.json({ level, startDate: start, endDate: end, stats });
  } catch (error) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
}

/**
 * Export statistics as CSV
 */
export async function exportStatisticsCSV(req, res) {
  try {
    const { level, division, district, startDate, endDate, password } = req.query;
    
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const metaList = getStationsList();
    let filteredStations = metaList;
    if (division) filteredStations = filteredStations.filter(s => s.division === division);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    const csvRows = [['Level', 'Name', 'Total Rainfall (mm)', 'Avg Rainfall (mm)', 'Max Rainfall (mm)', 'Station Count']];
    const stats = {};
    
    for (const station of filteredStations) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
          AVG(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as avg_rainfall,
          MAX(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as max_rainfall
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) BETWEEN ? AND ?
          AND \`${rainfallColumn}\` IS NOT NULL
      `;
      
      try {
        const result = await db.query(query, [start, end]);
        const key = level === 'district' ? station.district : (level === 'division' ? station.division : 'State');
        
        if (!stats[key]) {
          stats[key] = { total: 0, avg: 0, max: 0, count: 0 };
        }
        
        stats[key].total += parseFloat(result[0].total_rainfall) || 0;
        stats[key].avg += parseFloat(result[0].avg_rainfall) || 0;
        stats[key].max = Math.max(stats[key].max, parseFloat(result[0].max_rainfall) || 0);
        stats[key].count++;
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    Object.keys(stats).forEach(key => {
      const s = stats[key];
      csvRows.push([
        level || 'state',
        key,
        s.total.toFixed(2),
        (s.avg / s.count).toFixed(2),
        s.max.toFixed(2),
        s.count
      ]);
    });
    
    const csv = csvRows.map(row => row.join(',')).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=statistics-${level}-${start}-${end}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting statistics CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
}

/**
 * Get Top 10 stations by rainfall and daily weather stats
 */
export async function getTop10(req, res) {
  try {
    const { equipment, district, date } = req.query;
    const metaList = getStationsList();
    
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const targetDate = date || new Date().toISOString().split('T')[0];
    const stationStats = [];
    
    for (const station of filteredStations) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
          AVG(CAST(\`Temperature (°C)\` AS DECIMAL(10,2))) as avg_temp,
          MAX(CAST(\`Temperature (°C)\` AS DECIMAL(10,2))) as max_temp,
          MIN(CAST(\`Temperature (°C)\` AS DECIMAL(10,2))) as min_temp,
          AVG(CAST(\`Humidity (%)\` AS DECIMAL(10,2))) as avg_humidity,
          AVG(CAST(\`Wind Speed (kmph)\` AS DECIMAL(10,2))) as avg_wind_speed
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) = ?
          AND \`${rainfallColumn}\` IS NOT NULL
      `;
      
      try {
        const result = await db.query(query, [targetDate]);
        if (result[0].total_rainfall !== null) {
          stationStats.push({
            station_name: station.station_name,
            district: station.district,
            latitude: station.latitude,
            longitude: station.longitude,
            total_rainfall: parseFloat(result[0].total_rainfall) || 0,
            avg_temp: parseFloat(result[0].avg_temp) || null,
            max_temp: parseFloat(result[0].max_temp) || null,
            min_temp: parseFloat(result[0].min_temp) || null,
            avg_humidity: parseFloat(result[0].avg_humidity) || null,
            avg_wind_speed: parseFloat(result[0].avg_wind_speed) || null
          });
        }
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    // Sort by rainfall and get top 10
    stationStats.sort((a, b) => b.total_rainfall - a.total_rainfall);
    const top10 = stationStats.slice(0, 10);
    
    // Calculate overall statistics
    const overallStats = {
      total_stations: stationStats.length,
      avg_rainfall: stationStats.reduce((sum, s) => sum + s.total_rainfall, 0) / stationStats.length || 0,
      max_rainfall: Math.max(...stationStats.map(s => s.total_rainfall), 0),
      avg_temp: stationStats.filter(s => s.avg_temp !== null).reduce((sum, s) => sum + s.avg_temp, 0) / 
                stationStats.filter(s => s.avg_temp !== null).length || null,
      avg_humidity: stationStats.filter(s => s.avg_humidity !== null).reduce((sum, s) => sum + s.avg_humidity, 0) / 
                    stationStats.filter(s => s.avg_humidity !== null).length || null
    };
    
    res.json({
      date: targetDate,
      top10: top10,
      overall_stats: overallStats
    });
  } catch (error) {
    console.error('Error fetching top 10:', error);
    res.status(500).json({ error: 'Failed to fetch top 10 data' });
  }
}

/**
 * Export Top 10 data as CSV
 */
export async function exportTop10CSV(req, res) {
  try {
    const { equipment, district, date, password } = req.query;
    
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const metaList = getStationsList();
    let filteredStations = metaList;
    if (equipment) filteredStations = filteredStations.filter(s => s.type === equipment);
    if (district) filteredStations = filteredStations.filter(s => s.district === district);
    
    const targetDate = date || new Date().toISOString().split('T')[0];
    const stationStats = [];
    
    for (const station of filteredStations) {
      if (!station.table_name) continue;
      
      let rainfallColumn = 'Rain Hourly';
      const query = `
        SELECT 
          SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as total_rainfall,
          AVG(CAST(\`Temperature (°C)\` AS DECIMAL(10,2))) as avg_temp,
          MAX(CAST(\`Temperature (°C)\` AS DECIMAL(10,2))) as max_temp,
          MIN(CAST(\`Temperature (°C)\` AS DECIMAL(10,2))) as min_temp,
          AVG(CAST(\`Humidity (%)\` AS DECIMAL(10,2))) as avg_humidity,
          AVG(CAST(\`Wind Speed (kmph)\` AS DECIMAL(10,2))) as avg_wind_speed
        FROM \`${station.table_name}\`
        WHERE DATE(ReportingTime) = ?
      `;
      
      try {
        const result = await db.query(query, [targetDate]);
        if (result[0].total_rainfall !== null) {
          stationStats.push({
            station_name: station.station_name,
            district: station.district,
            total_rainfall: parseFloat(result[0].total_rainfall) || 0,
            avg_temp: parseFloat(result[0].avg_temp) || 0,
            max_temp: parseFloat(result[0].max_temp) || 0,
            min_temp: parseFloat(result[0].min_temp) || 0,
            avg_humidity: parseFloat(result[0].avg_humidity) || 0,
            avg_wind_speed: parseFloat(result[0].avg_wind_speed) || 0
          });
        }
      } catch (err) {
        console.error(`Error querying ${station.table_name}:`, err.message);
      }
    }
    
    stationStats.sort((a, b) => b.total_rainfall - a.total_rainfall);
    const top10 = stationStats.slice(0, 10);
    
    const csvRows = [
      ['Rank', 'Station', 'District', 'Total Rainfall (mm)', 'Avg Temp (°C)', 'Max Temp (°C)', 'Min Temp (°C)', 'Avg Humidity (%)', 'Avg Wind Speed (kmph)'],
      ...top10.map((s, i) => [
        i + 1,
        s.station_name,
        s.district,
        s.total_rainfall.toFixed(2),
        s.avg_temp.toFixed(2),
        s.max_temp.toFixed(2),
        s.min_temp.toFixed(2),
        s.avg_humidity.toFixed(2),
        s.avg_wind_speed.toFixed(2)
      ])
    ];
    
    const csv = csvRows.map(row => row.join(',')).join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=top10-${targetDate}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting top 10 CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
}

/**
 * Season comparison across two date ranges
 * Aggregates rainfall at station, district, equipment, or state level
 */
export async function getSeasonComparison(req, res) {
  try {
    const { equipment, district, station, start1, end1, start2, end2 } = req.query;
    const metaList = getStationsList();

    // Determine scope and station set
    let stations = metaList;
    let scope = 'state';
    let label = 'Uttarakhand';

    if (equipment) {
      stations = stations.filter(s => s.type === equipment);
      scope = 'equipment';
      label = equipment;
    }
    if (district) {
      stations = stations.filter(s => s.district === district);
      scope = 'district';
      label = district;
    }
    if (station) {
      const target = stations.find(s => s.table_name === station);
      if (!target) return res.status(404).json({ error: 'Station not found' });
      stations = [target];
      scope = 'station';
      label = target.station_name || station;
    }

    // Defaults: last monsoon vs prior monsoon (Jun-Sep of current and previous year)
    const now = new Date();
    const year = now.getFullYear();
    const defaultStart2 = `${year}-06-01`;
    const defaultEnd2 = `${year}-09-30`;
    const defaultStart1 = `${year - 1}-06-01`;
    const defaultEnd1 = `${year - 1}-09-30`;

    const p1Start = (start1 || defaultStart1);
    const p1End = (end1 || defaultEnd1);
    const p2Start = (start2 || defaultStart2);
    const p2End = (end2 || defaultEnd2);

    async function queryPeriod(start, end) {
      const dailyMap = new Map(); // dateStr -> sum
      for (const st of stations) {
        if (!st.table_name) continue;
        const rainfallColumn = 'Rain Hourly';
        const q = `
          SELECT DATE(ReportingTime) as day, SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rain
          FROM \`${st.table_name}\`
          WHERE DATE(ReportingTime) BETWEEN ? AND ?
            AND \`${rainfallColumn}\` IS NOT NULL
          GROUP BY DATE(ReportingTime)
        `;
        try {
          const rows = await db.query(q, [start, end]);
          rows.forEach(r => {
            const d = typeof r.day === 'string' ? r.day : r.day?.toISOString?.().slice(0,10);
            const val = parseFloat(r.rain) || 0;
            dailyMap.set(d, (dailyMap.get(d) || 0) + val);
          });
        } catch (err) {
          console.warn(`Season compare query failed for ${st.table_name}: ${err.message}`);
        }
      }
      const daily = Array.from(dailyMap.entries())
        .map(([date, rainfall]) => ({ date, rainfall }))
        .sort((a,b) => a.date.localeCompare(b.date));
      const total = daily.reduce((sum, d) => sum + d.rainfall, 0);
      return { start, end, total, daily };
    }

    const period1 = await queryPeriod(p1Start, p1End);
    const period2 = await queryPeriod(p2Start, p2End);

    const delta = period2.total - period1.total;
    const percentChange = period1.total ? (delta / period1.total) * 100 : null;

    res.json({ scope, label, period1, period2, delta, percentChange });
  } catch (error) {
    console.error('Error in season comparison:', error);
    res.status(500).json({ error: 'Failed to compute season comparison' });
  }
}

/**
 * Export Season comparison as CSV (wide format per date)
 */
export async function exportSeasonComparisonCSV(req, res) {
  try {
    const { password } = req.query;
    if (password !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Reuse logic via local call to getSeasonComparison-like computation
    const mockRes = { json: (x) => x };
    const data = await (async () => {
      // Invoke internal function by simulating values
      const { equipment, district, station, start1, end1, start2, end2 } = req.query;
      const reqLike = { query: { equipment, district, station, start1, end1, start2, end2 } };
      // Inline the essential work from getSeasonComparison to avoid double querying in controller
      const metaList = getStationsList();
      let stations = metaList;
      if (equipment) stations = stations.filter(s => s.type === equipment);
      if (district) stations = stations.filter(s => s.district === district);
      if (station) stations = [stations.find(s => s.table_name === station)].filter(Boolean);
      const now = new Date();
      const year = now.getFullYear();
      const defaultStart2 = `${year}-06-01`;
      const defaultEnd2 = `${year}-09-30`;
      const defaultStart1 = `${year - 1}-06-01`;
      const defaultEnd1 = `${year - 1}-09-30`;
      const p1Start = (start1 || defaultStart1);
      const p1End = (end1 || defaultEnd1);
      const p2Start = (start2 || defaultStart2);
      const p2End = (end2 || defaultEnd2);

      async function queryPeriod(start, end) {
        const dailyMap = new Map();
        for (const st of stations) {
          if (!st?.table_name) continue;
          const rainfallColumn = 'Rain Hourly';
          const q = `
            SELECT DATE(ReportingTime) as day, SUM(CAST(\`${rainfallColumn}\` AS DECIMAL(10,2))) as rain
            FROM \`${st.table_name}\`
            WHERE DATE(ReportingTime) BETWEEN ? AND ?
              AND \`${rainfallColumn}\` IS NOT NULL
            GROUP BY DATE(ReportingTime)
          `;
          try {
            const rows = await db.query(q, [start, end]);
            rows.forEach(r => {
              const d = typeof r.day === 'string' ? r.day : r.day?.toISOString?.().slice(0,10);
              const val = parseFloat(r.rain) || 0;
              dailyMap.set(d, (dailyMap.get(d) || 0) + val);
            });
          } catch (err) {
            console.warn(`Season compare CSV query failed for ${st.table_name}: ${err.message}`);
          }
        }
        return dailyMap;
      }

      const p1 = await queryPeriod(p1Start, p1End);
      const p2 = await queryPeriod(p2Start, p2End);
      const allDates = Array.from(new Set([...p1.keys(), ...p2.keys()])).sort();
      return { p1Start, p1End, p2Start, p2End, allDates, p1, p2 };
    })();

    const header = [
      `Date`,
      `Period1 (${data.p1Start} to ${data.p1End}) (mm)`,
      `Period2 (${data.p2Start} to ${data.p2End}) (mm)`
    ];
    const rows = [header];
    data.allDates.forEach(d => {
      const v1 = data.p1.get(d) || 0;
      const v2 = data.p2.get(d) || 0;
      rows.push([d, v1.toFixed(2), v2.toFixed(2)]);
    });
    const csv = rows.map(r => r.join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=season-compare-${Date.now()}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting season comparison CSV:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
}
