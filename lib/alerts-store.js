const fs   = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'alerts.json');

function readAll() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function getActiveAlerts() {
  const now = Date.now();
  return readAll().filter(a => !a.expiresAt || new Date(a.expiresAt).getTime() > now);
}

function addAlert(alert) {
  const alerts = readAll();
  const entry  = { id: String(Date.now()), receivedAt: new Date().toISOString(), ...alert };
  alerts.unshift(entry);
  const trimmed = alerts.slice(0, 20);
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(trimmed, null, 2));
  return entry;
}

module.exports = { getActiveAlerts, addAlert };
