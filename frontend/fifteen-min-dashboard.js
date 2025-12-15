const API_BASE = 'http://localhost:8001/api';
let map;
let markers = [];
let lastData = null;
let refreshTimer = null;
let rainfallChart = null;
let statusChart = null;

function initMap(){
  map = L.map('map').setView([30.25, 79.25], 7.5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
}

function clearMarkers(){
  markers.forEach(m => map.removeLayer(m));
  markers = [];
}

function statusClass(st){ return st === 'danger' ? 'danger' : (st === 'warning' ? 'warn' : 'ok'); }

function renderHealthOverview(totals, stations){
  // Count stations by status
  const goodCount = stations.filter(s => s.status === 'ok').length;
  const warningCount = stations.filter(s => s.status === 'warning').length;
  const criticalCount = stations.filter(s => s.status === 'danger').length;
  const reportingCount = totals.reporting ?? stations.length;
  const total = totals.stations || stations.length;
  
  // Update health cards
  document.getElementById('goodCount').textContent = goodCount;
  document.getElementById('goodPercentage').textContent = `${total > 0 ? ((goodCount / total) * 100).toFixed(1) : 0}% of total`;
  
  document.getElementById('warningCount').textContent = warningCount;
  document.getElementById('warningPercentage').textContent = `${total > 0 ? ((warningCount / total) * 100).toFixed(1) : 0}% of total`;
  
  document.getElementById('criticalCount').textContent = criticalCount;
  document.getElementById('criticalPercentage').textContent = `${total > 0 ? ((criticalCount / total) * 100).toFixed(1) : 0}% of total`;
  
  document.getElementById('reportingCount').textContent = reportingCount;
  document.getElementById('reportingPercentage').textContent = `${total > 0 ? ((reportingCount / total) * 100).toFixed(1) : 0}% of total`;
}

function renderSummary(totals){
  document.getElementById('totalStations').textContent = totals.stations;
  document.getElementById('totalRain').textContent = (totals.total_rainfall || 0).toFixed(2);
  document.getElementById('maxRain').textContent = (totals.max_rainfall || 0).toFixed(2);
  
  // Find station with max rainfall
  if (lastData && lastData.stations && totals.max_rainfall > 0) {
    const maxStation = lastData.stations.find(s => s.sum_rainfall === totals.max_rainfall);
    if (maxStation) {
      document.getElementById('maxStation').textContent = maxStation.station_name;
    }
  }
  
  document.getElementById('avgRainActive').textContent = (totals.avg_rainfall_per_active ?? 0).toFixed(2);
  document.getElementById('rainfallStations').textContent = totals.rainfall_stations ?? '--';
  document.getElementById('p50Fresh').textContent = totals.freshness_p50 ?? '--';
}

function renderTable(stations){
  const q = (document.getElementById('searchBox').value || '').toLowerCase();
  const statusFilter = document.getElementById('statusFilter').value;
  
  let filtered = stations.filter(s => !q || (s.station_name || '').toLowerCase().includes(q) || (s.district||'').toLowerCase().includes(q));
  
  // Apply status filter
  if (statusFilter) {
    const statusMap = { 'good': 'ok', 'warning': 'warning', 'danger': 'danger' };
    filtered = filtered.filter(s => s.status === statusMap[statusFilter]);
  }
  
  document.getElementById('tableCount').textContent = filtered.length;
  
  const body = document.getElementById('stationsBody');
  if (filtered.length === 0){
    body.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:30px; color:#9ca3af;">No stations match the filters</td></tr>';
    return;
  }
  
  body.innerHTML = filtered.map(s => {
    const statusBadge = s.status === 'ok' ? 'good' : (s.status === 'warning' ? 'warning' : 'danger');
    const statusText = s.status === 'ok' ? 'Good' : (s.status === 'warning' ? 'Warning' : 'Critical');
    const badge = `<span class="status-badge ${statusBadge}">${statusText}</span>`;
    
    const latestTime = s.latest ? new Date(s.latest.timestamp).toLocaleString() : '--';
    const alerts = (s.alerts||[]).map(a => `<span class="chip ${a.severity==='danger'?'danger':'warn'}">${a.type.replace(/_/g,' ')}</span>`).join(' ');
    const latestRain = s.latest ? (s.latest.rainfall || 0).toFixed(2) : '--';
    const battery = s.latest && s.latest.battery != null ? s.latest.battery.toFixed(1) : '--';
    const temp = s.latest && s.latest.temperature != null ? s.latest.temperature.toFixed(1) : '--';
    const humidity = s.latest && s.latest.humidity != null ? s.latest.humidity.toFixed(0) : '--';
    
    // Calculate freshness
    let freshness = '--';
    if (s.latest && s.latest.timestamp) {
      const now = new Date();
      const last = new Date(s.latest.timestamp);
      const diffMinutes = Math.floor((now - last) / (1000 * 60));
      if (diffMinutes < 60) {
        freshness = `${diffMinutes} min`;
      } else {
        freshness = `${(diffMinutes / 60).toFixed(1)} hrs`;
      }
    }
    
    return `<tr data-station="${s.table_name}" style="cursor:pointer;">
      <td>${badge}</td>
      <td><strong>${s.station_name}</strong></td>
      <td>${s.district||''}</td>
      <td>${s.type||''}</td>
      <td>${latestTime}</td>
      <td>${latestRain}</td>
      <td><strong>${(s.sum_rainfall||0).toFixed(2)}</strong></td>
      <td>${battery}</td>
      <td>${temp}</td>
      <td>${humidity}</td>
      <td>${freshness}</td>
      <td>${alerts || '--'}</td>
    </tr>`;
  }).join('');

  // Row click -> open station detail page with day range covering window
  Array.from(body.querySelectorAll('tr[data-station]')).forEach(tr => {
    tr.addEventListener('click', () => {
      const station = tr.getAttribute('data-station');
      const minutes = parseInt(document.getElementById('windowSelect').value, 10) || 15;
      const now = new Date();
      const start = new Date(now.getTime() - minutes*60*1000);
      const startDate = start.toISOString().split('T')[0];
      const endDate = now.toISOString().split('T')[0];
      // Open the detailed page we built earlier
      window.location.href = `/fifteen-min-new.html?station=${encodeURIComponent(station)}&startDate=${startDate}&endDate=${endDate}`;
    });
  });
}

function renderMap(stations){
  clearMarkers();
  stations.forEach(s => {
    if (!s.latitude || !s.longitude) return;
    const pinClass = statusClass(s.status);
    const isCritical = pinClass === 'danger';
    const icon = L.divIcon({
      className: 'pin-wrapper',
      iconSize: [22, 30],
      iconAnchor: [11, 30],
      popupAnchor: [0, -24],
      html: `<div class="pin ${pinClass} ${isCritical ? 'pulse' : ''}"></div>`
    });
    const m = L.marker([s.latitude, s.longitude], { icon }).addTo(map)
      .bindPopup(`<b>${s.station_name}</b><br>${s.district || ''}<br>Sum rain: ${(s.sum_rainfall||0).toFixed(2)} mm`);
    m.on('click', () => {
      const minutes = parseInt(document.getElementById('windowSelect').value, 10) || 15;
      const now = new Date();
      const start = new Date(now.getTime() - minutes*60*1000);
      const startDate = start.toISOString().split('T')[0];
      const endDate = now.toISOString().split('T')[0];
      window.location.href = `/fifteen-min-new.html?station=${encodeURIComponent(s.table_name)}&startDate=${startDate}&endDate=${endDate}`;
    });
    markers.push(m);
  });
}

function renderRainfallChart(stations){
  // Get top 10 stations by rainfall
  const top10 = [...stations]
    .sort((a, b) => (b.sum_rainfall || 0) - (a.sum_rainfall || 0))
    .slice(0, 10);
  
  if (top10.length === 0) return;
  
  const ctx = document.getElementById('rainfallChart');
  if (!ctx) return;
  
  // Destroy existing chart
  if (rainfallChart) {
    rainfallChart.destroy();
  }
  
  rainfallChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top10.map(s => s.station_name || 'Unknown'),
      datasets: [{
        label: 'Rainfall (mm)',
        data: top10.map(s => s.sum_rainfall || 0),
        backgroundColor: 'rgba(59, 130, 246, 0.6)',
        borderColor: 'rgba(59, 130, 246, 1)',
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        title: {
          display: false
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'Rainfall (mm)'
          }
        },
        x: {
          ticks: {
            maxRotation: 45,
            minRotation: 45
          }
        }
      }
    }
  });
}

function renderStatusChart(stations){
  const goodCount = stations.filter(s => s.status === 'ok').length;
  const warningCount = stations.filter(s => s.status === 'warning').length;
  const criticalCount = stations.filter(s => s.status === 'danger').length;
  
  const ctx = document.getElementById('statusChart');
  if (!ctx) return;
  
  // Destroy existing chart
  if (statusChart) {
    statusChart.destroy();
  }
  
  statusChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Operational', 'Warning', 'Critical'],
      datasets: [{
        data: [goodCount, warningCount, criticalCount],
        backgroundColor: [
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)'
        ],
        borderColor: [
          'rgba(16, 185, 129, 1)',
          'rgba(245, 158, 11, 1)',
          'rgba(239, 68, 68, 1)'
        ],
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            padding: 15,
            font: {
              size: 12
            }
          }
        }
      }
    }
  });
}

async function exportCSV(){
  if (!lastData || !lastData.stations) {
    alert('No data to export');
    return;
  }
  
  const minutes = document.getElementById('windowSelect').value || '15';
  const headers = ['Status', 'Station Name', 'District', 'Type', 'Latest Reading', 'Latest Rain (mm)', 'Sum Rain (mm)', 'Battery (V)', 'Temperature (°C)', 'Humidity (%)', 'Freshness', 'Alerts'];
  const rows = lastData.stations.map(s => {
    const statusText = s.status === 'ok' ? 'Good' : (s.status === 'warning' ? 'Warning' : 'Critical');
    const latestTime = s.latest ? new Date(s.latest.timestamp).toLocaleString() : '';
    const latestRain = s.latest ? (s.latest.rainfall || 0).toFixed(2) : '';
    const battery = s.latest && s.latest.battery != null ? s.latest.battery.toFixed(1) : '';
    const temp = s.latest && s.latest.temperature != null ? s.latest.temperature.toFixed(1) : '';
    const humidity = s.latest && s.latest.humidity != null ? s.latest.humidity.toFixed(0) : '';
    
    let freshness = '';
    if (s.latest && s.latest.timestamp) {
      const now = new Date();
      const last = new Date(s.latest.timestamp);
      const diffMinutes = Math.floor((now - last) / (1000 * 60));
      freshness = diffMinutes < 60 ? `${diffMinutes} min` : `${(diffMinutes / 60).toFixed(1)} hrs`;
    }
    
    const alerts = (s.alerts||[]).map(a => a.type.replace(/_/g,' ')).join('; ');
    
    return [
      statusText,
      s.station_name,
      s.district || '',
      s.type || '',
      latestTime,
      latestRain,
      (s.sum_rainfall||0).toFixed(2),
      battery,
      temp,
      humidity,
      freshness,
      alerts
    ];
  });
  
  const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `station-overview-${minutes}min-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function exportExcel(){
  alert('Excel export functionality requires SheetJS library. For now, please use CSV export.');
  // To implement: add SheetJS CDN and convert data to Excel format
}

async function loadData(){
  const minutes = document.getElementById('windowSelect').value || '15';
  const res = await fetch(`${API_BASE}/rainfall/overview-15min?window=${encodeURIComponent(minutes)}`);
  if (!res.ok){ throw new Error('Failed to load overview'); }
  const data = await res.json();
  lastData = data;
  renderHealthOverview(data.totals, data.stations);
  renderSummary(data.totals);
  renderTable(data.stations);
  renderMap(data.stations);
  renderRainfallChart(data.stations);
  renderStatusChart(data.stations);
  document.getElementById('lastRefresh').textContent = 'Last refresh: ' + new Date().toLocaleTimeString();
}

function installEvents(){
  document.getElementById('refreshBtn').addEventListener('click', loadData);
  document.getElementById('windowSelect').addEventListener('change', loadData);
  document.getElementById('searchBox').addEventListener('input', () => {
    if (lastData) renderTable(lastData.stations);
  });
  document.getElementById('statusFilter').addEventListener('change', () => {
    if (lastData) renderTable(lastData.stations);
  });
  document.getElementById('autoRefreshToggle').addEventListener('change', handleAutoRefresh);
  document.getElementById('refreshInterval').addEventListener('change', handleAutoRefresh);
  document.getElementById('exportCSV').addEventListener('click', exportCSV);
  document.getElementById('exportExcel').addEventListener('click', exportExcel);
  document.getElementById('showAll').addEventListener('click', () => {
    document.getElementById('statusFilter').value = '';
    document.getElementById('searchBox').value = '';
    if (lastData) renderTable(lastData.stations);
  });
  
  // Health card click filters
  document.querySelectorAll('.health-card[data-status]').forEach(card => {
    card.addEventListener('click', () => {
      const status = card.getAttribute('data-status');
      document.getElementById('statusFilter').value = status;
      if (lastData) renderTable(lastData.stations);
    });
  });
}

function handleAutoRefresh(){
  if (refreshTimer){
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
  const enabled = document.getElementById('autoRefreshToggle').checked;
  const seconds = parseInt(document.getElementById('refreshInterval').value, 10) || 60;
  if (enabled){
    refreshTimer = setInterval(loadData, seconds * 1000);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initMap();
  installEvents();
  try { await loadData(); } catch (e){ console.error(e); alert('Failed to load overview'); }
  handleAutoRefresh();
});
