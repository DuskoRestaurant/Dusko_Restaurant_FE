export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/** Public table API: unwraps { data } and throws an Error carrying status/code. */
export async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const error = Error(payload.error || 'Không kết nối được máy chủ'); error.status = response.status; error.code = payload.code; throw error; }
  return payload.data;
}

export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
export const imageSrc = (url, api = API_BASE) => (url.startsWith('http') ? url : api + url);

/** Table token from /t/<64 hex>, or undefined on the entry page. */
export const tableToken = (pathname = location.pathname) => pathname.match(/^\/t\/([a-f0-9]{64})$/)?.[1];
