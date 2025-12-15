const API_BASE = 'http://localhost:8001/api';
let map;
let stationData = [];
let chartInstance = null;
let top10Markers = [];
let boundaryLayer = null;

// Fallback bounds if GeoJSON fails to load
const ukBounds = L.latLngBounds([28.5, 77.5], [31.5, 81]);

async function initMap() {
  map = L.map('map', {
    zoomControl: true,
    minZoom: 7,
    maxBounds: ukBounds.pad(0.2)
  }).setView([30.0, 79.0], 8);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  try {
    const res = await fetch('/Uttarakhand.geojson');
    const geojson = await res.json();
    boundaryLayer = L.geoJSON(geojson, {
      style: { color: '#0f7f7f', weight: 2, fillOpacity: 0.08, fillColor: '#0f7f7f' }
    }).addTo(map);

    const bounds = boundaryLayer.getBounds();
    map.fitBounds(bounds);
    map.setMaxBounds(bounds.pad(0.2));
  } catch (err) {
    console.warn('Failed to load Uttarakhand boundary, using fallback bounds', err);
    map.fitBounds(ukBounds);
  }
}

async function loadStations() {
  try {
    const res = await fetch(`${API_BASE}/stations`);
    stationData = await res.json();
    populateFilters();
  } catch (err) {
    console.error('Failed to load stations:', err);
  }
}

function populateFilters() {
  updateDistrictFilter();
  updateStationFilter();
}

function updateDistrictFilter() {
  const equipment = document.getElementById('equipmentFilter').value;
  let filtered = stationData;
  
  // Filter by equipment first
  if (equipment) {
    filtered = filtered.filter(s => (s.type || '').toUpperCase() === equipment.toUpperCase());
  }
  
  // Get unique districts from filtered stations
  const districts = [...new Set(filtered.map(s => s.district).filter(Boolean))].sort();
  const districtFilter = document.getElementById('districtFilter');
  const currentDistrict = districtFilter.value;
  
  districtFilter.innerHTML = '<option value="">All Districts</option>' + 
    districts.map(d => `<option value="${d}">${d}</option>`).join('');
  
  // Restore previous selection if still valid
  if (currentDistrict && districts.includes(currentDistrict)) {
    districtFilter.value = currentDistrict;
  }
}

function updateStationFilter() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  let filtered = stationData;
  
  if (equipment) filtered = filtered.filter(s => (s.type || '').toUpperCase() === equipment.toUpperCase());
  if (district) filtered = filtered.filter(s => s.district === district);
  
  const stationFilter = document.getElementById('stationFilter');
  stationFilter.innerHTML = '<option value="">All Stations</option>' +
    filtered.map(s => `<option value="${s.table_name}">${s.station_name || s.station}</option>`).join('');
}

async function fetchDailyRainfall() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const station = document.getElementById('stationFilter').value;
  const date = document.getElementById('dateFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, station, date }).toString();
    const res = await fetch(`${API_BASE}/rainfall/daily-closing?${params}`);
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    updateDashboard(data);
    updateMap(data);
  } catch (err) {
    alert('Failed to load data');
  }
}

function updateDashboard(data) {
  document.getElementById('totalRain').textContent = (data.total_rainfall ?? 0).toFixed(2);
  document.getElementById('avgRain').textContent = (data.avg_rainfall ?? 0).toFixed(2);
  document.getElementById('maxRain').textContent = (data.max_rainfall ?? 0).toFixed(2);
  document.getElementById('minRain').textContent = (data.min_rainfall ?? 0).toFixed(2);
  document.getElementById('dataPoints').textContent = data.data_points || 0;

  const intensityEl = document.getElementById('intensity');
  const intensityCard = document.getElementById('intensityCard');
  const intensityLabel = data.intensity || 'No Rain';

  const colorMap = {
    'No Rain': 'linear-gradient(135deg, #9ca3af 0%, #6b7280 100%)',
    'Very Light': 'linear-gradient(135deg, #93c5fd 0%, #60a5fa 100%)',
    'Light': 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
    'Moderate': 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    'Heavy': 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    'Very Heavy': 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
    'Extremely Heavy': 'linear-gradient(135deg, #991b1b 0%, #7f1d1d 100%)'
  };

  intensityEl.textContent = intensityLabel;
  intensityCard.style.background = colorMap[intensityLabel] || colorMap['No Rain'];
}

function updateMap(data) {
  // Remove existing markers only (keep tile/boundary layers)
  map.eachLayer(layer => {
    if (layer instanceof L.Marker) map.removeLayer(layer);
  });

  if (data.latitude && data.longitude) {
    const marker = L.marker([data.latitude, data.longitude])
      .addTo(map)
      .bindPopup(`<b>${data.station_name || ''}</b><br>Rainfall: ${(data.total_rainfall ?? 0).toFixed(2)} mm`);
    marker.openPopup();
    map.flyTo([data.latitude, data.longitude], 10, { duration: 0.5 });
  } else if (boundaryLayer) {
    map.fitBounds(boundaryLayer.getBounds());
  } else {
    map.fitBounds(ukBounds);
  }
}

function colorForRain(val) {
  if (val === 0) return 'rgba(156, 163, 175, 0.6)';
  if (val < 2.5) return 'rgba(147, 197, 253, 0.8)';
  if (val < 15.5) return 'rgba(59, 130, 246, 0.8)';
  if (val < 64.5) return 'rgba(16, 185, 129, 0.8)';
  if (val < 115.5) return 'rgba(245, 158, 11, 0.8)';
  return 'rgba(239, 68, 68, 0.8)';
}

function intensityLabel(val) {
  if (val === 0) return 'No Rain';
  if (val < 2.5) return 'Very Light';
  if (val < 15.5) return 'Light';
  if (val < 64.5) return 'Moderate';
  if (val < 115.5) return 'Heavy';
  return 'Very Heavy';
}

async function downloadCSV() {
  const password = prompt('Enter password:');
  if (!password) return;
  
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const station = document.getElementById('stationFilter').value;
  const date = document.getElementById('dateFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, station, date, password }).toString();
    const res = await fetch(`${API_BASE}/rainfall/export-daily?${params}`);
    if (!res.ok) throw new Error('Invalid password');
    
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-rainfall-${date}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    alert('Download failed');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  setDefaultDate();
  loadStations().then(() => {
    fetchDailyRainfall();
    fetchTop10();
  });

  document.getElementById('equipmentFilter').addEventListener('change', () => {
    updateDistrictFilter();
    updateStationFilter();
  });
  
  document.getElementById('districtFilter').addEventListener('change', updateStationFilter);
  
  document.getElementById('applyFilters').addEventListener('click', () => {
    fetchDailyRainfall();
    fetchTop10();
  });
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
  document.getElementById('resetFilters').addEventListener('click', resetFilters);
});

function setDefaultDate() {
  document.getElementById('dateFilter').value = getISTDateString(-1); // previous day by default
}

function resetFilters() {
  document.getElementById('equipmentFilter').value = '';
  document.getElementById('districtFilter').value = '';
  document.getElementById('stationFilter').value = '';
  setDefaultDate();
  updateDistrictFilter();
  updateStationFilter();
  fetchDailyRainfall();
  fetchTop10();
}

async function fetchTop10() {
  const date = document.getElementById('dateFilter').value;
  try {
    const res = await fetch(`${API_BASE}/rainfall/daily-closing-top?date=${date}`);
    if (!res.ok) throw new Error('Failed top10');
    const data = await res.json();
    renderTop10(data.top10 || []);
  } catch (err) {
    console.error('Top10 load failed', err);
    renderTop10([]);
  }
}

function renderTop10(list) {
  const tbody = document.getElementById('top10Body');
  if (!list || list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#9ca3af;">No data available</td></tr>';
    updateTop10Markers([]);
    renderTop10Chart([]);
    return;
  }

  tbody.innerHTML = list.map((row, idx) => {
    const peakTime = row.max_time ? new Date(row.max_time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '--';
    return `<tr>
      <td>${idx + 1}</td>
      <td>${row.station_name || '--'}</td>
      <td>${row.district || '--'}</td>
      <td>${row.type || '--'}</td>
      <td>${(row.total_rainfall ?? 0).toFixed(2)}</td>
      <td>${(row.max_rainfall ?? 0).toFixed(2)}</td>
      <td>${peakTime}</td>
    </tr>`;
  }).join('');

  updateTop10Markers(list);
  renderTop10Chart(list);
}

function updateTop10Markers(list) {
  top10Markers.forEach(m => map.removeLayer(m));
  top10Markers = [];
  list.forEach(row => {
    if (!row.latitude || !row.longitude) return;
    const marker = L.marker([row.latitude, row.longitude])
      .bindPopup(`<b>${row.station_name || ''}</b><br>Total: ${(row.total_rainfall ?? 0).toFixed(2)} mm<br>Peak: ${(row.max_rainfall ?? 0).toFixed(2)} mm`)
      .addTo(map);
    top10Markers.push(marker);
  });
  if (boundaryLayer) {
    map.fitBounds(boundaryLayer.getBounds());
  }
}

function renderTop10Chart(list) {
  const ctx = document.getElementById('rainChart');
  if (chartInstance) chartInstance.destroy();

  if (!list || list.length === 0) {
    chartInstance = new Chart(ctx, { type: 'bar', data: { labels: [], datasets: [] }, options: { responsive: true, maintainAspectRatio: false } });
    return;
  }

  const labels = list.map(r => r.station_name || '');
  const totals = list.map(r => r.total_rainfall || 0);
  const peaks = list.map(r => r.max_rainfall || 0);

  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Total (mm)',
          data: totals,
          backgroundColor: 'rgba(59, 130, 246, 0.7)',
          borderColor: 'rgba(59, 130, 246, 1)',
          borderWidth: 1
        },
        {
          label: 'Peak (mm)',
          data: peaks,
          backgroundColor: 'rgba(16, 185, 129, 0.7)',
          borderColor: 'rgba(16, 185, 129, 1)',
          borderWidth: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: true } },
      scales: {
        x: { title: { display: true, text: 'Station' } },
        y: { title: { display: true, text: 'Rainfall (mm)' }, beginAtZero: true }
      }
    }
  });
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
