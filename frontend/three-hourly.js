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

async function fetchThreeHourlyData() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const date = document.getElementById('dateFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, date }).toString();
    const res = await fetch(`${API_BASE}/rainfall/three-hourly?${params}`);
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    renderTable(data.stations || []);
    renderMap(data.stations || []);
    renderChart(data.stations || []);
  } catch (err) {
    alert('Failed to load data');
  }
}

function renderTable(stations) {
  const tbody = document.getElementById('dataBody');
  if (!stations.length) {
    tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;padding:20px">No data found</td></tr>';
    return;
  }
  tbody.innerHTML = stations.map(s => `
    <tr>
      <td>${s.station_name || '--'}</td>
      <td>${s.district || '--'}</td>
      <td>${s.intervals['00-03']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['03-06']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['06-09']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['09-12']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['12-15']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['15-18']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['18-21']?.toFixed(2) || '0.00'}</td>
      <td>${s.intervals['21-24']?.toFixed(2) || '0.00'}</td>
      <td><strong>${s.total?.toFixed(2) || '0.00'}</strong></td>
    </tr>
  `).join('');
}

function renderMap(stations) {
  map.eachLayer(layer => {
    if (layer instanceof L.Marker) map.removeLayer(layer);
  });
  
  stations.forEach(s => {
    const meta = stationData.find(st => st.station_name === s.station_name);
    if (meta?.latitude && meta?.longitude) {
      L.marker([meta.latitude, meta.longitude])
        .addTo(map)
        .bindPopup(`<b>${s.station_name}</b><br>${s.district}<br>Total: ${s.total?.toFixed(2)} mm`);
    }
  });
  
  if (stations.length > 0) {
    const validStations = stations.map(s => stationData.find(st => st.station_name === s.station_name))
      .filter(s => s?.latitude && s?.longitude);
    if (validStations.length > 0) {
      const bounds = validStations.map(s => [s.latitude, s.longitude]);
      map.fitBounds(bounds);
    }
  }
}

function renderChart(stations) {
  const ctx = document.getElementById('chart');
  if (chartInstance) chartInstance.destroy();
  
  const intervals = ['00-03', '03-06', '06-09', '09-12', '12-15', '15-18', '18-21', '21-24'];
  const topStations = stations.sort((a, b) => b.total - a.total).slice(0, 10);
  
  const datasets = topStations.map((s, i) => ({
    label: s.station_name,
    data: intervals.map(int => s.intervals[int] || 0),
    borderColor: `hsl(${i * 36}, 70%, 50%)`,
    backgroundColor: `hsla(${i * 36}, 70%, 50%, 0.1)`,
    tension: 0.4
  }));
  
  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: intervals,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        title: { display: true, text: 'Top 10 Stations - 3-Hour Intervals' }
      },
      scales: {
        x: { title: { display: true, text: 'Time Interval' } },
        y: { title: { display: true, text: 'Rainfall (mm)' } }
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
    const res = await fetch(`${API_BASE}/rainfall/export-three-hourly?${params}`);
    if (!res.ok) throw new Error('Invalid password');
    
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `three-hourly-${date}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    alert('Download failed');
  }
}

async function downloadPDF() {
  const password = prompt('Enter password:');
  if (!password) return;

  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const date = document.getElementById('dateFilter').value;
  try {
    const params = new URLSearchParams({ equipment, district, date, password }).toString();
    const res = await fetch(`${API_BASE}/rainfall/export-three-hourly-pdf?${params}`);
    if (!res.ok) throw new Error('Invalid password');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `three-hourly-${date}.pdf`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    alert('PDF download failed');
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
  document.getElementById('applyFilters').addEventListener('click', fetchThreeHourlyData);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
  document.getElementById('downloadPDF').addEventListener('click', downloadPDF);
});
