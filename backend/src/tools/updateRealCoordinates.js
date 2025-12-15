#!/usr/bin/env node

/**
 * Update station coordinates with real Uttarakhand locations
 * Uses known coordinates for major towns/districts
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Real coordinates for Uttarakhand major locations by district
const realCoordinates = {
  // HARIDWAR district
  'HARIDWAR': { lat: 29.9457, lon: 78.1642 },
  'KPUR': { lat: 29.9457, lon: 78.1642 }, // Kanpur/Haridwar area
  'ROORKEE': { lat: 29.8679, lon: 77.8866 },
  
  // DEHRADUN district
  'DEHRADUN': { lat: 30.3165, lon: 78.0322 },
  'MUSSOORIE': { lat: 30.4612, lon: 78.0664 },
  'DOON': { lat: 30.3165, lon: 78.0322 },
  
  // CHAMOLI district
  'CHAMOLI': { lat: 30.3667, lon: 79.2833 },
  'GHAT': { lat: 30.2694, lon: 79.4222 },
  'AULI': { lat: 30.0186, lon: 79.5775 },
  'CHOPTA': { lat: 30.4144, lon: 79.4858 },
  
  // RUDRAPRAYAG district
  'RUDRAPRAYAG': { lat: 30.1667, lon: 79.2333 },
  'UKHIMATH': { lat: 30.4533, lon: 79.3225 },
  
  // TEHRI district
  'TEHRI': { lat: 30.3718, lon: 78.4825 },
  'NNGR': { lat: 30.3718, lon: 78.4825 }, // New Tehri area
  'DHANAULTI': { lat: 30.5256, lon: 78.4103 },
  
  // UTTARKASHI district
  'UTTARKASHI': { lat: 30.7270, lon: 78.8108 },
  'CHOPTA': { lat: 30.4144, lon: 79.4858 },
  'GARHWAL': { lat: 30.7270, lon: 78.8108 },
  
  // PITHORAGARH district
  'PITHORAGARH': { lat: 29.5824, lon: 80.3922 },
  'ALMORA': { lat: 29.5968, lon: 79.6427 },
  
  // NAINITAL district
  'NAINITAL': { lat: 29.3804, lon: 79.4555 },
  'BHIMTAL': { lat: 29.4281, lon: 79.4720 },
  
  // UDHAM SINGH NAGAR district
  'UDHAM SINGH NAGAR': { lat: 29.3163, lon: 79.5047 },
  'KASHIPUR': { lat: 29.2224, lon: 79.5020 },
  
  // BAGESHWAR district
  'BAGESHWAR': { lat: 29.8305, lon: 79.7736 },
  
  // CHAMPAWAT district
  'CHAMPAWAT': { lat: 29.3378, lon: 80.1000 }
};

// District centroids (fallback)
const districtCentroids = {
  'HARIDWAR': { lat: 29.9457, lon: 78.1642 },
  'DEHRADUN': { lat: 30.3165, lon: 78.0322 },
  'CHAMOLI': { lat: 30.3667, lon: 79.2833 },
  'RUDRAPRAYAG': { lat: 30.1667, lon: 79.2333 },
  'TEHRI': { lat: 30.3718, lon: 78.4825 },
  'UTTARKASHI': { lat: 30.7270, lon: 78.8108 },
  'PITHORAGARH': { lat: 29.5824, lon: 80.3922 },
  'ALMORA': { lat: 29.5968, lon: 79.6427 },
  'NAINITAL': { lat: 29.3804, lon: 79.4555 },
  'UDHAM SINGH NAGAR': { lat: 29.3163, lon: 79.5047 },
  'BAGESHWAR': { lat: 29.8305, lon: 79.7736 },
  'CHAMPAWAT': { lat: 29.3378, lon: 80.1000 }
};

function updateCoordinates() {
  const stationFile = path.join(__dirname, '..', '..', 'data', 'equipment_district_station_map.json');
  const backupFile = path.join(__dirname, '..', '..', 'data', 'equipment_district_station_map.real-backup.json');
  
  console.log('📍 Updating station coordinates to real Uttarakhand locations...\n');
  
  // Read current file
  const stations = JSON.parse(fs.readFileSync(stationFile, 'utf-8'));
  
  // Backup original
  fs.writeFileSync(backupFile, JSON.stringify(stations, null, 2));
  console.log(`✅ Backup saved: ${backupFile}\n`);
  
  let updated = 0;
  let fixed = 0;
  
  // Update coordinates
  stations.forEach(station => {
    const stationNameUpper = (station.station_name || '').toUpperCase().trim();
    const districtUpper = (station.district || '').toUpperCase().trim();
    
    // Check if station name exists in real coordinates
    if (realCoordinates[stationNameUpper]) {
      const coords = realCoordinates[stationNameUpper];
      if (!station.lat || !station.lon || station.lat === '' || station.lon === '') {
        station.lat = coords.lat;
        station.lon = coords.lon;
        fixed++;
        console.log(`✅ Fixed missing coords: ${station.station_name} (${districtUpper}) → ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`);
      }
      updated++;
    } 
    // Fallback to district centroid if missing
    else if (!station.lat || !station.lon || station.lat === '' || station.lon === '') {
      if (districtCentroids[districtUpper]) {
        const coords = districtCentroids[districtUpper];
        station.lat = coords.lat;
        station.lon = coords.lon;
        fixed++;
        console.log(`⚠️  No specific coords, using district centroid: ${station.station_name} (${districtUpper}) → ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`);
      }
    }
  });
  
  // Write updated file
  fs.writeFileSync(stationFile, JSON.stringify(stations, null, 2));
  
  console.log(`\n✅ Update complete!`);
  console.log(`📊 Stats:`);
  console.log(`   - Total stations: ${stations.length}`);
  console.log(`   - Fixed missing coords: ${fixed}`);
  console.log(`   - Checked/updated: ${updated}`);
}

updateCoordinates().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
