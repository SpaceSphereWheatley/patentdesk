// ── Hjem-side ──────────────────────────────────────
// Fristene på Hjem som er dine: Ny, Viderebehandling, aktive oppdrag og
// OP-saker i en arbeidsfase, med
// frist. Fristarkiv er søkerens frist, og en sak som ikke er fordelt er ikke
// din ennå. daysFn(c) gir dager til fristen som gjelder (negativt = forfalt).
// next er antall dager til nærmeste frist som ikke er passert, eller null.
// Ren funksjon — se test/homeDock.test.js.
function homeDeadlineSummary(list, daysFn) {
  var s = { total: 0, ny: 0, videre: 0, oppdrag: 0, op: 0, next: null };
  (list || []).forEach(function(c) {
    if (!c || !c.dueDate || c.status === 'avsluttet' || c.status === 'fristarkiv' || isUnassigned(c)) return;
    // OP-saker i en ventefase venter på partene
    if (isOpWaitPhase(c)) return;
    var d = daysFn(c);
    if (typeof d !== 'number' || !isFinite(d)) return;
    if (d < 0) {
      s.total++;
      if (c.type === 'oppdrag') s.oppdrag++;
      else if (isOpCase(c)) s.op++;
      else if (c.status === 'viderebehandling') s.videre++;
      else s.ny++;
    } else if (s.next === null || d < s.next) {
      s.next = d;
    }
  });
  return s;
}

// Linja under tallet på Forfalt-kortet. Ren funksjon — se test/homeDock.test.js.
function homeOverdueSubText(s) {
  if (!s.total) return 'ingen saker over fristen';
  var parts = [];
  if (s.ny)      parts.push(s.ny + (s.ny === 1 ? ' ny' : ' nye'));
  if (s.videre)  parts.push(s.videre + (s.videre === 1 ? ' viderebehandling' : ' viderebehandlinger'));
  if (s.oppdrag) parts.push(s.oppdrag + ' oppdrag');
  if (s.op)      parts.push(s.op + (s.op === 1 ? ' OP-sak' : ' OP-saker'));
  return parts.join(' · ');
}

// Stripa når Arbeidsplan er slått sammen: forfalte og neste frist.
// Ren funksjon — se test/homeDock.test.js.
function homeDockText(s) {
  var over = s.total ? s.total + ' forfalt' : 'Ingen forfalte';
  var next = s.next === null ? 'ingen kommende frister'
           : s.next === 0 ? 'neste frist i dag'
           : s.next === 1 ? 'neste frist i morgen'
           : 'neste frist om ' + s.next + ' dager';
  return over + ' · ' + next;
}

// Merkene i overskriften på fristlista: radene lista viser, uten søkerens
// frister i Fristarkiv. Ren funksjon — se test/homeDock.test.js.
function homeListBadges(rows) {
  var b = { overdue: 0, soon: 0 };
  (rows || []).forEach(function(r) {
    if (r.kind === 'fristarkiv') return;
    if (r.d < 0) b.overdue++;
    else if (r.d <= 7) b.soon++;
  });
  return b;
}

// ── Arbeidsplan fast nederst ───────────────────────
var HOME_DOCK_KEY = 'pt_home_dock_collapsed';
function loadHomeDockCollapsed() { return _lsGet(HOME_DOCK_KEY) === '1'; }

// Arbeidsplan på sakslistene: samme valg som Hjem, men egen nøkkel — og huskes
// på tvers av listene (Ny, Viderebehandling, Fristarkiv, Oppdrag). Åpen som standard.
var CASES_TL_KEY = 'pt_cases_tl_collapsed';
function casesTlCollapsed() { return _lsGet(CASES_TL_KEY) === '1'; }
function setCasesTlCollapsed(collapsed) { _lsSet(CASES_TL_KEY, collapsed ? '1' : '0'); }

// applyDockCollapsed: felles for Hjem og sakslistene (.tl-dock). Skjuler
// tidslinjen, setter aria-expanded og pilen, og løfter varslene på nytt.
function applyDockCollapsed(dockId, toggleId, collapsed) {
  var dock = document.getElementById(dockId);
  var btn  = document.getElementById(toggleId);
  if (!dock || !btn) return;
  dock.classList.toggle('is-collapsed', collapsed);
  btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  btn.querySelector('.tl-dock-chevron').textContent = collapsed ? '▸' : '▾';
  syncToastLift();
}

function applyCasesTlCollapsed() {
  applyDockCollapsed('cases-tl-dock', 'cases-tl-toggle', casesTlCollapsed());
}

document.getElementById('cases-tl-toggle').addEventListener('click', function() {
  setCasesTlCollapsed(!casesTlCollapsed());
  applyCasesTlCollapsed();
  // En skjult tidslinje har ingen bredde å regne utsnittet fra; tegn den på nytt
  if (!casesTlCollapsed()) renderTimeline({ target: 'cases-timeline' });
});

// Varslene nederst løftes over Arbeidsplan-feltet som synes (Hjem eller en
// saksliste), og siden får like mye luft nederst, så feltet ikke dekker de
// siste radene. Er ingen synlig (andre sider, Alle saker), er løftet 0.
function syncToastLift() {
  var h = '0px';
  document.querySelectorAll('.tl-dock').forEach(function(dock) {
    // offsetParent er alltid null for et fast element; getClientRects er tom når det er skjult.
    if (dock.getClientRects().length > 0) h = dock.offsetHeight + 'px';
  });
  document.documentElement.style.setProperty('--toast-lift', h);
  document.documentElement.style.setProperty('--tl-dock-h', h);
}

function renderHomeDock(due) {
  var collapsed = loadHomeDockCollapsed();
  var sum = document.getElementById('home-dock-summary');
  if (sum) {
    sum.hidden = !collapsed;
    sum.textContent = homeDockText(due);
  }
  applyDockCollapsed('home-dock', 'home-dock-toggle', collapsed);
}

document.getElementById('home-dock-toggle').addEventListener('click', function() {
  var collapsed = !loadHomeDockCollapsed();
  _lsSet(HOME_DOCK_KEY, collapsed ? '1' : '0');
  renderHomeDock(homeDeadlineSummary(cases, function(c) { return daysUntil(deadlineFor(c)); }));
  // En skjult tidslinje har ingen bredde å regne utsnittet fra; tegn den på nytt
  if (!collapsed) renderTimeline();
});

if (typeof ResizeObserver === 'function') {
  var _dockObserver = new ResizeObserver(syncToastLift);
  document.querySelectorAll('.tl-dock').forEach(function(d) { _dockObserver.observe(d); });
}


// Forfalt-kortet hopper ned til fristlista
_bindCardActivate(document.getElementById('home-card-forfalt'), function() {
  var sec = document.getElementById('home-frister');
  if (!sec) return;
  sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  var title = document.getElementById('home-frister-title');
  if (title) title.focus({ preventScroll: true });
});

function renderHjem() {
  var now = new Date(); now.setHours(0,0,0,0);

  // ── Statskort ──────────────────────────────────────
  var countOppdrag = cases.filter(function(c) { return c.type === 'oppdrag' && c.status !== 'avsluttet'; }).length;
  var due = homeDeadlineSummary(cases, function(c) { return daysUntil(deadlineFor(c)); });
  renderHomeMedl();
  renderHomeMedlDue();

  var elOpp    = document.getElementById('home-count-oppdrag');
  var elForf   = document.getElementById('home-count-forfalt');
  var elForfSub = document.getElementById('home-forfalt-sub');
  if (elOpp)   elOpp.textContent   = countOppdrag;
  renderPipeline();
  // Forfalt-kortet er det ene stedet på Hjem som teller forfalte frister;
  // fristlista under viser hvilke de er.
  if (elForf) {
    elForf.textContent = due.total;
    elForf.style.color = due.total > 0 ? 'var(--danger)' : '';
  }
  if (elForfSub) elForfSub.textContent = homeOverdueSubText(due);
  var forfaltCard = document.getElementById('home-card-forfalt');
  if (forfaltCard) forfaltCard.classList.toggle('home-card-overdue-active', due.total > 0);
  renderHomeDock(due);

  // ── Neste fridag-linje ─────────────────────────────
  var elFridagLine = document.getElementById('home-fridag-line');
  var elFridagLead = document.getElementById('home-fridag-lead');
  var elFridagSub  = document.getElementById('home-fridag-sub');
  var nextHoliday  = getNextHoliday();
  if (elFridagLine) elFridagLine.hidden = !nextHoliday;
  if (nextHoliday && elFridagLead && elFridagSub) {
    elFridagLead.innerHTML = fridagLead(nextHoliday.days);
    var hd = new Date(nextHoliday.date + 'T00:00:00');
    elFridagSub.textContent = hd.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' }) + ' · ' + nextHoliday.label;
  }

  // ── Tidslinje + belegg ────────────────────────────
  renderTimeline();
  renderBeleggCard();

  renderHomeDeadlines();
  renderHomeOp();
}

// ── Fristlista på Oversikt ─────────────────────────
// Én liste sortert etter frist. Hva som er med, styres av homeDeadlineFilter
// (se selectHomeDeadlines); forfalte står i rødt der de er i lista.
// Starten på fridag-linja på Oversikt (HTML, tallet i fet skrift).
// Ren funksjon — se test/beleggBar.test.js.
function fridagLead(days) {
  if (days === 0) return 'Fridag i dag';
  if (days === 1) return 'Neste fridag i morgen';
  return 'Neste fridag om <strong>' + days + ' dager</strong>';
}

function renderHomeDeadlines() {
  var list    = document.getElementById('home-upcoming-list');
  var countEl = document.getElementById('home-dl-count');
  var sumEl   = document.getElementById('home-dl-summary');
  if (!list) return;
  var rows = selectHomeDeadlines(cases, homeDeadlineFilter, function(c) {
    return c.dueDate ? daysUntil(deadlineFor(c)) : NaN;
  });
  if (countEl) countEl.textContent = rows.length ? '(' + rows.length + ')' : '';
  if (sumEl)   sumEl.textContent   = 'Viser: ' + homeDeadlineFilterSummary(homeDeadlineFilter);
  var badges = homeListBadges(rows);
  var bOver = document.getElementById('home-dl-badge-overdue');
  var bSoon = document.getElementById('home-dl-badge-soon');
  if (bOver) { bOver.hidden = !badges.overdue; bOver.textContent = badges.overdue + ' forfalt'; }
  if (bSoon) { bSoon.hidden = !badges.soon; bSoon.textContent = badges.soon + ' innen 7 dager'; }

  function renderRow(r) {
    var c = r.c, d = r.d;
    var isOppdrag = r.kind === 'oppdrag';
    var isOp      = r.kind === 'op';
    var cls  = d < 0 ? 'overdue' : d <= 3 ? 'urgent' : d <= 14 ? 'soon' : 'ok';
    var tips = [];
    // I Fristarkiv er fristen søkerens: stiplet og nøytral, men rød når den er passert
    if (r.kind === 'fristarkiv') {
      cls = 'theirs' + (d < 0 ? ' theirs-overdue' : '');
      tips.push(d < 0 ? 'Søkerens svarfrist er passert' : 'Søkerens svarfrist — ikke din arbeidsfrist');
    }
    if (isUnassigned(c)) tips.push('Ikke fordelt ennå — teller ikke i belegget');
    if (periodOverlapsVacation(c, medlLog)) tips.push(vacationTipText(c));
    var vacBadge = periodOverlapsVacation(c, medlLog)
      ? '<span class="vac-badge' + (isUnassigned(c) ? ' vac-badge-soft' : '') + '" title="' + esc(vacationTipText(c)) + '">⛱</span>' : '';
    return '<div class="home-upcoming-row' + (isActiveCaseId(c.id) ? ' is-active-case' : '') + (isUnassigned(c) ? ' is-unassigned' : '') + '" data-id="' + c.id + '" data-page="' + (isOppdrag ? 'oppdrag' : isOp ? 'op' : c.status) + '">' +
      trackHtml(c) +
      '<span class="days-badge ' + cls + '"' + (tips.length ? ' title="' + esc(tips.join(' · ')) + '"' : '') + '>' +
        (d < 0 ? Math.abs(d)+'d forfalt' : d === 0 ? 'I dag' : d+'d') + '</span>' +
      '<span class="home-upcoming-cn' + (isOppdrag ? ' case-card-cn-oppdrag' : isOp ? ' case-card-cn-op' : '') + '">' + esc(c.caseNumber) + '</span>' +
      '<span class="case-card-main"><span class="home-upcoming-title">' + esc(isOp ? opCaseTitle(c) : c.title) + '</span></span>' +
      activeCasePillHtml(c) +
      unassignedPillHtml(c) +
      priorityPillHtml(c) +
      postponePillHtml(c) +
      opEstimatePillHtml(c) +
      medlPillHtml(c) +
      caseNoteFlagHtml(c) +
      vacBadge +
      '<div class="home-row-more" style="position:relative;flex-shrink:0;margin-left:var(--space-1);">' +
        '<button class="btn-card-more home-row-more-btn" data-feature="home-row-more" data-id="' + c.id + '" title="Handlinger" aria-label="Handlinger">⋯</button>' +
      '</div>' +
    '</div>';
  }

  if (!rows.length) {
    var nothing = homeDeadlineFilterSummary(homeDeadlineFilter) === 'Ingenting valgt';
    list.innerHTML = '<p class="home-empty">' + (nothing
      ? 'Ingen fristtyper er valgt. Åpne «Filter» for å velge hva som skal vises.'
      : 'Ingen frister med dette filteret.') + '</p>';
    return;
  }
  list.innerHTML = rows.map(renderRow).join('');
}

// OP-kortet på Hjem: aktive OP-saker med neste oppgave (opHomeRows/opHomeHtml).
// Skjult når det ikke er noen.
function renderHomeOp() {
  var sec = document.getElementById('home-op');
  var list = document.getElementById('home-op-list');
  if (!sec || !list) return;
  var tpl = getOpChecklistTemplate();
  var rows = opHomeRows(cases, function(id) { return (loadSakData(id) || {}).checklist || {}; }, tpl);
  sec.hidden = !rows.length;
  var cnt = document.getElementById('home-op-count');
  if (cnt) cnt.textContent = rows.length ? '(' + rows.length + ')' : '';
  list.innerHTML = opHomeHtml(rows, todayStr());
}

function syncHomeDeadlineFilterUi() {
  var panel = document.getElementById('home-dl-filter');
  if (!panel) return;
  panel.querySelectorAll('input[data-kind]').forEach(function(inp) {
    inp.checked = !!homeDeadlineFilter[inp.dataset.kind][inp.dataset.when];
  });
  document.getElementById('home-dl-horizon').value = String(homeDeadlineFilter.horizon);
}

// ── Arbeidsplan-tidslinje ──────────────────────────
// targetId: id på container-elementet som skal fylles
// draftRows: valgfri liste med utkast-saker (bulk-modal), tegnes som tl-bar-draft
// setPostponedPart: skraverer delen av en utsatt bjelke som ligger etter den
// faktiske fristen (actualEnd). Alle verdier er dager relativt til i dag, som
// bjelkens synlige start og slutt. Brukes når bjelken tegnes og mens den dras.
function setPostponedPart(bar, visStart, visEnd, actualEnd) {
  var el = bar.querySelector('.tl-bar-postponed');
  var from = Math.max(visStart, actualEnd);
  if (visEnd <= visStart || from >= visEnd) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.className = 'tl-bar-postponed';
    bar.insertBefore(el, bar.querySelector('.tl-bar-label'));
  }
  el.style.left  = ((from - visStart) / (visEnd - visStart) * 100).toFixed(4) + '%';
  el.style.width = ((visEnd - from) / (visEnd - visStart) * 100).toFixed(4) + '%';
  el.classList.toggle('is-whole', from <= visStart);
}

// ── Stor visning: «Én per linje» ─────────────────────
// En rad per sak (36 px), venstre kolonne med saksnummer og tittel (klebrig
// ved sidelengs scroll). Pakket (standard) legger bjelkene tett i få rader.
var TL_ROW_H = 36;       // radhøyde, px
var TL_ROW_BAR_H = 26;   // bjelkehøyde i raden
var TL_ROW_BAR_OFF = 3;  // bjelkens avstand fra radens topp
var TL_ROW_BAND_OFF = 31; // forfalt-båndet ligger under bjelken, i samme rad
// bredden på venstre kolonne, px
var TL_ROWLBL_W = 160;

function loadBigTlRows() {
  try { return localStorage.getItem(BIG_TL_LAYOUT_KEY) === 'rows'; } catch (e) { return false; }
}
// Lagres per enhet via pdSetItem (kun-lesing-faner skriver ikke); «Pakket» fjerner nøkkelen.
function saveBigTlRows(on) {
  try { if (on) pdSetItem(BIG_TL_LAYOUT_KEY, 'rows'); else pdRemoveItem(BIG_TL_LAYOUT_KEY); } catch (e) { /* bare et visningsvalg */ }
}
_tlConfig['big-timeline'].onePerLine = loadBigTlRows();

// assignCaseRows: rad-tildeling for «Én per linje». Én rad per sak med en
// bjelke i utsnittet (ikke avsluttet); sakens bjelker (åpen, utført arbeid,
// OP-sakens anslåtte Avgjørelse) ligger i samme rad. En sak som bare har
// historikk i utsnittet (den åpne bjelken er utenfor horisonten eller filtrert
// bort) får egen rad, så utført arbeid ikke forsvinner ved bytte av visning.
// Avsluttede saker vises ikke, heller ikke historikken deres.
// Radene sorteres etter planlagt ferdig (effDue; for en sak med bare historikk:
// siste utførte dato), så saksnummer og id (stabilt).
// Returnerer { ranges (med .row), laneCount, ids (saks-id per rad) }. Ren funksjon.
function assignCaseRows(ranges) {
  var by = {};
  (ranges || []).forEach(function(r) {
    if (r.status === 'avsluttet') return;
    var cur = by[r.id];
    var due = r.effDue || '';
    if (r.isHistory) {
      // Historikk gir bare rekkefølgen når saken ikke har noen åpen bjelke
      if (!cur) by[r.id] = { id: r.id, due: due, cn: String(r.caseNumber || ''), hist: true };
      else if (cur.hist && due > cur.due) cur.due = due;
      return;
    }
    // Den anslåtte Avgjørelse-blokken teller bare når saken ikke har noen annen bjelke
    if (!cur || cur.hist || (cur.prov && !r.isProvisional)) by[r.id] = { id: r.id, due: due, cn: String(r.caseNumber || ''), prov: !!r.isProvisional };
  });
  var order = Object.keys(by).map(function(k) { return by[k]; }).sort(function(a, b) {
    if (a.due !== b.due) return a.due < b.due ? -1 : 1;
    var c = a.cn.localeCompare(b.cn, 'nb', { numeric: true });
    if (c) return c;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  var rowOf = {};
  order.forEach(function(o, i) { rowOf[o.id] = i; });
  var out = [];
  (ranges || []).forEach(function(r) {
    if (!Object.prototype.hasOwnProperty.call(rowOf, r.id)) return;
    out.push(Object.assign({}, r, { row: rowOf[r.id] }));
  });
  return { ranges: out, laneCount: order.length, ids: order.map(function(o) { return o.id; }) };
}

// ── Felles tidslinje-bygger (div-basert) ─────────────
function buildTimelineDiv(opts) {
  var HORIZON   = opts.horizon || 365;
  var PAST      = TL_PAST_DAYS;
  var TOTAL     = PAST + HORIZON;
  var axisMode  = opts.axisMode || 'month';
  var now       = new Date(); // real-time — not midnight-snapped
  var today     = new Date(now); today.setHours(0,0,0,0); // midnight, for tick/label calculations
  // Fractional days elapsed since midnight — offsets grid ticks relative to now
  var todayOffset = (now - today) / 86400000;

  // days (fractional) relative to now; -PAST..HORIZON → 0..100%
  function pct(days) {
    return ((Math.max(-PAST, Math.min(HORIZON, days)) + PAST) / TOTAL * 100).toFixed(4) + '%';
  }
  function pctW(days) {
    return (Math.max(0, Math.min(TOTAL, days)) / TOTAL * 100).toFixed(4) + '%';
  }
  // For grid elements (ticks, labels, holidays) whose offset is relative to midnight
  function pctDay(dayOffset) {
    return pct(dayOffset - todayOffset);
  }
  function getWeekNumber(d) {
    var date = new Date(d.getTime()); date.setHours(0,0,0,0);
    date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
    var week1 = new Date(date.getFullYear(), 0, 4);
    return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
  }

  var typeFilter  = opts.typeFilter || [];
  // Forslag fra «Planlegg»: sakene tegnes der forslaget legger dem
  var plan = opts.planPreview || null;
  var planBy = {};
  if (plan) plan.result.changes.forEach(function(ch) { planBy[ch.key] = ch; });
  var activeCases = filterCasesForTimeline(plan ? planPreviewCases(cases, plan.result.changes) : cases, typeFilter);

  var allRanges = activeCases.map(function(cas) {
    var r = timelineRange(cas, now, HORIZON, PAST);
    // Sendt til medlesing: ingen forfalt-straff, som i belegget
    r.medlDone = isMedlDone(cas, medlLog);
    if (!plan) return r;
    r.planKey = cas.id + (cas.provisional ? ':p' : '');
    r.planChange = planBy[r.planKey] || null;
    r.planKept = !!plan.kept[r.planKey];
    if (r.planChange) {
      // Der saken ligger nå: stiplet omriss, og raden holdes fri dit
      var orig = cases.find(function(c) { return c.id === cas.id; });
      if (orig && cas.provisional) orig = opProvisionalCase(orig);
      if (orig) {
        r.planOld = timelineRange(orig, now, HORIZON, PAST);
        r.laneStart = Math.min(r.laneStart != null ? r.laneStart : r.start, r.planOld.start);
        r.laneEnd = Math.max(r.end, r.planOld.end);
      }
    }
    return r;
  });

  var busyRanges = allRanges.filter(function(r) { return r.end >= -PAST && r.start <= HORIZON; });
  // Utført arbeid i fortiden (Historikk på Hjem): alle saker, også avsluttede,
  // uavhengig av sakstypevalget. Bare til visning — ikke i forfalt-pinnen,
  // utsnittet, belegget eller planen.
  var historyRanges = opts.showHistory ? timelineHistoryRanges(cases, now, PAST) : [];
  busyRanges = busyRanges.concat(historyRanges);

  var holidays = [];
  var holidayByDay = {}; // dag → helligdagen, for popupen
  holidayYearOffsets(PAST, HORIZON).forEach(function(yi) {
    getNorwegianHolidays(today.getFullYear() + yi).forEach(function(h) {
      var day = Math.round((new Date(h.date + 'T00:00:00') - today) / 86400000);
      if (day >= -PAST && day <= HORIZON) { holidays.push(day); holidayByDay[day] = h; }
    });
  });

  var majorDays = [], majorLabels = [];
  var d = new Date(today); d.setDate(1); d.setMonth(d.getMonth() - 1);
  while ((d - today) / 86400000 <= HORIZON) {
    var _dayOff = Math.round((d - today) / 86400000);
    if (_dayOff >= -PAST) {
      majorDays.push(_dayOff);
      majorLabels.push(d.toLocaleDateString('nb-NO', { month: 'short' }));
    }
    d.setMonth(d.getMonth() + 1);
  }

  var track = document.createElement('div');
  track.className = 'tl-track';

  // Rad-tildeling: ubegrenset antall rader (assignTimelineRows). Ny og oppdrag
  // øverst, så Viderebehandling, Fristarkiv nederst; kronologisk innenfor hver.
  // Høyden settes av _layoutTimelineLanes etter hvor mange rader som synes.
  // Stor visning «Én per linje»: en rad per sak i stedet (assignCaseRows).
  var onePerLine = !!opts.onePerLine;
  var rowResult = onePerLine ? assignCaseRows(busyRanges) : assignTimelineRows(busyRanges);
  busyRanges = rowResult.ranges;
  var laneCount = Math.max(1, rowResult.laneCount);
  var rowOfCase = {};
  if (onePerLine) busyRanges.forEach(function(r) { if (!r.isHistory) rowOfCase[r.id] = r.row; });

  // Forfalt-bånd: arbeidsdagene belegget bokfører forfalte saker på (hele
  // arbeidsvinduet fra i dag), så tidslinjen og belegget forteller det samme.
  var bands = timelineOverdueBands(busyRanges, function(n) { return overduePenaltyOffsets(today, n); });

  // Røde dager som henger sammen (jul, påske) tegnes som ett felt, under
  // bjelkene
  holidayRuns(holidays).forEach(function(run) {
    var el = document.createElement('div');
    el.className = 'tl-holiday';
    el.style.left   = pctDay(run[0]);
    el.style.width  = pctW(Math.min(HORIZON, run[1]) - run[0]);
    el.style.height = '100%';
    var names = [];
    for (var hd = run[0]; hd < run[1]; hd++) if (holidayByDay[hd]) names.push(holidayByDay[hd].name);
    el.dataset.label = holidayLabel(names);
    el.dataset.from  = holidayByDay[run[0]].date;
    el.dataset.to    = holidayByDay[run[1] - 1].date;
    track.appendChild(el);
  });

  vacations.forEach(function(v) {
    var vFrom = new Date(v.from + 'T00:00:00');
    var vTo   = new Date(v.to   + 'T00:00:00');
    var ds = Math.round((vFrom - today) / 86400000);
    var de = Math.round((vTo   - today) / 86400000) + 1; // til og med siste feriedag
    if (de < -PAST || ds > HORIZON) return;
    var vs = Math.max(-PAST, ds), ve = Math.min(HORIZON, de);
    var el = document.createElement('div');
    el.className = 'tl-bar-vacation';
    el.style.left   = pctDay(vs);
    el.style.width  = pctW(ve - vs);
    el.style.height = '100%';
    el.dataset.label = v.label || 'Ferie';
    el.dataset.from  = v.from;
    el.dataset.to    = v.to;
    track.appendChild(el);
  });

  busyRanges.forEach(function(r) {
    var bar = document.createElement('div');
    var typeCls = r.isHistory ? 'tl-bar-done' : r.isOppdrag ? 'tl-bar-oppdrag' : r.isOpCase ? 'tl-bar-op' + (r.opWork ? '' : ' tl-bar-op-wait') + (r.isEstimate ? ' tl-bar-est' : '') : 'tl-bar-' + r.status;
    bar.className = 'tl-bar ' + typeCls + (r.isMilestone ? ' tl-bar-milestone' : '') + (opts.draggable && r.canBuffer ? ' draggable' : '') + (r.isOverdue ? ' tl-bar-overdue' : '') + (opts.activeId && r.id === opts.activeId ? ' tl-bar-active' : '') + (r.unassigned ? ' tl-bar-unassigned' : '') +
      (plan && !r.isHistory ? (r.planChange ? ' tl-bar-plan-moved' : r.planKept ? ' tl-bar-plan-kept' : ' tl-bar-plan-still') : '');
    // Forslaget: en sak som flyttes eller holdes i ro, kan klikkes for å bytte
    if (plan && (r.planChange || r.planKept)) {
      bar.dataset.planKey = r.planKey;
      bar.dataset.planHint = r.planChange
        ? 'Ferdig ' + formatDate(r.planChange.from) + ' → ' + formatDate(r.planChange.to) + ' (' + planBarTag(r.planChange) + '). Klikk for å la den ligge.'
        : 'Holdes der den er. Klikk for å flytte den likevel.';
    }
    var visStart = Math.max(-PAST, r.start);
    var visEnd   = Math.min(HORIZON, r.end);
    bar.style.left   = pct(visStart);
    bar.style.width  = pctW(visEnd - visStart);
    bar.dataset.row   = String(r.row);
    bar.dataset.cn    = r.caseNumber;
    if (r.prio) bar.dataset.prio = '1';
    bar.dataset.title = r.title;
    bar.dataset.id    = r.id;
    bar.dataset.due   = r.dueDate;
    // OP: den anslåtte Avgjørelse-blokken har samme id som saken
    if (r.isProvisional) bar.dataset.provisional = '1';
    if (r.isEstimate) bar.dataset.est = '1';
    // Utført arbeid: hva som ble gjort, til popupen, og etiketten med runde
    if (r.isHistory) {
      bar.dataset.history = '1';
      bar.dataset.kind = r.kind;
      bar.dataset.from = r.from;
      if (r.round) bar.dataset.round = String(r.round);
      bar.dataset.lbl = r.label;
    }
    bar.dataset.spanDays = String(Math.max(0, visEnd - visStart)); // etiketten tilpasses bredden i _applyTimelineScroll
    if (opts.interactive) {
      bar.tabIndex = 0;
      bar.setAttribute('role', 'button');
      bar.setAttribute('aria-label', r.isHistory
        ? r.label + (r.title ? ' — ' + r.title : '') + ', utført: ' + historyBarInfo(r)
        : r.caseNumber + (r.isProvisional ? ' (Avgjørelse)' : '') + (r.title ? ' — ' + r.title : '') + ', frist ' + formatDate(r.dueDate) + (r.isEstimate ? ' (anslag)' : '') + (r.prio ? ', prioritet fra annen søknad' : '') + (r.isOverdue ? ', forfalt' : '') +
        (r.postponed ? ', planlagt ' + formatDate(r.effDue) + ', utsatt ' + r.postponed + (r.postponed === 1 ? ' dag' : ' dager') : '') +
        (bar.dataset.planHint ? '. Forslag: ' + bar.dataset.planHint : ''));
    }
    // Ferie og røde dager inne i arbeidsvinduet skraveres: vinduet er
    // arbeidsdager, og bjelken strekker seg forbi dem. Vanlige helger
    // skraveres ikke — de er i hver bjelke og ville bare blitt støy.
    if (r.windowStart && visEnd > visStart) {
      nonWorkdayRuns(r.windowStart, r.effDue).forEach(function(run) {
        if (isPlainWeekendRun(run)) return;
        var gs = Math.max(visStart, tlDueOffset(run[0], now) - 16 / 24);
        var ge = Math.min(visEnd,   tlDueOffset(run[1], now) + 8 / 24);
        if (ge <= gs) return;
        var gap = document.createElement('div');
        gap.className = 'tl-bar-gap';
        gap.style.left  = ((gs - visStart) / (visEnd - visStart) * 100).toFixed(4) + '%';
        gap.style.width = ((ge - gs) / (visEnd - visStart) * 100).toFixed(4) + '%';
        bar.appendChild(gap);
      });
    }
    // Utsatt: delen av bjelken etter fristen skraveres
    if (r.postponed) setPostponedPart(bar, visStart, visEnd, r.actualEnd);
    var lbl = document.createElement('span');
    lbl.className = 'tl-bar-label';
    lbl.textContent = r.isHistory ? r.label : r.caseNumber + (r.isProvisional ? ' · Avgjørelse (anslag)' : '');
    bar.appendChild(lbl);
    track.appendChild(bar);

    // Forslaget: omriss der saken ligger nå, pil til der den foreslås, og merket
    if (r.planChange && r.planOld) {
      var o = r.planOld;
      var oS = Math.max(-PAST, o.start), oE = Math.min(HORIZON, o.end);
      if (oE > oS) {
        var ghost = document.createElement('div');
        ghost.className = 'tl-plan-ghost';
        ghost.dataset.row = String(r.row);
        ghost.dataset.planKey = r.planKey;   // planApply: spøkelset som blekner
        ghost.style.left  = pct(oS);
        ghost.style.width = pctW(oE - oS);
        track.appendChild(ghost);
      }
      var later = r.start > o.start;
      var aFrom = later ? o.end : r.end, aTo = later ? r.start : o.start;
      if (aTo - aFrom > 0.5) {
        var arrow = document.createElement('div');
        arrow.className = 'tl-actual-line tl-plan-arrow ' + (later ? 'is-later' : 'is-earlier');
        arrow.dataset.row = String(r.row);
        arrow.style.left  = pct(aFrom);
        arrow.style.width = pctW(aTo - aFrom);
        track.appendChild(arrow);
      }
      var ptag = document.createElement('div');
      ptag.className = 'tl-postpone-tag tl-plan-tag' + (r.planChange.late ? ' is-late' : '');
      ptag.dataset.row = String(r.row);
      ptag.style.left  = pct(Math.max(visEnd, oE));
      ptag.innerHTML = '<span>' + esc(planBarTag(r.planChange)) + '</span>';
      ptag.setAttribute('aria-hidden', 'true');
      track.appendChild(ptag);
    }

    // Utsatt: merket «+N d» ved enden, og strek fra fristen bort til bjelken
    if (r.postponed && visEnd > visStart && !r.planChange) {
      var tag = document.createElement('div');
      tag.className = 'tl-postpone-tag' + (r.isOverdue ? ' is-overdue' : '');
      tag.dataset.row = String(r.row);
      tag.dataset.id  = r.id;
      tag.style.left  = pct(visEnd);
      tag.innerHTML   = '<span>+' + r.postponed + ' d' + (r.isOverdue ? ' · forfalt' : '') + '</span>';
      tag.setAttribute('aria-hidden', 'true');
      track.appendChild(tag);
      if (r.actualEnd >= -PAST) {
        if (r.start > r.actualEnd) {
          var pline = document.createElement('div');
          pline.className = 'tl-actual-line' + (r.isOverdue ? ' is-overdue' : '');
          pline.dataset.id  = r.id;
          pline.dataset.row = String(r.row);
          pline.style.left  = pct(r.actualEnd);
          pline.style.width = pctW(Math.max(-PAST, r.start) - r.actualEnd);
          track.appendChild(pline);
        }
        var pmark = document.createElement('div');
        pmark.className = 'tl-actual-mark';
        pmark.dataset.id  = r.id;
        pmark.dataset.row = String(r.row);
        pmark.style.left  = 'calc(' + pct(r.actualEnd) + ' - 1px)';
        track.appendChild(pmark);
      }
    }

    if (r.hasBuffer && r.actualEnd > r.end && r.actualEnd <= HORIZON) {
      var line = document.createElement('div');
      line.className = 'tl-actual-line';
      line.dataset.id  = r.id;
      line.dataset.row = String(r.row);
      line.style.left  = pct(r.end);
      line.style.width = pctW(r.actualEnd - r.end);
      track.appendChild(line);
      var mark = document.createElement('div');
      mark.className = 'tl-actual-mark';
      mark.dataset.id  = r.id;
      mark.dataset.row = String(r.row);
      mark.style.left  = 'calc(' + pct(r.actualEnd) + ' - 1px)';
      track.appendChild(mark);
    }
  });

  // Utkast med plass i sporet; med draftLanes får de egne rader under sakene
  var drafts = (opts.draftRows || []).filter(function(row) {
    return row.checked && row.date && isValidDate(row.date);
  }).map(function(row) {
    // Saker fra «Flere saker» opprettes alltid som Ny og har ingen status;
    // «Én sak» har statusen som er valgt. Utkastet får samme arbeidsvindu
    // og frist-tidspunkt som en lagret bjelke med samme status.
    return { draft: row, end: tlDueOffset(row.date, now),
      start: timelineBarStart({ type: row.type || 'sak', status: row.status || 'ny', duration: row.duration }, row.date, now) };
  }).filter(function(d) { return d.end >= -PAST && d.start <= HORIZON; });
  var draftRowCount = 0;
  if (opts.draftLanes) {
    var laid = assignTimelineRows(drafts);
    drafts = laid.ranges;
    draftRowCount = laid.laneCount;
  }
  var draftLanes = timelineDraftLanes(draftRowCount);

  bands.forEach(function(b, i) {
    b.segments.forEach(function(seg) {
      // Et langt vindu kan gå forbi horisonten: tegn bare det som synes
      if (seg[0] >= HORIZON) return;
      var el = document.createElement('div');
      el.className = 'tl-overdue-band';
      el.style.left   = pctDay(seg[0]);
      el.style.width  = pctW(Math.min(seg[1], HORIZON) - seg[0]);
      // Én per linje: båndet ligger under bjelken i sakens egen rad (_setTimelineRows)
      if (onePerLine && rowOfCase[b.id] != null) el.dataset.bandRow = String(rowOfCase[b.id]);
      else el.style.bottom = (draftLanes.h + TL_LANE.pad + (bands.length - 1 - i) * (TL_LANE.band + TL_LANE.bandGap)) + 'px';
      el.dataset.id = b.id;
      el.dataset.cn = b.caseNumber;
      el.dataset.days = String(b.days);
      var c = cases.find(function(x) { return x.id === b.id; });
      el.dataset.title = (c && c.title) || '';
      el.dataset.due   = (c && c.dueDate) || '';
      track.appendChild(el);
    });
  });

  if (draftRowCount) {
    var draftSep = document.createElement('div');
    draftSep.className = 'tl-draft-sep';
    draftSep.style.bottom = draftLanes.h + 'px';
    track.appendChild(draftSep);
  }
  if (drafts.length) {
    drafts.forEach(function(d) {
      var row = d.draft;
      var s  = Math.max(-PAST, d.start);
      var e2 = Math.min(HORIZON, d.end);
      var draft = document.createElement('div');
      draft.className = 'tl-bar-draft';
      draft.style.left  = pct(s);
      draft.style.width = pctW(e2 - s);
      // Utkastet dekker alle radene: det viser hvor det nye arbeidet havner,
      // ikke en egen rad. Høyden settes av _layoutTimelineLanes.
      draft.dataset.cn    = row.cn || '?';
      draft.dataset.title = row.title || '';
      if (opts.draftLanes) {
        // Egen rad med saksnummer (teksten tilpasses i _applyTimelineScroll)
        draft.classList.add('is-lane');
        draft.dataset.key = row.key || '';
        draft.dataset.draftRow = String(d.row);
        draft.dataset.spanDays = String(e2 - s);
        draft.title = (row.cn || '?') + (row.title ? ' — ' + row.title : '') + ' · frist ' + toDisplay(row.date);
        var dLbl = document.createElement('span');
        dLbl.className = 'tl-bar-label';
        draft.appendChild(dLbl);
      }
      track.appendChild(draft);
    });
  }

  majorDays.forEach(function(day, i) {
    var line = document.createElement('div');
    line.className = 'tl-tick-major';
    line.style.left   = pctDay(day);
    line.style.height = '100%';
    track.appendChild(line);
    if (axisMode === 'month') {
      var lbl = document.createElement('div');
      lbl.className = 'tl-tick-lbl';
      lbl.style.left = pctDay(day);
      lbl.textContent = majorLabels[i];
      track.appendChild(lbl);
    } else if (axisMode === 'week') {
      // If this major tick (month boundary) also falls on a Monday, show week number
      var majorDate = addDaysLocal(today, day);
      if (majorDate.getDay() === 1) { // 1 = Monday
        var wlbl = document.createElement('div');
        wlbl.className = 'tl-tick-lbl-minor';
        wlbl.style.left = pctDay(day);
        wlbl.textContent = String(getWeekNumber(majorDate));
        track.appendChild(wlbl);
      }
    }
  });

  // Find the most recent Monday at or before today (day 0), then step back into PAST
  var _todayDow = today.getDay(); // 0=Sun,1=Mon,...,6=Sat
  var _daysSinceMonday = (_todayDow + 6) % 7; // 0 on Monday, 1 on Tuesday, ...
  var _wStart = -_daysSinceMonday; // day offset of this week's Monday
  while (_wStart > -PAST) _wStart -= 7; // step back until we cover PAST
  for (var w = _wStart; w < HORIZON; w += 7) {
    if (w < -PAST) continue;
    if (majorDays.indexOf(w) !== -1) continue;
    var minor = document.createElement('div');
    minor.className = 'tl-tick-minor';
    minor.style.left   = pctDay(w);
    minor.style.height = '12px';
    track.appendChild(minor);
    if (axisMode === 'week') {
      var lbl = document.createElement('div');
      lbl.className = 'tl-tick-lbl-minor';
      lbl.style.left = pctDay(w);
      lbl.textContent = String(getWeekNumber(addDaysLocal(today, w)));
      track.appendChild(lbl);
    }
  }

  // Fortiden får en svak tone, så skillet ved i dag synes også uten saker
  var pastShade = document.createElement('div');
  pastShade.className = 'tl-past';
  pastShade.style.left  = '0';
  pastShade.style.width = pct(0);
  track.insertBefore(pastShade, track.firstChild);

  var todayLine = document.createElement('div');
  todayLine.className = 'tl-today-line';
  todayLine.style.left   = pct(0);
  todayLine.style.height = '100%';
  var todayLbl = document.createElement('div');
  todayLbl.className = 'tl-today-lbl';
  todayLbl.textContent = timelineTodayLabel(now);
  todayLine.appendChild(todayLbl);
  track.appendChild(todayLine);

  // Uten sakstyper, men med historikk, er sporet ikke tomt
  if (!typeFilter.length && !historyRanges.length) {
    var emptyMsg = document.createElement('div');
    emptyMsg.className = 'tl-empty-msg';
    emptyMsg.textContent = 'Ingen sakstyper valgt';
    track.appendChild(emptyMsg);
  }

  // Én per linje: venstre kolonne (klebrig) og skillelinjer mellom radene.
  // Kolonnen er et element uten høyde i flyten; radene ligger absolutt i den.
  if (onePerLine && rowResult.ids.length) {
    var lblCol = document.createElement('div');
    lblCol.className = 'tl-rowlbls';
    rowResult.ids.forEach(function(id, i) {
      var c = cases.find(function(x) { return x.id === id; });
      var r0 = busyRanges.find(function(r) { return r.id === id && !r.isHistory; }) ||
        busyRanges.find(function(r) { return r.id === id; });
      var cn = (c && c.caseNumber) || (r0 && r0.caseNumber) || '';
      var ttl = (c && c.title) || (r0 && r0.title) || '';
      var lbl = document.createElement('div');
      lbl.className = 'tl-rowlbl';
      lbl.dataset.lrow = String(i);
      lbl.dataset.caseId = id;
      lbl.innerHTML = '<span class="tl-rowlbl-cn">' + esc(cn) + '</span><span class="tl-rowlbl-title">' + esc(ttl) + '</span>';
      lbl.title = cn + (ttl ? ' — ' + ttl : '');
      lblCol.appendChild(lbl);
      var line = document.createElement('div');
      line.className = 'tl-rowline';
      line.dataset.lrow = String(i);
      line.setAttribute('aria-hidden', 'true');
      track.insertBefore(line, track.firstChild);
    });
    track.appendChild(lblCol);
  }

  // Geometrien sporet ble tegnet med — brukes av scroll-utsnittet,
  // forfalt-pinnen og drag-håndteringen, så de regner likt med bjelkene.
  var overdue = allRanges.filter(function(r) { return r.isOverdue; });
  track._tl = {
    now: now, past: PAST, horizon: HORIZON, pct: pct, pctW: pctW, pctDay: pctDay,
    overdue: overdue,
    lead: timelineLeadDays(overdue, TL_OVERDUE_LEAD_MAX),
    ranges: busyRanges, bands: bands.length, lanes: null,
    // Stor visning: radene strekkes til høyden (fillH settes av _layoutTimelineLanes)
    fill: !!opts.fill && !onePerLine, fillH: 0, laneH: null,
    onePerLine: onePerLine, rows: laneCount, draftLanes: draftLanes,
    clampRows: !!opts.draftLanes
  };
  // Alle radene til utsnittet er kjent (_layoutTimelineLanes)
  _setTimelineLanes(track, laneCount);

  return track;
}

// _setTimelineLanes: gir sporet høyde til `lanes` rader og plasserer bjelkene
// og det som hører til dem (data-row) i sin rad. Bjelker i rader under det
// ligger utenfor utsnittet og synes ikke.
function _setTimelineLanes(track, lanes) {
  var g = track._tl;
  if (!g) return;
  if (g.onePerLine) { _setTimelineRows(track, g.rows); return; }
  var laneH = g.fill ? timelineFillLaneH(lanes, g.bands, g.fillH) : null;
  if (g.lanes === lanes && g.laneH === laneH) return;
  g.lanes = lanes;
  g.laneH = laneH;
  var geo = timelineLaneGeometry(lanes, g.bands, laneH);
  track.style.height = (geo.trackH + g.draftLanes.h) + 'px';
  track.querySelectorAll('[data-row]').forEach(function(el) {
    var row = parseInt(el.dataset.row, 10);
    // «Til fordeling» (draftLanes) ruller loddrett, også uten utkast å vise. En rad utenfor utsnittet (sidelengs)
    // legges da i nederste rad, ellers kan boksen rulles til tomt område under sporet.
    if (g.clampRows) row = Math.min(row, Math.max(1, lanes) - 1);
    var top = TL_LANE.pad + row * (geo.barH + TL_LANE.gap);
    if (el.classList.contains('tl-actual-line')) {
      el.style.top = (top + Math.round(geo.barH / 2)) + 'px';
    } else if (el.classList.contains('tl-actual-mark')) {
      el.style.top = (top + 3) + 'px';
      el.style.height = (geo.barH - 6) + 'px';
    } else {
      el.style.top = top + 'px';
      el.style.height = geo.barH + 'px';
    }
  });
  track.querySelectorAll('.tl-bar-draft').forEach(function(el) {
    if (el.dataset.draftRow) {
      el.style.top = (geo.trackH + g.draftLanes.tops[+el.dataset.draftRow]) + 'px';
      el.style.height = TL_LANE.lane + 'px';
      return;
    }
    el.style.top = TL_LANE.pad + 'px';
    el.style.height = geo.contentH + 'px';
  });
  g.pinHeight = geo.trackH - 8;
}

// _setTimelineRows: «Én per linje». Sporet får høyde til alle radene (36 px
// hver; scrollboksen ruller loddrett), og bjelkene og det som hører til dem
// (data-row) legges i sin saks rad. Forfalt-båndet (data-band-row) ligger under
// bjelken i samme rad. Radene vises alle, uavhengig av hva som er i utsnittet.
function _setTimelineRows(track, rows) {
  var g = track._tl;
  rows = Math.max(1, rows || 0);
  if (g.lanes === rows && g.laneH === TL_ROW_H) return;
  g.lanes = rows;
  g.laneH = TL_ROW_H;
  var trackH = 2 * TL_LANE.pad + rows * TL_ROW_H;
  track.style.height = trackH + 'px';
  function rowTop(n) { return TL_LANE.pad + n * TL_ROW_H; }
  track.querySelectorAll('[data-row]').forEach(function(el) {
    var top = rowTop(parseInt(el.dataset.row, 10)) + TL_ROW_BAR_OFF;
    if (el.classList.contains('tl-actual-line')) {
      el.style.top = (top + Math.round(TL_ROW_BAR_H / 2)) + 'px';
    } else if (el.classList.contains('tl-actual-mark')) {
      el.style.top = (top + 3) + 'px';
      el.style.height = (TL_ROW_BAR_H - 6) + 'px';
    } else {
      el.style.top = top + 'px';
      el.style.height = TL_ROW_BAR_H + 'px';
    }
  });
  track.querySelectorAll('[data-band-row]').forEach(function(el) {
    el.style.top = (rowTop(parseInt(el.dataset.bandRow, 10)) + TL_ROW_BAND_OFF) + 'px';
  });
  track.querySelectorAll('.tl-rowlbl').forEach(function(el) {
    el.style.top = rowTop(parseInt(el.dataset.lrow, 10)) + 'px';
    el.style.height = TL_ROW_H + 'px';
  });
  track.querySelectorAll('.tl-rowline').forEach(function(el) {
    el.style.top = (rowTop(parseInt(el.dataset.lrow, 10)) + TL_ROW_H - 1) + 'px';
  });
  g.pinHeight = Math.min(trackH - 8, 40);
}

// _layoutTimelineLanes: så mange rader som bjelkene i utsnittet bruker
// (visibleLaneCount). Kalles når sporet er tegnet og når det scrolles.
function _layoutTimelineLanes(scrollEl) {
  var track = scrollEl.querySelector('.tl-track');
  var ppd = scrollEl._tlPxPerDay;
  if (!track || !track._tl || !ppd) return;
  if (track._tl.onePerLine) { _setTimelineRows(track, track._tl.rows); return; }
  var from = timelineDayAtPx(scrollEl.scrollLeft, ppd, track._tl.past);
  var to   = timelineDayAtPx(scrollEl.scrollLeft + scrollEl.clientWidth, ppd, track._tl.past);
  if (track._tl.fill) track._tl.fillH = _timelineFillHeight(scrollEl, track);
  _setTimelineLanes(track, visibleLaneCount(track._tl.ranges, from, to));
}

// _timelineFillHeight: høyden sporet kan bruke i scrollboksen (stor visning):
// boksens indre høyde minus luft over (i dag-etiketten) og under (aksen).
// Sporet er border-box, så rammen er med i høyden det får.
function _timelineFillHeight(scrollEl, track) {
  var cs = getComputedStyle(scrollEl), ts = getComputedStyle(track);
  // Stor visning: stripen «Belegg per dag» står under sporet i samme boks
  var bk = scrollEl.querySelector('.tl-bk');
  return scrollEl.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) -
    (parseFloat(ts.marginBottom) || 0) - (bk ? bk.offsetHeight : 0);
}

// ── Stor visning: belegg per dag ────────────────────────────────────────────
// Stripen under sporet: én søyle per arbeidsdag fra i dag, ut sporet (365
// dager), fra beleggDailyCurve — de samme sakene og bryterne som Belegg-kortet,
// uavhengig av sakstypevalget. Skala 0–200 %, stiplet linje ved 100 %, rød over
// 100 %, ▲ når søylen er kuttet. Fridager har ingen søyle. Klebrig nederst i
// scrollboksen, så den synes også når «Én per linje» ruller loddrett. Bare å se
// på (aria-hidden): toppen står som tekst i oppsummeringen (_bigBkPeak).
var _bigBkPeak = null;
function bigTlRenderBelegg(tlDiv, track, horizon) {
  var g = track._tl;
  var today = new Date(g.now); today.setHours(0, 0, 0, 0);
  var curve = beleggDailyCurve(g.horizon, medlLog, today);
  _bigBkPeak = beleggCurvePeak(curve, horizon || g.horizon);
  var strip = document.createElement('div');
  strip.className = 'tl-bk';
  strip.setAttribute('aria-hidden', 'true');
  var h = '<div class="tl-bk-lbl">Belegg per dag <span class="tl-bk-key">· stiplet linje = 100 %</span></div>' +
    '<div class="tl-bk-area"><div class="tl-bk-100"></div>';
  beleggStripCols(curve).forEach(function(col) {
    h += '<div class="tl-bk-col' + (col.over ? ' is-over' : '') + (col.capped ? ' is-capped' : '') +
      '" style="left:' + g.pctDay(col.offset) + ';width:' + g.pctW(1) + ';height:' + (col.h * 100).toFixed(1) + '%"></div>';
  });
  strip.innerHTML = h + '</div>';
  var old = tlDiv.querySelector('.tl-bk');
  if (old) tlDiv.replaceChild(strip, old);
  else tlDiv.appendChild(strip);
}

function _applyTimelineScroll(scrollEl, trackEl, horizon) {
  var FULL = 365 + TL_PAST_DAYS;   // sporet dekker alltid 1 år fremover + fortid
  var containerW = scrollEl.clientWidth;
  if (!containerW) {
    requestAnimationFrame(function() { _applyTimelineScroll(scrollEl, trackEl, horizon); });
    return;
  }
  // Zoom styres kun av horizon (dager fremover) — fortiden (TL_PAST_DAYS)
  // legges til ved samme tetthet i stedet for å presses inn i samme
  // containerbredde, slik at f.eks. "3 mnd" alltid viser 90 dager i samme
  // størrelse uavhengig av hvor langt tilbake sporet strekker seg.
  var pxPerDay = containerW / horizon;
  var totalPx  = Math.round(pxPerDay * FULL);
  trackEl.style.width    = totalPx + 'px';
  trackEl.style.minWidth = totalPx + 'px';
  // Forelderen må være like bred som sporet, ellers slutter den klebrige
  // forfalt-pinnen å følge med når man scroller forbi første skjermbredde.
  if (trackEl.parentElement) trackEl.parentElement.style.width = totalPx + 'px';
  scrollEl._tlPxPerDay = pxPerDay;
  // Scroll så i dag står 20 % inn i synsfeltet — eller lenger inn når saker
  // nylig har forfalt, så de synes. Resten av fortiden ligger til venstre,
  // tilgjengelig ved å scrolle bakover.
  var lead = timelineViewLead(horizon, trackEl._tl ? trackEl._tl.lead : 0);
  scrollEl.scrollLeft = Math.max(0, Math.round(pxPerDay * (TL_PAST_DAYS - lead)));
  trackEl.querySelectorAll('.tl-bar').forEach(function(bar) {
    var lbl = bar.querySelector('.tl-bar-label');
    // Den pågående saken har en markørprikk foran saksnummeret
    // Utført arbeid har en hake foran
    var reserved = bar.classList.contains('tl-bar-active') || bar.dataset.history ? 2 * TL_LABEL_CHAR_PX : 0;
    var lblPx = parseFloat(bar.dataset.spanDays) * pxPerDay - reserved;
    if (lbl) lbl.textContent = bar.dataset.lbl ? timelineBarLabel(bar.dataset.lbl, lblPx) : timelineBarText(bar.dataset.cn, bar.dataset.prio === '1', lblPx);
  });
  trackEl.querySelectorAll('.tl-bar-draft.is-lane').forEach(function(el) {
    el.firstChild.textContent = timelineBarLabel(el.dataset.cn, parseFloat(el.dataset.spanDays) * pxPerDay);
  });
  _placePostponeTags(trackEl);
  _layoutTimelineLanes(scrollEl);
  _updateOverduePin(scrollEl);
}

// _placePostponeTags: viser «+N d»-merket bare der det er ledig plass til
// høyre for bjelken, så det aldri dekker en annen sak. Bredden er først kjent
// når sporet har fått sin bredde. Utsettelsen står uansett i skraveringen og
// popupen.
function _placePostponeTags(trackEl) {
  var tags = Array.prototype.slice.call(trackEl.querySelectorAll('.tl-postpone-tag'));
  if (!tags.length) return;
  var byRow = {};
  trackEl.querySelectorAll('.tl-bar').forEach(function(bar) {
    (byRow[bar.dataset.row] = byRow[bar.dataset.row] || []).push([bar.offsetLeft, bar.offsetLeft + bar.offsetWidth]);
  });
  tags.forEach(function(tag) { tag.style.display = ''; });
  var placed = tags.map(function(tag) {
    var pill = tag.firstElementChild;
    var left = tag.offsetLeft + (parseFloat(getComputedStyle(tag).marginLeft) || 0);
    return { tag: tag, row: tag.dataset.row, left: left, right: left + (pill ? pill.offsetWidth : 0) };
  }).sort(function(a, b) { return a.left - b.left; });
  placed.forEach(function(p) {
    var taken = byRow[p.row] || (byRow[p.row] = []);
    var fits = postponeTagFits(p.left, p.right, taken);
    p.tag.style.display = fits ? '' : 'none';
    if (fits) taken.push([p.left, p.right]);
  });
}

// postponeTagFits: om merket [left, right) (px) får plass uten å overlappe
// noe av det som allerede ligger i raden (taken: [venstre, høyre]-par), med
// litt luft. Ren funksjon — se test/postpone.test.js.
var TL_TAG_GAP_PX = 2;
function postponeTagFits(left, right, taken) {
  return !(taken || []).some(function(t) {
    return left < t[1] + TL_TAG_GAP_PX && t[0] < right + TL_TAG_GAP_PX;
  });
}

// Bredden pinnen dekker i venstre kant (px) — en sak bak den regnes som skjult.
var TL_PIN_PX = 28;
// Med «Én per linje» dekker venstre kolonne først TL_ROWLBL_W px av synsfeltet
function _tlPinPx(scrollEl) {
  return timelineLeftInset(!!(scrollEl && scrollEl.classList.contains('has-rows')), true);
}
// timelineLeftInset: px av synsfeltets venstre kant som er dekket — etikettkolonnen
// (bare «Én per linje», alltid der) og forfalt-pinnen (når den vises).
function timelineLeftInset(hasRows, pinVisible) {
  return (hasRows ? TL_ROWLBL_W : 0) + (pinVisible ? TL_PIN_PX : 0);
}

// Forfalt-pinnen: teller forfalte saker som ligger til venstre for
// synsfeltet. Den klistrer seg til venstre kant (position: sticky) og
// oppdateres når man scroller; klikk scroller tilbake til den nyeste av dem.
function _updateOverduePin(scrollEl) {
  var track  = scrollEl.querySelector('.tl-track');
  var anchor = scrollEl.querySelector('.tl-pin-anchor');
  if (!track || !track._tl || !scrollEl._tlPxPerDay) return;
  if (!anchor) {
    anchor = document.createElement('div');
    anchor.className = 'tl-pin-anchor';
    var pin = document.createElement('button'); if (pin.dataset) pin.dataset.feature = 'timeline-pin';
    pin.type = 'button';
    pin.className = 'tl-overdue-pin';
    anchor.appendChild(pin);
    track.parentElement.insertBefore(anchor, track);
  }
  var pinEl = anchor.firstChild;
  var leftDay = timelineDayAtPx(scrollEl.scrollLeft + _tlPinPx(scrollEl), scrollEl._tlPxPerDay, track._tl.past);
  var hidden = overdueLeftOf(track._tl.overdue, leftDay);
  anchor.hidden = !hidden.length;
  if (!hidden.length) return;
  pinEl.style.height = track._tl.pinHeight + 'px';
  pinEl.textContent = '‹' + hidden.length;
  var lines = hidden.map(function(r) { return r.caseNumber + ' — ' + Math.abs(Math.floor(r.end)) + 'd forfalt'; });
  var head = hidden.length === 1 ? '1 forfalt sak utenfor bildet' : hidden.length + ' forfalte saker utenfor bildet';
  pinEl.title = head + ':\n' + lines.join('\n');
  pinEl.setAttribute('aria-label', head + '. Vis dem.');
}

document.addEventListener('click', function(e) {
  var pin = e.target.closest('.tl-overdue-pin');
  if (!pin) return;
  var scrollEl = pin.closest('.tl-scroll-wrap');
  var track = scrollEl && scrollEl.querySelector('.tl-track');
  if (!track || !track._tl || !scrollEl._tlPxPerDay) return;
  var past = track._tl.past;
  var leftDay = timelineDayAtPx(scrollEl.scrollLeft + _tlPinPx(scrollEl), scrollEl._tlPxPerDay, past);
  var hidden = overdueLeftOf(track._tl.overdue, leftDay);
  if (!hidden.length) return;
  // Den nyeste av de skjulte sakene; saker eldre enn fortidsvinduet kan ikke
  // vises som bjelke, så da går vi helt til start.
  var target = hidden[hidden.length - 1];
  var day = target.end < -past ? -past : Math.max(-past, target.start - 1);
  scrollEl.scrollTo({ left: Math.max(0, (day + past) * scrollEl._tlPxPerDay - _tlPinPx(scrollEl)), behavior: 'smooth' });
});

document.addEventListener('scroll', function(e) {
  var el = e.target;
  if (!el || !el.classList || !el.classList.contains('tl-scroll-wrap')) return;
  _layoutTimelineLanes(el);
  _updateOverduePin(el);
  _updateAxisLift(el);
}, true);

// ── Arbeidsplan-feltet: loddrett rulling ─────────────
// Sporet i feltet har en høydegrense (.tl-dock .tl-scroll-wrap). Månedsnavnene
// står under sporet, så de løftes til nederst i utsnittet når det kan rulles.
function tlAxisLift(scrollH, clientH, scrollTop) {
  return Math.max(0, scrollH - clientH - scrollTop);
}
// Ny scrollTop som får bjelken inn i utsnittet, over månedsnavnene (axisH px).
function tlRevealScrollTop(scrollTop, barTop, barBottom, viewTop, viewBottom, axisH) {
  if (barTop < viewTop) return scrollTop - (viewTop - barTop);
  if (barBottom > viewBottom - axisH) return scrollTop + (barBottom - (viewBottom - axisH));
  return scrollTop;
}
function _updateAxisLift(scrollEl) {
  var track = scrollEl.querySelector('.tl-track');
  if (!track) return;
  var lift = scrollEl.closest('.tl-dock') ? tlAxisLift(scrollEl.scrollHeight, scrollEl.clientHeight, scrollEl.scrollTop) : 0;
  track.style.setProperty('--tl-axis-lift', lift + 'px');
  track.classList.toggle('has-axis-lift', lift > 0);
}

// ── Widget-bygger: én funksjon for alle tidslinje-widgets ──────────────────
// opts: { tlId, scrollId, configKey, syncKeys, legendBufferId, planner,
//         label, typeChips, legendItems, rerender }
// syncKeys: andre _tlConfig-nøkler som skal følge samme horizon/axisMode
// label: tekst til venstre i headeren; typeChips: false skjuler sakstypefilteret
// legendItems: [{ swatch, text }] erstatter standardforklaringen
// rerender: tegner på nytt etter et valg i headeren (standard renderTimeline)
// Farge og etikett per sakstype, brukt av filterchipsene i tidslinje-headeren.
// Fargene er de samme variablene som tidslinjestolpene (--tl-*), så chipsene
// og stolpene følger fargepaletten sammen.
var TIMELINE_TYPE_META = {
  ny:               { label: 'Ny',               color: 'var(--tl-ny)' },
  fristarkiv:       { label: 'Fristarkiv',        color: 'var(--tl-fristarkiv)' },
  viderebehandling: { label: 'Viderebehandling',  color: 'var(--tl-videre)' },
  oppdrag:          { label: 'Oppdrag',           color: 'var(--tl-oppdrag)' },
  op:               { label: 'OP-sak',            color: 'var(--tl-op)' }
};

// Forklaringen i dialogenes forhåndsvisning: der er det ingen sakstypebrikker,
// så fargene på stolpene må navngis her. Fristarkiv vises ikke der.
function dialogTimelineLegend(draftText) {
  return [
    { swatch: 'tl-legend-swatch tl-bar-ny',               text: 'Ny' },
    { swatch: 'tl-legend-swatch tl-bar-viderebehandling', text: 'Viderebehandling' },
    { swatch: 'tl-legend-swatch tl-bar-oppdrag',          text: 'Oppdrag' },
    { swatch: 'tl-legend-swatch tl-bar-op',               text: 'OP-sak' },
    { swatch: 'bulk-legend-dot-new',                      text: draftText },
    { swatch: 'tl-legend-swatch tl-legend-swatch-vac',     text: 'Ferie' },
    { swatch: 'tl-legend-swatch tl-legend-swatch-holiday', text: 'Fridag' },
    { swatch: 'tl-legend-swatch tl-legend-swatch-overdue', text: 'Forfalt' }
  ];
}

function buildTimelineWidget(hostEl, opts) {
  var tlId      = opts.tlId;
  var scrollId  = opts.scrollId;
  var cfgKey    = opts.configKey;
  var syncKeys  = opts.syncKeys || [];
  var lblBufId  = opts.legendBufferId || null;
  // rerender: tegner tidslinjen på nytt etter et valg i headeren. Dialogen gir
  // sin egen, så utkastet blir med.
  var rerender  = opts.rerender || function() { renderTimeline({ target: tlId }); };

  var wrap = document.createElement('div');
  wrap.className = 'home-timeline-wrap';

  // Header: sakstype-filter (eller en etikett) til venstre; horisont,
  // «⇄ Planlegg» og ⤢ samlet i én gruppe til høyre (.tl-header-right), så
  // horisonten står på samme sted i alle tidslinjene og aldri midt i headeren.
  var header = document.createElement('div');
  header.className = 'tl-header';

  var typeWrap = document.createElement('div');
  typeWrap.className = 'tl-type-toggle';
  typeWrap.setAttribute('role', 'group');
  typeWrap.setAttribute('aria-label', 'Filtrer sakstyper');
  if (opts.label) {
    var lbl = document.createElement('span');
    lbl.className = 'tl-header-label';
    lbl.textContent = opts.label;
    header.appendChild(lbl);
  }
  if (opts.typeChips !== false) TIMELINE_TYPES.forEach(function(t) {
    var meta = TIMELINE_TYPE_META[t];
    var chip = document.createElement('button'); if (chip.dataset) chip.dataset.feature = 'timeline-chip';
    chip.type = 'button';
    chip.className = 'tl-type-chip';
    chip.dataset.type = t;
    chip.setAttribute('aria-pressed', 'false');
    var dot = document.createElement('span');
    dot.className = 'tl-type-dot';
    dot.style.background = meta.color;
    chip.appendChild(dot);
    chip.appendChild(document.createTextNode(meta.label));
    typeWrap.appendChild(chip);
  });
  // «Historikk»: utført arbeid i fortiden (bare på Hjem)
  if (opts.historyToggle) {
    var sep = document.createElement('span');
    sep.className = 'tl-type-sep';
    sep.setAttribute('aria-hidden', 'true');
    typeWrap.appendChild(sep);
    var hChip = document.createElement('button'); if (hChip.dataset) hChip.dataset.feature = 'timeline-history';
    hChip.type = 'button';
    hChip.className = 'tl-type-chip tl-hist-chip';
    hChip.dataset.history = '1';
    hChip.title = 'Vis utført arbeid (brev sendt, avsluttet) i fortiden';
    hChip.setAttribute('aria-pressed', 'false');
    var sw = document.createElement('span');
    sw.className = 'tl-hist-swatch';
    hChip.appendChild(sw);
    hChip.appendChild(document.createTextNode('Historikk'));
    typeWrap.appendChild(hChip);
  }
  if (opts.typeChips !== false) header.appendChild(typeWrap);

  var rightGroup = document.createElement('div');
  rightGroup.className = 'tl-header-right';

  var horizonWrap = document.createElement('div');
  horizonWrap.className = 'tl-horizon-group';
  TL_HORIZONS.forEach(function(h) {
    var btn = document.createElement('button'); if (btn.dataset) btn.dataset.feature = 'timeline-horizon';
    btn.className = 'tl-horizon-btn';
    btn.dataset.tlHorizon = String(h);
    btn.textContent = h === 90 ? '3 mnd' : h === 180 ? '6 mnd' : '1 år';
    horizonWrap.appendChild(btn);
  });
  // Stor visning: «Pakket / Én per linje» (huskes per enhet, pt_big_tl_layout)
  var layoutBtn = null, lblPack = null, lblRows = null;
  if (opts.layoutToggle) {
    layoutBtn = document.createElement('button');
    layoutBtn.dataset.feature = 'timeline-layout';
    layoutBtn.type = 'button';
    layoutBtn.className = 'tl-layout-toggle';
    layoutBtn.setAttribute('role', 'switch');
    layoutBtn.setAttribute('aria-label', 'Én per linje');
    layoutBtn.title = 'Pakket: bjelkene legges tett i få rader. Én per linje: én rad per sak.';
    lblPack = document.createElement('span');
    lblPack.className = 'tl-axis-lbl';
    lblPack.textContent = 'Pakket';
    var layTrack = document.createElement('span');
    layTrack.className = 'tl-toggle-track';
    layTrack.innerHTML = '<span class="tl-toggle-thumb"></span>';
    lblRows = document.createElement('span');
    lblRows.className = 'tl-axis-lbl';
    lblRows.textContent = 'Én per linje';
    layoutBtn.appendChild(lblPack);
    layoutBtn.appendChild(layTrack);
    layoutBtn.appendChild(lblRows);
    rightGroup.appendChild(layoutBtn);
  }
  rightGroup.appendChild(horizonWrap);
  // «⇄ Planlegg»: bare på Hjem (se planBuildControls), etter horisonten
  if (opts.planner) planBuildControls(wrap, rightGroup);
  // ⤢: åpner stor visning med samme horisont, akse og sakstyper (sist i gruppen)
  var expandBtn = null;
  if (opts.expandable) {
    expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'tl-expand-btn';
    expandBtn.dataset.feature = 'timeline-expand';
    expandBtn.setAttribute('aria-label', 'Stor visning av Arbeidsplan');
    expandBtn.title = 'Stor visning';
    expandBtn.textContent = '⤢';
    expandBtn.addEventListener('click', function() { openBigTimeline(tlId); });
    rightGroup.appendChild(expandBtn);
  }
  header.appendChild(rightGroup);
  wrap.appendChild(header);
  if (opts.planner) planBuildStrip(wrap);

  // Scroll wrap + timeline div
  var scrollWrap = document.createElement('div');
  scrollWrap.className = 'tl-scroll-wrap';
  scrollWrap.id = scrollId;
  var tlDiv = document.createElement('div');
  tlDiv.id = tlId;
  scrollWrap.appendChild(tlDiv);
  wrap.appendChild(scrollWrap);
  // Sporet bytter høyde med glid, og grensen følger vinduet
  if (typeof ResizeObserver === 'function') {
    var liftObserver = new ResizeObserver(function() { _updateAxisLift(scrollWrap); });
    liftObserver.observe(scrollWrap);
    liftObserver.observe(tlDiv);
  }

  // Footer
  var footer = document.createElement('div');
  footer.className = 'tl-footer';

  var legend = document.createElement('div');
  legend.className = 'tl-legend';
  // legendItems: egen forklaring i stedet for standarden (dialogen: utkast).
  // Fast tekst fra koden, ikke brukerdata — escapes likevel.
  var items = opts.legendItems || [
    { swatch: 'tl-legend-swatch tl-legend-swatch-vac',     text: 'Ferie' },
    { swatch: 'tl-legend-swatch tl-legend-swatch-holiday',  text: 'Fridag' },
    { swatch: 'tl-legend-swatch tl-legend-swatch-overdue', text: 'Forfalt' }
  ].concat(opts.historyToggle ? [{ swatch: 'tl-legend-swatch tl-hist-swatch', text: 'Utført' }] : [])
   .concat(opts.beleggLegend ? [{ swatch: 'tl-legend-swatch tl-legend-swatch-bk', text: 'Belegg per dag (rødt over 100 %)' }] : []);
  legend.innerHTML = items.map(function(it) {
    var hist = it.swatch.indexOf('tl-hist-swatch') !== -1 ? ' tl-legend-hist' : '';
    return '<span class="tl-legend-item' + hist + '"><span class="' + esc(it.swatch) + '"></span>' + esc(it.text) + '</span>';
  }).join('');
  if (lblBufId) {
    var bufItem = document.createElement('span');
    bufItem.className = 'tl-legend-item';
    bufItem.id = lblBufId;
    bufItem.style.display = 'none';
    bufItem.innerHTML =
      '<span class="tl-legend-today-wrap">' +
        '<span class="tl-legend-today-line"></span>' +
        '<span class="tl-legend-today-bar"></span>' +
      '</span> Faktisk frist';
    legend.appendChild(bufItem);
    var lateItem = document.createElement('span');
    lateItem.className = 'tl-legend-item';
    lateItem.id = lblBufId + '-late';
    lateItem.style.display = 'none';
    lateItem.innerHTML = '<span class="tl-legend-swatch tl-legend-swatch-postponed"></span>Utsatt etter fristen';
    legend.appendChild(lateItem);
  }
  footer.appendChild(legend);

  var axisToggleWrap = document.createElement('div');
  axisToggleWrap.className = 'tl-axis-toggle';
  var lblMnd = document.createElement('span');
  lblMnd.className = 'tl-axis-lbl active';
  var toggleTrack = document.createElement('div');
  toggleTrack.className = 'tl-toggle-track';
  toggleTrack.innerHTML = '<div class="tl-toggle-thumb"></div>';
  var lblUke = document.createElement('span');
  lblUke.className = 'tl-axis-lbl';
  lblMnd.textContent = 'mnd';
  lblUke.textContent = 'uke';
  axisToggleWrap.appendChild(lblMnd);
  axisToggleWrap.appendChild(toggleTrack);
  axisToggleWrap.appendChild(lblUke);
  footer.appendChild(axisToggleWrap);
  wrap.appendChild(footer);

  hostEl.appendChild(wrap);

  // ── Event-handlere ──────────────────────────────
  // Horisont og mnd/uke deles mellom home- og cases-timeline (via cfgKey +
  // syncKeys, som før). Sakstypefilteret er derimot alltid eget per
  // tidslinje-instans (nøkkel = tlId), slik at cases-timeline kan følge
  // aktiv side uavhengig av hva som er valgt i Arbeidsplan på Hjem.
  function _syncVisual() {
    var cfg = _tlConfig[cfgKey];
    var isWeek = cfg.axisMode === 'week';
    var h = cfg.horizon;
    horizonWrap.querySelectorAll('[data-tl-horizon]').forEach(function(b) {
      b.classList.toggle('active', parseInt(b.dataset.tlHorizon, 10) === h);
    });
    if (layoutBtn) {
      var rowsOn = !!_tlConfig[tlId].onePerLine;
      layoutBtn.setAttribute('aria-checked', rowsOn ? 'true' : 'false');
      layoutBtn.querySelector('.tl-toggle-track').classList.toggle('on', rowsOn);
      lblPack.classList.toggle('active', !rowsOn);
      lblRows.classList.toggle('active', rowsOn);
    }
    toggleTrack.classList.toggle('on', isWeek);
    lblMnd.classList.toggle('active', !isWeek);
    lblUke.classList.toggle('active', isWeek);

    var active = {};
    (_tlConfig[tlId].typeFilter || []).forEach(function(t) { active[t] = true; });
    typeWrap.querySelectorAll('.tl-type-chip').forEach(function(c) {
      var on = c.dataset.history ? _tlConfig[tlId].showHistory !== false : !!active[c.dataset.type];
      c.classList.toggle('active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    // Mens forslaget vises, gjelder det tidslinjen slik den står: horisont og
    // sakstyper kan ikke endres før det er brukt eller avbrutt
    var locked = !!opts.planner && !!_planPreview;
    typeWrap.querySelectorAll('.tl-type-chip').forEach(function(c) { c.disabled = locked; });
    horizonWrap.querySelectorAll('[data-tl-horizon]').forEach(function(b) { b.disabled = locked; });
    // Forslaget fra «Planlegg» gjelder tidslinjen på Hjem; stor visning venter
    if (expandBtn) expandBtn.disabled = !!_planPreview;
    if (opts.planner) planSyncControls(wrap);
  }

  header.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-tl-horizon]');
    if (!btn) return;
    var h = parseInt(btn.dataset.tlHorizon, 10);
    _tlConfig[cfgKey].horizon = h;
    syncKeys.forEach(function(k) { _tlConfig[k].horizon = h; });
    saveTlView();
    _syncAllWidgets([cfgKey].concat(syncKeys));
    rerender();
  });

  if (layoutBtn) layoutBtn.addEventListener('click', function() {
    var on = !_tlConfig[tlId].onePerLine;
    _tlConfig[tlId].onePerLine = on;
    saveBigTlRows(on);
    _syncVisual();
    rerender();
  });

  toggleTrack.addEventListener('click', function() {
    var mode = _tlConfig[cfgKey].axisMode === 'month' ? 'week' : 'month';
    _tlConfig[cfgKey].axisMode = mode;
    syncKeys.forEach(function(k) { _tlConfig[k].axisMode = mode; });
    saveTlView();
    _syncAllWidgets([cfgKey].concat(syncKeys));
    rerender();
  });

  typeWrap.addEventListener('click', function(e) {
    var chip = e.target.closest('.tl-type-chip');
    if (!chip) return;
    if (chip.dataset.history) {
      _tlConfig[tlId].showHistory = _tlConfig[tlId].showHistory === false;
      if (tlId === 'home-timeline') saveTlView();
      _syncVisual();
      renderTimeline({ target: tlId });
      return;
    }
    var t = chip.dataset.type;
    var set = _tlConfig[tlId].typeFilter || [];
    var idx = set.indexOf(t);
    _tlConfig[tlId].typeFilter = idx === -1 ? set.concat([t]) : set.slice(0, idx).concat(set.slice(idx + 1));
    if (tlId === 'home-timeline') saveTlView();
    _syncVisual();
    rerender();
  });

  // Eksponér _syncVisual så _syncAllWidgets (og sidebytte-logikken i render())
  // kan nå den
  wrap._syncVisual = _syncVisual;
  wrap._cfgKeys = [cfgKey].concat(syncKeys);

  _syncVisual();
  return wrap;
}

// ── Stor visning (⤢) ─────────────────────────────────────────────────────
// Åpnes fra tidslinjen på Hjem eller en saksliste, med samme horisont, akse og
// sakstyper. Valg i stor visning endrer ikke tidslinjen den ble åpnet fra.
// Mens et «Planlegg»-forslag vises, åpnes den ikke.
var BIG_TL = 'big-timeline';
function bigTimelineOpen() {
  var el = document.getElementById('big-tl-backdrop');
  return !!(el && el.classList.contains('open'));
}
function openBigTimeline(srcId) {
  if (_planPreview) return;
  var src = _tlConfig[srcId] || _tlConfig['home-timeline'];
  var big = _tlConfig[BIG_TL];
  big.horizon    = src.horizon;
  big.axisMode   = src.axisMode;
  big.typeFilter = (src.typeFilter || []).slice();
  // Historikk (utført arbeid) finnes bare på Hjem
  big.showHistory = srcId === 'home-timeline' && src.showHistory !== false;
  var wrap = document.querySelector('#big-tl-host .home-timeline-wrap');
  if (wrap && wrap._syncVisual) wrap._syncVisual();
  if (wrap) wrap.classList.toggle('no-history', srcId !== 'home-timeline');
  _bigSel = null;
  openBackdrop('big-tl-backdrop');
  renderTimeline({ target: BIG_TL });
}
document.getElementById('big-tl-close').addEventListener('click', closeAllBackdrops);
document.getElementById('big-tl-backdrop').addEventListener('click', function(e) {
  if (e.target === this) closeAllBackdrops();
});

// ── Stor visning: detaljpanel ──────────────────────────────────────────────
// Under sporet. Viser bjelken musen eller tastaturfokuset står på, og
// oppsummeringen ellers. Ingen knapper: panelet er bare å se på. Erstatter popupen i denne visningen; klikk på en
// bjelke åpner saken som overalt ellers.
var _bigSel = null; // { sel } for en bjelke, { input } for ferie/rød dag; null = oppsummering

function _bigTlToday() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }

// Kjenner igjen samme bjelke etter at sporet er tegnet på nytt.
function bigTlSelectorFor(el) {
  var id = CSS.escape(el.dataset.id || '');
  if (el.classList.contains('tl-overdue-band')) return '.tl-overdue-band[data-id="' + id + '"]';
  if (el.dataset.history) return '.tl-bar[data-history][data-id="' + id + '"][data-from="' + CSS.escape(el.dataset.from || '') + '"]';
  return '.tl-bar:not([data-history])[data-id="' + id + '"]' + (el.dataset.provisional ? '[data-provisional]' : ':not([data-provisional])');
}

// Samler verdiene timelineDetailModel trenger fra bjelken og saken.
function bigTlDetailInput(el, vl) {
  if (vl) {
    var f = vl.dataset.from, t = vl.dataset.to;
    return { kind: vl.classList.contains('tl-holiday') ? 'holiday' : 'vacation', label: vl.dataset.label,
      from: f, to: t, days: f && t ? vacationDurationDays(f, t) : null };
  }
  var caseObj = el.dataset.id ? cases.find(function(c) { return c.id === el.dataset.id; }) : null;
  if (el.dataset.history) {
    var hInfo = { kind: el.dataset.kind, from: el.dataset.from, round: el.dataset.round, effDue: el.dataset.due };
    return { kind: 'history', cn: el.dataset.cn, title: el.dataset.title,
      historyText: historyBarInfo(hInfo) + historyNowText(caseObj, hInfo.kind) };
  }
  var due = el.dataset.due || '';
  if (caseObj && el.dataset.provisional) caseObj = opProvisionalCase(caseObj) || caseObj;
  var today = _bigTlToday();
  var effDue = caseObj ? effDueFor(caseObj) : getEffectiveDueDate(due);
  var cdDue = caseObj ? deadlineFor(caseObj) : effDue;
  var facts = timelineCaseFacts(caseObj, today, medlLog);
  return { kind: 'case', cn: el.dataset.cn, title: el.dataset.title,
    status: caseObj ? caseObj.status : '', type: caseObj ? caseObj.type : 'sak',
    duration: caseObj ? caseObj.duration : null, due: due, effDue: effDue,
    days: cdDue ? daysUntil(cdDue) : null, wdays: cdDue ? workDaysUntil(cdDue) : null,
    postponed: postponedDaysFor(caseObj), bufferDays: caseObj ? bufferDaysFor(caseObj) : null,
    applicantTurn: facts.applicantTurn, opPhase: facts.opPhase, soft: !!caseObj && canPostpone(caseObj),
    notes: caseObj ? caseObj.notes : '', unassigned: isUnassigned(caseObj),
    overdueBand: el.classList.contains('tl-overdue-band'), overdueDays: el.dataset.days || '',
    provisional: !!el.dataset.provisional, est: !!el.dataset.est, prio: !!el.dataset.prio,
    planHint: el.dataset.planHint || '', draggable: el.classList.contains('draggable'),
    canPostpone: !!caseObj && canPostpone(caseObj),
    beleggDays: facts.beleggDays, beleggReason: facts.beleggReason, winFrom: facts.winFrom, winTo: facts.winTo };
}

// Bjelkene i utsnittet som tall til oppsummeringen (én per sak).
function bigTlSummaryItems() {
  var bars = [];
  document.querySelectorAll('#big-timeline .tl-bar[data-id]').forEach(function(b) {
    bars.push({ history: !!b.dataset.history, provisional: !!b.dataset.provisional,
      c: cases.find(function(x) { return x.id === b.dataset.id; }) || null });
  });
  return timelineSummaryItems(bars, isoLocalDate(_bigTlToday()), medlLog);
}

function bigTlDetailRender() {
  var host = document.getElementById('big-tl-detail');
  if (!host) return;
  var el = null, inp = null;
  if (_bigSel && _bigSel.input) inp = _bigSel.input;
  else if (_bigSel) { el = document.querySelector('#big-timeline ' + _bigSel.sel); if (el) inp = bigTlDetailInput(el, null); }
  if (!inp) _bigSel = null;
  var h;
  if (!inp) {
    var sumTxt = timelineSummaryText(timelineSummaryModel(bigTlSummaryItems()));
    var peakTxt = beleggCurvePeakText(_bigBkPeak);
    h = '<div class="bt-head"><span class="bt-cn">Oppsummering</span><span class="bt-sum">' + esc(sumTxt) + '</span></div>' +
        (peakTxt ? '<div class="bt-peak">' + esc(peakTxt) + '</div>' : '') +
        '<div class="bt-empty">Hold musen over en bjelke, eller velg den med Tab, for detaljer. Klikk på en bjelke åpner saken.</div>';
  } else {
    var m = timelineDetailModel(inp);
    var c = el && el.dataset.id ? cases.find(function(x) { return x.id === el.dataset.id; }) : null;
    h = '<div class="bt-head"><span class="bt-cn">' + esc(m.cn) + '</span>' + (m.title ? '<span class="bt-title">' + esc(m.title) + '</span>' : '') + '</div>' +
        '<div class="bt-body"><div class="bt-col">' + (c ? trackHtml(c) : '') +
        (m.owner ? '<div class="bt-owner">' + esc(m.owner) + '</div>' : '') +
        (m.note ? '<div class="bt-note">' + esc(m.note) + '</div>' : '') + '</div>' +
        '<div class="bt-fields">' + m.fields.map(function(f) {
          return '<div class="bt-field"><div class="bt-k">' + esc(f.k) + '</div><div class="bt-v">' + esc(f.v) + '</div></div>';
        }).join('') + '</div></div>' +
        (m.hints.length ? '<div class="bt-hints">' + m.hints.map(function(t) { return '<span class="bt-hint">' + esc(t) + '</span>'; }).join('') + '</div>' : '');
  }
  // Sporet tegnes på nytt ved filter, dra og Alt+piler: skriv bare når innholdet er endret
  // (aria-live: skjermlesere leser ellers det samme på nytt)
  if (host._html === h) return;
  host._html = h;
  host.innerHTML = h;
}

// el/vl som popupen: en bjelke eller et ferie-/rød dag-felt. Ingenting = oppsummering.
function bigTlDetailShow(el, vl) {
  var next = vl ? { input: bigTlDetailInput(null, vl) } : el ? { sel: bigTlSelectorFor(el) } : null;
  // Musen sender mange hendelser over samme bjelke: tegn bare ved endring
  // (panelet er et aria-live-område, og skjermlesere leser det på nytt hver gang)
  if (JSON.stringify(next) === JSON.stringify(_bigSel)) return;
  _bigSel = next;
  bigTlDetailRender();
}


// Oppdater alle widget-wrappers som deler minst én av de oppgitte nøklene
function _syncAllWidgets(keys) {
  document.querySelectorAll('.home-timeline-wrap').forEach(function(w) {
    if (w._cfgKeys && w._cfgKeys.some(function(k) { return keys.indexOf(k) >= 0; })) {
      w._syncVisual();
    }
  });
}

// _tlSettle: et nytt spor starter med standardhøyder og får det riktige utsnittet
// i første layout-pass. Overgangene på høyde og topp (som jevner ut baneskifter
// ved scrolling) ville animert det som layout i hvert bilde, akkurat mens stor
// visning åpnes. Klassen slår dem av til to bilder etter første pass.
function _tlSettle(track) {
  track.classList.add('tl-settle');
  requestAnimationFrame(function() {
    requestAnimationFrame(function() { track.classList.remove('tl-settle'); });
  });
}

function renderTimeline(opts) {
  // Bakoverkompatibilitet: renderTimeline() eller renderTimeline('id') eller renderTimeline('id', rows)
  if (typeof opts === 'string' || opts === undefined || opts === null) {
    var _id   = opts || null;
    var _rows = arguments[1] || null;
    opts = _id ? { target: _id } : {};
    if (_rows) opts.draftRows = _rows;
  }
  var ids = Array.isArray(opts.target)
    ? opts.target
    : opts.target
      ? [opts.target]
      : ['home-timeline'];
  ids.forEach(function(id) {
    var cfg = Object.assign({}, _tlConfig[id] || _tlConfig['home-timeline'] || {}, opts);
    var wrap = document.getElementById(id);
    if (!wrap) return;
    var preview = id === PLAN_TL ? _planPreview : null;
    var inDialog = id === 'modal-timeline' || id === 'fd-timeline';
    var track = buildTimelineDiv({
      horizon:     365,
      typeFilter:  cfg.typeFilter || [],
      axisMode:    cfg.axisMode   || 'month',
      // Utført arbeid i fortiden: bare på Hjem
      // Historikk hører til Hjem; stor visning åpnet derfra arver valget
      showHistory: (id === 'home-timeline' || id === BIG_TL) && cfg.showHistory !== false,
      draftRows:   cfg.draftRows  || null,
      draftLanes:  !!cfg.draftLanes,
      planPreview: preview,
      // Mens forslaget vises, dras ingenting
      draggable:   !inDialog && !preview,
      // Forhåndsvisningen i dialogene er bare til å se på: klikk der ville
      // lukket dialogen og kastet det som er skrevet inn.
      interactive: !inDialog,
      // Datovelgeren i sak-dialogen trenger ikke markeringen
      activeId:    inDialog ? null : (activeCase && activeCase.id),
      fill:        id === 'big-timeline',
      onePerLine:  id === BIG_TL && !!cfg.onePerLine,
    });
    var existing = wrap.querySelector('.tl-track');
    if (existing) wrap.replaceChild(track, existing);
    else          wrap.appendChild(track);
    var scrollEl = wrap.closest('.tl-scroll-wrap');
    if (scrollEl) scrollEl.classList.toggle('has-rows', !!track._tl.onePerLine);
    // Før scroll-utsnittet: sporets høyde i «Pakket» trekker fra stripen
    if (id === BIG_TL) bigTlRenderBelegg(wrap, track, cfg.horizon);
    // Nytt spor: første utsnitt skal stå der det skal, ikke gli dit mens dialogen åpnes
    if (id === BIG_TL) _tlSettle(track);
    if (scrollEl) _applyTimelineScroll(scrollEl, track, cfg.horizon || 365);
    if (id === PLAN_TL) planRenderStrip();
    if (id === BIG_TL) bigTlDetailRender();
  });
  // Sporet er tegnet på nytt; behold markeringen fra sakslisten
  if (_tlLinkedId) applyTimelineLink(_tlLinkedId, true);
  var legendOn = showBufferLegend(cases);
  var lateOn   = cases.some(function(c) { return postponedDaysFor(c) > 0; });
  ['home-legend-buffer', 'cases-legend-buffer', 'big-legend-buffer', 'modal-legend-buffer', 'fd-legend-buffer'].forEach(function(lid) {
    var el = document.getElementById(lid); if (el) el.style.display = legendOn ? '' : 'none';
    var late = document.getElementById(lid + '-late'); if (late) late.style.display = lateOn ? '' : 'none';
  });
}

// Forklaringen «Faktisk frist» vises når minst én aktiv sak har en buffer,
// altså når streken den forklarer faktisk kan stå i tidslinjen. Ble før
// avgjort én gang ved oppstart. Ren funksjon — se test/logicFixes.test.js.
function showBufferLegend(list) {
  return (list || []).some(function(c) {
    return !!c && !!c.dueDate && c.status !== 'avsluttet' && bufferDaysFor(c) !== 0;
  });
}


// ── Automatisk planlegging: forslaget i tidslinjen på Hjem ──────────────────
// «⇄ Planlegg» lager et forslag (planSchedule) med valgene fra sist; ▾ åpner
// valgene. Forslaget tegnes i den samme tidslinjen, og ingenting lagres før
// «Bruk». Avbryt, Esc, å forlate Hjem eller enhver annen endring av dataene
// avslutter det uten å endre noe.
var PLAN_TL = 'home-timeline';
var _planPreview = null;   // { result, kept: {nøkkel: true}, list: bool }

function planRun(kept) {
  var cfg = _tlConfig[PLAN_TL];
  return planSchedule({ cases: cases, today: todayStr(), horizonDays: cfg.horizon,
    typeFilter: cfg.typeFilter || [], rules: planRules, kept: kept || {}, nonWorkday: isNonWorkday, medlLog: medlLog });
}
function planRefresh() {
  _syncAllWidgets([PLAN_TL]);
  renderTimeline({ target: PLAN_TL });
}
function planStart() {
  planMenuClose();
  planWithGlide(function() {
    _planPreview = { kept: {}, list: false, result: planRun({}) };
    planRefresh();
  });
}
function planEnd() {
  if (!_planPreview) return;
  planWithGlide(function() {
    _planPreview = null;
    planRefresh();
  });
}
function planRecalc() {
  if (!_planPreview) return;
  planWithGlide(function() {
    _planPreview.result = planRun(_planPreview.kept);
    planRefresh();
  });
}
function planToggleKeep(key) {
  if (!_planPreview || !key) return;
  if (_planPreview.kept[key]) delete _planPreview.kept[key];
  else _planPreview.kept[key] = true;
  planRecalc();
}
function planApply() {
  var p = _planPreview;
  if (!p) return;
  var patches = planApplyPatches(p.result.changes, cases);
  planWithGlide(function() {
    _planPreview = null;
    if (patches.length) dispatch('CASES_PLAN_APPLY', { patches: patches });
    planRefresh();
  }, true);
}

// ── Glid i tidslinjen (bare visning) ──────────────────
// Når «⇄ Planlegg» viser, endrer eller avslutter forslaget, glir bjelkene fra
// der de stod til der de nå tegnes (250 ms). Ved «Bruk» blekner et stiplet
// spøkelse der saken lå, og bjelken får en kort ring. Ingenting av dette
// endrer tallene: sluttposisjonen er den tidslinjen tegner uansett. Aldri
// under drag, aldri ved første tegning, og bare uten «redusert bevegelse».
var TL_GLIDE_MS = 250;
function timelineMotionOk() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches);
}

// timelineGlideMoves: bjelkene som har flyttet seg mellom to tegninger
// ({nøkkel: {left, width[, top]}}), med fra- og tilposisjon. Nye og fjernede
// bjelker glir ikke. Ren funksjon — se test/glide.test.js.
function timelineGlideMoves(before, after) {
  var out = [];
  if (!before || !after) return out;
  Object.keys(after).forEach(function(k) {
    var a = before[k], b = after[k];
    if (!a || !b) return;
    if (a.left === b.left && a.width === b.width && a.top === b.top) return;
    out.push({ key: k, from: { left: a.left, width: a.width, top: a.top }, to: { left: b.left, width: b.width, top: b.top } });
  });
  return out;
}

// Posisjonen til hver saksbjelke (ikke utført arbeid), med nøkkel som i planen
function _tlBarPositions(track) {
  var pos = {}, el = {};
  track.querySelectorAll('.tl-bar[data-id]').forEach(function(bar) {
    if (bar.dataset.history) return;
    var k = bar.dataset.id + (bar.dataset.provisional ? ':p' : '');
    pos[k] = { left: bar.style.left, width: bar.style.width, top: bar.style.top };
    el[k] = bar;
  });
  return { pos: pos, el: el };
}

function _planTrack() {
  var w = document.getElementById(PLAN_TL);
  return w && w.querySelector('.tl-track');
}

// planWithGlide: kjører fn (som tegner tidslinjen på nytt) og lar bjelkene
// gli fra der de stod. fade: spøkelser og ring der forslaget flyttet saker.
function planWithGlide(fn, fade) {
  var old = timelineMotionOk() ? _planTrack() : null;
  var before = old ? _tlBarPositions(old).pos : null;
  var ghosts = {};
  if (old && fade) {
    old.querySelectorAll('.tl-plan-ghost[data-plan-key]').forEach(function(g) {
      ghosts[g.dataset.planKey] = { left: g.style.left, width: g.style.width };
    });
  }
  fn();
  var track = _planTrack();
  if (!before || !track || track === old) return;
  var after = _tlBarPositions(track);
  var moves = timelineGlideMoves(before, after.pos);
  // FLIP: sett gammel posisjon, én reflow, så den nye med overgang
  moves.forEach(function(m) {
    var bar = after.el[m.key];
    if (bar.classList.contains('dragging')) return;
    bar.style.left = m.from.left; bar.style.width = m.from.width;
    if (m.from.top) bar.style.top = m.from.top;
  });
  if (moves.length) {
    void track.offsetWidth;
    track.classList.add('tl-gliding');
    moves.forEach(function(m) {
      var bar = after.el[m.key];
      bar.style.left = m.to.left; bar.style.width = m.to.width;
      if (m.to.top) bar.style.top = m.to.top;
    });
  }
  var fx = [];
  Object.keys(ghosts).forEach(function(k) {
    var bar = after.el[k];
    if (!bar) return;
    var g = document.createElement('div');
    g.className = 'tl-glide-ghost';
    g.setAttribute('aria-hidden', 'true');
    g.dataset.row = bar.dataset.row;
    g.style.left = ghosts[k].left; g.style.width = ghosts[k].width;
    g.style.top = bar.style.top; g.style.height = bar.style.height;
    track.insertBefore(g, bar);
    bar.classList.add('tl-glide-ring');
    fx.push(g, bar);
  });
  if (!moves.length && !fx.length) return;
  setTimeout(function() { track.classList.remove('tl-gliding'); }, TL_GLIDE_MS + 50);
  if (fx.length) setTimeout(function() {
    fx.forEach(function(el) { if (el.classList.contains('tl-glide-ghost')) el.remove(); else el.classList.remove('tl-glide-ring'); });
  }, 1300);
}

// Knappen og valgmenyen i tidslinjens topplinje
function planBuildControls(wrap, header) {
  var box = document.createElement('div');
  box.className = 'tl-plan-ctl';
  box.innerHTML =
    '<div class="tl-plan-split">' +
      '<button type="button" class="tl-plan-btn" data-feature="plan-start" title="Foreslå en plan for sakene i tidslinjen">⇄ Planlegg</button>' +
      '<button type="button" class="tl-plan-caret" data-feature="plan-menu" aria-haspopup="true" aria-expanded="false" aria-label="Valg for Planlegg">▾</button>' +
    '</div>' +
    '<div class="tl-plan-menu" role="group" aria-label="Valg for Planlegg" hidden>' +
      '<div class="tl-plan-menu-lbl">Plasser sakene</div>' +
      '<label><input type="radio" name="tl-plan-mode" value="late" data-feature="plan-mode-late"> Så sent som mulig</label>' +
      '<label><input type="radio" name="tl-plan-mode" value="early" data-feature="plan-mode-early"> Så tidlig som mulig</label>' +
      '<div class="tl-plan-menu-lbl">Kan flyttes</div>' +
      '<label><input type="checkbox" data-plan-movable="ny" data-feature="plan-movable-ny"> Ny <span class="tl-plan-rule" data-plan-rule="ny"></span></label>' +
      '<label><input type="checkbox" data-plan-movable="viderebehandling" data-feature="plan-movable-vb"> Viderebehandling <span class="tl-plan-rule" data-plan-rule="viderebehandling"></span></label>' +
      '<label><input type="checkbox" data-plan-movable="op_avgjorelse" data-feature="plan-movable-op"> OP Avgjørelse <span class="tl-plan-rule">fast</span></label>' +
      '<label title="Planlegg kan legge Ny-saker med prioritet mer enn 3 måneder før fristen."><input type="checkbox" data-plan-prio-free data-feature="plan-prio-free"> Prio uten 3-månedersgrense</label>' +
      '<p class="tl-plan-menu-foot">Gjelder sakene i tidslinjen. Oppdrag flyttes aldri, men tar plass. ' +
        '<button type="button" class="tl-plan-link" data-feature="plan-settings">Fast/myk ›</button></p>' +
    '</div>';
  header.appendChild(box);
  var menu = box.querySelector('.tl-plan-menu');
  var caret = box.querySelector('.tl-plan-caret');
  box.querySelector('.tl-plan-btn').addEventListener('click', function() {
    if (_planPreview) planEnd(); else planStart();
  });
  caret.addEventListener('click', function(e) {
    e.stopPropagation();
    if (menu.hidden) planMenuOpen(); else planMenuClose();
  });
  menu.addEventListener('change', function(e) {
    var t = e.target;
    var next = Object.assign({}, planRules, { movable: Object.assign({}, planRules.movable) });
    if (t.name === 'tl-plan-mode') next.mode = t.value;
    else if (t.dataset.planMovable) next.movable[t.dataset.planMovable] = t.checked;
    else if (t.hasAttribute('data-plan-prio-free')) next.prioNoLimit = t.checked;
    else return;
    dispatch('SETTINGS_PLAN_RULES_CHANGE', { rules: next, quiet: true });
    planSyncControls(box);   // f.eks. grå ut «Prio uten 3-månedersgrense» når Ny tas bort
    planRecalc();
  });
  menu.querySelector('[data-feature="plan-settings"]').addEventListener('click', function() {
    planMenuClose();
    navigateTo('innstillinger');
  });
}
function planMenuOpen() {
  var host = document.getElementById('home-tl-host');
  var menu = host && host.querySelector('.tl-plan-menu');
  if (!menu) return;
  planSyncControls(host);
  menu.classList.remove('is-up');
  menu.style.maxHeight = '';
  menu.hidden = false;
  var caret = host.querySelector('.tl-plan-caret');
  var place = planMenuPlacement(caret.getBoundingClientRect(), menu.offsetHeight, window.innerHeight);
  menu.classList.toggle('is-up', place.up);
  if (place.maxHeight !== null) menu.style.maxHeight = place.maxHeight + 'px';
  caret.setAttribute('aria-expanded', 'true');
  var first = menu.querySelector('input:checked') || menu.querySelector('input');
  if (first) first.focus();
}
function planMenuClose() {
  var host = document.getElementById('home-tl-host');
  var menu = host && host.querySelector('.tl-plan-menu');
  if (!menu || menu.hidden) return false;
  menu.hidden = true;
  host.querySelector('.tl-plan-caret').setAttribute('aria-expanded', 'false');
  return true;
}
// planMenuPlacement: menyen åpnes nedover, men oppover når den ellers går
// under vinduskanten (tidslinjen ligger nederst). Passer den ingen vei, velges
// siden med mest plass og høyden kappes (rulles). Ren funksjon — se test/autoplan.test.js.
function planMenuPlacement(anchor, menuH, viewH) {
  var GAP = 4, EDGE = 8;
  var below = viewH - anchor.bottom - GAP - EDGE;
  var above = anchor.top - GAP - EDGE;
  if (menuH <= below) return { up: false, maxHeight: null };
  if (menuH <= above) return { up: true, maxHeight: null };
  var up = above > below;
  return { up: up, maxHeight: Math.max(0, Math.floor(up ? above : below)) };
}
// planRuleLabel: «fast» eller «myk · 14 d» i menyen. Ren funksjon — se test/autoplan.test.js.
function planRuleLabel(rules, key) {
  return rules.soft[key] ? 'myk · ' + rules.maxPostpone + ' d' : 'fast';
}
function planSyncControls(scope) {
  if (!scope) return;
  var btn = scope.querySelector('.tl-plan-btn');
  if (btn) {
    btn.classList.toggle('is-on', !!_planPreview);
    btn.setAttribute('aria-pressed', _planPreview ? 'true' : 'false');
  }
  scope.querySelectorAll('input[name="tl-plan-mode"]').forEach(function(r) { r.checked = r.value === planRules.mode; });
  scope.querySelectorAll('[data-plan-movable]').forEach(function(c) { c.checked = !!planRules.movable[c.dataset.planMovable]; });
  // Grået ut når Ny ikke kan flyttes
  scope.querySelectorAll('[data-plan-prio-free]').forEach(function(c) {
    c.checked = !!planRules.prioNoLimit;
    c.disabled = !planRules.movable.ny;
    c.closest('label').classList.toggle('is-disabled', c.disabled);
  });
  scope.querySelectorAll('[data-plan-rule]').forEach(function(s) {
    var key = s.dataset.planRule;
    s.textContent = planRuleLabel(planRules, key);
    s.classList.toggle('is-soft', !!planRules.soft[key]);
  });
}

// Stripa over tidslinjen og lista under den
function planBuildStrip(wrap) {
  var strip = document.createElement('div');
  strip.className = 'tl-plan-strip';
  strip.setAttribute('role', 'status');
  strip.hidden = true;
  var list = document.createElement('div');
  list.className = 'tl-plan-list';
  list.hidden = true;
  wrap.appendChild(strip);
  wrap.appendChild(list);
  wrap.addEventListener('click', function(e) {
    var b = e.target.closest('[data-plan-act], [data-plan-keep]');
    if (!b || !wrap.contains(b)) return;
    if (b.dataset.planKeep) { planToggleKeep(b.dataset.planKeep); return; }
    var act = b.dataset.planAct;
    if (act === 'apply') planApply();
    else if (act === 'cancel') planEnd();
    else if (act === 'list' && _planPreview) { _planPreview.list = !_planPreview.list; planRenderStrip(); }
  });
}

function planCaseLabel(c) {
  if (!c) return '';
  if (isOpCase(c)) return 'OP Avgjørelse';
  return c.status === 'viderebehandling' ? 'Viderebehandling' : 'Ny';
}

function planRenderStrip() {
  var host = document.getElementById('home-tl-host');
  var strip = host && host.querySelector('.tl-plan-strip');
  var list = host && host.querySelector('.tl-plan-list');
  if (!strip || !list) return;
  var p = _planPreview;
  if (!p) { strip.hidden = true; list.hidden = true; strip.innerHTML = ''; list.innerHTML = ''; return; }
  var s = planStripText(p.result);
  var n = p.result.changes.length;
  var keptKeys = Object.keys(p.kept);
  strip.hidden = false;
  strip.classList.toggle('is-warn', s.warn);
  strip.innerHTML =
    '<span class="tl-plan-msg">' + (n ? '<b>Forslag:</b> ' : '') + esc(s.text) + '</span>' +
    (n || keptKeys.length ? '<button type="button" class="tl-plan-link" data-plan-act="list" data-feature="plan-list" aria-expanded="' + (p.list ? 'true' : 'false') + '">' + (p.list ? 'Skjul endringer' : 'Vis endringer') + '</button>' : '') +
    (n ? '<button type="button" class="s-btn" data-plan-act="cancel" data-feature="plan-cancel">Avbryt</button>' +
         '<button type="button" class="s-btn tl-plan-apply" data-plan-act="apply" data-feature="plan-apply">' + (s.warn ? 'Bruk likevel' : 'Bruk') + '</button>'
       : '<button type="button" class="s-btn" data-plan-act="cancel" data-feature="plan-close">Lukk</button>');
  list.hidden = !p.list;
  if (!p.list) { list.innerHTML = ''; return; }
  var rows = p.result.changes.map(function(ch) {
    var c = cases.find(function(x) { return x.id === ch.id; });
    return '<tr><td class="tl-plan-cn">' + esc(ch.caseNumber) + '</td><td>' + esc(planCaseLabel(ch.provisional ? opProvisionalCase(c) : c)) + '</td>' +
      '<td>' + esc(formatDate(ch.dueDate)) + '</td><td>' + esc(formatDate(ch.from)) + ' → <b>' + esc(formatDate(ch.to)) + '</b></td>' +
      '<td class="' + (ch.late ? 'tl-plan-late' : 'tl-plan-early') + '">' + esc(planBarTag(ch)) + (ch.backlog ? ' · etterslep' : '') + '</td>' +
      '<td><button type="button" class="tl-plan-link" data-plan-keep="' + esc(ch.key) + '" data-feature="plan-keep">La ligge</button></td></tr>';
  });
  keptKeys.forEach(function(key) {
    var id = key.replace(/:p$/, '');
    var c = cases.find(function(x) { return x.id === id; });
    if (!c) return;
    var shown = /:p$/.test(key) ? opProvisionalCase(c) : c;
    rows.push('<tr><td class="tl-plan-cn">' + esc(c.caseNumber) + '</td><td>' + esc(planCaseLabel(shown)) + '</td>' +
      '<td>' + esc(formatDate(shown ? shown.dueDate : c.dueDate)) + '</td><td>' + esc(formatDate(shown ? effDueFor(shown) : '')) + '</td>' +
      '<td class="tl-plan-muted">holdes der den er</td>' +
      '<td><button type="button" class="tl-plan-link" data-plan-keep="' + esc(key) + '" data-feature="plan-unkeep">Flytt likevel</button></td></tr>');
  });
  list.innerHTML = '<table class="tl-plan-table"><thead><tr><th>Sak</th><th>Type</th><th>Frist</th><th>Ferdig</th><th>Endring</th><th></th></tr></thead><tbody>' +
    rows.join('') + '</tbody></table>';
}

// Utenfor menyen lukker den; Esc lukker menyen, ellers forslaget
document.addEventListener('click', function(e) {
  var host = document.getElementById('home-tl-host');
  if (!host) return;
  var box = host.querySelector('.tl-plan-ctl');
  if (box && !box.contains(e.target)) planMenuClose();
});
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Escape') return;
  if (planMenuClose()) { var c = document.querySelector('#home-tl-host .tl-plan-caret'); if (c) c.focus(); e.preventDefault(); return; }
  // En åpen popup over en bjelke lukkes først; neste Esc avslutter forslaget
  var pop = document.querySelector('.tl-popup');
  if (_planPreview && pop && pop.style.display === 'block') { pop.dispatchEvent(new Event('tl-popup-hide')); e.preventDefault(); return; }
  if (_planPreview && !document.querySelector('.modal-backdrop.open')) { planEnd(); e.preventDefault(); }
});
