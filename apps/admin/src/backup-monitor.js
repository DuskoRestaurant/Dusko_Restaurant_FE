// A running restore is followed with its monitor token, kept for the tab so a reload continues to follow it.
const monitorKey = 'dusko_backup_restore_monitor';
export function readBackupMonitor() { try { const item = JSON.parse(sessionStorage.getItem(monitorKey) || 'null'); return item && /^[a-f0-9-]{36}$/.test(item.id) && /^[a-f0-9]{64}$/.test(item.token) ? item : null; } catch { return null; } }
export function saveBackupMonitor(item) { sessionStorage.setItem(monitorKey, JSON.stringify(item)); }
export function clearBackupMonitor() { sessionStorage.removeItem(monitorKey); }
