// db.js — IndexedDB wrapper. This is the PWA equivalent of SwiftData:
// stores favorites, saved fixtures, cached API responses, tactical boards,
// match reports, coaching notes, saved news links, user formations, preferences.
// Everything stays on-device. No account, no cloud sync.

const DB_NAME = 'tacticoach-free';
const DB_VERSION = 1;
const STORES = [
  'favorites', 'savedFixtures', 'cachedResponses', 'tacticalBoards',
  'matchReports', 'coachingNotes', 'savedNews', 'userFormations', 'preferences'
];

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      STORES.forEach(name => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function dbPut(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGet(storeName, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbDelete(storeName, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbClear(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---- Cache-specific helpers (mirrors SwiftData CacheService + TTL discipline) ----

const CacheTTL = {
  fixtures: 6 * 3600 * 1000,
  standings: 12 * 3600 * 1000,
  teamsOrLeagues: 7 * 24 * 3600 * 1000,
  liveFixtureMinimumGapMs: 3 * 60 * 1000 // manual-refresh cooldown, "one request every few minutes"
};

async function cacheStore(key, value, ttlMs, isMock = false) {
  const now = Date.now();
  await dbPut('cachedResponses', { id: key, payload: value, storedAt: now, expiresAt: now + ttlMs, isMock });
}

async function cacheFetch(key) {
  const entry = await dbGet('cachedResponses', key);
  if (!entry) return null;
  return { value: entry.payload, isExpired: Date.now() > entry.expiresAt, storedAt: entry.storedAt, isMock: entry.isMock };
}

function canRefreshLiveFixture(lastRefreshAtMs) {
  if (!lastRefreshAtMs) return { allowed: true, secondsRemaining: 0 };
  const elapsed = Date.now() - lastRefreshAtMs;
  if (elapsed >= CacheTTL.liveFixtureMinimumGapMs) return { allowed: true, secondsRemaining: 0 };
  return { allowed: false, secondsRemaining: Math.ceil((CacheTTL.liveFixtureMinimumGapMs - elapsed) / 1000) };
}

function makeCacheKey(path, query = {}) {
  const sorted = Object.keys(query).sort().map(k => `${k}=${query[k]}`).join('&');
  return `${path}?${sorted}`;
}
