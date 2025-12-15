const API_BASE = 'http://localhost:8001/api';
let stationData = [];
let chartInstance = null;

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
  const divisions = [...new Set(stationData.map(s => s.division).filter(Boolean))].sort();
  
  const districtFilter = document.getElementById('districtFilter');
  districtFilter.innerHTML = '<option value="">All Districts</option>' + 
    districts.map(d => `<option value="${d}">${d}</option>`).join('');
  
  const divisionFilter = document.getElementById('divisionFilter');
  divisionFilter.innerHTML = '<option value="">All Divisions</option>' + 
    divisions.map(d => `<option value="${d}">${d}</option>`).join('');
}

async function fetchStatistics() {
  const level = document.getElementById('levelFilter').value;
  const division = document.getElementById('divisionFilter').value;
  const district = document.getElementById('districtFilter').value;
  const startDate = document.getElementById('startDateFilter').value;
  const endDate = document.getElementById('endDateFilter').value;
  
  try {
    const params = new URLSearchParams({ level, division, district, startDate, endDate }).toString();
    const res = await fetch(`${API_BASE}/rainfall/stats?${params}`);
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    updateDashboard(data);
    renderTable(data);
    renderChart(data);
  } catch (err) {
    alert('Failed to load data');
  }
}

function updateDashboard(data) {
  const state = data.stats?.state || {};
  document.getElementById('totalRainfall').textContent = (state.total_rainfall || 0).toFixed(2);
  document.getElementById('avgRainfall').textContent = (state.avg_rainfall || 0).toFixed(2);
  document.getElementById('maxRainfall').textContent = (state.max_rainfall || 0).toFixed(2);
  document.getElementById('stationCount').textContent = state.station_count || 0;
}

function renderTable(data) {
  const tbody = document.getElementById('dataBody');
  const level = document.getElementById('levelFilter').value;
  
  let rows = [];
  
  if (level === 'state' && data.stats?.state) {
    rows.push({
      name: 'Uttarakhand',
      total: data.stats.state.total_rainfall || 0,
      avg: data.stats.state.avg_rainfall || 0,
      max: data.stats.state.max_rainfall || 0,
      count: data.stats.state.station_count || 0
    });
  } else if (level === 'division' && data.stats?.divisions) {
    rows = Object.entries(data.stats.divisions).map(([name, s]) => ({
      name,
      total: s.total_rainfall || 0,
      avg: s.avg_rainfall || 0,
      max: s.max_rainfall || 0,
      count: s.station_count || 0
    }));
  } else if (level === 'district' && data.stats?.districts) {
    rows = Object.entries(data.stats.districts).map(([name, s]) => ({
      name,
      total: s.total_rainfall || 0,
      avg: s.avg_rainfall || 0,
      max: s.max_rainfall || 0,
      count: s.station_count || 0
    }));
  }
  
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px">No data found</td></tr>';
    return;
  }
  
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.name}</td>
      <td>${r.total.toFixed(2)}</td>
      <td>${r.avg.toFixed(2)}</td>
      <td>${r.max.toFixed(2)}</td>
      <td>${r.count}</td>
    </tr>
  `).join('');
}

function renderChart(data) {
  const ctx = document.getElementById('chart');
  if (chartInstance) chartInstance.destroy();
  
  const level = document.getElementById('levelFilter').value;
  let chartData = [];
  
  if (level === 'division' && data.stats?.divisions) {
    chartData = Object.entries(data.stats.divisions).map(([name, s]) => ({
      label: name,
      value: s.avg_rainfall || 0
    }));
  } else if (level === 'district' && data.stats?.districts) {
    chartData = Object.entries(data.stats.districts)
      .map(([name, s]) => ({ label: name, value: s.avg_rainfall || 0 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 15); // Top 15
  } else {
    // State level - show as single bar
    chartData = [{ label: 'Uttarakhand', value: data.stats?.state?.avg_rainfall || 0 }];
  }
  
  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: chartData.map(d => d.label),
      datasets: [{
        label: 'Average Rainfall (mm)',
        data: chartData.map(d => d.value),
        backgroundColor: 'rgba(59, 130, 246, 0.5)',
        borderColor: 'rgba(59, 130, 246, 1)',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        title: { display: true, text: `Average Rainfall by ${level.charAt(0).toUpperCase() + level.slice(1)}` }
      },
      scales: {
        x: { title: { display: true, text: level.charAt(0).toUpperCase() + level.slice(1) } },
        y: { title: { display: true, text: 'Average Rainfall (mm)' }, beginAtZero: true }
      }
    }
  });
}

async function downloadCSV() {
  const password = prompt('Enter password:');
  if (!password) return;
  
  const level = document.getElementById('levelFilter').value;
  const division = document.getElementById('divisionFilter').value;
  const district = document.getElementById('districtFilter').value;
  const startDate = document.getElementById('startDateFilter').value;
  const endDate = document.getElementById('endDateFilter').value;
  
  try {
    const params = new URLSearchParams({ level, division, district, startDate, endDate, password }).toString();
    const res = await fetch(`${API_BASE}/rainfall/export-stats?${params}`);
    if (!res.ok) throw new Error('Invalid password');
    
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statistics-${level}-${startDate}-${endDate}.csv`;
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
  loadStations();
  // Set last 30 days as default
  const today = new Date();
  const last30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  document.getElementById('startDateFilter').value = last30.toISOString().split('T')[0];
  document.getElementById('endDateFilter').value = today.toISOString().split('T')[0];
  
  document.getElementById('applyFilters').addEventListener('click', fetchStatistics);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
