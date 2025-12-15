import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';

// Paths
const root = path.resolve('C:/weather-portal');
const csvPath = path.join(root, 'USDMA_Station_List.csv');
const jsonPath = path.join(root, 'backend', 'data', 'equipment_district_station_map.json');
const backupPath = path.join(root, 'backend', 'data', 'equipment_district_station_map.backup.json');
const uttarakhandGeoPath = path.join(root, 'frontend', 'public', 'Uttarakhand.geojson');

function readCSV() {
  const raw = fs.readFileSync(csvPath, 'utf8');
  // CSV columns: S/N,Station Name,Type,District,Station  ID,Com.
  const records = parse(raw, { columns: true, skip_empty_lines: true });
  return records;
}

function readJSON() {
  const raw = fs.readFileSync(jsonPath, 'utf8');
  const data = JSON.parse(raw);
  // Flatten hierarchical JSON (by type -> district -> array of stations) into a simple array
  if (Array.isArray(data)) return data;
  const flat = [];
  for (const [type, districts] of Object.entries(data || {})) {
    for (const [district, stations] of Object.entries(districts || {})) {
      for (const st of stations || []) {
        const coords = (st.coordinates || '').toString();
        let lat = st.lat, lon = st.lon;
        // Try to parse DMS string to decimal if lat/lon missing
        if ((lat == null || lon == null) && coords.includes('N') && coords.includes('E')) {
          const dmsToDec = (dms) => {
            if (!dms) return null;
            const m = dms.match(/(\d+)°\s*(\d+)'\s*(\d+(?:\.\d+)?)"\s*([NSEW])/);
            if (!m) return null;
            const deg = parseFloat(m[1]), min = parseFloat(m[2]), sec = parseFloat(m[3]);
            let val = deg + min/60 + sec/3600;
            const hemi = m[4];
            if (hemi === 'S' || hemi === 'W') val = -val;
            return val;
          };
          const parts = coords.split(',');
          const latDec = dmsToDec(parts[0]);
          const lonDec = dmsToDec(parts[1]);
          if (latDec && lonDec) { lat = latDec; lon = lonDec; }
        }
        flat.push({
          station_name: st.station_name?.replace(/^AWS-|^ARG-|^ASG-/,'') || st.station_name,
          station_id: st.station_id,
          table_name: st.table_name,
          district,
          type,
          lat,
          lon
        });
      }
    }
  }
  return flat;
}

function writeJSON(data) {
  fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
}

function pickRandomPointInUttarakhand() {
  try {
    const gj = JSON.parse(fs.readFileSync(uttarakhandGeoPath, 'utf8'));
    const features = gj.features || [];
    // Simple bbox sampling within first polygon as fallback
    const poly = features[0];
    const coords = poly.geometry.coordinates.flat(Infinity);
    let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
    for (let i = 0; i < coords.length; i += 2) {
      const lon = coords[i];
      const lat = coords[i + 1];
      if (typeof lon === 'number' && typeof lat === 'number') {
        minLon = Math.min(minLon, lon);
        maxLon = Math.max(maxLon, lon);
        minLat = Math.min(minLat, lat);
        maxLat = Math.max(maxLat, lat);
      }
    }
    const rand = (a, b) => a + Math.random() * (b - a);
    return { lat: rand(minLat, maxLat), lon: rand(minLon, maxLon) };
  } catch (e) {
    // Fallback to approximate bbox of Uttarakhand
    const minLat = 28.5, maxLat = 31.5, minLon = 77.5, maxLon = 81.0;
    const rand = (a, b) => a + Math.random() * (b - a);
    return { lat: rand(minLat, maxLat), lon: rand(minLon, maxLon) };
  }
}

function normalizeName(name) {
  return String(name || '').trim();
}

function stationKey(name, district) {
  return normalizeName(`${name}|${district}`).toLowerCase();
}

function main() {
  const csvRows = readCSV();
  const json = readJSON();
  const existing = new Map();
  for (const st of json) {
    existing.set(stationKey(st.station_name, st.district), st);
  }

  let added = 0, updated = 0;
  const output = [...json];

  for (const row of csvRows) {
    const name = normalizeName(row['Station Name']);
    const district = normalizeName(row['District']);
    const type = normalizeName(row['Type']);
    const id = normalizeName(row['Station  ID']);
    if (!name) continue;
    const key = stationKey(name, district);
    const existingEntry = existing.get(key);

    if (existingEntry) {
      // Ensure table_name and metadata present
      if (!existingEntry.table_name) {
        existingEntry.table_name = name.replace(/\s+/g, '_');
        updated++;
      }
      if (!existingEntry.type && type) { existingEntry.type = type; updated++; }
      if (!existingEntry.station_id && id) { existingEntry.station_id = id; updated++; }
      if (existingEntry.lat == null || existingEntry.lon == null) {
        const p = pickRandomPointInUttarakhand();
        existingEntry.lat = p.lat;
        existingEntry.lon = p.lon;
        updated++;
      }
    } else {
      const p = pickRandomPointInUttarakhand();
      output.push({
        station_name: name,
        district,
        type,
        station_id: id,
        table_name: name.replace(/\s+/g, '_'),
        lat: p.lat,
        lon: p.lon
      });
      added++;
    }
  }

  // Write backup (again) and final file
  if (fs.existsSync(jsonPath)) {
    fs.copyFileSync(jsonPath, backupPath);
  }
  writeJSON(output);

  console.log(`Stations updated. Added: ${added}, Updated: ${updated}, Total: ${output.length}`);
}

main();
