const API_BASE = 'http://localhost:8001/api';
let stationsMeta = [];
let chartInstance = null;

async function loadStations() {
  try {
    const res = await fetch(`${API_BASE}/stations`);
    stationsMeta = await res.json();
    populateDistricts();
    populateStations();
    setDefaultDates();
  } catch (e) {
    console.error('Failed to load stations', e);
  }
}

function populateDistricts() {
  const districtFilter = document.getElementById('districtFilter');
  const districts = [...new Set(stationsMeta.map(s => s.district).filter(Boolean))].sort();
  districtFilter.innerHTML = '<option value="">All Districts</option>' + districts.map(d => `<option value="${d}">${d}</option>`).join('');
}

function populateStations() {
  const stationFilter = document.getElementById('stationFilter');
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  let list = stationsMeta;
  if (equipment) list = list.filter(s => s.type === equipment);
  if (district) list = list.filter(s => s.district === district);

  stationFilter.innerHTML = '<option value="">All Stations</option>' +
    list
      .filter(s => s.table_name)
      .map(s => `<option value="${s.table_name}">${s.station_name}</option>`) // Use table_name as value
      .join('');
}

function setDefaultDates() {
  const now = new Date();
  const y = now.getFullYear();
  // Defaults: Period1 = last year monsoon; Period2 = this year monsoon
  document.getElementById('start1').value = `${y - 1}-06-01`;
  document.getElementById('end1').value = `${y - 1}-09-30`;
  document.getElementById('start2').value = `${y}-06-01`;
  document.getElementById('end2').value = `${y}-09-30`;
}

async function fetchComparison() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const station = document.getElementById('stationFilter').value;
  const start1 = document.getElementById('start1').value;
  const end1 = document.getElementById('end1').value;
  const start2 = document.getElementById('start2').value;
  const end2 = document.getElementById('end2').value;

  const params = new URLSearchParams({ equipment, district, station, start1, end1, start2, end2 });
  const res = await fetch(`${API_BASE}/rainfall/season-compare?${params.toString()}`);
  if (!res.ok) {
    alert('Failed to fetch comparison');
    return;
  }
  const data = await res.json();
  renderTable(data);
  renderChart(data);
}

function renderTable(result) {
  const tbody = document.getElementById('dataBody');
  const p1 = result.period1?.daily || [];
  const p2 = result.period2?.daily || [];
  const map1 = new Map(p1.map(d => [d.date, d.rainfall]));
  const map2 = new Map(p2.map(d => [d.date, d.rainfall]));
  const allDates = Array.from(new Set([...map1.keys(), ...map2.keys()])).sort();
  if (allDates.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px">No data</td></tr>';
    return;
  }
  tbody.innerHTML = allDates.map(d => {
    const v1 = map1.get(d) || 0;
    const v2 = map2.get(d) || 0;
    return `<tr>
      <td>${d}</td>
      <td>${v1.toFixed(2)}</td>
      <td>${v2.toFixed(2)}</td>
      <td>${(v2 - v1).toFixed(2)}</td>
    </tr>`;
  }).join('');
}

function renderChart(result) {
  const ctx = document.getElementById('chart');
  if (chartInstance) chartInstance.destroy();

  const p1 = result.period1?.daily || [];
  const p2 = result.period2?.daily || [];
  const map1 = new Map(p1.map(d => [d.date, d.rainfall]));
  const map2 = new Map(p2.map(d => [d.date, d.rainfall]));
  const labels = Array.from(new Set([...map1.keys(), ...map2.keys()])).sort();
  const ds1 = labels.map(d => map1.get(d) || 0);
  const ds2 = labels.map(d => map2.get(d) || 0);

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: `Period 1 (${result.period1.start} → ${result.period1.end})`,
          data: ds1,
          borderColor: 'rgba(30,58,138,1)',
          backgroundColor: 'rgba(30,58,138,0.1)',
          tension: 0.3
        },
        {
          label: `Period 2 (${result.period2.start} → ${result.period2.end})`,
          data: ds2,
          borderColor: 'rgba(59,130,246,1)',
          backgroundColor: 'rgba(59,130,246,0.1)',
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        title: { display: true, text: `${result.label} — Total Δ ${(result.delta || 0).toFixed(2)} mm` }
      },
      scales: {
        x: { title: { display: true, text: 'Date' } },
        y: { title: { display: true, text: 'Rainfall (mm)' } }
      }
    }
  });
}

async function downloadCSV() {
  const equipment = document.getElementById('equipmentFilter').value;
  const district = document.getElementById('districtFilter').value;
  const station = document.getElementById('stationFilter').value;
  const start1 = document.getElementById('start1').value;
  const end1 = document.getElementById('end1').value;
  const start2 = document.getElementById('start2').value;
  const end2 = document.getElementById('end2').value;
  const password = prompt('Enter password:');
  if (!password) return;

  const params = new URLSearchParams({ equipment, district, station, start1, end1, start2, end2, password });
  try {
    const res = await fetch(`${API_BASE}/rainfall/export-season-compare?${params.toString()}`);
    if (!res.ok) throw new Error('Invalid password or request failed');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `season-compare.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (e) {
    alert('CSV download failed');
  }
}

function bindFilterChaining() {
  document.getElementById('equipmentFilter').addEventListener('change', populateStations);
  document.getElementById('districtFilter').addEventListener('change', populateStations);
}

document.addEventListener('DOMContentLoaded', () => {
  loadStations();
  bindFilterChaining();
  document.getElementById('applyFilters').addEventListener('click', fetchComparison);
  document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
