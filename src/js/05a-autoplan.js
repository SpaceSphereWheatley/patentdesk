// ════════════════════════════════════════════════════════════════════════════
// AUTOMATISK PLANLEGGING («⇄ Planlegg»)
// Foreslår en ny buffer per sak, så flest mulig saker samtidig (toppen) blir
// så lav som reglene tillater. Bare et forslag: ingenting lagres før du
// trykker «Bruk» i tidslinjen på Hjem. Rene funksjoner — se test/autoplan.test.js.
// ════════════════════════════════════════════════════════════════════════════

// Hvilke frister som er faste og myke, hvor langt en myk frist kan utsettes,
// og valgene i ▾-menyen (plasser sent/tidlig, sakstyper som kan flyttes).
// Mangler innstillingen, gjelder det som var før: Ny fast, Viderebehandling myk.
var PLAN_RULES_KEY = 'pt_plan_rules';
var PLAN_RULES_DEFAULTS = {
  soft:        { ny: false, viderebehandling: true },
  maxPostpone: 14,
  mode:        'late',
  movable:     { ny: true, viderebehandling: true, op_avgjorelse: false },
  // Ny med prioritet kan flyttes mer enn 3 måneder før fristen
  prioNoLimit: false
};
var PLAN_POSTPONE_MAX = 90;
// Hvor langt etter horisonten planen kan legge saker (etterslep, utsettelser)
var PLAN_EXTRA_DAYS = 365;

function normalizePlanRules(raw) {
  var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  function flags(obj, defaults) {
    var o = obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    var out = {};
    Object.keys(defaults).forEach(function(k) { out[k] = typeof o[k] === 'boolean' ? o[k] : defaults[k]; });
    return out;
  }
  var mp = src.maxPostpone;
  return {
    soft:        flags(src.soft, PLAN_RULES_DEFAULTS.soft),
    maxPostpone: typeof mp === 'number' && isFinite(mp) && mp >= 0 && mp <= PLAN_POSTPONE_MAX ? Math.floor(mp) : PLAN_RULES_DEFAULTS.maxPostpone,
    mode:        src.mode === 'early' || src.mode === 'late' ? src.mode : PLAN_RULES_DEFAULTS.mode,
    movable:     flags(src.movable, PLAN_RULES_DEFAULTS.movable),
    prioNoLimit: src.prioNoLimit === true
  };
}

// isSoftDeadline: om fristen kan passeres i planen. Bare søknader i Ny og
// Viderebehandling kan ha myk frist; oppdrag og OP-saker er alltid faste.
function isSoftDeadline(c, rules) {
  if (!c || c.type === 'oppdrag' || isOpCase(c)) return false;
  if (isPrioritySoft(c)) return true;
  var soft = (rules && rules.soft) || PLAN_RULES_DEFAULTS.soft;
  if (c.status === 'ny') return soft.ny === true;
  if (c.status === 'viderebehandling') return soft.viderebehandling === true;
  return false;
}

// planCounts: om saken tar arbeidstid i planen. Som belegget, men oppdrag
// teller også: de flyttes aldri, men tiden går med. Saker sendt til
// medlesing tar ingen tid (isMedlDone).
function planCounts(c, log) {
  if (!c || !c.dueDate || isUnassigned(c)) return false;
  if (c.type === 'oppdrag') return c.status !== 'avsluttet';
  if (isOpCase(c)) return isOpWorkPhase(c);
  if (log && log.length && isMedlDone(c, log)) return false;
  return c.status === 'ny' || c.status === 'viderebehandling';
}

// planTypeKey: nøkkelen i ▾-menyen saken hører til, eller null når den
// aldri kan flyttes av planen.
function planTypeKey(c) {
  if (!c || c.type === 'oppdrag') return null;
  if (isOpCase(c)) return c.status === 'op_avgjorelse' ? 'op_avgjorelse' : null;
  if (c.status === 'ny' || c.status === 'viderebehandling') return c.status;
  return null;
}

// planEarliestStart: den tidligste dagen en Ny-sak kan påbegynnes — nøyaktig
// 3 kalendermåneder før fristen, til siste dag i måneden når den er kortere
// (31. mai → 28./29. feb.).
function planEarliestStart(due) {
  return addMonthsClamped(new Date(due + 'T00:00:00'), -3);
}

// planSchedule: forslaget. opts:
//   cases, today ('YYYY-MM-DD'), horizonDays, typeFilter (tidslinjens
//   sakstyper), rules (normalizePlanRules), kept ({nøkkel: true} for saker
//   som holdes i ro), nonWorkday (standard isNonWorkday), medlLog
//   (medlesingsloggen: saker sendt til medlesing er ikke med).
// Gir { changes, peakBefore, peakAfter, overlapBefore, overlapAfter,
// backlogEnd, backlogLate } (overlapp: arbeidsdager med mer enn én sak). Hver
// endring: { id, key, caseNumber, from, to, buffer, delta, late, backlog,
// provisional, dueDate }. Nøkkelen skiller OP-sakens anslåtte Avgjørelse-blokk
// (id + ':p') fra fasen saken står i.
function planSchedule(opts) {
  var nonWorkday = opts.nonWorkday || isNonWorkday;
  var rules = normalizePlanRules(opts.rules);
  var kept = opts.kept || {};
  var today = opts.today;
  var horizonDays = opts.horizonDays || 90;
  var t0 = new Date(today + 'T00:00:00');
  var horizonEnd = isoLocalDate(addDaysLocal(t0, horizonDays));
  var shown = {};
  (opts.typeFilter || []).forEach(function(t) { shown[t] = true; });

  // Arbeidsdagene fra og med i dag. Alle vinduer regnes i indekser her, så
  // et vindu på n arbeidsdager er n etterfølgende indekser.
  var W = [];
  var span = horizonDays + PLAN_EXTRA_DAYS;
  for (var i = 0; i <= span; i++) {
    var d = addDaysLocal(t0, i);
    if (!nonWorkday(d)) W.push(isoLocalDate(d));
  }
  function idxOnOrBefore(iso) {
    var lo = 0, hi = W.length - 1, ans = -1;
    while (lo <= hi) { var m = (lo + hi) >> 1; if (W[m] <= iso) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans;
  }
  function idxOnOrAfter(iso) {
    var lo = 0, hi = W.length - 1, ans = W.length;
    while (lo <= hi) { var m = (lo + hi) >> 1; if (W[m] >= iso) { ans = m; hi = m - 1; } else lo = m + 1; }
    return ans;
  }
  function calDays(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
  function plusDays(iso, n) { return isoLocalDate(addDaysLocal(new Date(iso + 'T00:00:00'), n)); }

  var list = (opts.cases || []).concat(opProvisionalCases(opts.cases || [])).filter(function(c) { return planCounts(c, opts.medlLog); });
  // Ny med prioritet der både planen og den faktiske fristen er passert:
  // ingen straff, og ikke med i planen — den ligger til du drar den selv
  list = list.filter(function(c) { return !(isPriorityPastDue(c, today) && effDueFor(c) < today); });
  var items = list.map(function(c) {
    var planEnd = isOpCase(c) ? opPlanDue(c, today) : effDueFor(c);
    return { c: c, key: c.id + (c.provisional ? ':p' : ''), len: Math.max(1, workWindowDays(c)), planEnd: planEnd,
             curIdx: planEnd < today ? -1 : idxOnOrBefore(planEnd) };
  });

  // Hvor saken ligger nå: vinduet, eller for en forfalt sak hele vinduet på
  // de første arbeidsdagene fra i dag, som i belegget.
  function currentDays(it) {
    var out = [];
    if (it.planEnd < today) {
      for (var j = 0; j < Math.min(it.len, W.length); j++) out.push(j);
      return out;
    }
    for (var k = Math.max(0, it.curIdx - it.len + 1); k <= it.curIdx; k++) out.push(k);
    return out;
  }
  function windowDays(e, len) {
    var out = [];
    for (var k = Math.max(0, e - len + 1); k <= e; k++) out.push(k);
    return out;
  }
  // Toppen og overlappet måles i horisonten — det tidslinjen viser. Planen
  // kan likevel legge etterslep og utsettelser etter den.
  var hEnd = idxOnOrBefore(horizonEnd);
  function peakOf(load) {
    var m = 0;
    for (var k = 0; k <= hEnd; k++) if (load[k] > m) m = load[k];
    return m;
  }
  function overlapOf(load) {
    var n = 0;
    for (var k = 0; k <= hEnd; k++) if (load[k] > 1) n++;
    return n;
  }

  var fixedLoad = W.map(function() { return 0; });
  var beforeLoad = W.map(function() { return 0; });
  var movers = [];
  items.forEach(function(it) {
    var c = it.c;
    currentDays(it).forEach(function(k) { beforeLoad[k]++; });
    var tk = planTypeKey(c);
    var visible = isOpCase(c) ? !!shown.op : !!shown[c.status];
    var soft = isSoftDeadline(c, rules);
    var backlog = soft && c.dueDate < today;
    var movable = tk && rules.movable[tk] && visible && !kept[it.key] &&
                  (backlog || it.planEnd <= horizonEnd);
    if (movable && !soft && c.dueDate < today) movable = false;   // forfalt fast sak: ligger fast
    var prio = isPrioritySoft(c);
    // «Prio uten 3-månedersgrense»: ingen grense før fristen
    var prioFree = prio && rules.prioNoLimit;
    var eMin = prioFree ? 0 : Math.max(0, idxOnOrAfter(plusDays(c.dueDate, -TYPE_BUFFER_MAX)));
    var eDue = backlog ? -1 : idxOnOrBefore(c.dueDate);
    // Ny med prioritet: ingen grense for utsettelse
    var eMax = backlog || prio ? W.length - 1 : soft ? idxOnOrBefore(plusDays(c.dueDate, rules.maxPostpone)) : eDue;
    if (movable && (eMax < 0 || eMax < eMin)) movable = false;
    if (!movable) { currentDays(it).forEach(function(k) { fixedLoad[k]++; }); return; }
    // Et vindu kan bare starte før i dag når saken ligger på sin seneste
    // dato — da er det tiden som er igjen. Ellers får saken hele vinduet.
    var eLo = Math.max(eMin, it.len - 1);
    // Ny: aldri påbegynt mer enn 3 måneder før fristen (vinduets første dag)
    if (tk === 'ny' && !prioFree) {
      eLo = Math.max(eLo, idxOnOrAfter(planEarliestStart(c.dueDate)) + it.len - 1);
      // Prio-sak du selv har lagt tidligere enn grensen: den står i ro
      if (prio && it.curIdx >= 0 && it.curIdx < eLo) { currentDays(it).forEach(function(k) { fixedLoad[k]++; }); return; }
    }
    movers.push({ it: it, soft: soft, backlog: backlog, prio: prio, eDue: eDue, eMax: eMax, eLo: eLo });
  });

  // Datoene (indekser) saken prøves på, i den rekkefølgen de foretrekkes.
  // top er den seneste datoen uten utsettelse: fristen. Ligger den så nær at
  // hele vinduet ikke rekker fram (eLo > top), prøves den først som den er.
  function candidates(m) {
    var out = [], e;
    if (m.backlog) { for (e = m.eLo; e <= m.eMax; e++) out.push(e); return out; }
    var top = m.soft ? m.eDue : m.eMax;
    if (top >= 0 && m.eLo > top) out.push(top);
    if (rules.mode === 'early') {
      for (e = m.eLo; e <= top; e++) out.push(e);
    } else {
      for (e = top; e >= m.eLo; e--) out.push(e);
    }
    // Myk frist: forbi fristen, så lite som mulig
    if (m.soft) for (e = Math.max(top + 1, m.eLo); e <= m.eMax; e++) out.push(e);
    return out;
  }
  var byDue = function(dir) {
    return function(a, b) {
      var x = a.it.c.dueDate, y = b.it.c.dueDate;
      if (x !== y) return x < y ? -dir : dir;
      return String(a.it.c.caseNumber || '').localeCompare(String(b.it.c.caseNumber || ''), 'nb', { numeric: true });
    };
  };
  var dir = rules.mode === 'early' ? 1 : -1;
  var firm = movers.filter(function(m) { return !m.soft; }).sort(byDue(dir));
  // Ny med prioritet plasseres sist, så det er de som skyves når det er trangt
  var backlogs = movers.filter(function(m) { return m.backlog && !m.prio; }).sort(byDue(1));
  var softs = movers.filter(function(m) { return m.soft && !m.backlog && !m.prio; }).sort(byDue(dir));
  var prioBacklogs = movers.filter(function(m) { return m.backlog && m.prio; }).sort(byDue(1));
  var prioSofts = movers.filter(function(m) { return m.prio && !m.backlog; }).sort(byDue(dir));
  var order = firm.concat(backlogs, softs, prioBacklogs, prioSofts);
  order.forEach(function(m) { m.cands = candidates(m); });

  // Toppen P avgjør hva som er lov. Under den jevnes belastningen ut: hver
  // sak får den første datoen der vinduet har lavest mulig belastning (t),
  // så overlapp unngås også der toppen ikke kan senkes. En myk sak utsettes
  // bare i siste runde (t = P) — altså bare når det trengs for å holde toppen.
  function tryPeak(P) {
    var load = fixedLoad.slice();
    var placed = [];
    function fits(e, len, t) {
      var days = windowDays(e, len);
      // Bare dagene i horisonten teller; etter den er det ingen topp å holde
      for (var s = 0; s < days.length; s++) if (days[s] <= hEnd && load[days[s]] >= t) return false;
      return true;
    }
    for (var q = 0; q < order.length; q++) {
      var m = order[q], hit = -1;
      // Etterslep: den tidligste datoen toppen tillater, ikke en ledig dato
      // langt fram — saken er alt forsinket
      for (var t = m.backlog ? P : 1; t <= P && hit < 0; t++) {
        for (var r = 0; r < m.cands.length && hit < 0; r++) {
          var e = m.cands[r];
          if (t < P && m.soft && !m.backlog && e > m.eDue) continue;
          if (fits(e, m.it.len, t)) hit = e;
        }
      }
      if (hit < 0) return null;
      windowDays(hit, m.it.len).forEach(function(k) { load[k]++; });
      placed.push({ m: m, e: hit });
    }
    return { placed: placed, peak: peakOf(load), overlap: overlapOf(load) };
  }

  var peakBefore = peakOf(beforeLoad);
  var lb = Math.max(1, peakOf(fixedLoad));
  var best = null;
  for (var P = lb; P <= lb + order.length && !best; P++) best = tryPeak(P);
  var overlapBefore = overlapOf(beforeLoad);
  var empty = { changes: [], peakBefore: peakBefore, peakAfter: peakBefore, overlapBefore: overlapBefore,
                overlapAfter: overlapBefore, backlogEnd: null, backlogLate: false };
  if (!best || !order.length) return empty;
  // Forslaget skal aldri gjøre toppen høyere enn den er nå
  if (best.peak > peakBefore) return empty;
  // … og ved samme topp aldri flere dager med overlapp
  if (best.peak === peakBefore && best.overlap > overlapBefore) return empty;

  var changes = [], backlogEnd = null;
  best.placed.forEach(function(p) {
    var it = p.m.it, c = it.c, to = W[p.e];
    if (p.m.backlog && (!backlogEnd || to > backlogEnd)) backlogEnd = to;
    if (p.e === it.curIdx) return;
    changes.push({
      id: c.id, key: it.key, caseNumber: c.caseNumber, from: it.planEnd, to: to,
      buffer: calDays(to, c.dueDate), delta: calDays(it.planEnd, to), late: to > c.dueDate,
      backlog: p.m.backlog, provisional: !!c.provisional, dueDate: c.dueDate
    });
  });
  return { changes: changes, peakBefore: peakBefore, peakAfter: best.peak,
           overlapBefore: overlapBefore, overlapAfter: best.overlap, backlogEnd: backlogEnd, backlogLate: !!backlogEnd && backlogEnd > horizonEnd };
}

// planApplyPatches: feltene som lagres når planen brukes — bare caseBuffer.
// En buffer lik standarden for typen lagres som ingen egen buffer (null),
// som når en bjelke dras.
function planApplyPatches(changes, list) {
  return (changes || []).map(function(ch) {
    var c = (list || []).find(function(x) { return x.id === ch.id; });
    var b = c && ch.buffer === typeBufferFor(c) ? null : ch.buffer;
    return { id: ch.id, patch: { caseBuffer: b } };
  });
}

// planPreviewCases: sakene slik tidslinjen tegner dem mens forslaget vises —
// de som flyttes, med den foreslåtte bufferen. Lista selv endres ikke.
function planPreviewCases(list, changes) {
  if (!changes || !changes.length) return list;
  var byId = {};
  changes.forEach(function(ch) { byId[ch.id] = ch; });
  return list.map(function(c) { return byId[c.id] ? Object.assign({}, c, { caseBuffer: byId[c.id].buffer }) : c; });
}

// planBarTag: merket ved en bjelke som flyttes. Etter fristen sies det hvor
// langt forbi fristen; ellers hvor langt fra der saken ligger nå.
function planBarTag(ch) {
  if (ch.late) return 'utsatt ' + (-ch.buffer) + ' d';
  return Math.abs(ch.delta) + ' d ' + (ch.delta < 0 ? 'tidligere' : 'senere');
}

// planStripText: teksten i stripa over tidslinjen, og om den skal være gul.
function planStripText(r) {
  var n = (r && r.changes || []).length;
  if (!n) return { text: 'Planen er allerede i orden', warn: false };
  var parts = [n + (n === 1 ? ' sak flyttes' : ' saker flyttes'),
               'maks samtidige saker ' + r.peakBefore + ' → ' + r.peakAfter];
  if (r.overlapBefore || r.overlapAfter) parts.push('overlapp ' + r.overlapBefore + ' → ' + r.overlapAfter + ' dager');
  if (r.backlogEnd) parts.push('etterslep ferdig ca. ' + r.backlogEnd.slice(8, 10) + '.' + r.backlogEnd.slice(5, 7) + '.' + r.backlogEnd.slice(0, 4));
  if (r.backlogLate) parts.push('Etterslepet blir ikke tatt igjen innen horisonten');
  return { text: parts.join(' · '), warn: !!r.backlogLate };
}

function loadPlanRules() {
  var raw = null;
  try { raw = JSON.parse(localStorage.getItem(PLAN_RULES_KEY)); } catch(e) { console.warn('PatentDesk: planleggingsreglene kunne ikke leses; bruker standard', e && e.name); }
  return normalizePlanRules(raw);
}
function savePlanRules(r) {
  lsSetSafe(PLAN_RULES_KEY, JSON.stringify(r));
}
var planRules = loadPlanRules();
