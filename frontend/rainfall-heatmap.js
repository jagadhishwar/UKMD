let map;
let heatmapLayer;
let markersLayer;
let currentData = [];
let currentTimeRange = '24hr';
let currentDataType = 'hourly';
let autoRefreshInterval = null;
const API_BASE = 'http://localhost:8001/api';

// Initialize map
function initMap() {
  map = L.map('map', {
    minZoom: 7,
    maxZoom: 13,
    zoomControl: true
  }).setView([30.3165, 78.0322], 8);

  // Add dark map tiles
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap contributors, © CartoDB',
    maxZoom: 19
  }).addTo(map);

  // Load Uttarakhand boundary
  fetch('/Uttarakhand.geojson')
    .then(r => r.json())
    .then(geojson => {
      L.geoJSON(geojson, {
        style: {
          color: '#4fc3f7',
          weight: 2,
          fillColor: 'transparent',
          fillOpacity: 0
        }
      }).addTo(map);
      
      const bounds = L.geoJSON(geojson).getBounds();
      map.fitBounds(bounds);
    })
    .catch(err => console.warn('Boundary file not found:', err));

  // Initialize layers
  markersLayer = L.layerGroup().addTo(map);
  
  console.log('✅ Map initialized');
}

// Load rainfall heatmap data
async function loadHeatmapData() {
  showLoading(true);
  
  try {
    const district = document.getElementById('districtSelect').value;
    const url = `${API_BASE}/rainfall/heatmap?timeRange=${currentTimeRange}&dataType=${currentDataType}${district ? '&district=' + encodeURIComponent(district) : ''}`;
    
    console.log(`📡 LOADING HEATMAP DATA:`);
    console.log(`   URL: ${url}`);
    console.log(`   Time Range: ${currentTimeRange}`);
    console.log(`   District: "${district}"`);
    console.log(`   Data Type: ${currentDataType}`);
    
    const response = await fetch(url);
    const result = await response.json();
    
    currentData = result.data || [];
    console.log(`✅ API Response:`);
    console.log(`   Total Stations: ${currentData.length}`);
    console.log(`   Time Range: ${result.timeRange}`);
    console.log(`   District Filter: ${result.district}`);
    if (currentData.length > 0) {
      console.log(`   Sample: ${currentData[0].station_name} (${currentData[0].district})`);
    }
    
    updateStatistics(result);
    renderHeatmap();
    renderMarkers();
    
    showLoading(false);
  } catch (err) {
    console.error('❌ Error loading heatmap data:', err);
    alert('Failed to load heatmap data. Please check the backend.');
    showLoading(false);
  }
}

// Render heatmap layer
function renderHeatmap() {
  // Remove existing heatmap
  if (heatmapLayer) {
    map.removeLayer(heatmapLayer);
  }

  if (!document.getElementById('toggleHeatmap').checked) {
    return;
  }

  // Prepare heat data [lat, lng, intensity]
  const heatData = currentData
    .filter(d => d.latitude && d.longitude && d.avg_rainfall > 0)
    .map(d => {
      // Normalize intensity for better visualization
      const intensity = Math.min(d.avg_rainfall / 50, 1); // cap at 50mm
      return [d.latitude, d.longitude, intensity];
    });

  if (heatData.length === 0) {
    console.warn('⚠️ No rainfall data to display on heatmap');
    return;
  }

  // Create heatmap layer
  heatmapLayer = L.heatLayer(heatData, {
    radius: 30,
    blur: 35,
    maxZoom: 10,
    max: 1.0,
    gradient: {
      0.0: '#e0e0e0',
      0.2: '#64b5f6',
      0.4: '#4caf50',
      0.6: '#ffeb3b',
      0.8: '#ff9800',
      1.0: '#ff5722'
    }
  }).addTo(map);

  console.log(`✅ Rendered heatmap with ${heatData.length} points`);
}

// Render station markers
function renderMarkers() {
  // Clear existing markers
  markersLayer.clearLayers();

  if (!document.getElementById('toggleMarkers').checked) {
    return;
  }

  currentData.forEach(station => {
    if (!station.latitude || !station.longitude) return;

    const color = getRainfallColor(station.avg_rainfall);
    const radius = Math.max(6, Math.min(station.avg_rainfall * 2, 20));

    const marker = L.circleMarker([station.latitude, station.longitude], {
      radius: radius,
      fillColor: color,
      color: '#fff',
      weight: 2,
      opacity: 1,
      fillOpacity: 0.7
    });

    // Create detailed popup
    const popupContent = `
      <div class="popup-title">${station.station_name}</div>
      <div class="popup-info">
        <strong>District:</strong> ${station.district || 'N/A'}<br>
        <strong>Type:</strong> ${station.type || 'N/A'}<br>
        <strong>Average Rainfall:</strong> ${station.avg_rainfall.toFixed(2)} mm<br>
        <strong>Max Rainfall:</strong> ${station.max_rainfall.toFixed(2)} mm<br>
        <strong>Min Rainfall:</strong> ${station.min_rainfall.toFixed(2)} mm<br>
        <strong>Data Points:</strong> ${station.data_points}<br>
        <strong>Last Report:</strong> ${station.last_report ? new Date(station.last_report).toLocaleString() : 'N/A'}<br>
        <strong>Intensity:</strong> ${getIntensityLabel(station.intensity)}
      </div>
    `;

    marker.bindPopup(popupContent);
    markersLayer.addLayer(marker);
  });

  console.log(`✅ Rendered ${currentData.length} markers`);
}

// Get color based on rainfall amount
function getRainfallColor(rainfall) {
  if (rainfall === 0) return '#e0e0e0';
  if (rainfall < 2.5) return '#64b5f6';
  if (rainfall < 10) return '#4caf50';
  if (rainfall < 50) return '#ffeb3b';
  return '#ff5722';
}

// Get intensity label
function getIntensityLabel(intensity) {
  const labels = {
    'none': 'None',
    'light': 'Light',
    'moderate': 'Moderate',
    'heavy': 'Heavy',
    'very_heavy': 'Very Heavy'
  };
  return labels[intensity] || 'Unknown';
}

// Update statistics panel
function updateStatistics(result) {
  const data = result.data || [];
  
  const activeStations = data.length;
  const totalRainfall = data.reduce((sum, d) => sum + d.avg_rainfall, 0);
  const avgRainfall = activeStations > 0 ? totalRainfall / activeStations : 0;
  const maxRainfall = data.reduce((max, d) => Math.max(max, d.max_rainfall), 0);

  document.getElementById('statActiveStations').textContent = activeStations;
  document.getElementById('statTotalRainfall').textContent = totalRainfall.toFixed(2) + ' mm';
  document.getElementById('statAvgRainfall').textContent = avgRainfall.toFixed(2) + ' mm';
  document.getElementById('statMaxRainfall').textContent = maxRainfall.toFixed(2) + ' mm';
  document.getElementById('statLastUpdate').textContent = new Date().toLocaleTimeString();
}

// Show/hide loading overlay
function showLoading(show) {
  const overlay = document.getElementById('loadingOverlay');
  if (show) {
    overlay.classList.add('active');
  } else {
    overlay.classList.remove('active');
  }
}

// Load district list
async function loadDistricts() {
  try {
    const response = await fetch(`${API_BASE}/stations`);
    const stations = await response.json();
    
    const districts = [...new Set(stations.map(s => s.district).filter(d => d))].sort();
    const select = document.getElementById('districtSelect');
    
    console.log(`📍 Loaded ${districts.length} unique districts:`, districts);
    
    districts.forEach(district => {
      const option = document.createElement('option');
      option.value = district;
      option.textContent = district;
      select.appendChild(option);
    });
    
    console.log(`✅ District dropdown populated with ${districts.length} options`);
  } catch (err) {
    console.error('❌ Error loading districts:', err);
  }
}

// Export to CSV
async function exportToCSV() {
  const password = prompt('Enter password to export CSV:');
  if (!password) return;

  const district = document.getElementById('districtSelect').value;
  const url = `${API_BASE}/rainfall/export?timeRange=${currentTimeRange}&password=${password}${district ? '&district=' + district : ''}&format=csv`;

  try {
    showLoading(true);
    const response = await fetch(url);
    
    if (response.status === 401) {
      alert('❌ Invalid password!');
      showLoading(false);
      return;
    }

    if (!response.ok) {
      throw new Error('Export failed');
    }

    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `rainfall_${currentTimeRange}_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);

    alert('✅ CSV exported successfully!');
    showLoading(false);
  } catch (err) {
    console.error('❌ Export error:', err);
    alert('Failed to export CSV: ' + err.message);
    showLoading(false);
  }
}

// View detailed statistics
async function viewStatistics() {
  try {
    showLoading(true);
    const url = `${API_BASE}/rainfall/statistics?timeRange=${currentTimeRange}&groupBy=district`;
    console.log(`📊 Loading statistics from: ${url}`);
    
    const response = await fetch(url);
    const result = await response.json();
    
    console.log('Statistics API Response:', result);
    
    let statsHTML = `<div style="color: #eee; max-width: 600px;">`;
    statsHTML += `<h2 style="color: #4fc3f7; margin-bottom: 20px;">📊 Rainfall Statistics by District</h2>`;
    statsHTML += `<p><strong>Time Range:</strong> ${currentTimeRange}</p>`;
    statsHTML += `<p><strong>Generated:</strong> ${new Date().toLocaleString()}</p>`;
    statsHTML += `<hr style="border-color: rgba(255,255,255,0.2); margin: 20px 0;">`;
    
    if (result.statistics && Array.isArray(result.statistics)) {
      result.statistics.forEach(stat => {
        statsHTML += `
          <div style="margin-bottom: 20px; padding: 15px; background: rgba(79, 195, 247, 0.1); border-radius: 8px;">
            <h3 style="color: #4fc3f7;">${stat.name}</h3>
            <p><strong>Active Stations:</strong> ${stat.stationCount || 0}</p>
            <p><strong>Total Rainfall:</strong> ${(stat.totalRainfall || 0).toFixed(2)} mm</p>
            <p><strong>Average Rainfall:</strong> ${(stat.avgRainfall || 0).toFixed(2)} mm</p>
            <p><strong>Max Rainfall:</strong> ${(stat.maxRainfall || 0).toFixed(2)} mm</p>
          </div>
        `;
      });
    } else {
      statsHTML += `<p style="color: #ff6b6b;">No statistics data available for the selected time range.</p>`;
    }
    
    statsHTML += `</div>`;
    
    const newWindow = window.open('', '_blank', 'width=700,height=800');
    newWindow.document.write(`
      <html>
        <head>
          <title>Rainfall Statistics - ${currentTimeRange}</title>
          <style>
            body { 
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
              background: #1a1a2e; 
              padding: 30px; 
            }
          </style>
        </head>
        <body>${statsHTML}</body>
      </html>
    `);
    newWindow.document.close();
    
    showLoading(false);
  } catch (err) {
    console.error('❌ Statistics error:', err);
    alert('Failed to load statistics: ' + err.message);
    showLoading(false);
  }
}

// View district summary
async function viewDistrictSummary() {
  try {
    showLoading(true);
    const url = `${API_BASE}/rainfall/district-summary?timeRange=${currentTimeRange}`;
    console.log(`📍 Loading district summary from: ${url}`);
    
    const response = await fetch(url);
    const result = await response.json();
    
    console.log('District Summary API Response:', result);
    
    let summaryHTML = `<div style="color: #eee; max-width: 800px;">`;
    summaryHTML += `<h2 style="color: #4fc3f7; margin-bottom: 20px;">🗺️ District Rainfall Summary</h2>`;
    summaryHTML += `<p><strong>Time Range:</strong> ${currentTimeRange}</p>`;
    summaryHTML += `<p><strong>Generated:</strong> ${new Date().toLocaleString()}</p>`;
    summaryHTML += `<p><strong>Total Districts:</strong> ${result.totalDistricts || 0}</p>`;
    summaryHTML += `<hr style="border-color: rgba(255,255,255,0.2); margin: 20px 0;">`;
    
    if (result.summary && Array.isArray(result.summary)) {
      result.summary.forEach(district => {
        summaryHTML += `
          <div style="margin-bottom: 25px; padding: 20px; background: rgba(79, 195, 247, 0.1); border-radius: 8px;">
            <h3 style="color: #4fc3f7; margin-bottom: 15px;">${district.district}</h3>
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
              <div>
                <p><strong>Active Stations:</strong> ${district.activeStations || 0}</p>
                <p><strong>Total Rainfall:</strong> ${(district.totalRainfall || 0).toFixed(2)} mm</p>
              </div>
              <div>
                <p><strong>Average Rainfall:</strong> ${(district.avgRainfall || 0).toFixed(2)} mm</p>
                <p><strong>Max Rainfall:</strong> ${(district.maxRainfall || 0).toFixed(2)} mm</p>
              </div>
            </div>
            ${district.stations && district.stations.length > 0 ? `
              <details style="margin-top: 15px;">
                <summary style="cursor: pointer; color: #4fc3f7;">View Stations (${district.stations.length})</summary>
                <div style="margin-top: 10px; padding-left: 20px;">
                  ${district.stations.map(s => `
                    <p style="margin: 5px 0;">
                      ${s.name}: ${(s.avg_rainfall || 0).toFixed(2)} mm (max: ${(s.max_rainfall || 0).toFixed(2)} mm)
                    </p>
                  `).join('')}
                </div>
              </details>
            ` : ''}
          </div>
        `;
      });
    } else {
      summaryHTML += `<p style="color: #ff6b6b;">No district summary data available for the selected time range.</p>`;
    }
    
    summaryHTML += `</div>`;
    
    const newWindow = window.open('', '_blank', 'width=900,height=800');
    newWindow.document.write(`
      <html>
        <head>
          <title>District Rainfall Summary - ${currentTimeRange}</title>
          <style>
            body { 
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
              background: #1a1a2e; 
              padding: 30px; 
            }
          </style>
        </head>
        <body>${summaryHTML}</body>
      </html>
    `);
    newWindow.document.close();
    
    showLoading(false);
  } catch (err) {
    console.error('❌ District summary error:', err);
    alert('Failed to load district summary: ' + err.message);
    showLoading(false);
  }
}

// Setup auto-refresh
function setupAutoRefresh() {
  const toggle = document.getElementById('toggleAutoRefresh');
  
  toggle.addEventListener('change', (e) => {
    if (e.target.checked) {
      // Enable auto-refresh every 15 minutes
      autoRefreshInterval = setInterval(() => {
        console.log('🔄 Auto-refreshing data...');
        loadHeatmapData();
      }, 15 * 60 * 1000);
      console.log('✅ Auto-refresh enabled (15 minutes)');
    } else {
      // Disable auto-refresh
      if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
      }
      console.log('⏸️ Auto-refresh disabled');
    }
  });
}

// Initialize everything
window.onload = () => {
  initMap();
  loadDistricts();
  loadHeatmapData();
  setupAutoRefresh();

  // Time range buttons
  document.querySelectorAll('.time-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentTimeRange = btn.dataset.range;
      loadHeatmapData();
    });
  });

  // Data type buttons
  document.querySelectorAll('.data-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.data-type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentDataType = btn.dataset.type;
      loadHeatmapData();
    });
  });

  // District filter
  document.getElementById('districtSelect').addEventListener('change', () => {
    const selectedDistrict = document.getElementById('districtSelect').value;
    console.log(`🔍 District changed to: "${selectedDistrict}"`);
    loadHeatmapData();
  });

  // Toggle switches
  document.getElementById('toggleMarkers').addEventListener('change', renderMarkers);
  document.getElementById('toggleHeatmap').addEventListener('change', renderHeatmap);

  // Action buttons
  document.getElementById('refreshBtn').addEventListener('click', loadHeatmapData);
  document.getElementById('exportCsvBtn').addEventListener('click', exportToCSV);
  document.getElementById('viewStatsBtn').addEventListener('click', viewStatistics);
  document.getElementById('districtSummaryBtn').addEventListener('click', viewDistrictSummary);

  console.log('✅ Rainfall Heatmap initialized');
};
