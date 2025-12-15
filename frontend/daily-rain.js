const API_BASE = 'http://localhost:8001/api';
let map;
let stationData = [];
let chartInstance = null;

function initMap() {
  map = L.map('map').setView([30.25, 79.25], 8);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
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
    updateChart(data);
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
  document.getElementById('lastUpdate').textContent = data.last_updated ? new Date(data.last_updated).toLocaleString() : '--';
  
  // Update intensity card with color coding
  const intensityEl = document.getElementById('intensity');
  const intensityCard = document.getElementById('intensityCard');
  intensityEl.textContent = data.intensity || 'No Data';
  
  // Color code based on IMD intensity classification
  const colorMap = {
    'No Rain': 'linear-gradient(135deg, #9ca3af 0%, #6b7280 100%)',
    'Very Light': 'linear-gradient(135deg, #93c5fd 0%, #60a5fa 100%)',
    'Light': 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
    'Moderate': 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    'Heavy': 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    'Very Heavy': 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
    'Extremely Heavy': 'linear-gradient(135deg, #991b1b 0%, #7f1d1d 100%)'
  };
  
  intensityCard.style.background = colorMap[data.intensity] || colorMap['No Rain'];
}

function updateMap(data) {
  // Remove existing markers only (keep tile layer)
  map.eachLayer(layer => {
    if (layer instanceof L.Marker) map.removeLayer(layer);
  });
  
  if (data.latitude && data.longitude) {
    L.marker([data.latitude, data.longitude])
      .addTo(map)
      .bindPopup(`<b>${data.station_name || ''}</b><br>Rainfall: ${(data.total_rainfall ?? 0).toFixed(2)} mm`)
      .openPopup();
    map.setView([data.latitude, data.longitude], 10);
  }
}

function updateChart(data) {
  const ctx = document.getElementById('rainChart');
  if (chartInstance) chartInstance.destroy();
  
  // Format hour labels (0-23 to 00:00-23:00)
  const hourlyData = data.hourly_data || [];
  const labels = hourlyData.map(d => `${String(d.hour).padStart(2, '0')}:00`);
  const rainfallValues = hourlyData.map(d => d.rainfall || 0);
  
  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Rainfall (mm)',
        data: rainfallValues,
        backgroundColor: rainfallValues.map(val => {
          if (val === 0) return 'rgba(156, 163, 175, 0.6)';
          if (val < 2.5) return 'rgba(147, 197, 253, 0.8)';
          if (val < 15.5) return 'rgba(59, 130, 246, 0.8)';
          if (val < 64.5) return 'rgba(16, 185, 129, 0.8)';
          if (val < 115.5) return 'rgba(245, 158, 11, 0.8)';
          return 'rgba(239, 68, 68, 0.8)';
        }),
        borderColor: 'rgba(59, 130, 246, 1)',
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { 
        legend: { display: true },
        tooltip: {
          callbacks: {
            afterLabel: function(context) {
              const val = context.parsed.y;
              if (val === 0) return 'No Rain';
              if (val < 2.5) return 'Very Light';
              if (val < 15.5) return 'Light';
              if (val < 64.5) return 'Moderate';
              if (val < 115.5) return 'Heavy';
              return 'Very Heavy';
            }
          }
        }
      },
      scales: { 
        x: { 
          title: { display: true, text: 'Hour of Day' },
          ticks: { maxRotation: 45, minRotation: 45 }
        }, 
        y: { 
          title: { display: true, text: 'Rainfall (mm)' },
          beginAtZero: true
        } 
      }
    }
  });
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
  loadStations();
  document.getElementById('dateFilter').value = new Date().toISOString().split('T')[0];
  
  // Equipment change should update both district and station dropdowns
  document.getElementById('equipmentFilter').addEventListener('change', () => {
    updateDistrictFilter();
    updateStationFilter();
  });
  
  // District change should only update station dropdown
  document.getElementById('districtFilter').addEventListener('change', updateStationFilter);
  
  document.getElementById('applyFilters').addEventListener('click', fetchDailyRainfall);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
