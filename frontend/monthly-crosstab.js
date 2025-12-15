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
  const districtFilter = document.getElementById('districtFilter');
  districtFilter.innerHTML = '<option value="">All Districts</option>' + 
    districts.map(d => `<option value="${d}">${d}</option>`).join('');
  
  // Populate years (current + last 5 years)
  const currentYear = new Date().getFullYear();
  const yearFilter = document.getElementById('yearFilter');
  yearFilter.innerHTML = Array.from({ length: 6 }, (_, i) => {
    const year = currentYear - i;
    return `<option value="${year}" ${i === 0 ? 'selected' : ''}>${year}</option>`;
  }).join('');
}

async function fetchMonthlyCrosstab() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const month = document.getElementById('monthFilter').value;
  const year = document.getElementById('yearFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, month, year }).toString();
    const res = await fetch(`${API_BASE}/rainfall/monthly-crosstab?${params}`);
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    renderTable(data);
    renderChart(data);
  } catch (err) {
    alert('Failed to load data');
  }
}

function renderTable(data) {
  const thead = document.getElementById('tableHead');
  const tbody = document.getElementById('dataBody');
  
  if (!data.stations || data.stations.length === 0) {
    tbody.innerHTML = '<tr><td colspan="32" style="text-align:center;padding:20px">No data found</td></tr>';
    return;
  }
  
  // Build header row with day columns
  const daysInMonth = data.days_in_month || 31;
  const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => `<th>${i + 1}</th>`).join('');
  thead.innerHTML = `
    <tr>
      <th>Station</th>
      <th>District</th>
      ${dayHeaders}
      <th>Total</th>
    </tr>
  `;
  
  // Build data rows
  tbody.innerHTML = data.stations.map(s => {
    const dayCells = Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const rainfall = s.daily_data?.[day] || 0;
      return `<td>${rainfall.toFixed(2)}</td>`;
    }).join('');
    
    const total = Object.values(s.daily_data || {}).reduce((sum, val) => sum + val, 0);
    
    return `
      <tr>
        <td>${s.station_name || '--'}</td>
        <td>${s.district || '--'}</td>
        ${dayCells}
        <td><strong>${total.toFixed(2)}</strong></td>
      </tr>
    `;
  }).join('');
}

function renderChart(data) {
  const ctx = document.getElementById('chart');
  if (chartInstance) chartInstance.destroy();
  
  if (!data.stations || data.stations.length === 0) return;
  
  const daysInMonth = data.days_in_month || 31;
  const labels = Array.from({ length: daysInMonth }, (_, i) => `Day ${i + 1}`);
  
  // Show top 5 stations by total rainfall
  const topStations = data.stations
    .map(s => ({
      ...s,
      total: Object.values(s.daily_data || {}).reduce((sum, val) => sum + val, 0)
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
  
  const datasets = topStations.map((s, i) => {
    const dataPoints = Array.from({ length: daysInMonth }, (_, day) => s.daily_data?.[day + 1] || 0);
    return {
      label: s.station_name,
      data: dataPoints,
      borderColor: `hsl(${i * 72}, 70%, 50%)`,
      backgroundColor: `hsla(${i * 72}, 70%, 50%, 0.1)`,
      tension: 0.4
    };
  });
  
  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        title: { display: true, text: `Top 5 Stations - ${getMonthName(data.month)} ${data.year}` }
      },
      scales: {
        x: { title: { display: true, text: 'Day of Month' } },
        y: { title: { display: true, text: 'Rainfall (mm)' } }
      }
    }
  });
}

function getMonthName(monthNum) {
  const months = ['', 'January', 'February', 'March', 'April', 'May', 'June', 
                  'July', 'August', 'September', 'October', 'November', 'December'];
  return months[parseInt(monthNum)] || '';
}

async function downloadCSV() {
  const password = prompt('Enter password:');
  if (!password) return;
  
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const month = document.getElementById('monthFilter').value;
  const year = document.getElementById('yearFilter').value;
  
  try {
    const params = new URLSearchParams({ equipment, district, month, year, password }).toString();
    const res = await fetch(`${API_BASE}/rainfall/export-monthly-crosstab?${params}`);
    if (!res.ok) throw new Error('Invalid password');
    
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly-crosstab-${year}-${month}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    alert('Download failed');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadStations();
  // Set current month
  const currentMonth = new Date().getMonth() + 1;
  document.getElementById('monthFilter').value = currentMonth;
  
  document.getElementById('applyFilters').addEventListener('click', fetchMonthlyCrosstab);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
