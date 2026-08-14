// app.js — Main controller wiring views to services. Plain JS "MVVM-ish" pattern:
// each render*() function reads state/services and updates the DOM (the "View"),
// driven by simple state objects (the "ViewModel").

const badgeClass = (label) => ({ retrieved: 'badge-retrieved', calculated: 'badge-calculated', ai: 'badge-ai', missing: 'badge-missing', mock: 'badge-mock' }[label] || 'badge-mock');
const badgeText = (label) => ({ retrieved: 'Retrieved data', calculated: 'Calculated statistic', ai: 'AI suggestion', missing: 'Missing data', mock: 'Mock data (offline sample)' }[label] || label);
const fmtDate = (ms) => ms ? new Date(ms).toLocaleString() : 'never';

let board;
let selectedFixture = null;
let liveLastRefreshAt = null;

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${tabName}`));
  if (tabName === 'home') renderHome();
  if (tabName === 'fixtures') renderFixtures();
  if (tabName === 'news') renderNews();
  if (tabName === 'saved') renderSaved();
}

document.getElementById('tabbar').addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (btn) switchTab(btn.dataset.tab);
});
document.querySelectorAll('[data-goto]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.goto)));

// ---------------- HOME ----------------
async function renderHome() {
  const prefs = (await dbGetAll('preferences'))[0];
  document.getElementById('favTeamName').textContent = prefs?.favoriteTeamName || 'None selected';
  document.getElementById('favLeagueName').textContent = prefs?.favoriteLeagueName || 'None selected';

  const result = await FixtureService.fixtures({ teamId: prefs?.favoriteTeamId });
  const upcoming = result.value.filter(f => f.fixture.status.short === 'NS');
  const finished = result.value.filter(f => f.fixture.status.short === 'FT');

  document.getElementById('homeUpcoming').innerHTML = upcoming.map(fixtureRowHtml).join('') || '<p class="hint">No upcoming fixtures cached yet.</p>';
  document.getElementById('homeResults').innerHTML = finished.map(fixtureRowHtml).join('') || '<p class="hint">No cached results yet.</p>';
  document.getElementById('homeLastUpdated').textContent = `Last updated: ${fmtDate(result.lastUpdated)}`;

  const warnEl = document.getElementById('homeWarning');
  if (result.warning) { warnEl.textContent = result.warning; warnEl.classList.remove('hidden'); }
  else warnEl.classList.add('hidden');

  const boards = await dbGetAll('tacticalBoards');
  document.getElementById('homeBoards').innerHTML = boards.slice(0, 3).map(b => `<div class="list-item">${b.name}</div>`).join('') || '<p class="hint">No boards saved yet.</p>';

  const reports = await dbGetAll('matchReports');
  document.getElementById('homeReports').innerHTML = reports.slice(0, 3).map(r => `<div class="list-item">${r.title}</div>`).join('') || '<p class="hint">No reports saved yet.</p>';

  attachFixtureClickHandlers('homeUpcoming', result.value);
  attachFixtureClickHandlers('homeResults', result.value);
}

function fixtureRowHtml(f) {
  const score = f.goals.home != null ? `${f.goals.home} - ${f.goals.away}` : f.fixture.status.short;
  return `<div class="list-item" data-fixture-id="${f.fixture.id}" style="cursor:pointer">
    <div><strong>${f.teams.home.name} vs ${f.teams.away.name}</strong><small>${f.league.name}</small></div>
    <div>${score}</div>
  </div>`;
}

function attachFixtureClickHandlers(containerId, fixtures) {
  document.querySelectorAll(`#${containerId} .list-item`).forEach(el => {
    el.addEventListener('click', () => {
      const id = Number(el.dataset.fixtureId);
      selectedFixture = fixtures.find(f => f.fixture.id === id);
      if (selectedFixture) { switchTab('analysis'); renderAnalysis(); }
    });
  });
}

// ---------------- FIXTURES ----------------
async function renderFixtures(dateStr) {
  const dateInput = document.getElementById('fixtureDate');
  if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
  const query = { date: dateStr || dateInput.value };
  const result = await FixtureService.fixtures(query);
  const search = document.getElementById('fixtureSearch').value.toLowerCase();
  const filtered = search ? result.value.filter(f =>
    f.teams.home.name.toLowerCase().includes(search) || f.teams.away.name.toLowerCase().includes(search) || f.league.name.toLowerCase().includes(search)
  ) : result.value;

  document.getElementById('fixturesList').innerHTML = filtered.map(f => `
    <div class="list-item">
      <div data-fixture-id="${f.fixture.id}" style="cursor:pointer;flex:1">
        <strong>${f.teams.home.name} vs ${f.teams.away.name}</strong><small>${f.league.name} · ${f.fixture.status.long}</small>
      </div>
      <button class="btn" data-save-fixture="${f.fixture.id}">Save</button>
    </div>`).join('') || '<p class="hint">No fixtures found.</p>';

  document.getElementById('fixturesLastUpdated').textContent = `Last updated: ${fmtDate(result.lastUpdated)}`;
  const warnEl = document.getElementById('fixturesWarning');
  if (result.warning) { warnEl.textContent = result.warning; warnEl.classList.remove('hidden'); } else warnEl.classList.add('hidden');

  document.querySelectorAll('#fixturesList [data-fixture-id]').forEach(el => {
    el.addEventListener('click', () => {
      selectedFixture = filtered.find(f => f.fixture.id === Number(el.dataset.fixtureId));
      switchTab('analysis'); renderAnalysis();
    });
  });
  document.querySelectorAll('#fixturesList [data-save-fixture]').forEach(el => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const f = filtered.find(x => x.fixture.id === Number(el.dataset.saveFixture));
      await dbPut('savedFixtures', {
        id: `fixture-${f.fixture.id}`, fixtureId: f.fixture.id, homeTeamName: f.teams.home.name,
        awayTeamName: f.teams.away.name, leagueName: f.league.name, kickoffDate: f.fixture.date, savedAt: Date.now()
      });
      alert('Fixture saved for later analysis.');
    });
  });
}
document.getElementById('fixtureDate').addEventListener('change', (e) => renderFixtures(e.target.value));
document.getElementById('fixtureSearch').addEventListener('input', () => renderFixtures());
document.getElementById('fixtureRefreshBtn').addEventListener('click', () => renderFixtures());

// ---------------- MATCH ANALYSIS ----------------
async function renderAnalysis() {
  if (!selectedFixture) { document.getElementById('analysisContent').innerHTML = '<p class="hint">Select a fixture from Fixtures or Home first.</p>'; return; }
  const f = selectedFixture;
  const [lineups, events, stats, standings] = await Promise.all([
    LineupService.lineups(f.fixture.id), EventService.events(f.fixture.id),
    StatisticsService.statistics(f.fixture.id), StandingsService.standings(f.league.id, f.league.season)
  ]);

  const warnings = [lineups.warning, events.warning, stats.warning, standings.warning].filter(Boolean);
  const warnEl = document.getElementById('analysisWarning');
  if (warnings.length) { warnEl.textContent = warnings[0]; warnEl.classList.remove('hidden'); } else warnEl.classList.add('hidden');
  document.getElementById('analysisLastUpdated').textContent = `Last updated: ${fmtDate(Math.max(lineups.lastUpdated, events.lastUpdated, stats.lastUpdated, standings.lastUpdated))}`;

  const field = (title, value, label) => `<div class="list-item"><div><small>${title}</small><div>${value}</div></div><span class="badge ${badgeClass(label)}">${badgeText(label)}</span></div>`;

  let html = '<div class="card">';
  html += field('Home Team', f.teams.home.name, 'retrieved');
  html += field('Away Team', f.teams.away.name, 'retrieved');
  html += field('Competition', f.league.name, 'retrieved');
  html += field('Date/Time', new Date(f.fixture.date).toLocaleString(), 'retrieved');
  html += field('Stadium', f.fixture.venue?.name || 'This information is not available in the current free data plan.', f.fixture.venue?.name ? 'retrieved' : 'missing');
  html += '</div>';

  html += '<div class="card"><h2>League Position & Form</h2>';
  html += standings.value.length ? standings.value.map(s => field(s.team.name, `Rank ${s.rank}, Form: ${s.form || 'N/A'}`, 'retrieved')).join('') : field('League Position', 'This information is not available in the current free data plan.', 'missing');
  html += '</div>';

  html += '<div class="card"><h2>Lineups</h2>';
  html += lineups.value.length ? lineups.value.map(l => field(l.team.name, `Formation: ${l.formation || 'N/A'}`, 'retrieved')).join('') : field('Lineups', 'This information is not available in the current free data plan.', 'missing');
  html += '</div>';

  html += '<div class="card"><h2>Events / Timeline</h2>';
  html += events.value.length ? events.value.map(e => `<div class="list-item"><span>${e.time.elapsed}' ${e.detail} — ${e.player.name || 'Unknown'} (${e.team.name})</span></div>`).join('') : field('Events', 'This information is not available in the current free data plan.', 'missing');
  html += '</div>';

  html += '<div class="card"><h2>Team Statistics</h2>';
  html += stats.value.length ? stats.value.map(s => `<strong>${s.team.name}</strong>` + s.statistics.map(st => `<div class="list-item"><span>${st.type}</span><span>${st.value}</span></div>`).join('')).join('') : field('Statistics', 'This information is not available in the current free data plan.', 'missing');
  html += '</div>';

  document.getElementById('analysisContent').innerHTML = html;
}

document.getElementById('viewReportBtn').addEventListener('click', async () => {
  if (!selectedFixture) return alert('Select a fixture first.');
  const f = selectedFixture;
  const standings = await StandingsService.standings(f.league.id, f.league.season);
  const lineups = await LineupService.lineups(f.fixture.id);
  const homeStanding = standings.value.find(s => s.team.id === f.teams.home.id);
  const awayStanding = standings.value.find(s => s.team.id === f.teams.away.id);
  const report = CoachAssistant.generatePreMatchReport({
    teamName: f.teams.home.name, opponentName: f.teams.away.name,
    teamForm: homeStanding?.form, opponentForm: awayStanding?.form,
    teamGoalsFor: homeStanding?.all?.goals?.for, teamGoalsAgainst: homeStanding?.all?.goals?.against,
    opponentGoalsFor: awayStanding?.all?.goals?.for, opponentGoalsAgainst: awayStanding?.all?.goals?.against,
    recentFormation: lineups.value[0]?.formation, isHome: true
  });
  showReportModal(report, f.fixture.id, 'pre-match');
});

document.getElementById('liveRefreshBtn').addEventListener('click', async () => {
  if (!selectedFixture) return;
  const { success, result, error } = await FixtureService.refreshLiveFixture(selectedFixture.fixture.id, liveLastRefreshAt);
  const warnEl = document.getElementById('liveWarning');
  if (!success) { warnEl.textContent = error; warnEl.classList.remove('hidden'); return; }
  liveLastRefreshAt = Date.now();
  if (result.value[0]) selectedFixture = result.value[0];
  warnEl.textContent = result.warning || 'Live data refreshes only when you tap Refresh, due to free API-plan limits. Scores may not be fully live.';
  warnEl.classList.remove('hidden');
  renderAnalysis();
});

function showReportModal(report, fixtureId, kind) {
  const root = document.getElementById('modalRoot');
  const sectionsHtml = report.sections.map(s => `
    <div class="card"><h3>${s.heading} <span class="badge ${badgeClass(s.label)}">${badgeText(s.label)}</span></h3><p style="white-space:pre-line">${s.body}</p></div>
  `).join('');
  root.innerHTML = `<div class="modal-sheet">
    <button class="modal-close" id="closeModalBtn">✕</button>
    <h3>${report.title}</h3>
    ${sectionsHtml}
    <p><small>Data used: ${report.dataUsed.join(', ')}</small></p>
    <p><small>Assumptions: ${report.assumptions.join(', ')}</small></p>
    <p><small>Missing information: ${report.missingInformation.join(', ')}</small></p>
    <p><em>${report.disclaimer}</em></p>
    <button class="btn btn-primary" id="saveReportBtn">Save Report</button>
  </div>`;
  root.classList.remove('hidden');
  document.getElementById('closeModalBtn').addEventListener('click', () => root.classList.add('hidden'));
  document.getElementById('saveReportBtn').addEventListener('click', async () => {
    await dbPut('matchReports', { id: `report-${Date.now()}`, fixtureId, kind, title: report.title, body: JSON.stringify(report), createdAt: Date.now() });
    alert('Report saved locally.');
  });
}

// ---------------- TACTICAL BOARD ----------------
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('pitchCanvas');
  board = new TacticalBoard(canvas);
  board.loadFormation('4-3-3');
});

document.getElementById('formationSelect').addEventListener('change', (e) => board.loadFormation(e.target.value));
document.getElementById('toolSelect').addEventListener('change', (e) => board.activeTool = e.target.value);
document.getElementById('planCategorySelect').addEventListener('change', (e) => board.planCategory = e.target.value);
document.getElementById('boardNameInput').addEventListener('input', (e) => board.boardName = e.target.value);
document.getElementById('undoBtn').addEventListener('click', () => board.undo());
document.getElementById('redoBtn').addEventListener('click', () => board.redo());
document.getElementById('clearBoardBtn').addEventListener('click', () => board.clear());
document.getElementById('saveBoardBtn').addEventListener('click', async () => {
  const data = board.toJSON();
  await dbPut('tacticalBoards', { id: `board-${Date.now()}`, ...data, thumbnail: board.exportPNG(), createdAt: Date.now(), updatedAt: Date.now() });
  alert('Board saved locally.');
});
document.getElementById('exportPngBtn').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `${board.boardName}.png`;
  link.href = board.exportPNG();
  link.click();
});
document.getElementById('shareBoardBtn').addEventListener('click', async () => {
  const dataUrl = board.exportPNG();
  if (navigator.share) {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], `${board.boardName}.png`, { type: 'image/png' });
    try { await navigator.share({ files: [file], title: board.boardName }); } catch (e) { /* user cancelled */ }
  } else {
    alert('Web Share not supported on this browser/device — use Export PNG instead.');
  }
});

// ---------------- NEWS ----------------
async function renderNews() {
  document.getElementById('officialSources').innerHTML = MockData.officialSources.map(s => `<a class="list-item" href="${s.url}" target="_blank" rel="noopener">${s.name}</a>`).join('');
  const saved = await dbGetAll('savedNews');
  const search = document.getElementById('newsSearch').value.toLowerCase();
  const filtered = search ? saved.filter(a => a.title.toLowerCase().includes(search)) : saved;
  document.getElementById('savedNewsList').innerHTML = filtered.map(a => `
    <a class="list-item" href="${a.urlString}" target="_blank" rel="noopener">
      <div><strong>${a.title}</strong> ${a.isSample ? '<span class="badge badge-mock">Sample News</span>' : ''}
      <small>${a.sourceName}${a.publishedAt ? ' · ' + new Date(a.publishedAt).toLocaleDateString() : ''}</small></div>
    </a>`).join('') || '<p class="hint">No saved articles yet.</p>';
}
document.getElementById('newsSearch').addEventListener('input', renderNews);
document.getElementById('addNewsLinkBtn').addEventListener('click', async () => {
  const title = document.getElementById('newsTitleInput').value.trim();
  const url = document.getElementById('newsUrlInput').value.trim();
  if (!title || !url) return alert('Enter both a title and a valid URL.');
  await dbPut('savedNews', { id: `news-${Date.now()}`, title, urlString: url, sourceName: new URL(url).hostname, publishedAt: null, isSample: false, savedAt: Date.now() });
  document.getElementById('newsTitleInput').value = ''; document.getElementById('newsUrlInput').value = '';
  renderNews();
});

// ---------------- SAVED WORK ----------------
async function renderSaved() {
  const boards = await dbGetAll('tacticalBoards');
  document.getElementById('savedBoardsList').innerHTML = boards.map(b => `<div class="list-item"><span>${b.name} (${b.planCategory})</span></div>`).join('') || '<p class="hint">No boards saved yet.</p>';
  const reports = await dbGetAll('matchReports');
  document.getElementById('savedReportsList').innerHTML = reports.map(r => `<div class="list-item"><span>${r.title}</span><small>${r.kind}</small></div>`).join('') || '<p class="hint">No reports saved yet.</p>';
}

// ---------------- SETTINGS ----------------
document.querySelectorAll('input[name="dataSource"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    document.getElementById('backendUrlInput').disabled = e.target.value !== 'backend';
  });
});
document.getElementById('applyDataSourceBtn').addEventListener('click', () => {
  const mode = document.querySelector('input[name="dataSource"]:checked').value;
  AppState.dataSourceMode = mode;
  AppState.backendBaseUrl = document.getElementById('backendUrlInput').value || null;
  document.getElementById('dataModeBadge').textContent = mode === 'mock' ? 'Mock Data' : 'Backend Proxy';
  document.getElementById('dataModeBadge').className = `badge ${mode === 'mock' ? 'badge-mock' : 'badge-retrieved'}`;
  alert('Data source updated.');
});
document.getElementById('notifToggle').addEventListener('change', async (e) => {
  if (e.target.checked && 'Notification' in window) {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') e.target.checked = false;
  }
});
document.getElementById('themeSelect').addEventListener('change', (e) => {
  document.documentElement.style.colorScheme = e.target.value === 'system' ? 'light dark' : e.target.value;
});
document.getElementById('openAssistantBtn').addEventListener('click', showAssistantModal);

function showAssistantModal() {
  const root = document.getElementById('modalRoot');
  root.innerHTML = `<div class="modal-sheet">
    <button class="modal-close" id="closeAssistantBtn">✕</button>
    <h3>AI Coach Assistant</h3>
    <select id="assistantQuestion">${CoachAssistant.QUESTIONS.map(q => `<option>${q}</option>`).join('')}</select>
    <input type="text" id="assistantNotes" placeholder="Your notes (optional)">
    <button class="btn btn-primary" id="assistantAskBtn">Get Answer</button>
    <div id="assistantAnswer"></div>
  </div>`;
  root.classList.remove('hidden');
  document.getElementById('closeAssistantBtn').addEventListener('click', () => root.classList.add('hidden'));
  document.getElementById('assistantAskBtn').addEventListener('click', () => {
    const q = document.getElementById('assistantQuestion').value;
    const notes = document.getElementById('assistantNotes').value;
    const context = selectedFixture
      ? { teamName: selectedFixture.teams.home.name, opponentName: selectedFixture.teams.away.name, opponentGoalsAgainst: null, opponentGoalsFor: null }
      : { teamName: 'Your Team', opponentName: 'Opponent', opponentGoalsAgainst: null, opponentGoalsFor: null };
    const report = CoachAssistant.answer(q, context, notes);
    document.getElementById('assistantAnswer').innerHTML = `<div class="card"><p style="white-space:pre-line">${report.sections[0].body}</p><p><em>${report.disclaimer}</em></p></div>`;
  });
}

// ---------------- SERVICE WORKER + INSTALL ----------------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js'));
}
window.addEventListener('beforeinstallprompt', (e) => {
  document.getElementById('installHint').classList.remove('hidden');
});

// Initial render
renderHome();
