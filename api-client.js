// api-client.js — Networking gateway. The browser NEVER holds the API-FOOTBALL key.
// It only ever calls YOUR backend proxy (which injects x-apisports-key server-side),
// or falls back to bundled Mock Data. Two-layer caching: IndexedDB (this file, via db.js)
// + the browser HTTP cache for the backend's own responses.

const ApiErrors = {
  NO_INTERNET: 'No internet connection. Showing cached data if available.',
  INVALID_KEY: "The backend's API key is invalid. Check server configuration.",
  DAILY_LIMIT: 'Daily free API limit reached. Showing last cached data.',
  NO_DATA: 'No data found for this request.',
  NOT_IN_FREE_PLAN: 'This information is not available in the current free data plan.',
  TIMEOUT: 'The request timed out. Please try again.',
  SERVER_ERROR: 'Server error. Please try again later.',
  INVALID_FIXTURE: 'Invalid team or fixture selected.',
  BACKEND_NOT_CONFIGURED: 'No backend configured — using Mock Data mode.'
};

const AppState = {
  dataSourceMode: 'mock', // 'mock' | 'backend'
  backendBaseUrl: null
};

async function apiGet(path, query = {}, { timeoutMs = 15000 } = {}) {
  if (AppState.dataSourceMode !== 'backend' || !AppState.backendBaseUrl) {
    throw { code: 'BACKEND_NOT_CONFIGURED', message: ApiErrors.BACKEND_NOT_CONFIGURED };
  }
  const url = new URL(`${AppState.backendBaseUrl}/api${path}`);
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (!navigator.onLine) throw { code: 'NO_INTERNET', message: ApiErrors.NO_INTERNET };
    const res = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timer);

    if (res.status === 429) throw { code: 'DAILY_LIMIT', message: ApiErrors.DAILY_LIMIT };
    if (res.status === 401 || res.status === 403) throw { code: 'INVALID_KEY', message: ApiErrors.INVALID_KEY };
    if (res.status === 404) throw { code: 'NO_DATA', message: ApiErrors.NO_DATA };
    if (res.status >= 500) throw { code: 'SERVER_ERROR', message: ApiErrors.SERVER_ERROR };
    if (!res.ok) throw { code: 'SERVER_ERROR', message: ApiErrors.SERVER_ERROR };

    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError') throw { code: 'TIMEOUT', message: ApiErrors.TIMEOUT };
    if (err.code) throw err;
    throw { code: 'NO_INTERNET', message: ApiErrors.NO_INTERNET };
  }
}

/**
 * Generic resolver used by every "service": try fresh IndexedDB cache -> else
 * mock or backend -> store in cache -> on failure, fall back to stale cache or mock.
 */
async function resolveData(key, ttlMs, path, query, mockLoader) {
  const cached = await cacheFetch(key);
  if (cached && !cached.isExpired) {
    return { value: cached.value, label: cached.isMock ? 'mock' : 'retrieved', lastUpdated: cached.storedAt, isStale: false, warning: null };
  }

  if (AppState.dataSourceMode === 'mock') {
    const items = mockLoader();
    await cacheStore(key, items, ttlMs, true);
    return { value: items, label: 'mock', lastUpdated: Date.now(), isStale: false, warning: null };
  }

  try {
    const response = await apiGet(path, query);
    const items = response.response || [];
    await cacheStore(key, items, ttlMs, false);
    return { value: items, label: 'retrieved', lastUpdated: Date.now(), isStale: false, warning: null };
  } catch (err) {
    if (cached) {
      return { value: cached.value, label: cached.isMock ? 'mock' : 'retrieved', lastUpdated: cached.storedAt, isStale: true, warning: err.message };
    }
    return { value: mockLoader(), label: 'mock', lastUpdated: Date.now(), isStale: false, warning: err.message };
  }
}

// ---- Domain "services" (FixtureService, TeamService, etc. as plain functions) ----

const FixtureService = {
  async fixtures({ teamId, leagueId, date } = {}) {
    const query = {};
    if (teamId) query.team = teamId;
    if (leagueId) query.league = leagueId;
    if (date) query.date = date; // yyyy-MM-dd
    const key = makeCacheKey('/fixtures', query);
    return resolveData(key, CacheTTL.fixtures, '/fixtures', query, () => MockData.fixtures);
  },

  async refreshLiveFixture(fixtureId, lastRefreshAtMs) {
    const gate = canRefreshLiveFixture(lastRefreshAtMs);
    if (!gate.allowed) {
      return { success: false, error: `Please wait ${gate.secondsRemaining}s before refreshing again.` };
    }
    const query = { id: fixtureId };
    const key = makeCacheKey('/fixtures', query);
    const result = await resolveData(key, CacheTTL.fixtures, '/fixtures', query,
      () => MockData.fixtures.filter(f => f.fixture.id === fixtureId));
    return { success: true, result };
  }
};

const TeamService = {
  async search(name) {
    const query = { search: name };
    const key = makeCacheKey('/teams', query);
    return resolveData(key, CacheTTL.teamsOrLeagues, '/teams', query,
      () => MockData.teams.filter(t => t.team.name.toLowerCase().includes(name.toLowerCase())));
  }
};

const LeagueService = {
  async list(country) {
    const query = country ? { country } : {};
    const key = makeCacheKey('/leagues', query);
    return resolveData(key, CacheTTL.teamsOrLeagues, '/leagues', query, () => MockData.leagues);
  }
};

const StandingsService = {
  async standings(leagueId, season) {
    const query = { league: leagueId, season };
    const key = makeCacheKey('/standings', query);
    return resolveData(key, CacheTTL.standings, '/standings', query, () => MockData.standings);
  }
};

const EventService = {
  async events(fixtureId) {
    const query = { fixture: fixtureId };
    const key = makeCacheKey('/fixtures/events', query);
    return resolveData(key, CacheTTL.fixtures, '/fixtures/events', query, () => MockData.events);
  }
};

const LineupService = {
  async lineups(fixtureId) {
    const query = { fixture: fixtureId };
    const key = makeCacheKey('/fixtures/lineups', query);
    return resolveData(key, CacheTTL.fixtures, '/fixtures/lineups', query, () => MockData.lineups);
  }
};

const StatisticsService = {
  async statistics(fixtureId) {
    const query = { fixture: fixtureId };
    const key = makeCacheKey('/fixtures/statistics', query);
    return resolveData(key, CacheTTL.fixtures, '/fixtures/statistics', query, () => MockData.statistics);
  }
};

// PlayerService: free plan exposes very limited player data — surfaces the standard message.
const PlayerService = {
  async players() {
    return { value: [], label: 'missing', lastUpdated: Date.now(), isStale: false, warning: ApiErrors.NOT_IN_FREE_PLAN };
  }
};
