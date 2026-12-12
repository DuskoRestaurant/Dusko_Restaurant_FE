// Memory only: entries never survive sign-out, mutations, or a live invalidation.
function sameValue(a, b) {
  if (a === b) return true;
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
}
export function createReadCache({ now = Date.now, onRefresh = () => {}, onError = () => {}, maxEntries = 100 } = {}) {
  const entries = new Map(), pending = new Map();
  let generation = 0;
  function clear(match) {
    generation++; pending.clear();
    if (!match) { entries.clear(); return; }
    for (const key of [...entries.keys()]) if (match(key)) entries.delete(key);
  }
  function read(key, fetchFresh, { ttl = 15000, maxAge = 60000 } = {}) {
    const entry = entries.get(key), age = entry ? now() - entry.at : Infinity;
    function fetchEntry(background) {
      if (pending.has(key)) return pending.get(key);
      const revision = generation;
      const promise = Promise.resolve().then(fetchFresh).then(value => {
        if (generation === revision) {
          const previous = entries.get(key);
          entries.delete(key); entries.set(key, { value, at: now() });
          if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
          // A background check that brings back the same data is not news.
          if (background) onRefresh(key, { changed: !previous || !sameValue(previous.value, value) });
        }
        return value;
      }).catch(error => {
        if (generation === revision) { entries.delete(key); if (background) onError(error, key); }
        throw error;
      }).finally(() => { if (pending.get(key) === promise) pending.delete(key); });
      pending.set(key, promise);
      return promise;
    }
    if (age < ttl && !entry.stale) return Promise.resolve(entry.value);
    if (age < maxAge) { fetchEntry(true).catch(() => {}); return Promise.resolve(entry.value); }
    return fetchEntry(false);
  }
  function prime(key, value) {
    entries.delete(key); entries.set(key, { value, at: now() });
    if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
  }
  // Mark matching entries stale without dropping them: the next read returns the
  // cached value at once and refreshes in the background (onRefresh fires).
  function expire(match = () => true) {
    generation++; pending.clear();
    for (const [key, entry] of entries) if (match(key)) entries.set(key, { ...entry, stale: true });
  }
  return { read, clear, prime, expire };
}
