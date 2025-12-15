const API_BASE = 'http://localhost:8001/api';
let map;
let stations = [];
let currentStation = null;
let sortState = { column: 0, asc: true };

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
		const sel = document.getElementById('stationFilter');
		sel.innerHTML = '<option value="">-- Select Station --</option>' +
			stations.map(s => `<option value="${s.table_name}">${s.station_name || s.station}</option>`).join('');
	} catch (e) {
		console.error('Failed to load stations', e);
	}
}

function updateStationInfo(meta, data, range) {
	document.getElementById('stationName').textContent = meta?.station_name || '--';
	document.getElementById('stationDistrict').textContent = meta?.district || '--';
	document.getElementById('totalRecords').textContent = data.length;
	document.getElementById('dateRange').textContent = range;
}

function renderMap(meta) {
	map.eachLayer(layer => { if (layer instanceof L.Marker) map.removeLayer(layer); });
	if (meta?.latitude && meta?.longitude) {
		L.marker([meta.latitude, meta.longitude])
			.addTo(map)
			.bindPopup(`<b>${meta.station_name}</b><br>${meta.district || ''}`)
			.openPopup();
		map.setView([meta.latitude, meta.longitude], 10);
	}
}

function renderTable(data) {
	const tbody = document.getElementById('dataBody');
	if (!Array.isArray(data) || data.length === 0) {
		tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:20px">No data</td></tr>`;
		return;
	}
	tbody.innerHTML = data.map(row => `
		<tr>
			<td>${new Date(row.timestamp).toLocaleString()}</td>
			<td>${(row.rainfall ?? 0).toFixed(2)}</td>
			<td>${row.temperature ?? ''}</td>
			<td>${row.humidity ?? ''}</td>
			<td>${row.wind_speed ?? ''}</td>
		</tr>
	`).join('');
}

async function applyFilters() {
	const station = document.getElementById('stationFilter').value;
	const start = document.getElementById('startDateFilter').value;
	const end = document.getElementById('endDateFilter').value;
	if (!station) { alert('Please select a station'); return; }
	try {
		const params = new URLSearchParams({ station, startDate: start, endDate: end }).toString();
		const res = await fetch(`${API_BASE}/rainfall/fifteen-min?${params}`);
		if (!res.ok) throw new Error('Request failed');
		const payload = await res.json();
		currentStation = stations.find(s => s.table_name === station);
		renderTable(payload.data || []);
		renderMap(payload);
		updateStationInfo(currentStation, payload.data || [], `${start || '--'} → ${end || '--'}`);
	} catch (e) {
		console.error(e);
		alert('Failed to fetch data');
	}
}

async function downloadCSV() {
	const password = prompt('Enter password:');
	if (!password) return;
	const station = document.getElementById('stationFilter').value;
	const start = document.getElementById('startDateFilter').value;
	const end = document.getElementById('endDateFilter').value;
	try {
		const params = new URLSearchParams({ station, startDate: start, endDate: end, password }).toString();
		const res = await fetch(`${API_BASE}/rainfall/export-fifteen-min?${params}`);
		if (!res.ok) throw new Error('Invalid password or request');
		const blob = await res.blob();
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `fifteen-min-${station}-${start || 'start'}-${end || 'end'}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	} catch (e) {
		alert('Download failed');
	}
}

// Simple client-side table sort
window.sortTable = function(colIdx) {
	const table = document.getElementById('dataTable');
	const tbody = document.getElementById('dataBody');
	const rows = Array.from(tbody.querySelectorAll('tr'));
	const asc = sortState.column === colIdx ? !sortState.asc : true;
	rows.sort((a, b) => {
		const av = a.children[colIdx].textContent;
		const bv = b.children[colIdx].textContent;
		const an = parseFloat(av);
		const bn = parseFloat(bv);
		const isNum = !isNaN(an) && !isNaN(bn);
		if (isNum) return asc ? an - bn : bn - an;
		return asc ? av.localeCompare(bv) : bv.localeCompare(av);
	});
	tbody.innerHTML = '';
	rows.forEach(r => tbody.appendChild(r));
	sortState = { column: colIdx, asc };
}

document.addEventListener('DOMContentLoaded', () => {
	initMap();
	// Defaults: last 1 day
	const today = new Date();
	const yesterday = new Date(Date.now() - 24*60*60*1000);
	document.getElementById('startDateFilter').value = yesterday.toISOString().split('T')[0];
	document.getElementById('endDateFilter').value = today.toISOString().split('T')[0];
	loadStations();
	document.getElementById('applyFilters').addEventListener('click', applyFilters);
	document.getElementById('downloadCSV').addEventListener('click', downloadCSV);
});
