import * as L from "leaflet";
import "leaflet/dist/leaflet.css";

let map;
let stationsData = [];
let statusData = null;
let allMarkers = [];

// Initialize map
function initMap() {
  map = L.map("map", { minZoom: 7, maxZoom: 12 }).setView([30.3165, 78.0322], 8);
  
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "© OpenStreetMap contributors"
  }).addTo(map);

  // Load Uttarakhand boundary
  fetch("/Uttarakhand.geojson")
    .then(r => r.json())
    .then(j => {
      const b = L.geoJSON(j, {
        style: {
          color: "#0033cc",
          weight: 2,
          fillColor: "#a3c2ff",
          fillOpacity: 0.15
        }
      }).addTo(map);
      map.fitBounds(b.getBounds());
    })
    .catch(err => console.warn('Boundary file not found:', err));
}

// Load stations from JSON config
async function loadStations() {
  try {
    const res = await fetch('http://localhost:8001/api/stations');
    stationsData = await res.json();
    console.log(`✅ Loaded ${stationsData.length} stations from JSON config`);
    renderMarkers();
  } catch (err) {
    console.error('❌ Failed to load stations:', err);
    alert('Failed to load station data. Please check the backend.');
  }
}

// Load station status from backend
async function loadStatus() {
  try {
    const res = await fetch('http://localhost:8001/api/stations/status');
    statusData = await res.json();
    console.log('✅ Status loaded:', statusData);
    updateBanners();
  } catch (err) {
    console.error('❌ Failed to load status:', err);
    alert('Failed to load station status. Please check the backend.');
  }
}

// Update banner counts
function updateBanners() {
  if (!statusData) return;

  document.getElementById('totalStations').textContent = statusData.total || 0;
  document.getElementById('activeStations').textContent = statusData.active?.count || 0;
  document.getElementById('inactiveStations').textContent = statusData.inactive?.count || 0;
  document.getElementById('alertStations').textContent = statusData.alerts?.count || 0;
}

// Subscribe to backend SSE for live updates
function subscribeToStream() {
  try {
    const es = new EventSource('http://localhost:8001/api/stream');
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg?.type === 'status' && msg.summary) {
          statusData = msg.summary;
          updateBanners();
        }
      } catch (_) {}
    };
    es.onerror = () => {
      // Auto-reconnect by closing and recreating later
      es.close();
      setTimeout(subscribeToStream, 5000);
    };
  } catch (err) {
    console.warn('SSE not available:', err);
  }
}

// Render all station markers
function renderMarkers() {
  // Clear existing markers
  allMarkers.forEach(m => map.removeLayer(m));
  allMarkers = [];

  if (!stationsData.length) return;

  stationsData.forEach(station => {
    if (!station.latitude || !station.longitude) {
      console.warn(`⚠️ Missing coordinates for ${station.station_name || station.table_name}`);
      return;
    }

    // Determine status (inactive = red, alert = orange, others = green)
    let status = 'active';
    let hasAlert = false;
    if (statusData) {
      // Try to find this station in inactive list
      const isInactive = statusData.inactive?.stations?.some(s => s.table_name === station.table_name);
      if (isInactive) {
        status = 'inactive';
      } else {
        // Check if station has alerts
        const hasAlerts = statusData.alerts?.stations?.some(s => s.table_name === station.table_name);
        if (hasAlerts) {
          status = 'alert';
          hasAlert = true;
        }
      }
    }

    const isPulsing = status === 'inactive';
    const icon = L.divIcon({
      className: 'pin-wrapper',
      iconSize: [22, 30],
      iconAnchor: [11, 30],
      popupAnchor: [0, -24],
      html: `<div class="pin ${status} ${isPulsing ? 'pulse' : ''}"></div>`
    });

    const marker = L.marker([station.latitude, station.longitude], { icon });

    // Build popup with available fields
    let popupContent = `<b>${station.station_name || station.table_name}</b><br>`;
    popupContent += `District: ${station.district || 'N/A'}<br>`;
    popupContent += `Type: ${station.type || 'N/A'}<br>`;

    // Add extra fields if present in latest data
    const latest = station.latest || {};
    const fieldMap = [
      { label: 'DateAndTime', key: 'DateAndTime' },
      { label: 'ReportingTime', key: 'ReportingTime' },
      { label: 'Status', key: 'Status' },
      { label: 'Battery', key: 'Battery' },
      { label: 'Snowfall', key: 'Snowfall' },
      { label: 'AT', key: 'AT' },
      { label: 'Pressure', key: 'Pressure' },
      { label: 'Rain Daily', key: 'Rain_Daily' },
      { label: 'Rain Hourly', key: 'Rain_Hourly' }
    ];
    fieldMap.forEach(f => {
      if (latest[f.key] !== undefined && latest[f.key] !== null && latest[f.key] !== '') {
        popupContent += `${f.label}: ${latest[f.key]}<br>`;
      }
    });

    marker.bindPopup(popupContent);
    marker.addTo(map);
    allMarkers.push(marker);
  });

  console.log(`✅ Rendered ${allMarkers.length} markers on map`);
}

// Show modal with station list
function showModal(type) {
  if (!statusData) return;

  const modal = document.getElementById('stationModal');
  const modalTitle = document.getElementById('modalTitle');
  const modalTableBody = document.getElementById('modalTableBody');

  let stations = [];
  let title = '';

  switch (type) {
    case 'total':
      title = `All Stations (${statusData.total})`;
      stations = [
        ...(statusData.active?.stations || []),
        ...(statusData.inactive?.stations || []),
        ...(statusData.alerts?.stations || [])
      ];
      break;
    case 'active':
      title = `Active Stations (${statusData.active?.count || 0})`;
      stations = statusData.active?.stations || [];
      break;
    case 'inactive':
      title = `Inactive Stations (${statusData.inactive?.count || 0})`;
      stations = statusData.inactive?.stations || [];
      break;
    case 'alerts':
      title = `Alert Stations (${statusData.alerts?.count || 0})`;
      stations = statusData.alerts?.stations || [];
      break;
  }

  modalTitle.textContent = title;
  modalTableBody.innerHTML = '';

  stations.forEach(st => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${st.station_name || 'N/A'}</td>
      <td>${st.table_name || 'N/A'}</td>
      <td>${st.district || 'N/A'}</td>
      <td>${st.type || 'N/A'}</td>
      <td>${st.last_reporting_time ? new Date(st.last_reporting_time).toLocaleString() : 'Never'}</td>
      <td>${st.hours_since != null ? st.hours_since : 'N/A'}</td>
    `;
    modalTableBody.appendChild(row);
  });

  // Store current type for CSV download
  modal.dataset.currentType = type;

  modal.style.display = 'block';
}

// Close modal
function closeModal() {
  document.getElementById('stationModal').style.display = 'none';
}

// Download CSV
async function downloadCSV() {
  const modal = document.getElementById('stationModal');
  const type = modal.dataset.currentType;

  if (!['active', 'inactive', 'alerts'].includes(type)) {
    alert('CSV export only available for Active, Inactive, and Alerts lists.');
    return;
  }

  const password = prompt('Enter password to download CSV:');
  if (!password) return;

  try {
    const res = await fetch(`http://localhost:8001/api/stations/export-status?type=${type}&password=${password}`);

    if (res.status === 401) {
      alert('❌ Invalid password!');
      return;
    }

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || 'Failed to export CSV');
      return;
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}_stations.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);

    alert('✅ CSV downloaded successfully!');
  } catch (err) {
    console.error('Export error:', err);
    alert('Failed to export CSV: ' + err.message);
  }
}

// Event listeners
window.onload = () => {
  initMap();
  loadStations();
  loadStatus();
  subscribeToStream();

  // Banner click handlers
  document.getElementById('totalCard').onclick = () => showModal('total');
  document.getElementById('activeCard').onclick = () => showModal('active');
  document.getElementById('inactiveCard').onclick = () => showModal('inactive');
  document.getElementById('alertCard').onclick = () => showModal('alerts');

  // Modal handlers
  document.getElementById('closeModal').onclick = closeModal;
  document.getElementById('downloadCSV').onclick = downloadCSV;

  // Close modal when clicking outside
  window.onclick = (event) => {
    const modal = document.getElementById('stationModal');
    if (event.target === modal) {
      closeModal();
    }
  };

  // Refresh button
  document.getElementById('refreshBtn').onclick = () => {
    loadStations();
    loadStatus();
  };

  // Rainfall Heatmap button - opens in new window
  document.getElementById('toggleHeat').onclick = () => {
    window.open('/rainfall-heatmap.html', '_blank', 'width=1400,height=900');
  };

  // Reports & Analytics buttons
  document.getElementById('dailyClosingBtn').onclick = () => {
    window.open('/daily-rain.html', '_blank', 'width=1400,height=900');
  };
  
  document.getElementById('fifteenMinBtn').onclick = () => {
    window.open('/fifteen-min-dashboard.html', '_blank', 'width=1400,height=900');
  };
  
  document.getElementById('threeHourlyBtn').onclick = () => {
    window.open('/three-hourly.html', '_blank', 'width=1400,height=900');
  };
  
  document.getElementById('monthlyCrosstabBtn').onclick = () => {
    window.open('/monthly-crosstab.html', '_blank', 'width=1400,height=900');
  };
  
  document.getElementById('statsBtn').onclick = () => {
    window.open('/stats.html', '_blank', 'width=1400,height=900');
  };
  
  document.getElementById('top10Btn').onclick = () => {
    window.open('/top10.html', '_blank', 'width=1400,height=900');
  };

  document.getElementById('seasonCompareBtn').onclick = () => {
    window.open('/season-compare.html', '_blank', 'width=1400,height=900');
  };

  const alertsBtn = document.getElementById('alertsConfigBtn');
  if (alertsBtn) {
    alertsBtn.onclick = () => {
      window.open('/alerts-config.html', '_blank', 'width=1000,height=800');
    };
  }

  // Commented out district rainfall chart and station health features
  // document.getElementById('showChart').onclick = () => {
  //   showDistrictChart();
  // };
  // document.getElementById('healthBtn').onclick = () => {
  //   showStationHealth();
  // };

  document.getElementById('notifyBtn').onclick = () => {
    alert('Notification feature coming soon!');
  };
};

