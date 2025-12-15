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
  const districts = [...new Set(stationData.map(s => s.district).filter(Boolean))].sort();
  const districtFilter = document.getElementById('districtFilter');
  districtFilter.innerHTML = '<option value="">All Districts</option>' + 
    districts.map(d => `<option value="${d}">${d}</option>`).join('');
}

async function fetchTop10() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const date = document.getElementById('dateFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, date }).toString();
    const res = await fetch(`${API_BASE}/rainfall/top10?${params}`);
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    updateDashboard(data);
    renderTable(data.top10 || []);
    renderMap(data.top10 || []);
    renderChart(data.top10 || []);
  } catch (err) {
    alert('Failed to load data');
  }
}

function updateDashboard(data) {
  const stats = data.overall_stats || {};
  document.getElementById('totalStations').textContent = stats.total_stations || 0;
  document.getElementById('avgRainfall').textContent = (stats.avg_rainfall || 0).toFixed(2);
  document.getElementById('maxRainfall').textContent = (stats.max_rainfall || 0).toFixed(2);
  document.getElementById('avgTemp').textContent = stats.avg_temp ? stats.avg_temp.toFixed(1) : '--';
  document.getElementById('avgHumidity').textContent = stats.avg_humidity ? stats.avg_humidity.toFixed(1) : '--';
}

function renderTable(top10) {
  const tbody = document.getElementById('dataBody');
  if (!top10.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px">No data found</td></tr>';
    return;
  }
  tbody.innerHTML = top10.map((s, i) => `
    <tr>
      <td><span class="rank">${i + 1}</span></td>
      <td>${s.station_name || '--'}</td>
      <td>${s.district || '--'}</td>
      <td><strong>${(s.total_rainfall || 0).toFixed(2)}</strong></td>
      <td>${s.avg_temp ? s.avg_temp.toFixed(1) : '--'}</td>
      <td>${s.avg_humidity ? s.avg_humidity.toFixed(1) : '--'}</td>
      <td>${s.avg_wind_speed ? s.avg_wind_speed.toFixed(1) : '--'}</td>
    </tr>
  `).join('');
}

function renderMap(top10) {
  map.eachLayer(layer => {
    if (layer instanceof L.Marker) map.removeLayer(layer);
  });
  
  const validStations = top10.filter(s => s.latitude && s.longitude);
  
  validStations.forEach((s, i) => {
    const icon = L.divIcon({
      className: 'custom-marker',
      html: `<div style="background: linear-gradient(135deg, #f59e0b, #f97316); color: white; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">${i + 1}</div>`,
      iconSize: [35, 35]
    });
    
    L.marker([s.latitude, s.longitude], { icon })
      .addTo(map)
      .bindPopup(`
        <b>#${i + 1} ${s.station_name}</b><br>
        District: ${s.district}<br>
        Rainfall: ${(s.total_rainfall || 0).toFixed(2)} mm<br>
        Temp: ${s.avg_temp ? s.avg_temp.toFixed(1) + '°C' : '--'}<br>
        Humidity: ${s.avg_humidity ? s.avg_humidity.toFixed(1) + '%' : '--'}
      `);
  });
  
  if (validStations.length > 0) {
    const bounds = validStations.map(s => [s.latitude, s.longitude]);
    map.fitBounds(bounds, { padding: [50, 50] });
  }
}

function renderChart(top10) {
  const ctx = document.getElementById('chart');
  if (chartInstance) chartInstance.destroy();
  
  if (!top10.length) return;
  
  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top10.map((s, i) => `#${i + 1} ${s.station_name}`),
      datasets: [{
        label: 'Total Rainfall (mm)',
        data: top10.map(s => s.total_rainfall || 0),
        backgroundColor: top10.map((_, i) => `hsla(${210 - i * 10}, 70%, 50%, 0.6)`),
        borderColor: top10.map((_, i) => `hsl(${210 - i * 10}, 70%, 50%)`),
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        title: { display: true, text: 'Top 10 Stations by Rainfall' }
      },
      scales: {
        x: { 
          title: { display: true, text: 'Station' },
          ticks: { maxRotation: 45, minRotation: 45 }
        },
        y: { 
          title: { display: true, text: 'Total Rainfall (mm)' },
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
  const date = document.getElementById('dateFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, date, password }).toString();
    const res = await fetch(`${API_BASE}/rainfall/export-top10?${params}`);
    if (!res.ok) throw new Error('Invalid password');
    
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `top10-${date}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    alert('Download failed');
  }
}

window.sortTable = function(colIdx) {
  const tbody = document.getElementById('dataBody');
  const rows = Array.from(tbody.querySelectorAll('tr'));
  rows.sort((a, b) => {
    const av = a.children[colIdx]?.textContent || '';
    const bv = b.children[colIdx]?.textContent || '';
    const an = parseFloat(av);
    const bn = parseFloat(bv);
    return !isNaN(an) && !isNaN(bn) ? bn - an : av.localeCompare(bv);
  });
  tbody.innerHTML = '';
  rows.forEach(r => tbody.appendChild(r));
}

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  loadStations();
  document.getElementById('dateFilter').value = new Date().toISOString().split('T')[0];
  document.getElementById('applyFilters').addEventListener('click', fetchTop10);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
