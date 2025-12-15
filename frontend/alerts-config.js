const API = 'http://localhost:8001/api';

async function loadConfig() {
  const res = await fetch(`${API}/alerts/config`);
  if (!res.ok) { alert('Failed to load config'); return; }
  const cfg = await res.json();
  document.getElementById('battery').value = cfg.thresholds?.battery ?? 11.5;
  document.getElementById('rainfall').value = cfg.thresholds?.rainfall ?? 80;
  document.getElementById('staleHours').value = cfg.thresholds?.staleHours ?? 3;
  document.getElementById('phones').value = (cfg.recipients?.phones || []).join(', ');
  document.getElementById('emails').value = (cfg.recipients?.emails || []).join(', ');
}

async function saveConfig() {
  const password = prompt('Enter admin password to save (CSV password):');
  if (!password) return;
  const payload = {
    thresholds: {
      battery: parseFloat(document.getElementById('battery').value),
      rainfall: parseFloat(document.getElementById('rainfall').value),
      staleHours: parseInt(document.getElementById('staleHours').value, 10)
    },
    recipients: {
      phones: document.getElementById('phones').value.split(',').map(s => s.trim()).filter(Boolean),
      emails: document.getElementById('emails').value.split(',').map(s => s.trim()).filter(Boolean)
    }
  };
  const res = await fetch(`${API}/alerts/config?password=${encodeURIComponent(password)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) { alert('Save failed'); return; }
  alert('✅ Settings saved');
}

window.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  document.getElementById('saveBtn').addEventListener('click', saveConfig);
});
