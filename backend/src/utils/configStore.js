import fs from 'fs';
import path from 'path';
import url from 'url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../data');
const configPath = path.join(dataDir, 'alerts-config.json');

const defaultConfig = {
  thresholds: {
    battery: 11.5,
    rainfall: 80,
    staleHours: 3
  },
  recipients: {
    phones: [],
    emails: []
  }
};

export function loadAlertsConfig() {
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(configPath)) {
      fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
      return defaultConfig;
    }
    const raw = fs.readFileSync(configPath, 'utf-8');
    const cfg = JSON.parse(raw);
    return { ...defaultConfig, ...cfg, thresholds: { ...defaultConfig.thresholds, ...(cfg.thresholds||{}) }, recipients: { ...defaultConfig.recipients, ...(cfg.recipients||{}) } };
  } catch (e) {
    return defaultConfig;
  }
}

export function saveAlertsConfig(cfg) {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const merged = { ...defaultConfig, ...cfg, thresholds: { ...defaultConfig.thresholds, ...(cfg.thresholds||{}) }, recipients: { ...defaultConfig.recipients, ...(cfg.recipients||{}) } };
  fs.writeFileSync(configPath, JSON.stringify(merged, null, 2));
  return merged;
}
