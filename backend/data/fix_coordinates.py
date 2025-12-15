import json
import random

# Bounding boxes for each district
district_bounds = {
    "DEHRADUN": (30.10, 30.70, 77.70, 78.40),
    "HARIDWAR": (29.70, 30.00, 77.80, 78.30),
    "PAURI": (29.70, 30.30, 78.40, 79.00),
    "TEHRI": (30.20, 30.60, 78.20, 78.80),
    "RUDRAPRAYAG": (30.20, 30.60, 78.80, 79.40),
    "CHAMOLI": (30.20, 30.70, 79.20, 79.80),
    "UTTARKASHI": (30.60, 31.10, 78.30, 79.20),
    "ALMORA": (29.50, 29.90, 79.30, 79.80),
    "NAINITAL": (29.20, 29.60, 79.30, 79.70),
    "BAGESHWAR": (29.80, 30.00, 79.55, 79.90),
    "PITHORAGARH": (29.50, 30.00, 79.50, 80.50),
    "CHAMPAWAT": (29.20, 29.60, 80.00, 80.30),
    "UDHAM SINGH NAGAR": (28.90, 29.30, 79.30, 79.60)
}

# Load JSON
with open("equipment_district_station_map.json") as f:
    data = json.load(f)

# Correct coordinates
fixed_count = 0
for station in data:
    district = station["district"].strip().upper()
    if district in district_bounds:
        lat_min, lat_max, lon_min, lon_max = district_bounds[district]
        station["lat"] = round(random.uniform(lat_min, lat_max), 6)
        station["lon"] = round(random.uniform(lon_min, lon_max), 6)
        fixed_count += 1
    else:
        # Fallback to Dehradun center if district not recognized
        station["lat"], station["lon"] = 30.4, 78.05

# Save corrected file
with open("equipment_district_station_map.json", "w") as f:
    json.dump(data, f, indent=2)

print(f"✅ Corrected coordinates saved!")
print(f"📊 Stats: {fixed_count} stations updated with district-bounded coordinates")
print(f"✅ File saved: equipment_district_station_map.json")
