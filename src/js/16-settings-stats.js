// ── Innstillinger ──────────────────────────────────
// ── Innstillinger: venstremeny ─────────────────────
// Rekkefølgen følger menyen; piltastene går i denne rekkefølgen.
var SETTINGS_TABS = ['arbeidsmengde', 'frister', 'saksbehandling', 'utseende', 'data', 'bruk', 'utvikling'];
// v4.35.0 lagret underseksjonen; den åpner nå hovedseksjonen den hører til.
var SETTINGS_TAB_LEGACY = { produksjon: 'arbeidsmengde', sakstype: 'arbeidsmengde', ferie: 'arbeidsmengde', medlesere: 'saksbehandling', sjekkliste: 'saksbehandling', saksmappe: 'saksbehandling', cpc: 'saksbehandling', sikkerhetskopi: 'data', eksport: 'data', faresone: 'data', om: 'data' };

function normalizeSettingsTab(id) {
  if (SETTINGS_TABS.indexOf(id) !== -1) return id;
  if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(SETTINGS_TAB_LEGACY, id)) return SETTINGS_TAB_LEGACY[id];
  return SETTINGS_TABS[0];
}

function stepSettingsTab(id, delta) {
  var n = SETTINGS_TABS.length;
  var i = Math.max(0, SETTINGS_TABS.indexOf(id));
  return SETTINGS_TABS[((i + delta) % n + n) % n];
}

function loadSettingsTab() {
  try { return normalizeSettingsTab(localStorage.getItem(SETTINGS_TAB_KEY)); } catch(e) { return SETTINGS_TABS[0]; }
}

function showSettingsTab(id, focus) {
  id = normalizeSettingsTab(id);
  try { pdSetItem(SETTINGS_TAB_KEY, id); } catch(e) { /* bare et visningsvalg */ }
  document.querySelectorAll('[data-settings-tab]').forEach(function(btn) {
    var on = btn.dataset.settingsTab === id;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
    if (on && focus) btn.focus();
  });
  document.querySelectorAll('[data-settings-pane]').forEach(function(pane) {
    pane.classList.toggle('is-active', pane.dataset.settingsPane === id);
  });
  if (id === 'bruk') renderUsageView();
  if (id === 'utseende') renderPalettePicker();
  if (id === 'data') pdStorageCheck(true);
  if (id === 'utvikling') { _devTodoEditing = null; renderDevTodos(); }
}

// ── Innstillinger › Utseende: fargepalett ─────────
// Hver prøve har sin egen data-palette, så den viser palettens egne farger
// (se .pal-prev i 01a-palettes.css). Fargene i prøven: sidepanel, bakgrunn,
// aksent, handling, Ny, Viderebehandling og forfalt.
var PALETTE_SWATCHES = ['drawer-bg', 'bg', 'accent', 'primary', 's-ny-text', 's-videre-text', 'badge-overdue-text'];

function renderPalettePicker() {
  var host = document.getElementById('palette-picker');
  if (!host) return;
  var cur = loadPalette();
  host.innerHTML = PALETTES.map(function(p) {
    var on = p.id === cur;
    return '<button type="button" class="pal-opt" role="radio" data-feature="palette-choose" data-palette-id="' + esc(p.id) + '"'
      + ' aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '">'
      + '<span class="pal-prev" data-palette="' + esc(p.id) + '" aria-hidden="true">'
      + PALETTE_SWATCHES.map(function(t) { return '<span class="pal-sw pal-sw-' + t + '"></span>'; }).join('')
      + '</span>'
      + '<span class="pal-name">' + esc(p.name) + '</span>'
      + '<span class="pal-note">' + esc(p.note) + '</span>'
      + '</button>';
  }).join('');
}

// Bytter palett med en gang. Grafen leser fargene når den tegnes, så den
// tegnes på nytt hvis statistikken vises.
function applyPalette(id) {
  id = normalizePalette(id);
  var root = document.documentElement;
  if (id === 'standard') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', id);
  renderPalettePicker();
  if (typeof activePage !== 'undefined' && activePage === 'statistikk') renderStats();
}

function choosePalette(id, focus) {
  id = normalizePalette(id);
  savePalette(id);
  applyPalette(id);
  // Paletten står i arbeidsfilen; skriv den, så filen og nettleseren er like
  if (typeof scheduleWorkFileWrite === 'function') scheduleWorkFileWrite();
  if (focus) {
    var btn = document.querySelector('#palette-picker [data-palette-id="' + id + '"]');
    if (btn) btn.focus();
  }
}

(function() {
  var host = document.getElementById('palette-picker');
  if (!host) return;
  host.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-palette-id]');
    if (btn) choosePalette(btn.dataset.paletteId);
  });
  // Radiogruppe: piltastene flytter valget, som i en vanlig radioknappgruppe
  host.addEventListener('keydown', function(e) {
    var btn = e.target.closest('[data-palette-id]');
    if (!btn) return;
    var ids = PALETTES.map(function(p) { return p.id; });
    var i = ids.indexOf(btn.dataset.paletteId), n = ids.length, next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = ids[(i + 1) % n];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = ids[(i - 1 + n) % n];
    else if (e.key === 'Home') next = ids[0];
    else if (e.key === 'End') next = ids[n - 1];
    if (!next) return;
    e.preventDefault();
    choosePalette(next, true);
  });
})();

(function() {
  var nav = document.querySelector('.settings-nav');
  if (!nav) return;
  nav.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-settings-tab]');
    if (btn) showSettingsTab(btn.dataset.settingsTab);
  });
  nav.addEventListener('keydown', function(e) {
    var btn = e.target.closest('[data-settings-tab]');
    if (!btn) return;
    var cur = btn.dataset.settingsTab, next = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = stepSettingsTab(cur, 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = stepSettingsTab(cur, -1);
    else if (e.key === 'Home') next = SETTINGS_TABS[0];
    else if (e.key === 'End') next = SETTINGS_TABS[SETTINGS_TABS.length - 1];
    if (!next) return;
    e.preventDefault();
    showSettingsTab(next, true);
  });
})();

function renderInnstillinger() {
  showSettingsTab(loadSettingsTab());
  var beleggSel = document.getElementById('input-belegg-horizon');
  if (beleggSel) beleggSel.value = String(beleggHorizon);
  _renderBeleggCountInputs();
  var remInp = document.getElementById('input-unassigned-reminder');
  if (remInp) remInp.value = String(unassignedReminder);
  _renderWorkWindowInputs();
  _renderDeadlineInputs();
  _bkUpdateSettingsUI();
  renderVacationList();
  renderMedleserList();
}

// Rekkefølgen i ferielista: pågående og kommende perioder etter dato, så de
// ferdige med den siste først. Gir indekser i vacations, så Rediger og Slett
// fortsatt peker på riktig periode. Ren funksjon — se test/vacationList.test.js.
function vacationListOrder(vacs, today) {
  var idx = vacs.map(function(v, i) { return i; });
  var open = idx.filter(function(i) { return vacs[i].to >= today; });
  var done = idx.filter(function(i) { return vacs[i].to < today; });
  open.sort(function(a, b) { return vacs[a].from < vacs[b].from ? -1 : vacs[a].from > vacs[b].from ? 1 : a - b; });
  done.sort(function(a, b) { return vacs[a].from > vacs[b].from ? -1 : vacs[a].from < vacs[b].from ? 1 : a - b; });
  return open.concat(done);
}

// Perioder som deler minst én dag med from–to. skipIdx er perioden som
// redigeres, så den ikke overlapper seg selv.
function vacationClashes(vacs, from, to, skipIdx) {
  return vacs.filter(function(v, i) { return i !== skipIdx && v.from <= to && from <= v.to; });
}

// Tillegget i varselet når en ny eller endret periode overlapper andre.
function vacationClashText(clashes) {
  if (!clashes.length) return '';
  return ' · overlapper ' + clashes.map(function(v) {
    return (v.label || 'Ferie') + ' (' + toDisplay(v.from) + '–' + toDisplay(v.to) + ')';
  }).join(', ');
}

function renderVacationList() {
  var list = document.getElementById('vacation-list');
  if (!list) return;
  var today = todayStr();
  if (!vacations.length) {
    list.innerHTML = '<p class="vac-empty">Ingen ferieperioder registrert.</p>';
    return;
  }
  list.innerHTML = vacationListOrder(vacations, today).map(function(i) {
    var v = vacations[i];
    var status = v.to < today ? 'done' : (v.from <= today ? 'active' : 'upcoming');
    var badge = status === 'done'
      ? '<span class="vac-status-badge done">Ferdig</span>'
      : status === 'active'
        ? '<span class="vac-status-badge active">Pågår</span>'
        : '';
    return '<div class="vac-status-row vac-' + status + '">' +
      '<span class="vac-status-dot ' + status + '"></span>' +
      '<span class="vac-status-name ' + status + '">' + esc(v.label || 'Ferie') + '</span>' +
      '<span class="vac-status-dates ' + status + '">' + toDisplay(v.from) + ' – ' + toDisplay(v.to) + '</span>' +
      badge +
      '<button class="btn-icon btn-vac-edit" data-idx="' + i + '" title="Rediger" aria-label="Rediger ferie">✎</button>' +
      '<button class="btn-icon btn-vac-del" data-idx="' + i + '" title="Slett" aria-label="Slett ferie">✕</button>' +
    '</div>';
  }).join('');
}

// ── Statistikk ─────────────────────────────────────
function buildByMonth() {
  var byMonth = {};
  function ensureKey(k) {
    if (!byMonth[k]) byMonth[k] = { ny: 0, videre: 0, oppdrag: 0, op: 0 };
  }
  stats.log.forEach(function(e) {
    var k = monthKey(e.date);
    ensureKey(k);
    if (e.type === 'ny')      byMonth[k].ny++;
    if (e.type === 'videre')  byMonth[k].videre++;
    if (e.type === 'oppdrag') byMonth[k].oppdrag++;
    if (e.type === 'op')      byMonth[k].op++;
  });
  return byMonth;
}

function renderMonthTable(MONTHS_YEAR, byMonth) {
  var totNy = 0, totVidere = 0, totOppdrag = 0, totOp = 0;
  function cell(n, extra) {
    return '<td class="stat-col-num' + (n ? '' : ' month-zero') + (extra || '') + '">' + (n || '—') + '</td>';
  }
  document.getElementById('year-tbody').innerHTML = MONTHS_YEAR.map(function(key, i) {
    var d = byMonth[key] || { ny: 0, videre: 0, oppdrag: 0, op: 0 };
    totNy      += d.ny;
    totVidere  += (d.videre || 0);
    totOppdrag += (d.oppdrag || 0);
    totOp      += (d.op || 0);
    return '<tr><td>' + MONTHS[i].name + '</td>' +
      cell(d.ny) + cell(d.videre || 0, ' stat-col-new') +
      cell(d.oppdrag || 0, ' stat-col-oppdrag') +
      cell(d.op || 0, ' stat-col-op') +
      '</tr>';
  }).join('');
  document.getElementById('year-tfoot').innerHTML =
    '<tr><td>Totalt ' + statYear + '</td>' +
    '<td class="stat-col-num">' + totNy + '</td>' +
    '<td class="stat-col-num stat-col-new">' + totVidere + '</td>' +
    '<td class="stat-col-num stat-col-oppdrag">' + totOppdrag + '</td>' +
    '<td class="stat-col-num stat-col-op">' + totOp + '</td>' +
    '</tr>';
}

// ── Statistikk: «Status [år]» ─────────────────────────
// Arbeidsdager i `year`: hele året, og hvor mange som er passert før `today`
// (dagen i dag teller ikke som passert, så morgenen er ikke «bak skjema»).
// isOff = isNonWorkday: helg, helligdager og ferie teller ikke.
function statWorkdays(year, today, isOff) {
  var total = 0, passed = 0;
  var t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (var d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    if (isOff(d)) continue;
    total++;
    if (d < t0) passed++;
  }
  return { total: total, passed: passed };
}

// Nybehandlinger i loggen fra og med `from` til og med `to` (lokale datoer).
function nyLogCount(log, from, to) {
  var n = 0;
  (log || []).forEach(function(e) {
    if (!e || e.type !== 'ny' || !e.date) return;
    var d = new Date(e.date);
    var day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    if (day >= from && day <= to) n++;
  });
  return n;
}

// Loggen dekker `year` når første oppføring (alle typer) er fra januar det
// året eller tidligere. Ellers ville en sammenligning vært skjev.
function logCoversYear(log, year) {
  var first = null;
  (log || []).forEach(function(e) {
    if (!e || !e.date) return;
    var d = new Date(e.date);
    if (!first || d < first) first = d;
  });
  return !!first && first < new Date(year, 1, 1);
}

// Status for nybehandlinger i `o.year` mot årsmålet. Ren funksjon — se
// test/yearStatus.test.js. o: { year, now, goal, done, proj (nyProjection),
// log (stats.log), isOff }.
//   cur    — inneværende år: skjema, trengs, anslag, samme tid i fjor
//   past   — tidligere år: resultat mot mål, året før som sammenligning
//   future — fram i tid: bare det som er planlagt, ingen dom
function yearStatus(o) {
  var now = o.now, year = o.year, goal = o.goal > 0 ? o.goal : 0, done = o.done || 0;
  var mode = year > now.getFullYear() ? 'future' : year < now.getFullYear() ? 'past' : 'cur';
  var st = { mode: mode, done: done, goal: goal, pct: null, sched: null, diff: null,
    need: null, left: null, perWeek: null, anslag: null, badge: null, prev: null, planned: null };
  function badgeFor(v) { if (!goal) return null; var r = v / goal; return r >= 1 ? 'ok' : r >= 0.9 ? 'near' : 'low'; }
  if (mode === 'future') {
    st.planned = o.proj.forecastTotal || 0;
    return st;
  }
  if (goal) st.pct = Math.round(done / goal * 100);
  if (mode === 'past') {
    st.badge = badgeFor(done);
    if (logCoversYear(o.log, year - 1)) {
      var full = nyLogCount(o.log, new Date(year - 1, 0, 1), new Date(year - 1, 11, 31));
      st.prev = { count: full, diff: done - full, label: String(year - 1) };
    }
    return st;
  }
  var p = o.proj;
  var value = p.hasForecast ? p.forecastTotal : p.projected;
  if (value) st.anslag = { value: value, kind: p.hasForecast ? 'tidslinje' : 'lineær', linear: p.projected };
  st.badge = value ? badgeFor(value) : null; // uten anslag ingen dom
  if (goal) {
    var w = statWorkdays(year, now, o.isOff);
    st.sched = w.total ? Math.round(goal * w.passed / w.total) : goal;
    st.diff = done - st.sched;
    st.need = Math.max(0, goal - done);
    st.left = w.total - w.passed;
    st.perWeek = st.need > 0 && st.left > 0 ? Math.ceil(st.need / st.left * 5) : null;
  }
  if (logCoversYear(o.log, year - 1)) {
    var lastDay = new Date(year - 1, now.getMonth(), now.getDate());
    if (lastDay.getMonth() !== now.getMonth()) lastDay = new Date(year - 1, now.getMonth() + 1, 0); // 29.2. → 28.2.
    var cnt = nyLogCount(o.log, new Date(year - 1, 0, 1), lastDay);
    st.prev = { count: cnt, diff: done - cnt, label: 'samme tid i fjor' };
  }
  return st;
}

var STAT_BADGES = {
  ok:   { cls: 'ok',   cur: 'På sporet', past: 'Nådde målet' },
  near: { cls: 'near', cur: 'Nær målet', past: 'Nær målet' },
  low:  { cls: 'low',  cur: 'Under mål', past: 'Under mål' }
};

function _statSigned(n) { return n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0'; }

function _statFig(num, small, lbl, cls) {
  return '<div class="stat-st-fig"><span class="stat-st-num' + (cls ? ' ' + cls : '') + '">' + num +
    (small ? ' <small>' + small + '</small>' : '') + '</span><span class="stat-st-lbl">' + lbl + '</span></div>';
}

function renderYearStatus(st) {
  var el = document.getElementById('stat-status');
  if (!el) return;
  var year = statYear;
  var title = (st.mode === 'past' ? 'Resultat ' : 'Status ') + year;
  var badge = '';
  if (st.badge) {
    var b = STAT_BADGES[st.badge];
    badge = '<span class="stat-st-badge ' + b.cls + '">● ' + (st.mode === 'past' ? b.past : b.cur) + '</span>';
  } else if (!st.goal && st.mode !== 'future') {
    badge = '<span class="stat-st-badge none">Ingen mål satt</span>';
  }
  var h = '<div class="stat-st-head"><h2 class="stat-st-title">' + title + '</h2>' + badge + '</div>';

  if (st.mode === 'future') {
    h += '<div class="stat-st-row">' + _statFig(st.planned, '', 'nybehandlinger planlagt så langt') + '</div>' +
      '<span class="stat-st-hint">Fram i tid: bare det som ligger på tidslinjen' + (st.goal ? ', ingen dom mot målet (' + st.goal + ')' : '') + '.</span>';
    el.innerHTML = h;
    return;
  }

  if (st.goal) {
    var pct = function(v) { return Math.max(0, Math.min(100, v / st.goal * 100)); };
    var fc = st.anslag && st.anslag.value > st.done
      ? '<div class="stat-st-fc" style="left:' + pct(st.done) + '%;width:' + (pct(st.anslag.value) - pct(st.done)) + '%"></div>' : '';
    var mark = st.sched !== null
      ? '<div class="stat-st-mark" style="left:' + pct(st.sched) + '%" title="Skjema i dag: ' + st.sched + '"></div>' : '';
    var aria = st.done + ' av ' + st.goal + ' nybehandlinger' +
      (st.anslag ? ', anslag ' + st.anslag.value : '') + (st.sched !== null ? ', skjema i dag ' + st.sched : '');
    h += '<div class="stat-st-progress" role="img" aria-label="' + aria + '">' +
      '<div class="stat-st-fill" style="width:' + pct(st.done) + '%"></div>' + fc + mark + '</div>' +
      '<div class="stat-st-scale"><span>0</span><span>Mål ' + st.goal + '</span></div>';
  }

  var figs = [];
  figs.push(st.goal
    ? _statFig(st.done, 'av ' + st.goal, 'nybehandlinger (' + st.pct + ' %)')
    : _statFig(st.done, '', 'nybehandlinger'));
  if (st.mode === 'cur' && st.sched !== null) {
    figs.push(_statFig(_statSigned(st.diff), '', (st.diff < 0 ? 'bak' : 'foran') + ' skjema (' + st.sched + ' i dag)',
      st.diff < 0 ? 'stat-st-neg' : 'stat-st-pos'));
  }
  if (st.anslag) {
    figs.push(_statFig(st.anslag.value, '', 'anslag ved årsslutt (' + st.anslag.kind + ')' +
      (st.anslag.kind === 'tidslinje' && st.anslag.linear && st.anslag.linear !== st.anslag.value ? ' · lineær ' + st.anslag.linear : '')));
  }
  if (st.mode === 'cur' && st.need !== null) {
    if (st.need === 0) figs.push(_statFig('✓', '', 'mål nådd', 'stat-st-pos'));
    else if (st.perWeek !== null) figs.push(_statFig(st.perWeek, 'per uke', 'trengs: ' + st.need + ' til på ' + st.left + ' arbeidsdager'));
    else figs.push(_statFig(st.need, 'til', 'trengs, ingen arbeidsdager igjen'));
  }
  if (st.prev) {
    figs.push(_statFig(st.prev.count, '<span class="' + (st.prev.diff < 0 ? 'stat-st-neg' : 'stat-st-pos') + '">' + _statSigned(st.prev.diff) + '</span>',
      st.prev.label));
  }
  h += '<div class="stat-st-row">' + figs.join('') + '</div>';
  if (!st.goal) h += '<span class="stat-st-hint">Sett et årsmål i Innstillinger for å se skjema og hva som trengs.</span>';
  el.innerHTML = h;
}

// Ingen nybehandlinger i året og ingen prognose: grafen ville bare vist en flat linje.
function chartIsEmpty(nyRaw, hasForecast) {
  var total = (nyRaw || []).reduce(function(a, b) { return a + b; }, 0);
  return total === 0 && !hasForecast;
}

// Tallene bak grafen og anslaget: kumulativ produksjon, tidslinjeprognosen og
// lineær trend. nyRaw: nybehandlinger per måned (0–11); forecast: fra
// forecastByMonth; cuts: fra chartCutoffs. Ren funksjon — se test/yearStatus.test.js.
function nyProjection(nyRaw, forecast, year, cuts) {
  var cutoff = cuts.cutoff;
  var nyVals = [], cumNy = 0;
  for (var mi = 0; mi < 12; mi++) {
    if (mi <= cutoff) cumNy += nyRaw[mi];
    nyVals.push(mi <= cutoff ? cumNy : null);
  }

  // Lineær ekstrapolasjon
  var projCutoff = cuts.projCutoff;
  var daysInYear = (year % 4 === 0) ? 366 : 365;
  var totalSoFar = 0;
  for (var ci = 0; ci <= projCutoff; ci++) { if (ci >= 0) totalSoFar += nyRaw[ci]; }
  var projDays = projCutoff >= 0 ? Math.round((new Date(year, projCutoff + 1, 1) - new Date(year, 0, 1)) / 86400000) : 0;
  var projected = (projCutoff >= 1 && totalSoFar && projDays)
    ? Math.round((totalSoFar / projDays) * daysInYear) : 0;

  // Tidslinjeprognose: nybehandlinger som gjenstår i året
  var forecastVals = [];
  var cumForecast = cumNy;
  for (var fi = 0; fi < 12; fi++) {
    if (fi < cutoff) {
      forecastVals.push(null);
    } else {
      cumForecast += (forecast[fi] || 0);
      forecastVals.push(cumForecast);
    }
  }
  return { nyVals: nyVals, cumNy: cumNy, totalSoFar: totalSoFar, projected: projected,
    forecastVals: forecastVals, forecastTotal: cumForecast, hasForecast: cumForecast > cumNy };
}

function renderChart(MONTHS_YEAR, nyRaw, p) {
  var cuts     = chartCutoffs(statYear, new Date());
  var future   = cuts.future;

  var rootStyle  = getComputedStyle(document.documentElement);
  // Fargene leses fra paletten hver gang grafen tegnes (se applyPalette)
  var chartBlue  = rootStyle.getPropertyValue('--chart-ny').trim();
  var chartGold  = rootStyle.getPropertyValue('--accent').trim();
  var chartFill  = rootStyle.getPropertyValue('--chart-fill').trim();
  var chartTrend = rootStyle.getPropertyValue('--chart-trend').trim();

  var nyVals = p.nyVals, cumNy = p.cumNy, totalSoFar = p.totalSoFar, projected = p.projected;
  var forecastVals = p.forecastVals, forecastTotal = p.forecastTotal, hasForecast = p.hasForecast;
  var chartEmpty = chartIsEmpty(nyRaw, hasForecast);
  var emptyEl = document.getElementById('chart-empty');
  if (emptyEl) {
    emptyEl.textContent = 'Ingen nybehandlinger registrert i ' + statYear + '.';
    emptyEl.hidden = !chartEmpty;
  }
  var canvasWrap = document.getElementById('chart-canvas-wrap');
  if (canvasWrap) canvasWrap.hidden = chartEmpty;

  var rawMax = Math.max(cumNy, forecastTotal, projected, productionGoal || 0);
  var yMax = rawMax <= 0 ? 20 : Math.ceil((rawMax + 1) / 5) * 5;

  var goalLineData = productionGoal > 0
    ? MONTHS_YEAR.map(function(_, i) { return productionGoal * (i + 1) / 12; })
    : null;

  var trendData = (totalSoFar && projected)
    ? MONTHS_YEAR.map(function(_, i) { return projected * i / 11; })
    : null;

  var gridC = rootStyle.getPropertyValue('--chart-grid').trim();
  var tickC = rootStyle.getPropertyValue('--chart-tick').trim();
  var labels = MONTHS.map(function(m) { return m.label; });

  var datasets = future ? [] : [
    {
      label: 'Produksjon',
      data: nyVals,
      borderColor: chartBlue,
      borderWidth: 2,
      backgroundColor: chartFill,
      fill: true,
      tension: 0.35,
      pointRadius: 4,
      pointBackgroundColor: chartBlue,
      spanGaps: false,
      order: 1
    }
  ];

  if (hasForecast) {
    datasets.push({
      label: 'Prognose (tidslinjen)',
      data: forecastVals,
      borderColor: chartBlue,
      borderWidth: 1.5,
      borderDash: [5, 4],
      backgroundColor: 'transparent',
      fill: false,
      tension: 0.35,
      pointRadius: 3,
      pointBackgroundColor: 'transparent',
      pointBorderColor: chartBlue,
      pointBorderWidth: 1.5,
      spanGaps: false,
      order: 2
    });
  }

  if (goalLineData) {
    datasets.push({
      label: 'Mål (' + productionGoal + ')',
      data: goalLineData,
      borderColor: chartGold,
      borderWidth: 1.5,
      borderDash: [5, 4],
      backgroundColor: 'transparent',
      fill: false,
      tension: 0,
      pointRadius: 0,
      order: 3
    });
  }

  if (trendData) {
    datasets.push({
      label: 'Trend',
      data: trendData,
      borderColor: chartTrend,
      borderWidth: 1,
      borderDash: [3, 3],
      backgroundColor: 'transparent',
      fill: false,
      tension: 0,
      pointRadius: 0,
      order: 4
    });
  }

  if (window._chartInstance) { window._chartInstance.destroy(); window._chartInstance = null; }

  var canvas = document.getElementById('chart-canvas');
  window._chartInstance = new Chart(canvas, {
    type: 'line',
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          mode: 'index', intersect: false,
          callbacks: {
            label: function(ctx) {
              return ctx.dataset.label + ': ' + (ctx.parsed.y !== null ? Math.round(ctx.parsed.y) : '—');
            }
          }
        }
      },
      scales: {
        x: { grid: { color: gridC }, ticks: { color: tickC, font: { size: 11 } } },
        y: {
          grid: { color: gridC },
          ticks: { color: tickC, font: { size: 11 }, precision: 0, stepSize: 5 },
          beginAtZero: true,
          max: yMax
        }
      }
    }
  });

  // Legend
  var leg = document.getElementById('chart-legend');
  // Et år fram i tid har ingen produksjon, bare prognosen.
  var legItems = future ? [] : [{ color: chartBlue, label: 'Produksjon' }];
  if (hasForecast) legItems.push({ color: chartBlue, label: 'Prognose (tidslinjen)', dash: true, dim: true });
  if (goalLineData) legItems.push({ color: chartGold, label: 'Mål (' + productionGoal + ')', dash: true });
  leg.innerHTML = legItems.map(function(item) {
    var dot = item.dash
      ? '<span class="legend-dot-line" style="background:' + item.color + ';opacity:' + (item.dim ? '0.5' : '1') + '"></span>'
      : '<span class="legend-dot" style="background:' + item.color + ';"></span>';
    return '<span class="legend-item"' + (item.dim ? ' style="opacity:0.7"' : '') + '>' + dot + item.label + '</span>';
  }).join('');
}
// Prognosen i Statistikk: nybehandlinger som gjenstår, per måned (0–11) i
// `year`. Bare Ny søknader som er dine blir en nybehandling — Fristarkiv er
// søkerens frist, Viderebehandling teller som viderebehandling, og saker som
// ikke er fordelt er ikke dine ennå. Forfalte saker skal fortsatt gjøres og
// legges i inneværende måned. dueFn gir fristen som gjelder (med buffer).
// Ren funksjon — se test/logicFixes.test.js.
function forecastByMonth(list, year, now, dueFn) {
  var out = {};
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  (list || []).forEach(function(c) {
    var d = forecastDate(c, today, dueFn);
    if (!d || d.getFullYear() !== year) return;
    out[d.getMonth()] = (out[d.getMonth()] || 0) + 1;
  });
  return out;
}

// Datoen en sak teller på i prognosen, eller null hvis den ikke blir en
// nybehandling (se forecastByMonth). Forfalt legges på `today`.
function forecastDate(c, today, dueFn) {
  if (!isApplication(c) || c.status !== 'ny' || isUnassigned(c)) return null;
  var due = dueFn(c);
  if (!due) return null;
  var d = new Date(due + 'T00:00:00');
  return d < today ? today : d;
}

// Siste år Statistikk kan vise: inneværende år, eller det seneste året med en
// nybehandling i prognosen. Ren funksjon — se test/logicFixes.test.js.
function lastStatYear(list, now, dueFn) {
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var last = now.getFullYear();
  (list || []).forEach(function(c) {
    var d = forecastDate(c, today, dueFn);
    if (d && d.getFullYear() > last) last = d.getFullYear();
  });
  return last;
}

// Hvor langt grafen viser faktiske tall (cutoff) og grunnlaget for lineær
// trend (projCutoff), som månedsindeks 0–11. Et år fram i tid har ingen av
// delene (−1) og viser bare prognosen.
function chartCutoffs(year, now) {
  var curYear = now.getFullYear(), curMonth = now.getMonth();
  if (year > curYear) return { cutoff: -1, projCutoff: -1, future: true };
  if (year === curYear) return { cutoff: curMonth, projCutoff: curMonth - 1, future: false };
  return { cutoff: 11, projCutoff: 11, future: false };
}

function renderEventLog() {
  var logItems = stats.log
    .map(function(e, i) { return { entry: e, origIdx: i }; })
    .filter(function(item) { return new Date(item.entry.date).getFullYear() === statYear; })
    .reverse();
  var logList  = document.getElementById('log-tbody');
  var logEmpty = document.getElementById('log-empty');
  if (!logItems.length) { logList.innerHTML = ''; logEmpty.style.display = 'block'; return; }
  logEmpty.style.display = 'none';
  logList.innerHTML = logItems.map(function(item) {
    var e = item.entry;
    var caseObj = cases.find(function(c) { return c.caseNumber === e.caseNumber; });
    var caseId = caseObj ? caseObj.id : null;
    var notes  = caseObj ? (caseObj.notes || '') : '';
    return '<div class="case-card log-card"' + (caseId ? ' data-sak-id="' + caseId + '"' : '') + '>' +
      '<span class="log-badge log-col-type ' + (LOG_CLS[e.type] || 'log-videre') + '">' + (LOG_LABELS[e.type] || e.type) + '</span>' +
      '<span class="log-date log-col-date">' + formatDateTime(e.date) + '</span>' +
      '<span class="case-card-cn log-col-cn">' + esc(e.caseNumber) + '</span>' +
      '<span class="case-card-title">' + esc(lookupTitle(e)) + '</span>' +
      '<span class="case-card-notes">' + esc(notes) + '</span>' +
      '<div class="case-card-menu">' +
        '<button class="btn-card-more btn-log-edit" data-feature="log-edit-date" data-log-id="' + (e.id || item.origIdx) + '" title="Endre dato" aria-label="Endre dato"><svg class="ti" aria-hidden="true"><use href="#ti-pencil"/></svg></button>' +
      '</div>' +
    '</div>';
  }).join('');
}

function renderStats() {
  var MONTHS_YEAR = monthsForYear(statYear);
  var yearEl = document.getElementById('year-heading');
  if (yearEl) yearEl.textContent = String(statYear);
  var btnNext = document.getElementById('btn-year-next');
  if (btnNext) btnNext.disabled = statYear >= lastStatYear(cases, new Date(), effDueFor);

  var byMonth = buildByMonth();
  var now = new Date();
  var nyRaw = MONTHS_YEAR.map(function(k) { return (byMonth[k] || { ny: 0 }).ny; });
  var proj = nyProjection(nyRaw, forecastByMonth(cases, statYear, now, effDueFor), statYear, chartCutoffs(statYear, now));
  renderYearStatus(yearStatus({ year: statYear, now: now, goal: productionGoal,
    done: nyRaw.reduce(function(a, b) { return a + b; }, 0), proj: proj, log: stats.log, isOff: isNonWorkday }));
  renderMonthTable(MONTHS_YEAR, byMonth);
  renderChart(MONTHS_YEAR, nyRaw, proj);
  renderEventLog();
  renderMedleserStats();
}

