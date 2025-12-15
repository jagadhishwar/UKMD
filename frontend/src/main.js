import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Import clustering plugin & styles
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

// Initialize map
const map = L.map('map').setView([30.25, 79.25], 8);

// Base tile layer
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 18,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

// Create a cluster group
const markers = L.markerClusterGroup();

// Fetch station data
fetch('http://localhost:8000/api/stations')
  .then(res => res.json())
  .then(data => {
    console.log("Loaded stations:", data.length);
    data.forEach(station => {
      if (!station.latitude || !station.longitude) return;

      const popup = `
        <b>${station.station_name || 'Unknown'}</b><br>
        District: ${station.district || '-'}<br>
        Type: ${station.type || '-'}<br>
        Status: ${station.status || 'N/A'}<br>
        Battery: ${station.battery || '-'} V
      `;

      const marker = L.marker([station.latitude, station.longitude]).bindPopup(popup);
      markers.addLayer(marker);
    });

    // Add clustered markers to map
    map.addLayer(markers);

    // Auto-fit to bounds
    const bounds = markers.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds);

    // Add Uttarakhand boundary overlay
    fetch('/Uttarakhand.geojson')
	  .then(res => res.json())
	  .then(geojson => {
		const boundaryLayer = L.geoJSON(geojson, {
		  style: {
			color: '#0033cc',
			weight: 3,
			opacity: 0.8,
			fillColor: '#a3c2ff',
			fillOpacity: 0.1
		  }
		}).addTo(map);
		map.fitBounds(boundaryLayer.getBounds());
	  })
	  .catch(err => console.error('Boundary load error:', err));
