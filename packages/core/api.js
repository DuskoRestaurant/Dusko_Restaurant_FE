export const API_BASE = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');

export async function uploadProductImage(productId, file, token, fetcher = fetch) {
  const response = await fetcher(`${API_BASE}/api/catalog/products/${productId}/image`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type }, body: file,
  });
  const payload = await response.json();
  if (!response.ok || payload.success === false) throw new ApiError(payload.error || 'Không thể tải ảnh lên', response.status);
  return payload.data;
}

export class ApiError extends Error {
  constructor(message, status, details = {}) { super(message); this.name = 'ApiError'; this.status = status; this.code = details.code; this.retryable = details.retryable === true; }
}

// A request the server never answers would leave buttons on "Đang xử lý…" forever.
export const REQUEST_TIMEOUT_MS = 20000;
export const OFFLINE_MESSAGE = 'Mất kết nối máy chủ. Kiểm tra mạng rồi thử lại.';
export const TIMEOUT_MESSAGE = 'Máy chủ phản hồi quá lâu. Hãy thử lại.';

export async function request(path, { method = 'GET', body, token, signal, headers = {}, responseType, fetcher = fetch, timeout = REQUEST_TIMEOUT_MS } = {}) {
  const timer = timeout && typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeout) : null;
  const combined = timer && signal && AbortSignal.any ? AbortSignal.any([signal, timer]) : (timer && !signal ? timer : signal);
  let response;
  try {
    response = await fetcher(`${API_BASE}${path}`, {
      method, signal: combined,
      headers: { ...headers, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    // The caller cancelled on purpose: pass it through untouched.
    if (signal?.aborted) throw error;
    // Network down or no answer in time: one readable message, marked safe to retry.
    const timedOut = timer?.aborted || error?.name === 'TimeoutError';
    throw new ApiError(timedOut ? TIMEOUT_MESSAGE : OFFLINE_MESSAGE, 0, { code: timedOut ? 'TIMEOUT' : 'NETWORK', retryable: true });
  }
  if(response.ok && responseType==='blob') return response.blob();
  let payload;
  try { payload = await response.json(); } catch { throw new Error(`Máy chủ trả về dữ liệu không hợp lệ (${response.status})`); }
  if (!response.ok || payload.success === false) throw new ApiError(payload.error || payload.message || `Yêu cầu thất bại (${response.status})`, response.status, payload);
  return payload.data ?? payload;
}

export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);
export const number = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Number(value) || 0);
export const dateTime = value => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—';
export {businessTomorrow as tomorrow} from './business-time.js';
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
