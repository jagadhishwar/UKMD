
import fs from 'fs';
import path from 'path';

const configPath = path.resolve(process.cwd(), 'data', 'equipment_district_station_map.json');
let cachedStations = null;
console.log(`📁 Station config path: ${configPath}`);

export function getStationsList() {
	if (cachedStations) return cachedStations;
	let raw;
	try {
		raw = fs.readFileSync(configPath, 'utf-8');
	} catch (err) {
		console.error('❌ Failed to read station config:', err);
		return [];
	}
	const json = JSON.parse(raw);
	const stations = [];

	// Support both hierarchical (type -> district -> [stations]) and flat array formats
	if (Array.isArray(json)) {
		for (const station of json) {
			const lat = station.lat ?? station.latitude ?? parseCoordinate(station.coordinates, true);
			const lon = station.lon ?? station.longitude ?? parseCoordinate(station.coordinates, false);
			stations.push({
				...station,
				latitude: lat,
				longitude: lon
			});
		}
	} else {
		for (const type of Object.keys(json)) {
			const districtsObj = json[type] || {};
			for (const district of Object.keys(districtsObj)) {
				const list = districtsObj[district];
				if (!Array.isArray(list)) continue;
				for (const station of list) {
					stations.push({
						...station,
						type,
						district,
						latitude: parseCoordinate(station.coordinates, true),
						longitude: parseCoordinate(station.coordinates, false)
					});
				}
			}
		}
	}

	cachedStations = stations;
	console.log(`✅ Loaded ${stations.length} stations from config`);
	return stations;
}

function parseCoordinate(coordStr, isLat) {
	if (!coordStr) return null;
	// Example: "30° 06' 05.000\" N,79° 22' 15.000\" E"
	const parts = coordStr.split(',');
	const part = isLat ? parts[0] : parts[1];
	if (!part) return null;
	const regex = /(\d+)° (\d+)' ([\d.]+)\" ([NSEW])/;
	const match = part.match(regex);
	if (!match) return null;
	let deg = parseFloat(match[1]);
	let min = parseFloat(match[2]);
	let sec = parseFloat(match[3]);
	let dir = match[4];
	let val = deg + min / 60 + sec / 3600;
	if (dir === 'S' || dir === 'W') val = -val;
	return parseFloat(val.toFixed(6));
}
