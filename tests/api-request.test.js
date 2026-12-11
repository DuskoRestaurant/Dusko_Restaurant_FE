import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, OFFLINE_MESSAGE, TIMEOUT_MESSAGE, request } from '../packages/core/api.js';

test('a dropped connection becomes one readable, retryable error', async () => {
  const fetcher = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(request('/api/x', { fetcher }), error => error instanceof ApiError && error.message === OFFLINE_MESSAGE && error.status === 0 && error.retryable && error.code === 'NETWORK');
});

test('a server that never answers times out instead of hanging', async () => {
  const fetcher = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  const keepAlive = setTimeout(() => {}, 1000); // Node unrefs AbortSignal.timeout timers
  await assert.rejects(request('/api/x', { fetcher, timeout: 30 }), error => error.message === TIMEOUT_MESSAGE && error.code === 'TIMEOUT' && error.retryable);
  clearTimeout(keepAlive);
});

test('a cancel from the caller is passed through untouched', async () => {
  const controller = new AbortController();
  const fetcher = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
  const pending = request('/api/x', { fetcher, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, error => error.name === 'AbortError');
});

test('server errors keep their status and message', async () => {
  const fetcher = async () => ({ ok: false, status: 409, json: async () => ({ success: false, error: 'Bàn đã đóng' }) });
  await assert.rejects(request('/api/x', { fetcher }), error => error.status === 409 && error.message === 'Bàn đã đóng');
});
