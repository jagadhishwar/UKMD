const API_BASE = 'http://localhost:8001/api';
let map;
let stations = [];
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
    stations = await res.json();
    populateFilters();
    // If station/startDate/endDate are provided in URL, auto-select and load
    const params = new URLSearchParams(window.location.search);
    const stationParam = params.get('station');
    const startDateParam = params.get('startDate');
    const endDateParam = params.get('endDate');
    if (stationParam) {
      const stationSelect = document.getElementById('stationFilter');
      if (Array.from(stationSelect.options).some(o => o.value === stationParam)) {
        stationSelect.value = stationParam;
      } else {
        // Ensure option exists if filtered out
        const sd = stations.find(s => s.table_name === stationParam);
        if (sd) {
          stationSelect.insertAdjacentHTML('beforeend', `<option value="${sd.table_name}">${sd.station_name || sd.station}</option>`);
          stationSelect.value = stationParam;
        }
      }
      if (startDateParam) document.getElementById('startDateFilter').value = startDateParam;
      if (endDateParam) document.getElementById('endDateFilter').value = endDateParam;
      // Auto-apply
      applyFilters();
    }
  } catch (err) {
    console.error('Failed to load stations:', err);
    alert('Failed to load stations');
  }
}

function populateFilters() {
  updateDistrictFilter();
  updateStationFilter();
}

function updateDistrictFilter() {
  const equipment = document.getElementById('equipmentFilter').value;
  let filtered = stations;
  
  if (equipment) {
    filtered = filtered.filter(s => (s.type || '').toUpperCase() === equipment.toUpperCase());
  }
  
  const districts = [...new Set(filtered.map(s => s.district).filter(Boolean))].sort();
  const districtFilter = document.getElementById('districtFilter');
  const currentDistrict = districtFilter.value;
  
  districtFilter.innerHTML = '<option value="">All Districts</option>' + 
    districts.map(d => `<option value="${d}">${d}</option>`).join('');
  
  if (currentDistrict && districts.includes(currentDistrict)) {
    districtFilter.value = currentDistrict;
  }
}

function updateStationFilter() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  let filtered = stations;
  
  if (equipment) filtered = filtered.filter(s => (s.type || '').toUpperCase() === equipment.toUpperCase());
  if (district) filtered = filtered.filter(s => s.district === district);
  
  const stationFilter = document.getElementById('stationFilter');
  stationFilter.innerHTML = '<option value="">-- Select Station --</option>' +
    filtered.map(s => `<option value="${s.table_name}">${s.station_name || s.station}</option>`).join('');
}

function renderAlerts(alerts) {
  const banner = document.getElementById('alertsBanner');
  
  if (!alerts || alerts.length === 0) {
    banner.style.display = 'none';
    return;
  }
  
  banner.style.display = 'block';
  banner.innerHTML = alerts.map(alert => `
    <div class="alert alert-${alert.severity}">
      <span class="alert-icon">${alert.severity === 'danger' ? '⚠️' : '⚡'}</span>
      <span>${alert.message}</span>
    </div>
  `).join('');
}

function renderStatistics(stats, alerts) {
  document.getElementById('statsGrid').style.display = 'grid';
  
  document.getElementById('totalRecords').textContent = stats.total_records || 0;
  document.getElementById('totalRainfall').textContent = (stats.total_rainfall || 0).toFixed(2);
  document.getElementById('maxRainfall').textContent = (stats.max_rainfall || 0).toFixed(2);
  document.getElementById('avgRainfall').textContent = (stats.avg_rainfall || 0).toFixed(2);
  document.getElementById('dataFreshness').textContent = stats.data_freshness_hours !== null ? stats.data_freshness_hours.toFixed(1) : '--';
  document.getElementById('latestReading').textContent = stats.latest_reading ? new Date(stats.latest_reading).toLocaleString() : '--';
  
  // Apply status colors based on alerts
  const dataFreshnessCard = document.getElementById('dataFreshnessCard');
  const maxRainfallCard = document.getElementById('maxRainfallCard');
  
  // Reset classes
  dataFreshnessCard.className = 'stat-card';
  maxRainfallCard.className = 'stat-card';
  
  // Check for stale data
  if (stats.data_freshness_hours > 3) {
    dataFreshnessCard.classList.add('status-warning');
  } else {
    dataFreshnessCard.classList.add('status-good');
  }
  
  // Check for high rainfall
  if (stats.max_rainfall >= 80) {
    maxRainfallCard.classList.add('status-danger');
  } else if (stats.max_rainfall >= 56) {
    maxRainfallCard.classList.add('status-warning');
  } else {
    maxRainfallCard.classList.add('status-good');
  }
}

function renderStationInfo(data) {
  document.getElementById('stationName').textContent = data.station_name || '--';
  document.getElementById('stationDistrict').textContent = data.district || '--';
  document.getElementById('stationType').textContent = data.type || '--';
  document.getElementById('dateRange').textContent = `${data.date_range.start} → ${data.date_range.end}`;
}

function renderMap(data) {
  map.eachLayer(layer => { if (layer instanceof L.Marker) map.removeLayer(layer); });
  
  if (data.latitude && data.longitude) {
    const hasAlerts = data.alerts && data.alerts.length > 0;
    const iconColor = hasAlerts ? 'red' : 'blue';
    
    const customIcon = L.divIcon({
      className: 'custom-marker',
      html: `<div style="background: ${iconColor}; width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
      iconSize: [30, 30]
    });
    
    L.marker([data.latitude, data.longitude], { icon: customIcon })
      .addTo(map)
      .bindPopup(`
        <b>${data.station_name}</b><br>
        ${data.district || ''}<br>
        ${hasAlerts ? '<span style="color: red;">⚠️ Alerts Active</span>' : '<span style="color: green;">✓ Normal</span>'}
      `)
      .openPopup();
    
    map.setView([data.latitude, data.longitude], 10);
  }
}

function renderTable(data) {
  const tbody = document.getElementById('dataBody');
  
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 40px; color: #9ca3af;">No data available for selected filters</td></tr>';
    return;
  }
  
  tbody.innerHTML = data.map(row => {
    const alertBadges = (row.alerts || []).map(alert => 
      `<span class="alert-badge ${alert.severity}">${alert.type.replace('_', ' ')}</span>`
    ).join('');
    
    const statusIcon = row.alerts && row.alerts.length > 0 ? '⚠️' : '✓';
    const statusColor = row.alerts && row.alerts.length > 0 ? '#f59e0b' : '#10b981';
    
    return `
      <tr>
        <td>${new Date(row.timestamp).toLocaleString()}</td>
        <td>${(row.rainfall || 0).toFixed(2)}</td>
        <td>${row.temperature !== null ? row.temperature.toFixed(1) : '--'}</td>
        <td>${row.humidity !== null ? row.humidity.toFixed(1) : '--'}</td>
        <td>${row.wind_speed !== null ? row.wind_speed.toFixed(1) : '--'}</td>
        <td>${row.battery !== null ? row.battery.toFixed(1) : '--'}</td>
        <td>
          <span style="color: ${statusColor}; font-weight: bold;">${statusIcon}</span>
          ${alertBadges}
        </td>
      </tr>
    `;
  }).join('');
}

function renderChart(data) {
  const ctx = document.getElementById('rainfallChart');
  
  if (chartInstance) {
    chartInstance.destroy();
  }
  
  if (!data || data.length === 0) {
    return;
  }
  
  // Take last 96 records (24 hours at 15-min intervals) and reverse for chronological order
  const chartData = data.slice(0, 96).reverse();
  
  const labels = chartData.map(row => {
    const date = new Date(row.timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  });
  
  const rainfallValues = chartData.map(row => row.rainfall || 0);
  
  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Rainfall (mm)',
        data: rainfallValues,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 5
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
              if (val >= 80) return 'Very Heavy';
              if (val >= 56) return 'Heavy';
              if (val >= 15.5) return 'Moderate';
              if (val >= 2.5) return 'Light';
              if (val > 0) return 'Very Light';
              return 'No Rain';
            }
          }
        }
      },
      scales: {
        x: {
          title: { display: true, text: 'Time' },
          ticks: { maxRotation: 45, minRotation: 45, maxTicksLimit: 20 }
        },
        y: {
          title: { display: true, text: 'Rainfall (mm)' },
          beginAtZero: true
        }
      }
    }
  });
}

async function applyFilters() {
  const station = document.getElementById('stationFilter').value;
  const startDate = document.getElementById('startDateFilter').value;
  const endDate = document.getElementById('endDateFilter').value;
  
  if (!station) {
    alert('Please select a station');
    return;
  }
  
  try {
    const params = new URLSearchParams({ station, startDate, endDate }).toString();
    const res = await fetch(`${API_BASE}/rainfall/fifteen-min?${params}`);
    
    if (!res.ok) {
      throw new Error('Failed to fetch data');
    }
    
    const data = await res.json();
    
    renderAlerts(data.alerts);
    renderStatistics(data.statistics, data.alerts);
    renderStationInfo(data);
    renderMap(data);
    renderTable(data.data);
    renderChart(data.data);
    
  } catch (err) {
    console.error('Error fetching data:', err);
    alert('Failed to fetch data. Please try again.');
  }
}

async function downloadCSV() {
  const password = prompt('Enter password to download CSV:');
  if (!password) return;
  
  const station = document.getElementById('stationFilter').value;
  const startDate = document.getElementById('startDateFilter').value;
  const endDate = document.getElementById('endDateFilter').value;
  
  if (!station) {
    alert('Please select a station first');
    return;
  }
  
  try {
    const params = new URLSearchParams({ station, startDate, endDate, password }).toString();
    const res = await fetch(`${API_BASE}/rainfall/export-fifteen-min?${params}`);
    
    if (!res.ok) {
      throw new Error('Invalid password or request failed');
    }
    
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fifteen-min-${station}-${startDate}-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    
  } catch (err) {
    console.error('Download error:', err);
    alert('Download failed. Please check your password and try again.');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  loadStations();
  
  // Set default dates (last 24 hours)
  const today = new Date();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  document.getElementById('startDateFilter').value = yesterday.toISOString().split('T')[0];
  document.getElementById('endDateFilter').value = today.toISOString().split('T')[0];
  
  // Event listeners for filter cascade
  document.getElementById('equipmentFilter').addEventListener('change', () => {
    updateDistrictFilter();
    updateStationFilter();
  });
  
  document.getElementById('districtFilter').addEventListener('change', updateStationFilter);
  document.getElementById('applyFilters').addEventListener('click', applyFilters);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
