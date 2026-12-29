// ════════════════════════════════════════════════════════════════════════════
// SEKSJON 3 · STORAGE-LAG
// Eneste sted som leser/skriver localStorage
// migrate(), load*(), save*(), reset()
// ════════════════════════════════════════════════════════════════════════════

// ── Skrivevakt ─────────────────────────────────────
// All skriving til localStorage går gjennom pdSetItem/pdRemoveItem (test/
// dataSafety.test.js sjekker at ingen andre skriver). I en fane som er åpnet
// som kun-lesing (en annen fane holder skrivelåsen, 09c-tab-lock-banners.js),
// skrives ingenting: kallet gir false. Andre feil (full lagring) kastes som før.
// Før låsen har svart, regnes fanen som skriver, som før denne vakten fantes.
//
// Gjerde (fencing): fanen som får låsen, skriver sin id i pt_writer
// (pdClaimWriter). Før hver skriving sjekker skriveren at id-en fortsatt er
// dens egen. Har en annen fane tatt over mens denne var frosset eller treg
// (hendelsen om tapt lås er ikke behandlet ennå), skrives ingenting, og fanen
// blir kun-lesing. Uten Web Locks gjøres ingen krav, og ingen sjekk.
var PD_WRITER_KEY = 'pt_writer';
var _pdTab = { readOnly: false, reason: null, lockSupported: null, writerId: null };

function pdWriterFenceOk() {
  if (typeof _pdTab === 'undefined' || !_pdTab || !_pdTab.writerId) return true;
  var w = null;
  try { w = localStorage.getItem(PD_WRITER_KEY); } catch(e) { return true; } // uleselig: som før gjerdet
  if (w === null || w === _pdTab.writerId) return true;
  if (typeof onWriterLost === 'function') onWriterLost();
  else _pdTab.readOnly = true;
  return false;
}

function pdSetItem(key, value) {
  if (typeof _pdTab !== 'undefined' && _pdTab && _pdTab.readOnly) return false;
  if (!pdWriterFenceOk()) return false;
  localStorage.setItem(key, value);
  return true;
}

function pdRemoveItem(key) {
  if (typeof _pdTab !== 'undefined' && _pdTab && _pdTab.readOnly) return false;
  if (!pdWriterFenceOk()) return false;
  localStorage.removeItem(key);
  return true;
}

// Fanen fikk skrivelåsen: merk den som skriver (09c-tab-lock-banners.js).
// Merket gjelder først når det er lagret: er lagringen full, blir fanen
// stående uten gjerde (som uten Web Locks) i stedet for å stenge seg selv ute.
function pdClaimWriter(id) {
  try { localStorage.setItem(PD_WRITER_KEY, id); } catch(e) { _pdTab.writerId = null; console.warn('PatentDesk: skrivermerket ble ikke lagret', e && e.name); return; }
  _pdTab.writerId = id;
}

// ── Lagringsplass ──────────────────────────────────
// Antatt grense for localStorage (eieren godkjente ~5 MB). Chrome teller i
// UTF-16-tegn; vi regner 2 byte per tegn, så tallet er på den forsiktige siden.
var LS_LIMIT_BYTES   = 5 * 1024 * 1024;
// Lagringsplassen måles høyst hvert 30. sekund
var STORAGE_CHECK_MS = 30000;

// Hvor mye som ligger i localStorage, i byte (nøkkel + verdi, 2 byte per tegn):
// saker (pt_cases), saksdetaljer (pt_sak_*), annet i PatentDesk (pt_*) og
// andre apper på samme opprinnelse (localhost:8080 deles med andre HTML-apper).
// Av verdiene brukes bare lengden; innholdet (også andre appers) leses aldri videre.
// Ren funksjon — se test/dataSafety.test.js.
function lsUsage(store) {
  var u = { cases: 0, details: 0, other: 0, foreign: 0, total: 0 };
  if (!store) return u;
  var n = 0;
  try { n = store.length || 0; } catch(e) { return u; }
  for (var i = 0; i < n; i++) {
    var key = null, val = null;
    try { key = store.key(i); } catch(e) { key = null; }
    if (typeof key !== 'string') continue;
    try { val = store.getItem(key); } catch(e) { val = null; }
    var bytes = (key.length + (typeof val === 'string' ? val.length : 0)) * 2;
    var part = key === STORAGE_KEY ? 'cases'
      : key.indexOf(SAK_KEY_PREFIX) === 0 ? 'details'
      : key.indexOf('pt_') === 0 ? 'other' : 'foreign';
    u[part] += bytes;
    u.total += bytes;
  }
  return u;
}

// Andel brukt og varselnivå: ok under 70 %, warn fra 70 %, danger fra 90 %.
// Ren funksjon — se test/dataSafety.test.js.
function storageLevel(total, limit) {
  if (!(limit > 0) || !(total >= 0)) return { pct: 0, level: 'ok' };
  var pct = Math.min(100, Math.floor(total / limit * 100));
  return { pct: pct, level: pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : 'ok' };
}

// Byte som MB med én desimal og komma. Ren funksjon — se test/dataSafety.test.js.
function fmtMB(bytes) {
  return (Math.round((bytes || 0) / (1024 * 1024) * 10) / 10).toFixed(1).replace('.', ',');
}

// Om lagringsplassen skal måles nå. Ren funksjon — se test/dataSafety.test.js.
function storageCheckDue(lastAt, now, force) {
  return !!force || lastAt === null || lastAt === undefined || now - lastAt >= STORAGE_CHECK_MS;
}

// ── Migrasjon v3 → v4 ──────────────────────────────
// Migrasjoner kjøres sekvensielt: SCHEMA_MIGRATIONS[n] løfter data fra
// schema-versjon n til n+1. Legg til nye steg her når SCHEMA_VERSION økes —
// f.eks. SCHEMA_MIGRATIONS[4] for v4 → v5. Hvert steg kaster ved feil; da
// stopper kjeden og versjonen blir stående på siste vellykkede steg, slik at
// den prøves på nytt ved neste oppstart.
var SCHEMA_MIGRATIONS = {
  // v3 → v4: history[] { status, date } → { type, date, from, to }; rydd utdaterte nøkler
  3: function() {
    var rawCases = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    var upgraded = rawCases.map(function(c) {
      if (!Array.isArray(c.history)) return c;
      c.history = c.history.map(function(h) {
        if (h.type) return h; // allerede v4-format
        return { type: 'status', date: h.date || new Date().toISOString(), from: null, to: h.status || 'ny' };
      });
      return c;
    });
    pdSetItem(STORAGE_KEY, JSON.stringify(upgraded));
    pdRemoveItem(AUTOSAVE_KEY);
    pdRemoveItem('pt_cpc_welcomed');
  },
  // v4 → v5: kravnotater lagret på `note` flyttes til `notes`, som er feltet
  // kravstabellen faktisk leser. Notatene har ligget der hele tiden uten å bli
  // vist; her hentes de tilbake.
  4: function() {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
      var raw = localStorage.getItem(key);
      if (!raw) continue;
      var data;
      try { data = JSON.parse(raw); } catch(e) { continue; } // ugyldig JSON røres ikke
      if (migrateClaimNotes(data)) pdSetItem(key, JSON.stringify(data));
    }
  },
  // v5 → v6: motholdenes tittelfelt er fjernet fra saksvisningen. En tittel
  // uten referanse blir referansen, slik at ingen skrevet tekst blir liggende
  // usynlig og uredigerbar.
  5: function() {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
      var raw = localStorage.getItem(key);
      if (!raw) continue;
      var data;
      try { data = JSON.parse(raw); } catch(e) { continue; } // ugyldig JSON røres ikke
      if (migrateDocTitles(data)) pdSetItem(key, JSON.stringify(data));
    }
  },
  // v6 → v7: avsluttede saker kan ha `outcome` (meddelt/avslått/henlagt). Feltet
  // er valgfritt, og migrateCases normaliserer det ved hver lasting, så
  // eksisterende data trenger ingen omskriving — eldre avsluttede saker står
  // uten utfall og vises som «Avsluttet».
  // v7 → v8: saksdetaljene får rounds[] (øyeblikksbilder av vurderingen ved
  // hvert realitetsbrev). Eksisterende saker starter tomme; lettersSent er
  // urørt, og en sak forbi første brev kan lagre dagens vurdering i ettertid.
  // Bare pt_sak_* røres — pt_cases har aldri runder. Idempotent.
  7: function() {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
      var raw = localStorage.getItem(key);
      if (!raw) continue;
      var data;
      try { data = JSON.parse(raw); } catch(e) { continue; } // ugyldig JSON røres ikke
      if (!data || typeof data !== 'object' || Array.isArray(data) || Array.isArray(data.rounds)) continue;
      data.rounds = [];
      pdSetItem(key, JSON.stringify(data));
    }
  },
  // v8 → v9: ny sakstype OP (innsigelser), type 'op' med egne faser som status
  // og saksdata i `op`. Eksisterende saker er uendret. En lagret
  // tidslinjevisning på Hjem får OP-saker lagt til i sakstypene, så de nye
  // sakene ikke er skjult for den som har endret visningen før.
  8: function() {
    var raw = localStorage.getItem(TL_VIEW_KEY);
    if (!raw) return;
    var v;
    try { v = JSON.parse(raw); } catch(e) { return; } // ugyldig JSON røres ikke
    pdSetItem(TL_VIEW_KEY, JSON.stringify(migrateTlViewAddOp(v)));
    // Visningen er alt lest inn (loadTlView) når migreringen kjører: rett den også
    if (typeof _tlConfig !== 'undefined' && _tlConfig['home-timeline']) {
      var h = _tlConfig['home-timeline'];
      if (Array.isArray(h.typeFilter) && h.typeFilter.indexOf('op') === -1) h.typeFilter = h.typeFilter.concat(['op']);
    }
  },
  // v9 → v10: formelle feil får undertyper (formalTypes). Et krav med
  // formal: true — også i de frosne rundene — får formalTypes: [] =
  // uspesifisert; typen gjettes aldri, og formal selv er urørt. Bare
  // pt_sak_* som faktisk endres skrives. Idempotent.
  9: function() {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
      var raw = localStorage.getItem(key);
      if (!raw) continue;
      var data;
      try { data = JSON.parse(raw); } catch(e) { continue; } // ugyldig JSON røres ikke
      if (migrateFormalTypes(data)) pdSetItem(key, JSON.stringify(data));
    }
  },
  // v10 → v11: medlesinger du gjør for andre får en frist (due). Eldre
  // lesinger får opprettelsesdatoen som frist (eierens valg); den kan endres
  // i detaljvisningen. Idempotent; skrives bare når noe endres.
  10: function() {
    var raw = localStorage.getItem(MEDLESING_KEY);
    if (!raw) return;
    var list;
    try { list = JSON.parse(raw); } catch(e) { return; } // ugyldig JSON røres ikke
    if (!Array.isArray(list)) return;
    var next = fillMedlesingDue(list);
    if (JSON.stringify(next) !== JSON.stringify(list)) pdSetItem(MEDLESING_KEY, JSON.stringify(next));
  },
  // (v11 → v12 hadde ingen omskriving: CPC I/A og notat er valgfrie felt.)
  // v12 → v13: mothold kan være NPL. Hvert mothold får npl: false, url: ''
  // og retrieved: '' når de mangler. Bare pt_sak_* som endres skrives.
  // Idempotent.
  12: function() {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
      var raw = localStorage.getItem(key);
      if (!raw) continue;
      var data;
      try { data = JSON.parse(raw); } catch(e) { continue; } // ugyldig JSON røres ikke
      if (migrateDocNplFields(data)) pdSetItem(key, JSON.stringify(data));
    }
  },
  // v13 → v14: NPL-sitering etter ST.14. Hvert mothold får publisher: '' og
  // passage: '' når de mangler. Bare pt_sak_* som endres skrives. Idempotent.
  13: function() {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
      var raw = localStorage.getItem(key);
      if (!raw) continue;
      var data;
      try { data = JSON.parse(raw); } catch(e) { continue; } // ugyldig JSON røres ikke
      if (migrateDocCiteFields(data)) pdSetItem(key, JSON.stringify(data));
    }
  }
  // (v14 → v15 har ingen omskriving: «ikke vurdert pga. formelle feil»,
  // claim.skipped, er et valgfritt felt og gjettes aldri for eldre krav.)
};

// Legger 'op' til sakstypene i en lagret tidslinjevisning på Hjem.
// Ren funksjon — se test/opCases.test.js.
function migrateTlViewAddOp(v) {
  if (!v || typeof v !== 'object' || !v.home || !Array.isArray(v.home.typeFilter)) return v;
  if (v.home.typeFilter.indexOf('op') !== -1) return v;
  return Object.assign({}, v, { home: Object.assign({}, v.home, { typeFilter: v.home.typeFilter.concat(['op']) }) });
}

function migrateAll() {
  var v = parseInt(localStorage.getItem('pt_schema_version') || '0', 10);
  // Data uten versjonsnøkkel er pre-v4 (formatet før schema-versjonering): behandles som v3.
  if (!v) v = 3;
  while (v < SCHEMA_VERSION) {
    var step = SCHEMA_MIGRATIONS[v];
    if (step) {
      try {
        step();
      } catch(e) {
        console.warn('PatentDesk: Migrasjon v' + v + ' → v' + (v + 1) + ' feilet', e && e.name); // bare navnet: meldingen kan sitere lagret tekst
        showToast('✗ Datamigrering feilet — eldre data er urørt, prøver igjen neste gang', true);
        return; // stopp; versjonen blir stående på siste vellykkede steg
      }
    }
    v++;
    try { pdSetItem('pt_schema_version', String(v)); } catch(e) { if (e && e.name === 'QuotaExceededError') showStorageFull(); else console.warn('PatentDesk: kunne ikke lagre skjemaversjonen; migreringen kjøres igjen', e && e.name); }
  }
  console.log('PatentDesk: Schema på v' + SCHEMA_VERSION);
}

// ── Saksdetaljer ───────────────────────────────────
function sakKey(id) { return SAK_KEY_PREFIX + id; }

// Felles localStorage-skriving med brukervarsel ved feil
// Full lagring: en melding som blir stående (showStorageFull) og en ny måling.
// Kun-lesing: ingenting skrives, stille — linjen øverst sier det allerede, og
// visningen lagrer også ting av seg selv (åpne/lukke-tilstand o.l.). Det
// brukeren selv gjør, stoppes med melding i dispatch.
// Full lagring, slik nettleserne melder den (1014: eldre Firefox).
function lsIsQuotaError(e) {
  return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
}

function lsSetSafe(key, value) {
  try {
    return pdSetItem(key, value);
  } catch(e) {
    if (lsIsQuotaError(e)) { showStorageFull(); pdStorageCheck(true); }
    else showToast('✗ Lagring feilet', true);
    return false;
  }
}

var _warnedCorruptSak = {};

function loadSakData(id) {
  var raw = null;
  try { raw = localStorage.getItem(sakKey(id)); } catch(e) { return null; }
  if (!raw) return null;
  try { return JSON.parse(raw); }
  catch(e) {
    // Korrupt JSON: bevar råteksten under egen nøkkel så senere lagring ikke overskriver den
    lsSetSafe('pt_korrupt_' + id, raw); // eneste kopi av råteksten: full lagring/feil meldes via vanlig «ikke lagret»-vei
    if (!_warnedCorruptSak[id]) {
      _warnedCorruptSak[id] = true;
      console.warn('PatentDesk: Korrupte saksdetaljer for ' + id + ' — råtekst bevart under pt_korrupt_' + id, e && e.name);
      showToast('✗ Saksdetaljer kunne ikke leses — rådata er bevart', true);
    }
    return null;
  }
}

function saveSakData(id, data) {
  // Domeneregel håndheves også ved lagring: krav uten nyhet kan aldri ha oppfinnelseshøyde
  if (data && Array.isArray(data.claims)) {
    data.claims.forEach(function(c) {
      if (c && c.novelty === false && c.inventive !== false) c.inventive = false;
    });
  }
  return lsSetSafe(sakKey(id), JSON.stringify(data));
}

// ── Sjekkliste-mal ─────────────────────────────────
// Rettede standardtekster i en lagret mal. Avkrysningen lagres per id, så id
// beholdes; en lagret mal har sine egne tekster, så den gamle standardteksten
// rettes når malen leses. Bare nøyaktig den gamle teksten på riktig id: en
// tekst du har skrevet selv, røres ikke. Ingenting skrives; neste lagring av
// malen tar med rettelsen. to: null fjerner punktet: medlesingen og «Brev sendt»
// registrerer det selv. Ren funksjon — se test/checklistLabels.test.js.
var CHECKLIST_LABEL_FIXES = [
  { id: 'iprrally',  from: 'Søk i IPRrally',      to: 'Søk i IPRally' },
  { id: 'utvalg',    from: 'Send utvalgsoppgave', to: null },
  { id: 'send-brev', from: 'Send brev',           to: null }
];
function fixChecklistLabels(tpl) {
  if (!Array.isArray(tpl)) return tpl;
  var changed = false;
  var out = tpl.map(function(phase) {
    if (!phase || !Array.isArray(phase.items)) return phase;
    var items = phase.items.map(function(it) {
      var fix = it && CHECKLIST_LABEL_FIXES.filter(function(f) { return f.id === it.id && f.from === it.label; })[0];
      if (!fix) return it;
      changed = true;
      return fix.to === null ? null : Object.assign({}, it, { label: fix.to });
    });
    var fixed = items.some(function(it, i) { return it !== phase.items[i]; });
    // Bare punkter som ble fjernet her tas ut; et ugyldig null i malen røres ikke
    items = items.filter(function(it, i) { return it !== null || phase.items[i] === null; });
    return fixed ? Object.assign({}, phase, { items: items }) : phase;
  });
  return changed ? out : tpl;
}

function getChecklistTemplate() {
  try {
    var raw = localStorage.getItem(CHECKLIST_KEY);
    var tpl = raw ? JSON.parse(raw) : null;
    if (tpl) return fixChecklistLabels(tpl);
  } catch(e) { console.warn('PatentDesk: sjekklistemalen kunne ikke leses; bruker standard', e && e.name); }
  return CHECKLIST_DEFAULT;
}

// Merk: getChecklistTemplate retter gamle standardtekster ved lesing
// (fixChecklistLabels). Det lagrede kan derfor avvike fra det som vises, til
// malen lagres neste gang. Sammenlign aldri de to som «ulagrede endringer».
function saveChecklistTemplate(tpl) {
  lsSetSafe(CHECKLIST_KEY, JSON.stringify(tpl));
}

// ── Medlesing ───────────────────────────────────────
function loadMedlesing() {
  try {
    var raw = localStorage.getItem(MEDLESING_KEY);
    if (raw) return JSON.parse(raw);
  } catch(e) { console.warn('PatentDesk: medlesingslisten kunne ikke leses', e && e.name); }
  return [];
}

function saveMedlesing(list) {
  lsSetSafe(MEDLESING_KEY, JSON.stringify(list));
}

function resetChecklistTemplate() {
  try { pdRemoveItem(CHECKLIST_KEY); } catch(e) { /* beste forsøk */ }
}

// Malen for OP-saker, lagret for seg (CHECKLIST_OP_KEY). Ugyldig eller
// manglende mal gir standardmalen.
function getOpChecklistTemplate() {
  return _customOpChecklistTemplate() || OP_CHECKLIST_DEFAULT;
}
function saveOpChecklistTemplate(tpl) {
  lsSetSafe(CHECKLIST_OP_KEY, JSON.stringify(tpl));
}
function resetOpChecklistTemplate() {
  try { pdRemoveItem(CHECKLIST_OP_KEY); } catch(e) { /* beste forsøk */ }
}

// ── Tema og visning ────────────────────────────────

// ── Drawer ─────────────────────────────────────────
function loadDrawerCollapsed()    { return localStorage.getItem('pt_drawer_collapsed') === '1'; }
function saveDrawerCollapsed(v)   { try { pdSetItem('pt_drawer_collapsed', v ? '1' : '0'); } catch(e) { /* bare et visningsvalg */ } }

// ── Saksdokumenter ─────────────────────────────────
function loadDocRoot() { return localStorage.getItem(DOC_ROOT_KEY) || DEFAULT_DOC_ROOT; }
function saveDocRoot(v) { lsSetSafe(DOC_ROOT_KEY, v); }

// ── Lenke til nye saker ────────────────────────────
// Siden der nye saker fordeles (f.eks. en SharePoint-side). Lenker som kopieres
// fra Teams har med seg sporingsparametere (og e-postadressen i ovuser) som
// utløper; de fjernes, mens andre parametere beholdes i tilfelle siden trenger dem.
var CASE_SOURCE_TRACKING_PARAMS = ['teamscid', 'or', 'ct', 'xsdata', 'sdata', 'ovuser', 'clickparams'];
var CASE_SOURCE_LABEL_MAX = 40;

// '' = ingen lenke, null = ugyldig (bare https:// godtas)
function normalizeCaseSourceUrl(v) {
  var s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (!/^https:\/\/[^\s\/?#]+/i.test(s)) return null;
  var hash = '', query = '';
  var hi = s.indexOf('#');
  if (hi !== -1) { hash = s.slice(hi); s = s.slice(0, hi); }
  var qi = s.indexOf('?');
  if (qi !== -1) { query = s.slice(qi + 1); s = s.slice(0, qi); }
  var kept = query.split('&').filter(function(p) {
    if (!p) return false;
    var k = p.split('=')[0];
    try { k = decodeURIComponent(k); } catch(e) { /* ugyldig koding: behold nøkkelen som den er */ }
    return CASE_SOURCE_TRACKING_PARAMS.indexOf(k.toLowerCase()) === -1;
  });
  return (s + (kept.length ? '?' + kept.join('&') : '') + hash).replace(/ /g, '%20');
}
function normalizeCaseSource(o) {
  o = (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  return {
    url:   normalizeCaseSourceUrl(o.url) || '',
    label: (typeof o.label === 'string' ? o.label.trim() : '').slice(0, CASE_SOURCE_LABEL_MAX)
  };
}
function caseSourceTitle(src) {
  return 'Åpne ' + (src.label || 'siden med nye saker');
}
function loadCaseSource() {
  try { return normalizeCaseSource(JSON.parse(localStorage.getItem(CASE_SOURCE_KEY))); }
  catch(e) { return normalizeCaseSource(null); }
}
function saveCaseSource(v) { lsSetSafe(CASE_SOURCE_KEY, JSON.stringify(v)); }

// Trim, drop trailing slashes, normalize "/" to "\" — root is always joined Windows-style
function _docRootNormalize(v) {
  return (v || '').trim().replace(/[\\\/]+$/, '').replace(/\//g, '\\');
}
function _docRootJoin(root, caseNumber, file) {
  return _docRootNormalize(root) + '\\' + caseNumber + '\\' + file;
}
// Åpnet via den lokale serveren (Start-Apper.ps1)? Da stopper nettleseren
// file:///-lenker, og dokumentene hentes i stedet fra serverens /docs/-adresse.
function _docServedLocally(loc) {
  return !!loc && /^https?:$/.test(loc.protocol) && loc.hostname === 'localhost';
}
// Lenke til et saksdokument. loc er window.location (utelatt = file:///-lenke).
// Serveren får dokumentroten fra Innstillinger med i lenken, så mappen bare
// stilles inn ett sted.
function _docFileUrl(root, caseNumber, name, loc) {
  var file = _fileResolvedName(name);
  if (_docServedLocally(loc)) {
    return loc.origin + '/docs?root=' + encodeURIComponent(_docRootNormalize(root)) +
      '&case=' + encodeURIComponent(caseNumber) + '&file=' + encodeURIComponent(file);
  }
  return 'file:///' + _docRootJoin(root, caseNumber, file).replace(/\\/g, '/');
}
function _fileHasExt(name) {
  return /\.[a-zA-Z0-9]+$/.test(name || '');
}
function _fileResolvedName(name) {
  name = name || '';
  return _fileHasExt(name) ? name : (name + '.pdf');
}
function _fileDisplayName(name) {
  return _fileResolvedName(name).replace(/\.pdf$/i, '');
}
// Visningsnavnet (label) er bare det som står i listen. Lenken, «Kopier sti»
// og «Åpne alle» bruker alltid filnavnet (name). Ren — se test/fileLabel.test.js.
var FILE_LABEL_MAX = 80;
function fileListLabel(f) {
  var label = (f && typeof f.label === 'string') ? f.label.trim() : '';
  return label || _fileDisplayName(f && f.name);
}
function _fileLabelClean(v) {
  return sanitizeText(String(v == null ? '' : v)).trim().slice(0, FILE_LABEL_MAX);
}
// Ny filpost etter redigering. Tomt filnavn beholder det gamle; tomt
// visningsnavn fjerner feltet, så filnavnet vises igjen. Filnavnet kuttes
// aldri: et langt navn fra en import må fortsatt peke på filen.
function applyFileEdit(file, name, label) {
  var n = sanitizeText(String(name == null ? '' : name)).trim();
  var l = _fileLabelClean(label);
  var out = { name: n || file.name };
  if (l) out.label = l;
  return out;
}
// Import: visningsnavnet er fri tekst fra filen og får samme form som appen
// selv skriver (tekst, renset, maks lengde, ellers fjernet). Resten er som før.
function normalizeImportFiles(files) {
  if (!Array.isArray(files)) return files;
  return files.map(function(f) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return f;
    var copy = {};
    Object.keys(f).forEach(function(k) { if (k !== '__proto__') copy[k] = f[k]; });
    if (Object.prototype.hasOwnProperty.call(f, 'label')) {
      var l = typeof f.label === 'string' ? _fileLabelClean(f.label) : '';
      if (l) copy.label = l; else delete copy.label;
    }
    return copy;
  });
}
// ── Saksmappen på disk ─────────────────────────────
// Den lokale serveren lister filene i saksmappen (/docs/list). Svaret
// sammenlignes med fillisten på saken: nye filer legges til, og filer i listen
// som ikke finnes på disk merkes «mangler» (aldri slettet). Rene funksjoner —
// se test/folderSync.test.js.
var FOLDER_LIST_MAX = 500;

// Navnet slik filer sammenlignes: uten forskjell på store/små bokstaver og
// skråstrek, og et navn uten endelse betyr .pdf (som i fillisten).
function folderFileKey(name) {
  return _fileResolvedName(String(name)).replace(/\\/g, '/').toLowerCase();
}

// Serverens svar til { exists, files } med bare trygge, enkle filnavn, eller
// null hvis det ikke har forventet form. Navnene kommer fra disk, så de
// renses på samme måte som resten av det som havner i fillisten.
function normalizeFolderListing(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.exists !== 'boolean' || !Array.isArray(raw.files)) return null;
  var out = [], seen = {};
  raw.files.forEach(function(n) {
    if (typeof n !== 'string' || out.length >= FOLDER_LIST_MAX) return;
    // Bare slutten trimmes: et mellomrom først er en del av filnavnet i Windows
    var name = sanitizeText(n).replace(/\\/g, '/').replace(/\s+$/, '');
    if (!name || name.length > 200 || name.charAt(0) === '/' || name.indexOf(':') !== -1) return;
    var segs = name.split('/');
    // Én mappe ned, som serveren leser; ingen tomme, «.»- eller «..»-ledd
    if (segs.length > 2 || segs.some(function(seg) { return seg === '..' || seg === '.' || seg === ''; })) return;
    var key = folderFileKey(name);
    if (seen[key]) return;
    seen[key] = true;
    out.push(name);
  });
  return { exists: raw.exists, files: out };
}

function _folderKeys(names) {
  var keys = {};
  (Array.isArray(names) ? names : []).forEach(function(n) {
    if (typeof n === 'string') keys[folderFileKey(n)] = true;
  });
  return keys;
}
function _registeredName(f) {
  return (f && typeof f === 'object' && typeof f.name === 'string') ? f.name : null;
}

// Filene på disk som ikke står i fillisten, i mappens rekkefølge.
function folderFilesToAdd(files, listed) {
  var have = _folderKeys((Array.isArray(files) ? files : []).map(_registeredName));
  var out = [];
  (Array.isArray(listed) ? listed : []).forEach(function(n) {
    if (typeof n !== 'string') return;
    var key = folderFileKey(n);
    if (have[key]) return;
    have[key] = true;
    out.push(n);
  });
  return out;
}

// Plassen til filene i fillisten som ikke finnes på disk.
function missingFileIndexes(files, listed) {
  var onDisk = _folderKeys(listed);
  var out = [];
  (Array.isArray(files) ? files : []).forEach(function(f, i) {
    var n = _registeredName(f);
    if (n !== null && !onDisk[folderFileKey(n)]) out.push(i);
  });
  return out;
}

// ── Saksmappen uten server: nettleserens mappevelger ─
// Uten den lokale serveren kan nettleseren lese saksmappen selv
// (File System Access, bare Chrome/Edge). Brukeren velger dokumentroten én
// gang; svaret får samme form som serverens /docs/list og går gjennom de
// samme funksjonene (normalizeFolderListing, folderFilesToAdd). Rene
// funksjoner og løfter uten DOM — se test/folderPicker.test.js.

// Samme filtyper som serveren ($docTypes i Start-Apper.ps1).
var FOLDER_DOC_EXTS = ['.pdf', '.doc', '.docx', '.odt', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.csv', '.png', '.jpg', '.jpeg'];

// 'server' når appen åpnes via den lokale serveren, 'picker' når nettleseren
// kan lese mappen selv, ellers 'none' (ingen mappesynk).
function docFolderSyncMode(serverUp, pickerOk) {
  return serverUp ? 'server' : (pickerOk ? 'picker' : 'none');
}
function folderPickerSupported(win) {
  return !!win && typeof win.showDirectoryPicker === 'function' && win.isSecureContext !== false;
}

// Knappen «Velg mappe» / «Synk mappe». Bare i mappevelger-modus. Saken synkes
// av seg selv først når tillatelsen allerede er gitt; nettleseren åpner aldri
// en tillatelsesdialog av at en sak åpnes, bare av et klikk.
function folderSyncButton(mode, hasHandle, granted) {
  if (mode !== 'picker') return { visible: false, label: '', autoSync: false };
  return { visible: true, label: hasHandle ? 'Synk mappe' : 'Velg mappe', autoSync: !!(hasHandle && granted) };
}

// Som serveren: ikke midlertidige (~$) eller skjulte (.) filer, og bare kjente filtyper.
function folderEntryAccepted(name) {
  name = String(name == null ? '' : name);
  if (name.indexOf('~$') === 0 || name.charAt(0) === '.') return false;
  var m = /\.[a-zA-Z0-9]+$/.exec(name);
  return !!m && FOLDER_DOC_EXTS.indexOf(m[0].toLowerCase()) >= 0;
}

// Saksnummeret som mappenavn, delt på / og \ som serveren gjør. Tomt navn,
// «.» og «..» avvises, så vi aldri forlater dokumentroten.
function folderCaseParts(caseNumber) {
  if (caseNumber == null) return null;
  var parts = String(caseNumber).split(/[\\/]/).filter(function(p) { return p !== ''; });
  if (!parts.length) return null;
  for (var i = 0; i < parts.length; i++) {
    if (!parts[i].trim() || parts[i] === '.' || parts[i] === '..') return null;
  }
  return parts;
}

function _sortedByName(list) {
  return list.slice().sort(function(a, b) {
    var x = a.name.toLowerCase(), y = b.name.toLowerCase();
    return x < y ? -1 : (x > y ? 1 : 0);
  });
}

// Alle oppføringene i en mappe (FileSystemDirectoryHandle.values()).
function _collectDirEntries(dirHandle) {
  return new Promise(function(resolve, reject) {
    var out = [], it;
    try { it = dirHandle.values(); } catch (e) { reject(e); return; }
    (function step() {
      it.next().then(function(r) {
        if (r.done) { resolve(out); return; }
        out.push(r.value);
        step();
      }, reject);
    })();
  });
}

// Filene i saksmappen, på samme form som serverens /docs/list:
// { exists, files } med relative navn og /. Mappen selv først, så én
// undermappe ned (sortert på navn), høyst FOLDER_LIST_MAX filer.
// null når mappen ikke kan leses (tillatelse mistet, ugyldig saksnummer):
// det skal aldri bli til «saksmappen mangler».
function readCaseFolder(rootHandle, caseNumber) {
  var parts = folderCaseParts(caseNumber);
  if (!rootHandle || !parts) return Promise.resolve(null);
  function walk(h, i) {
    if (i >= parts.length) return Promise.resolve(h);
    return Promise.resolve().then(function() { return h.getDirectoryHandle(parts[i]); })
      .then(function(next) { return walk(next, i + 1); });
  }
  function read(caseDir) {
    var files = [];
    return _collectDirEntries(caseDir).then(function(entries) {
      _sortedByName(entries.filter(function(e) { return e.kind === 'file' && folderEntryAccepted(e.name); }))
        .forEach(function(e) { files.push(e.name); });
      var subs = _sortedByName(entries.filter(function(e) { return e.kind === 'directory'; }));
      return subs.reduce(function(chain, sub) {
        return chain.then(function() {
          if (files.length >= FOLDER_LIST_MAX) return null;
          return _collectDirEntries(sub).then(function(se) {
            _sortedByName(se.filter(function(e) { return e.kind === 'file' && folderEntryAccepted(e.name); }))
              .forEach(function(e) { files.push(sub.name + '/' + e.name); });
          }, function() { /* én utilgjengelig undermappe stopper ikke resten */ });
        });
      }, Promise.resolve());
    }).then(function() { return { exists: true, files: files.slice(0, FOLDER_LIST_MAX) }; });
  }
  return walk(rootHandle, 0).then(function(caseDir) {
    return read(caseDir).catch(function() { return null; });
  }, function(e) {
    return (e && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError')) ? { exists: false, files: [] } : null;
  });
}

// Én fil i saksmappen (relName som i listen: «fil.xlsx» eller «undermappe/fil.xlsx»)
// som Uint8Array. Avviser når navnet er utrygt, filen mangler eller er større
// enn maxBytes (melding 'tooBig'), så ingenting stort leses inn ved en feil.
function readCaseFile(rootHandle, caseNumber, relName, maxBytes) {
  var parts = folderCaseParts(caseNumber);
  var segs = String(relName == null ? '' : relName).split('/');
  var bad = segs.length > 2 || segs.some(function(s) { return !s || s === '.' || s === '..' || s.indexOf('\\') !== -1; });
  if (!rootHandle || !parts || bad) return Promise.reject(new Error('invalid'));
  var dirs = parts.concat(segs.slice(0, -1));
  function walk(h, i) {
    if (i >= dirs.length) return Promise.resolve(h);
    return Promise.resolve().then(function() { return h.getDirectoryHandle(dirs[i]); })
      .then(function(next) { return walk(next, i + 1); });
  }
  return walk(rootHandle, 0).then(function(d) { return d.getFileHandle(segs[segs.length - 1]); })
    .then(function(fh) { return fh.getFile(); })
    .then(function(f) {
      if (maxBytes && f.size > maxBytes) throw new Error('tooBig');
      return f.arrayBuffer();
    }).then(function(buf) { return new Uint8Array(buf); });
}

// Har vi lesetilgang til den lagrede mappen? ask = true åpner nettleserens
// tillatelsesdialog (må skje i et klikk); ellers spørres det bare stille.
function folderPermissionGranted(handle, ask) {
  if (!handle || typeof handle.queryPermission !== 'function') return Promise.resolve(false);
  return Promise.resolve().then(function() { return handle.queryPermission({ mode: 'read' }); }).then(function(s) {
    if (s === 'granted') return true;
    if (!ask || typeof handle.requestPermission !== 'function') return false;
    return Promise.resolve(handle.requestPermission({ mode: 'read' })).then(function(r) { return r === 'granted'; });
  }).catch(function() { return false; });
}

function _fileExt(name) {
  var m = _fileResolvedName(name).match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toLowerCase() : '';
}
function _fileIsPdf(name) {
  return _fileExt(name) === 'pdf';
}
function _fileIsMd(name) {
  return _fileExt(name) === 'md';
}
function _fileIsDocx(name) {
  return _fileExt(name) === 'docx';
}
// Filer som appen selv viser formatert: Markdown (04b-markdown.js) og Word (04c-docx.js).
function _fileIsFormatted(name) {
  return _fileIsMd(name) || _fileIsDocx(name);
}
// Filer som kan vises i et dokumentpanel: PDF, Markdown og Word.
function _fileIsPaneDoc(name) {
  return _fileIsPdf(name) || _fileIsFormatted(name);
}
function _fileIcon(name) {
  switch (_fileExt(name)) {
    case 'pdf': return '📄';
    case 'doc': case 'docx': case 'odt': return '📝';
    case 'xls': case 'xlsx': case 'csv': return '📊';
    case 'ppt': case 'pptx': return '📽️';
    case 'png': case 'jpg': case 'jpeg': case 'gif': case 'bmp': case 'svg': return '🖼️';
    case 'zip': case 'rar': case '7z': return '🗄️';
    case 'txt': case 'md': return '📃';
    default: return '📎';
  }
}
function _docRootPreviewHtml(root) {
  var path = _docRootJoin(root || DEFAULT_DOC_ROOT, 'NO20240001', 'Claims.pdf');
  return 'Eksempel: <code>' + path + '</code>';
}

// ── Onboarding ─────────────────────────────────────
function loadUserName()  { return localStorage.getItem(USER_NAME_KEY) || ''; }
function saveUserName(v) { lsSetSafe(USER_NAME_KEY, v); }

// ── Slett all data ─────────────────────────────────
// Alle appens nøkler begynner på pt_, så alt med det prefikset slettes — også
// nøkler som legges til senere, uten at noen må huske å føre dem opp her.
// Unntaket er bokføringen for sikkerhetskopi og datamappe: den beskriver
// mappen og kopiene, ikke dataene, og uten den ville neste oppstart tolket
// en tom nettleser som ny og hentet alt tilbake fra arbeidsfilen.
// scope 'browser' (standard): bare nettleseren tømmes og datamappen kobles fra.
// Da glemmes også stempelet for arbeidsfilen, så en senere ny tilkobling til
// samme mappe aldri tolker filen som urørt og skriver den tomme nettleseren
// over den. scope 'file': arbeidsfilen tømmes også.
// pt_writer (skrivermerket) beholdes også, ellers ville gjerdet mot en
// frosset gammel skriver være av resten av økten.
var DELETE_ALL_KEEP_KEYS = ['pt_backup_enabled', 'pt_backup_last', 'pt_backup_last_file_date',
  'pt_saved_at', 'pt_workfile_last', 'pt_workfile_synced', 'pt_writer'];
var DELETE_ALL_FORGET_WITH_FOLDER = ['pt_workfile_last', 'pt_workfile_synced'];

// Ren funksjon — se test/dataIntegrity.test.js.
function keysForDeleteAll(keys, scope) {
  var keep = scope === 'file' ? DELETE_ALL_KEEP_KEYS : DELETE_ALL_KEEP_KEYS.filter(function(k) {
    return DELETE_ALL_FORGET_WITH_FOLDER.indexOf(k) === -1;
  });
  return keys.filter(function(k) {
    return typeof k === 'string' && k.indexOf('pt_') === 0 && keep.indexOf(k) === -1;
  });
}

function deleteAllData(scope) {
  var keys = [];
  try { for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); } catch(e) { console.warn('PatentDesk: kunne ikke liste lagrede nøkler før sletting', e && e.name); }
  var failed = 0, firstErr = null;
  keysForDeleteAll(keys, scope).forEach(function(k) { try { pdRemoveItem(k); } catch(e) { failed++; if (!firstErr) firstErr = e && e.name; } });
  if (failed) console.warn('PatentDesk: ' + failed + ' nøkler kunne ikke slettes', firstErr);
  _cpcResetState();
}

// ── Import-validering ──────────────────────────────
var VALID_IMPORT_STATUSES = { ny:1, viderebehandling:1, fristarkiv:1, avsluttet:1 };
// En OP-sak har en OP-fase eller er avsluttet; ingen andre saker har OP-faser.
function _validateImportCase(c) {
  if (!c || typeof c !== 'object') return false;
  if (typeof c.id !== 'string' || !c.id.trim()) return false;
  if (typeof c.caseNumber !== 'string' || !c.caseNumber.trim()) return false;
  if (typeof c.dueDate !== 'string') return false;
  if (typeof c.title !== 'string') return false;
  if (isOpCase(c)) return c.status === 'avsluttet' || !!opPhase(c.status);
  if (!VALID_IMPORT_STATUSES[c.status]) return false;
  return true;
}

// ── Migrer sak-cases-array ─────────────────────────
function migrateCases(arr) {
  return arr.map(function(raw) {
    var n = Object.assign({}, raw, { dueDate: raw.dueDate ? parseDate(raw.dueDate) : '' });
    var hist = Array.isArray(n.history) ? n.history : [];
    if (!hist.length) {
      var seed = (n.createdAt && n.createdAt.indexOf('T') > -1)
        ? n.createdAt
        : (n.createdAt || n.dueDate || new Date().toISOString()).replace(/T.*/, '') + 'T00:00:00.000Z';
      hist = [{ status: 'ny', date: seed }];
    }
    // Migrer oppdrag: status='oppdrag' er nå ugyldig — normalize til 'ny'
    if (n.type === 'oppdrag' && n.status === 'oppdrag') n.status = 'ny';
    var out = {
      id:         n.id          || uid(),
      caseNumber: n.caseNumber  || '',
      status:     n.status      || 'ny',
      dueDate:    n.dueDate     || '',
      title:      n.title       || '',
      notes:      sanitizeText(n.notes  || ''),
      tags:       n.tags        || '',
      createdAt:  n.createdAt   || n.dueDate || new Date().toISOString(),
      history:    hist,
      type:       n.type        || 'sak',
      duration:   n.duration    || null,
      caseBuffer: n.caseBuffer  != null ? n.caseBuffer : null,
      outcome:    normaliseOutcome(n.status || 'ny', n.outcome)
    };
    // OP-saker: saksdataene normaliseres; søknadens utfall gjelder ikke
    if (out.type === 'op') {
      out.op = normalizeOp(n.op);
      out.outcome = null;
    }
    // «Ikke fordelt» tas bare med når det er satt, så andre saker er uendret
    if (n.unassigned === true && out.type !== 'op') {
      out.unassigned = true;
      out.unassignedSince = typeof n.unassignedSince === 'string' ? n.unassignedSince : null;
    }
    // «Prioritet fra annen søknad» tas også bare med når det er satt
    if (n.hasPriority === true && isApplication(out)) out.hasPriority = true;
    return out;
  });
}

function loadCases() {
  try { return migrateCases((JSON.parse(localStorage.getItem(STORAGE_KEY)) || []).map(decodeCase)); }
  catch(e) { return []; }
}

function saveCases() {
  lsSetSafe(STORAGE_KEY, JSON.stringify(cases.map(encodeCase)));
}

function loadStats() {
  try { return JSON.parse(localStorage.getItem(STATS_KEY)) || { log:[] }; }
  catch(e) { return { log:[] }; }
}

function saveStats() {
  lsSetSafe(STATS_KEY, JSON.stringify(stats));
}

function loadVacations() {
  try { return JSON.parse(localStorage.getItem(VACATION_KEY)) || []; }
  catch(e) { return []; }
}
function saveVacations() {
  lsSetSafe(VACATION_KEY, JSON.stringify(vacations));
}
function loadGoal() {
  var v = parseInt(localStorage.getItem(GOAL_KEY), 10);
  return isNaN(v) ? 0 : v;
}
function saveGoal(val) {
  lsSetSafe(GOAL_KEY, String(val));
}
function loadBeleggHorizon() {
  var v = parseInt(localStorage.getItem(BELEGG_KEY), 10);
  return [30, 60, 90].indexOf(v) !== -1 ? v : 60;
}
function saveBeleggHorizon(val) {
  lsSetSafe(BELEGG_KEY, String(val));
}
// normalizeBeleggCounts: bryterne for hva som teller i belegget. Bare ekte
// true/false tas med; alt annet gir standardverdien. Ren funksjon — se
// test/beleggCounts.test.js.
function normalizeBeleggCounts(raw) {
  var src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  var out = {};
  Object.keys(BELEGG_COUNTS_DEFAULTS).forEach(function(k) {
    out[k] = typeof src[k] === 'boolean' ? src[k] : BELEGG_COUNTS_DEFAULTS[k];
  });
  return out;
}
function loadBeleggCounts() {
  var raw = null;
  try { raw = JSON.parse(localStorage.getItem(BELEGG_COUNTS_KEY)); } catch(e) { console.warn('PatentDesk: belegg-bryterne kunne ikke leses; bruker standard', e && e.name); }
  return normalizeBeleggCounts(raw);
}
function saveBeleggCounts(bc) {
  lsSetSafe(BELEGG_COUNTS_KEY, JSON.stringify(normalizeBeleggCounts(bc)));
}
// Standardbuffer per type. Finnes ikke den nye nøkkelen ennå, brukes den gamle
// globale bufferen for begge typene, så oppgraderingen ikke flytter noen frister.
function loadTypeBuffers() {
  var raw = null, legacy;
  try { raw = JSON.parse(localStorage.getItem(TYPE_BUFFER_KEY)); } catch(e) { console.warn('PatentDesk: typebuffere kunne ikke leses; bruker standard', e && e.name); }
  if (!raw) {
    var v = parseInt(localStorage.getItem(BUFFER_KEY), 10);
    if (!isNaN(v)) legacy = v;
  }
  return normalizeTypeBuffers(raw, legacy);
}
function saveTypeBuffers(b) {
  lsSetSafe(TYPE_BUFFER_KEY, JSON.stringify(b));
}
function loadWorkWindows() {
  var raw = null;
  try { raw = JSON.parse(localStorage.getItem(WORK_WINDOW_KEY)); } catch(e) { console.warn('PatentDesk: arbeidsvinduer kunne ikke leses; bruker standard', e && e.name); }
  // Engangsoppgradering fra kalenderdager (se migrateWorkWindowsToWorkdays).
  // Flagget hindrer at en 14 brukeren velger senere, blir gjort om igjen.
  try {
    if (localStorage.getItem(WORK_WINDOW_UNIT_KEY) !== 'workdays') {
      var migrated = migrateWorkWindowsToWorkdays(raw);
      if (migrated !== raw) { raw = migrated; pdSetItem(WORK_WINDOW_KEY, JSON.stringify(raw)); }
      pdSetItem(WORK_WINDOW_UNIT_KEY, 'workdays');
    }
  } catch(e) { if (e && e.name === 'QuotaExceededError') showStorageFull(); else console.warn('PatentDesk: arbeidsvinduer ble ikke lagret som arbeidsdager', e && e.name); }
  return normalizeWorkWindows(raw);
}
function saveWorkWindows(w) {
  lsSetSafe(WORK_WINDOW_KEY, JSON.stringify(w));
}
function loadDeadlines() {
  var raw = null;
  try { raw = JSON.parse(localStorage.getItem(DEADLINES_KEY)); } catch(e) { console.warn('PatentDesk: fristinnstillinger kunne ikke leses; bruker standard', e && e.name); }
  return normalizeDeadlines(raw);
}
function saveDeadlines(d) {
  lsSetSafe(DEADLINES_KEY, JSON.stringify(d));
}
function loadOpPlan() {
  var raw = null;
  try { raw = JSON.parse(localStorage.getItem(OP_PLAN_KEY)); } catch(e) { console.warn('PatentDesk: OP-planen kunne ikke leses; bruker standard', e && e.name); }
  return normalizeOpPlan(raw);
}
function saveOpPlan(p) {
  lsSetSafe(OP_PLAN_KEY, JSON.stringify(p));
}
function loadHomeDeadlineFilter() {
  try { return normalizeHomeDeadlineFilter(JSON.parse(localStorage.getItem(HOME_DEADLINE_KEY))); }
  catch(e) { return defaultHomeDeadlineFilter(); }
}
// ── Fargepalett ───────────────────────────────────
// Ren funksjon — se test/palettes.test.js. Ukjente verdier gir Standard.
function normalizePalette(id) {
  for (var i = 0; i < PALETTES.length; i++) if (PALETTES[i].id === id) return id;
  return 'standard';
}
function loadPalette() {
  try { return normalizePalette(localStorage.getItem(PALETTE_KEY)); } catch(e) { return 'standard'; }
}
function savePalette(id) {
  lsSetSafe(PALETTE_KEY, normalizePalette(id));
}

function saveHomeDeadlineFilter(f) {
  lsSetSafe(HOME_DEADLINE_KEY, JSON.stringify(f));
}
function loadDocLayout() {
  try { return normalizeDocLayout(JSON.parse(localStorage.getItem(DOC_LAYOUT_KEY))); }
  catch(e) { return defaultDocLayout(); }
}
function saveDocLayout(l) {
  lsSetSafe(DOC_LAYOUT_KEY, JSON.stringify(l));
}
function loadTlView() {
  try { return normalizeTlView(JSON.parse(localStorage.getItem(TL_VIEW_KEY))); }
  catch(e) { return normalizeTlView(null); }
}
// Lagrer tidslinjevisningen etter hver endring av horisont, akse eller
// sakstyper, så den er som du forlot den neste gang appen åpnes.
function saveTlView() {
  lsSetSafe(TL_VIEW_KEY, JSON.stringify(tlViewFromConfig(_tlConfig)));
}
function loadActiveCase() {
  try { return normalizeActiveCase(JSON.parse(localStorage.getItem(ACTIVE_CASE_KEY))); }
  catch(e) { return null; }
}
function loadUnassignedReminder() {
  var raw = null;
  try { raw = localStorage.getItem(UNASSIGNED_REMINDER_KEY); } catch(e) { /* bare en påminnelse */ }
  return normalizeUnassignedReminder(raw === null ? null : Number(raw));
}
function saveUnassignedReminder(days) {
  lsSetSafe(UNASSIGNED_REMINDER_KEY, String(days));
}
function saveActiveCase(mark) {
  if (mark) lsSetSafe(ACTIVE_CASE_KEY, JSON.stringify(mark));
  else { try { pdRemoveItem(ACTIVE_CASE_KEY); } catch(e) { /* beste forsøk */ } }
}
function loadMedleserList() {
  try { return normalizeMedleserList(JSON.parse(localStorage.getItem(MEDLESERE_KEY))); }
  catch(e) { return []; }
}
function saveMedleserList(list) { lsSetSafe(MEDLESERE_KEY, JSON.stringify(list)); }
function loadMedlLog() {
  try { return normalizeMedlLog(JSON.parse(localStorage.getItem(MEDL_LOG_KEY))); }
  catch(e) { return []; }
}
function saveMedlLog(log) { lsSetSafe(MEDL_LOG_KEY, JSON.stringify(log)); }
// Standard fristbuffer per sakstype (Innstillinger → Standard per sakstype).
// Bare Ny og Viderebehandling har buffer: oppdrag bruker alltid faktisk frist,
// og i Fristarkiv er fristen søkerens. Kan overstyres per sak (caseBuffer).
var TYPE_BUFFER_DEFAULTS = { ny: 0, viderebehandling: 0 };
var TYPE_BUFFER_MAX = 90;

// normalizeTypeBuffers: et fullstendig sett bufferverdier fra lagrede eller
// importerte innstillinger. Hver type valideres for seg. legacy er den gamle
// globale fristbufferen (før v4.30.0): den fyller typene som mangler, slik at
// en oppgradering ikke endrer noen frister.
function normalizeTypeBuffers(raw, legacy) {
  var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  var valid = function(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= TYPE_BUFFER_MAX; };
  var out = {};
  Object.keys(TYPE_BUFFER_DEFAULTS).forEach(function(k) {
    out[k] = valid(src[k]) ? Math.floor(src[k])
           : valid(legacy)  ? Math.floor(legacy)
           : TYPE_BUFFER_DEFAULTS[k];
  });
  return out;
}

// typeBufferFor: standardbufferen for sakens type (Ny når saken mangler).
function typeBufferFor(c) {
  if (isOpCase(c)) return 0;
  return (c && c.status === 'viderebehandling') ? typeBuffers.viderebehandling : typeBuffers.ny;
}

// bufferDaysFor: bufferen som faktisk gjelder for saken — egen buffer om den
// har en, ellers standarden for typen, og 0 der buffer ikke gjelder. Negativ
// buffer (utsatt) gjelder bare der saken kan utsettes (canPostpone).
function bufferDaysFor(c) {
  if (!bufferAppliesTo(c)) return 0;
  var b = (c && c.caseBuffer != null) ? c.caseBuffer : typeBufferFor(c);
  if (b < 0 && !canPostpone(c)) return 0;
  // Ny: aldri påbegynt mer enn 3 måneder før fristen — også for lagret
  // buffer og standardbufferen. Lagrede data endres ikke.
  if (b > 0 && c && c.status === 'ny') b = Math.min(b, maxBufferFor(c));
  return b;
}

// bufferAppliesTo: om fristbufferen — standard eller per sak — skal gjelde for en
// sak. Oppdrag viser alltid faktisk frist. Det samme gjør saker i Fristarkiv:
// der er poenget nettopp å forholde seg til den reelle fristen, så verken den
// globale bufferen eller en per-sak-buffer trekkes fra.
function bufferAppliesTo(c) {
  if (!c) return true;
  // OP-saker: bare Avgjørelse kan planlegges tidligere
  if (isOpCase(c)) return c.status === 'op_avgjorelse';
  if (!isApplication(c)) return false;
  if (c.status === 'fristarkiv') return false;
  return true;
}
// getEffectiveDueDate: returnerer dueDate forskøvet med buffer dager tidligere.
// Brukes overalt utad unntatt inne i saksdetaljvisning og fristarkiv.
// Saker bufferen ikke gjelder for (se bufferAppliesTo) viser faktisk frist.
function getEffectiveDueDate(dueDateStr, caseObj) {
  if (!dueDateStr) return dueDateStr;
  if (!bufferAppliesTo(caseObj)) return dueDateStr;
  var buf = bufferDaysFor(caseObj);
  if (buf === 0) return dueDateStr;
  var d = new Date(dueDateStr + 'T00:00:00');
  d.setDate(d.getDate() - buf);
  return isoLocalDate(d);
}
// isoLocalDate: datoen som 'YYYY-MM-DD' i lokal tid. toISOString() gir
// UTC-datoen, og i Norge er lokal midnatt fortsatt gårsdagen i UTC — datoen
// ville glippet én dag bakover.
// addDaysLocal: n kalenderdager etter d, ved lokal midnatt. Å legge til
// n * 86400000 ms bommer med én dag etter overgangen fra sommertid, når et
// døgn har 25 timer. Ren funksjon — se test/dst.test.js.
function addDaysLocal(d, n) {
  var r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() + n);
  return r;
}
function isoLocalDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// effDueFor: returns the effective due date for a case object.
// Oppdrag and cases in Fristarkiv always use their actual dueDate; other cases
// get the buffer-adjusted date.
function effDueFor(c) {
  return getEffectiveDueDate(c ? c.dueDate : '', c);
}

// Utsatt sak (myk frist). Fristen for å behandle søkerens svar er mykere enn
// for nye søknader og oppdrag, så en viderebehandling kan legges etter fristen
// i arbeidsplanen — en negativ buffer. Ny kan også gjøres myk (canPostpone). Fristen flytter seg ikke: saken er
// forfalt fra den faktiske fristen (deadlineFor). Bjelken og belegget følger
// planen (effDueFor), som for enhver annen sak, så en utsettelse koster ikke
// noe ekstra; straffen for forfalt kommer først når planen er passert.
// Rene funksjoner — se test/postpone.test.js.
// Dager etter fristen før dra-brikken varsler. Det er bare et varsel; det er
// ingen grense for hvor langt en sak kan utsettes.
var POSTPONE_WARN_DAYS = 14;

// Hvilke typer som har myk frist, står i planinnstillingene (planRules,
// Innstillinger → Standard per sakstype). Uten dem gjelder det som var før:
// bare Viderebehandling. Oppdrag og OP-saker kan aldri utsettes.
function canPostpone(c) {
  if (!c || c.type === 'oppdrag' || isOpCase(c)) return false;
  if (isPrioritySoft(c)) return true;
  var soft = (typeof planRules !== 'undefined' && planRules && planRules.soft) || {};
  if (c.status === 'viderebehandling') return soft.viderebehandling !== false;
  if (c.status === 'ny') return soft.ny === true;
  return false;
}

// minBufferFor: den minste bufferen saken kan dras eller settes til.
function minBufferFor(c) {
  return canPostpone(c) ? -Infinity : 0;
}

// maxBufferFor: den største bufferen saken kan få. En Ny-sak kan ikke
// påbegynnes mer enn 3 kalendermåneder før fristen (planEarliestStart), så
// vinduets første arbeidsdag må ligge der eller senere. Andre typer: 90 dager.
// Ny med prioritet (isPrioritySoft): ingen grense — saken kan legges så tidlig
// du vil. Ren funksjon — se test/postpone.test.js og test/priorityCase.test.js.
function maxBufferFor(c, nonWorkday) {
  if (isPrioritySoft(c)) return Infinity;
  if (!c || !c.dueDate || c.type === 'oppdrag' || isOpCase(c) || c.status !== 'ny') return TYPE_BUFFER_MAX;
  nonWorkday = nonWorkday || isNonWorkday;
  var d = new Date(planEarliestStart(c.dueDate) + 'T00:00:00');
  var left = Math.max(1, workWindowDays(c));
  for (var i = 0; i < 400; i++) {
    if (!nonWorkday(d)) { left--; if (left === 0) break; }
    d.setDate(d.getDate() + 1);
  }
  var b = Math.round((new Date(c.dueDate + 'T00:00:00') - d) / 86400000);
  return Math.max(0, Math.min(TYPE_BUFFER_MAX, b));
}

// bufferLimitError: feilmeldingen i «Rediger sak» når en Ny-sak ville
// påbegynnes mer enn 3 måneder før fristen, ellers ''.
function bufferLimitError(c, buffer) {
  if (buffer == null || !c || c.status !== 'ny' || c.type === 'oppdrag' || isOpCase(c)) return '';
  var max = maxBufferFor(c);
  return buffer > max ? 'Bufferen kan være høyst ' + max + ' dager — en ny sak kan ikke påbegynnes mer enn 3 måneder før fristen.' : '';
}

// «Planlagt ferdig» i «Rediger sak»: datoen og bufferen er det samme tallet,
// regnet i kalenderdager fra fristen. Rene funksjoner — se test/priorityCase.test.js.
function plannedDateFromBuffer(due, buffer) {
  if (!due || buffer == null || !isFinite(buffer)) return '';
  return isoLocalDate(addDaysLocal(new Date(due + 'T00:00:00'), -buffer));
}
function bufferFromPlannedDate(due, planned) {
  if (!due || !planned) return null;
  return Math.round((new Date(due + 'T00:00:00') - new Date(planned + 'T00:00:00')) / 86400000);
}
// modalPlannedBuffer: leser datofeltet. Tomt felt eller ingen frist gir
// buffer null (bufferfeltet gjelder); en dato etter fristen godtas bare der
// saken kan utsettes (postponable).
function modalPlannedBuffer(due, raw, postponable) {
  var iso = filingDateFromInput(raw);
  if (iso === null) return { buffer: null, error: 'Ugyldig planlagt dato — bruk formatet åååå.mm.dd.' };
  if (!iso || !due) return { buffer: null, error: '' };
  var b = bufferFromPlannedDate(due, iso);
  if (b < 0 && !postponable) return { buffer: null, error: 'Planlagt dato kan ikke være etter fristen for denne saken.' };
  return { buffer: b, error: '' };
}

// postponedDaysFor: hvor mange dager etter fristen saken er planlagt, ellers 0.
function postponedDaysFor(c) {
  if (!canPostpone(c)) return 0;
  var b = bufferDaysFor(c);
  return b < 0 ? -b : 0;
}

// deadlineFor: datoen som avgjør om saken er forfalt, og som nedtellingen
// måles mot — den bufrede datoen som før, men den faktiske fristen for en
// utsatt sak.
function deadlineFor(c) {
  // OP: forfalt regnes fra fasens frist, selv om Avgjørelse er planlagt tidligere
  if (isOpCase(c)) return c.dueDate;
  return postponedDaysFor(c) > 0 ? c.dueDate : effDueFor(c);
}

// fristDisplayDate: datoen fristblokken viser. En avsluttet sak viser den
// faktiske fristen — bufferen er bare et planleggingsverktøy for åpne saker.
// Ren funksjon — se test/sakFristCountdown.test.js.
function fristDisplayDate(c) {
  return c.status === 'avsluttet' ? c.dueDate : deadlineFor(c);
}

// fristMetaMode: hvilken tilleggslinje fristblokken viser — 'postponed'
// (utsatt), 'buffer' (buffer trukket fra) eller '' (ingen). Avsluttet: ingen.
// Ren funksjon — se test/sakFristCountdown.test.js.
function fristMetaMode(c) {
  if (c.status === 'avsluttet') return '';
  if (postponedDaysFor(c) > 0) return 'postponed';
  if (c.type !== 'oppdrag' && effDueFor(c) !== c.dueDate) return 'buffer';
  return '';
}
// Hvem fristen tilhører avhenger av status, og det er den viktigste
// domeneregelen på sakssiden: i Fristarkiv er realitetsbrevet sendt, og datoen
// er søkerens frist til å svare oss — ikke vår egen. Den skilnaden skal stå
// skrevet i UI-et, ikke bare ligge i beleggberegningen.
// Rene funksjoner — se test/sakLayout.test.js.
function fristOwnerLabel(c) {
  if (!c || c.type === 'oppdrag') return 'Frist';
  if (isOpCase(c)) return c.status === 'op_svar' ? 'Patenthavers frist' : isOpWorkPhase(c) ? 'Din frist' : 'Frist';
  if (c.status === 'fristarkiv') return 'Søkers frist';
  if (c.status === 'ny' || c.status === 'viderebehandling') return 'Din frist';
  return 'Frist';
}

// Hvor lang tid som gjenstår, målt i den enheten fristen faktisk bruker.
// Arbeidsdager er saksbehandlerens målestokk; søkeren svarer etter kalenderen,
// og en forfalt frist er forfalt i kalenderdager uansett hvem den tilhørte.
// Ren funksjon — se test/sakFristCountdown.test.js.
function fristCountdownLabel(c, days, workDays) {
  var p = fristCountdownParts(c, days, workDays);
  return (p.num ? p.num + ' ' : '') + p.unit;
}

// Samme nedtelling delt i tall og enhet, så fristblokken kan vise tallet stort.
// num er tom når det ikke finnes noe tall å vise («i dag», «Avsluttet», «Utført»).
// Ren funksjon — se test/sakFristCountdown.test.js.
function fristCountdownParts(c, days, workDays) {
  // Avsluttet: arbeidet er gjort, så en passert frist er ikke overtid.
  if (c && c.status === 'avsluttet') return { num: '', unit: c.type === 'oppdrag' ? 'Utført' : 'Avsluttet' };
  if (days === 0) return { num: '', unit: 'i dag' };
  if (days < 0) {
    var over = Math.abs(days);
    return { num: String(over), unit: over === 1 ? 'dag på overtid' : 'dager på overtid' };
  }
  var ownDeadline = isOpWorkPhase(c) || (isApplication(c) &&
                    (c.status === 'ny' || c.status === 'viderebehandling'));
  if (ownDeadline) return { num: String(workDays), unit: workDays === 1 ? 'arbeidsdag igjen' : 'arbeidsdager igjen' };
  return { num: String(days), unit: days === 1 ? 'dag igjen' : 'dager igjen' };
}

function fristOwnerNote(c) {
  if (!c || c.type === 'oppdrag') return 'Avtalt frist for oppdraget.';
  if (isOpCase(c)) {
    if (c.status === 'op_svar') return 'Patenthavers svarfrist. Den koster deg ikke arbeid og teller ikke i belegget.';
    if (isOpWaitPhase(c)) return 'Frist i skriftvekslingen. Teller ikke i belegget.';
    if (isOpWorkPhase(c)) return 'Din frist for fasen. Teller i belegget. Kontroller mot SANT.';
    return '';
  }
  if (c.status === 'fristarkiv') {
    return 'Realitetsbrevet er sendt. Dette er søkerens frist til å svare oss — den koster deg ikke arbeid og teller ikke i belegget.';
  }
  if (c.status === 'ny')               return 'Din frist til å behandle søknaden. Teller i belegget.';
  if (c.status === 'viderebehandling') return 'Din frist til å behandle søkerens svar. Teller i belegget.';
  return '';
}

// caseBufferLabel: teksten i «Buffer (dager)»-feltet på sakssiden — bufferen som
// gjelder, og om den er sakens egen eller standarden for typen. Egen buffer
// fjernes ved statusbytte (statusChangePatch), så en sak i Fristarkiv har aldri
// noen.
function caseBufferLabel(c) {
  if (c && c.status === 'fristarkiv') return 'Ikke aktiv i Fristarkiv';
  var own = c && c.caseBuffer != null;
  var n = own ? c.caseBuffer : typeBufferFor(c);
  if (n < 0) return 'utsatt ' + (-n) + (n === -1 ? ' dag' : ' dager') + ' · egen';
  return n + (n === 1 ? ' dag' : ' dager') + (own ? ' · egen' : ' · standard');
}

// statusChangePatch: feltene som endres når en sak bytter status. Egen buffer
// gjelder fristen den ble satt for; når statusen endres er den fristen
// behandlet, så saken går tilbake til standarden for sin nye type. En sak som
// går videre, er din — «ikke fordelt» fjernes.
// Ren funksjon — se test/typeBuffers.test.js og test/unassigned.test.js.
// Kroken i CASE_STATUS_CHANGE: regner ut rundene etter overgangen og lagrer
// dem i pt_sak_{id} bare når de endres. Gir rundene før (for «Angre»), eller
// null når ingenting ble endret eller lagringen feilet (da varsles brukeren,
// og «Angre» skal ikke ta tilbake en skriving som aldri skjedde).
function applyRoundsTransition(theCase, fromStatus, toStatus, patch, respExtra) {
  var data = loadSakData(theCase.id);
  var before = roundsOf(data);
  var base = data || defaultSakData(0);
  var view = ensureClaims(Object.assign({}, base, { claims: Array.isArray(base.claims) ? base.claims.slice() : [] }));
  var after = roundsAfterTransition(before, {
    from: fromStatus, to: toStatus, isOppdrag: !isApplication(theCase),
    lettersAfter: lettersSent(patch.history), sakData: view, today: todayStr(),
    deadline: toStatus === 'fristarkiv' ? (patch.dueDate || theCase.dueDate || null) : null,
    response: respExtra
  });
  if (JSON.stringify(after) === JSON.stringify(before)) return null;
  var snapBefore = JSON.parse(JSON.stringify(before));
  base.rounds = after;
  if (!saveSakData(theCase.id, base)) {
    showToast('✗ Runden kunne ikke lagres – lagringsplassen er full', true);
    return null;
  }
  return snapBefore;
}

function statusChangePatch(toStatus, outcome, newDueDate) {
  var patch = { status: toStatus, outcome: normaliseOutcome(toStatus, outcome), caseBuffer: null,
                unassigned: false, unassignedSince: null };
  if (newDueDate) patch.dueDate = newDueDate;
  return patch;
}

// modalCaseBuffer: egen buffer fra «Rediger sak»-feltet. Byttes statusen i
// samme lagring, forkastes den gamle verdien som står igjen i feltet — bare en
// ny verdi skrevet inn nå beholdes. Fristarkiv har ingen buffer. Et negativt
// tall utsetter saken, og gjelder bare typer med myk frist (canPostpone);
// hasPriority er avkrysningen «Prioritet fra annen søknad» i dialogen.
// Ren funksjon — se test/autoplan.test.js og test/priorityCase.test.js.
function modalCaseBuffer(orig, newStatus, raw, hasPriority) {
  if (newStatus === 'fristarkiv') return null;
  var t = (raw == null ? '' : String(raw)).trim();
  var v = t === '' ? null : parseInt(t, 10) || 0;
  if (v !== null && v < 0 && !canPostpone({ type: orig ? orig.type : 'sak', status: newStatus, hasPriority: !!hasPriority })) v = 0;
  if (orig && orig.status !== newStatus && v === (orig.caseBuffer != null ? orig.caseBuffer : null)) return null;
  return v;
}

// Arbeidsvinduet en sak legger beslag på: antall arbeidsdager fram mot fristen
// der saken regnes som arbeid. Helger, røde dager og ferie telles ikke, så
// vinduet strekker seg bakover forbi dem (se workWindowStart). Standardverdier
// per sakstype; brukeren kan endre dem under Innstillinger (workWindows).
// Oppdrag-verdien gjelder bare oppdrag uten egen varighet.
// OP-saker har ett vindu per arbeidsfase (se OP_PHASES).
var WORK_WINDOW_DEFAULTS = { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 };
var WORK_WINDOW_MAX = 365;

// Til og med v4.41.0 var vinduet kalenderdager, med 14 som standard for Ny.
// Varighetene lagres samlet, så en lagret 14 kan like gjerne være den gamle
// standarden som et eget valg — den regnes som standarden og blir 10
// arbeidsdager. Andre verdier har brukeren valgt selv og beholdes.
var WORK_WINDOW_UNIT_KEY = 'pt_work_window_unit';
function migrateWorkWindowsToWorkdays(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  if (raw.ny !== 14) return raw;
  return Object.assign({}, raw, { ny: 10 });
}

// workWindowStart: første dag i et arbeidsvindu på `days` arbeidsdager som
// slutter på dueStr. Fristdagen teller med når den er en arbeidsdag. Fridager
// (nonWorkday, standard isNonWorkday: helg, røde dager og ferie) hoppes over.
// Ren funksjon når nonWorkday gis — se test/workdayWindows.test.js.
function workWindowStart(dueStr, days, nonWorkday) {
  nonWorkday = nonWorkday || isNonWorkday;
  var d = new Date(dueStr + 'T00:00:00');
  var left = Math.max(1, days || 0);
  // Øvre grense, så løkken alltid stopper selv om hele kalenderen er fri
  for (var i = 0; i < 3660; i++) {
    if (!nonWorkday(d)) { left--; if (left === 0) break; }
    d.setDate(d.getDate() - 1);
  }
  return isoLocalDate(d);
}

// isPlainWeekendRun: om en rekke fridager ([første, siste]) bare er en vanlig
// helg. Et arbeidsvindu går nesten alltid over helger, så de skraveres ikke i
// bjelkene — bare ferie og røde dager på hverdager, der vinduet strekker seg
// lenger enn vanlig. En rekke på mer enn to dager har alltid en hverdag i seg.
function isPlainWeekendRun(run) {
  var a = new Date(run[0] + 'T00:00:00'), b = new Date(run[1] + 'T00:00:00');
  if (Math.round((b - a) / 86400000) > 1) return false;
  return [a, b].every(function(d) { return d.getDay() === 0 || d.getDay() === 6; });
}

// nonWorkdayRuns: sammenhengende fridager fra og med fromStr til og med toStr,
// som [første, siste]-par. Tidslinjen skraverer dem inne i bjelkene.
function nonWorkdayRuns(fromStr, toStr, nonWorkday) {
  nonWorkday = nonWorkday || isNonWorkday;
  var runs = [], cur = null;
  var d = new Date(fromStr + 'T00:00:00');
  for (var i = 0; i < 3660; i++) {
    var iso = isoLocalDate(d);
    if (iso > toStr) break;
    if (nonWorkday(d)) {
      if (cur) cur[1] = iso; else { cur = [iso, iso]; runs.push(cur); }
    } else cur = null;
    d.setDate(d.getDate() + 1);
  }
  return runs;
}

// normalizeWorkWindows: tar lagrede/importerte innstillinger og returnerer et
// fullstendig sett. Hver sakstype valideres for seg — ugyldige verdier faller
// tilbake til standarden uten å ta med seg de gyldige.
function normalizeWorkWindows(raw) {
  var out = {};
  var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  Object.keys(WORK_WINDOW_DEFAULTS).forEach(function(k) {
    var v = src[k];
    out[k] = (typeof v === 'number' && isFinite(v) && v >= 1 && v <= WORK_WINDOW_MAX)
      ? Math.floor(v) : WORK_WINDOW_DEFAULTS[k];
  });
  return out;
}

// workWindowDays: arbeidsvinduet til en sak i dager. Delt av belegg-beregningen,
// tidslinjen og ferieoverlapp-sjekken, så de tre alltid modellerer samme
// arbeidsmengde. Oppdrag bruker sin egen varighet når den er satt.
function workWindowDays(c) {
  if (c && c.type === 'oppdrag') {
    var d = parseInt(c.duration, 10);
    return d >= 1 ? d : workWindows.oppdrag;
  }
  if (isOpCase(c)) {
    var od = parseInt(c.duration, 10);
    if (od >= 1) return od;
    var ph = opPhase(c.status);
    return (ph && ph.windowKey && workWindows[ph.windowKey]) || WORK_WINDOW_DEFAULTS.op_avgjorelse;
  }
  if (c && c.status === 'viderebehandling') return workWindows.viderebehandling;
  return workWindows.ny;
}

// Bredden på en milepælsbjelke på tidslinjen — en dato det skjer noe på, ikke
// en periode det jobbes i. .tl-bar har min-width, så den er synlig uansett.
var MILESTONE_DAYS = 1;

// Hva en forfalt sak koster i belegget: hele arbeidsvinduet (workWindowDays),
// bokført på de nærmeste arbeidsdagene fra og med i dag.
//
// Arbeidsvinduet modellerer tiden som er igjen fram til fristen, så det krymper
// etter hvert som fristen nærmer seg og er tomt når fristen har passert. Uten
// en kostnad ville en forfalt sak derfor kostet null — og det å sprekke på en
// frist ville fått belegget til å se bedre ut.
//
// Fram til 4.99.0 var kostnaden fast 3 arbeidsdager (4.19.0), så et etterslep
// ikke skulle låse måleren. Det undervurderte gamle restanser: en forfalt
// Ny-sak der arbeidet ikke er gjort, er fortsatt et helt vindu med arbeid. Nå
// koster den hele vinduet. Kostnaden vokser ikke med hvor gammel saken er.
//
// overduePenaltyOffsets: dagene (antall dager etter today) en forfalt sak
// bokføres på — de n nærmeste arbeidsdagene fra og med i dag. Delt av
// belegget, forfalt-båndet i tidslinjen og «⇄ Planlegg», så de treffer samme
// dager. Ren funksjon når nonWorkday gis — se test/overdueWindow.test.js.
function overduePenaltyOffsets(today, n, nonWorkday) {
  nonWorkday = nonWorkday || isNonWorkday;
  var out = [];
  // Gir opp etter 60 fridager på rad, slik at løkken alltid terminerer
  for (var j = 0, run = 0; out.length < n && run < 60; j++) {
    if (nonWorkday(addDaysLocal(today, j))) run++;
    else { out.push(j); run = 0; }
  }
  return out;
}

// countsInBelegg: om saken legger beslag på arbeidstiden din i belegg-kortet.
// Bare de statusene som faktisk er ditt arbeid teller: Ny (førstegangs
// behandling) og Viderebehandling (behandle søkerens svar). Saker i Fristarkiv
// teller ikke — realitetsbrevet er sendt ut, og fristen er søkerens frist til
// å svare oss, ikke vår frist til å gjøre noe. Oppdrag holdes utenfor belegget
// som før. Saker som ikke er fordelt ennå, er ikke ditt arbeid; de vises bare
// som et mulig tillegg (se countsAsPotentialBelegg). Saker sendt til
// medlesing i denne fasen er så godt som ferdige og teller ikke (isMedlDone;
// log er medlesingsloggen).
//
// Bryterne i Innstillinger › Belegg (beleggCounts) kan ta med Oppdrag, saker
// som ikke er fordelt og saker sendt til medlesing, og holde Viderebehandling
// utenfor. Uten bryterne (eller med standardverdiene) er alt som før.
// Fristarkiv, OP i ventefase og Avsluttet teller aldri.
function countsInBelegg(c, log) {
  var bc = (typeof beleggCounts !== 'undefined' && beleggCounts) || {};
  if (!c || !c.dueDate) return false;
  if (c.type === 'oppdrag') return bc.oppdrag === true && c.status !== 'avsluttet' && c.status !== 'fristarkiv';
  if (isOpCase(c)) return isOpWorkPhase(c);
  if (c.status !== 'ny' && c.status !== 'viderebehandling') return false;
  if (isUnassigned(c) && bc.unassigned !== true) return false;
  if (log && log.length && isMedlDone(c, log) && bc.medl !== true) return false;
  if (c.status === 'viderebehandling' && bc.viderebehandling === false) return false;
  return true;
}

// beleggExclusionReason: hvorfor saken ikke teller i belegget, eller null når
// den teller. Bygger på countsInBelegg, så de to kan aldri være uenige; den
// sier bare hvorfor. Vises i «Hva teller?» på Belegg-kortet. «later» (teller,
// men arbeidet ligger etter perioden) og «prio_overdue» (Ny med prioritet der
// den faktiske fristen er passert, isPriorityPastDue) settes av beleggBreakdown.
// Ren funksjon — se test/beleggBreakdown.test.js.
var BELEGG_EXCLUSION_ORDER = ['fristarkiv', 'medl', 'vb_off', 'op_wait', 'unassigned', 'oppdrag', 'later', 'prio_overdue', 'no_due', 'other', 'avsluttet'];
// En grunn som peker på en bryter, gis bare når den bryteren er av; ellers
// gjelder neste grunn (f.eks. «Viderebehandling slått av»).
function beleggExclusionReason(c, log) {
  if (countsInBelegg(c, log)) return null;
  var bc = (typeof beleggCounts !== 'undefined' && beleggCounts) || {};
  if (!c) return 'other';
  if (c.status === 'avsluttet') return 'avsluttet';
  if (c.type === 'oppdrag') {
    if (c.status === 'fristarkiv') return 'fristarkiv';
    if (bc.oppdrag !== true) return 'oppdrag';
  }
  if (!c.dueDate) return 'no_due';
  if (isOpCase(c)) return isOpWaitPhase(c) ? 'op_wait' : 'other';
  if (isUnassigned(c) && bc.unassigned !== true) return 'unassigned';
  if (c.status === 'fristarkiv') return 'fristarkiv';
  if (log && log.length && isMedlDone(c, log) && bc.medl !== true) return 'medl';
  if (c.status === 'viderebehandling') return 'vb_off';
  return 'other';
}

// timelineSpanDays: hvor mange dager bjelken til en sak dekker på tidslinjen.
// Saker tegnes som arbeidsvinduet fram mot fristen (workWindowDays). Saker i
// Fristarkiv er ikke arbeid, så de tegnes som en milepæl på selve datoen — den
// markerer når saken kan komme tilbake, og legger dermed heller ikke beslag på
// en hel rad i tidslinjen. Oppdrag i Fristarkiv beholder varigheten sin.
function timelineSpanDays(c) {
  if (c && c.type !== 'oppdrag' && c.status === 'fristarkiv') return MILESTONE_DAYS;
  if (isOpWaitPhase(c)) return MILESTONE_DAYS;
  return workWindowDays(c);
}

// Returns true if any day in the case's working period overlaps a vacation.
// The period runs from the first day of the workday window (workWindowStart)
// to effDueDate (the buffered date for søknader, dueDate for oppdrag). The
// window skips the vacation itself, so this means the work has to be done
// around it.
// Fristarkiv-saker og OP-saker i en ventefase har ingen arbeidsperiode, så de
// kan aldri kollidere med ferie. Det kan heller ikke en sak som er sendt til
// medlesing (isMedlDone): arbeidet er gjort.
function periodOverlapsVacation(c, log) {
  if (!c || !c.dueDate) return false;
  if (c.status === 'fristarkiv') return false;
  if (isOpWaitPhase(c)) return false;
  if (log && log.length && isMedlDone(c, log)) return false;
  var endStr  = effDueFor(c);  // buffer-justert for søknader, dueDate for oppdrag
  var sStr    = workWindowStart(endStr, workWindowDays(c));
  return vacations.some(function(v) {
    return sStr <= v.to && endStr >= v.from;
  });
}

// Sakstyper (nøkler) en sak kan filtreres på i tidslinjen: status for vanlige
// saker, eller 'oppdrag' for saker med type==='oppdrag' (uavhengig av status).
// 'op' er OP-saker (innsigelser) i alle faser.
var TIMELINE_TYPES = ['ny', 'fristarkiv', 'viderebehandling', 'oppdrag', 'op'];

// Sakstypene modaltidslinjen viser. Den er en forhåndsvisning av
// arbeidsbelastningen du planlegger nye saker inn i, og fristarkivsaker ligger
// bare og venter på forfall — de krever ikke arbeid nå og er derfor ikke
// relevante når man legger inn nye saker. De utelates.
var MODAL_TIMELINE_TYPES = TIMELINE_TYPES.filter(function(t) { return t !== 'fristarkiv'; });

// Horisontene (dager fremover) tidslinjen kan zoomes til: 3 mnd, 6 mnd, 1 år.
var TL_HORIZONS = [90, 180, 365];

// normalizeTlView: visningen tidslinjen lagrer mellom øktene — horisont,
// måned/uke, sakstypevalget og Historikk-bryteren på Hjem (som
// saksliste-tidslinjen deler horisont og akse med), og horisont og akse i forhåndsvisningen i sak-dialogen. Hvert
// felt faller tilbake til standarden for seg, så én ugyldig verdi ikke koster
// resten. Saksliste-tidslinjens sakstyper lagres ikke; de følger siden.
function normalizeTlView(raw) {
  var src = raw && typeof raw === 'object' ? raw : {};
  function part(p, defaults, withTypes) {
    p = p && typeof p === 'object' ? p : {};
    var out = {
      horizon:  TL_HORIZONS.indexOf(p.horizon) !== -1 ? p.horizon : defaults.horizon,
      axisMode: p.axisMode === 'week' || p.axisMode === 'month' ? p.axisMode : defaults.axisMode
    };
    if (withTypes) {
      // Ukjente og doble sakstyper fjernes; et tomt valg er et gyldig valg.
      out.typeFilter = Array.isArray(p.typeFilter)
        ? p.typeFilter.filter(function(t, i) { return TIMELINE_TYPES.indexOf(t) !== -1 && p.typeFilter.indexOf(t) === i; })
        : defaults.typeFilter.slice();
      // Utført arbeid i fortiden: på, med mindre det er slått av
      out.showHistory = p.showHistory !== false;
    }
    return out;
  }
  return {
    home:  part(src.home,  { horizon: 90, axisMode: 'month', typeFilter: ['ny', 'oppdrag', 'op'] }, true),
    modal: part(src.modal, { horizon: 90, axisMode: 'month' }, false)
  };
}

// tlViewFromConfig: plukker ut det som lagres fra tidslinjenes levende
// konfigurasjon (_tlConfig).
function tlViewFromConfig(cfg) {
  var h = cfg['home-timeline'], m = cfg['modal-timeline'];
  return {
    home:  { horizon: h.horizon, axisMode: h.axisMode, typeFilter: (h.typeFilter || []).slice(), showHistory: h.showHistory !== false },
    modal: { horizon: m.horizon, axisMode: m.axisMode }
  };
}

// Hvor mange dager tilbake i tid tidslinjen strekker seg, slik at man kan
// scrolle tilbake og se saker som er mer enn et par uker over frist i stedet
// for at de bare telles i "forfalt"-pinnen. Delt av buildTimelineDiv,
// _applyTimelineScroll og drag-håndteringen — de må alle bruke samme verdi
// for at posisjonene (pct/pxPerDay) skal stemme overens.
var TL_PAST_DAYS = 180;

// filterCasesForTimeline: returnerer sakene som matcher et fritt valgt sett
// av sakstyper (typeFilter, en liste av TIMELINE_TYPES-nøkler). Avsluttede
// oppdrag og saker uten forfallsdato er alltid ekskludert.
function filterCasesForTimeline(allCases, typeFilter) {
  var wanted = {};
  (typeFilter || []).forEach(function(t) { wanted[t] = true; });
  return (allCases || []).filter(function(cas) {
    if (!cas || !cas.dueDate) return false;
    if (cas.type === 'oppdrag') return !!wanted.oppdrag && cas.status !== 'avsluttet';
    if (isOpCase(cas)) return !!wanted.op && cas.status !== 'avsluttet';
    return !!wanted[cas.status];
  }).concat(wanted.op ? opProvisionalCases(allCases) : []);
}

// timelineRowPriority: hvor høyt en bjelke skal ligge når den overlapper andre.
// Eget arbeid først: Ny og oppdrag (0), så Viderebehandling (1), og
// Fristarkiv (2) nederst — der venter saken på søkeren.
function timelineRowPriority(r) {
  // Utført arbeid (historikk) nederst, under alt som fortsatt er åpent
  if (r.isHistory) return 3;
  if (r.isOppdrag) return 0;
  if (r.isOpCase) return r.opWork ? 0 : 2;
  if (r.status === 'viderebehandling') return 1;
  if (r.status === 'fristarkiv') return 2;
  return 0;
}

// holidayRuns: røde dager (dager etter i dag) slått sammen til sammenhengende
// felt [fra, til), så julaften–2. juledag blir ett felt og ikke tre streker.
function holidayRuns(days) {
  var sorted = (days || []).slice().sort(function(a, b) { return a - b; });
  var runs = [];
  sorted.forEach(function(d) {
    var last = runs[runs.length - 1];
    if (last && d <= last[1]) last[1] = Math.max(last[1], d + 1);
    else runs.push([d, d + 1]);
  });
  return runs;
}

// holidayLabel: navnene på de røde dagene i et felt, til popupen —
// «Julaften, 1. juledag og 2. juledag».
function holidayLabel(names) {
  var n = (names || []).filter(Boolean);
  if (!n.length) return 'Rød dag';
  if (n.length === 1) return n[0];
  return n.slice(0, -1).join(', ') + ' og ' + n[n.length - 1];
}

// assignTimelineRows: greedy intervall-fargelegging for overlappende
// tidslinje-bjelker. Tar en liste ranges ({start, end, ...}) og returnerer en
// ny liste (samme rekkefølge som input) der hvert element har fått en .row
// (0-indeksert rad), pluss laneCount — antall rader som faktisk trengs.
// Bjelkene plasseres etter prioritet (timelineRowPriority) og deretter start,
// så rekkefølgen på input påvirker ikke resultatet. En bjelke legges alltid
// under alle overlappende bjelker med høyere prioritet, men tar ellers den
// øverste ledige raden. Antall rader er ubegrenset, så tre eller flere
// samtidig overlappende saker stables i stedet for å tegnes oppå hverandre.
function assignTimelineRows(ranges) {
  var indexed = (ranges || []).map(function(r, i) {
    // laneStart: en utsatt sak trenger raden fra fristen, der streken starter
    // laneEnd: et forslag fra «Planlegg» trenger raden fra der saken ligger nå
    return { start: r.laneStart != null ? r.laneStart : r.start, end: r.laneEnd != null ? r.laneEnd : r.end, prio: timelineRowPriority(r), i: i };
  });
  var sorted = indexed.slice().sort(function(a, b) {
    return (a.prio - b.prio) || (a.start - b.start) || (a.end - b.end);
  });
  var rows = [];       // rows[n] = bjelkene som allerede ligger i rad n
  var rowByIndex = [];
  function overlaps(a, b) { return a.start < b.end && b.start < a.end; }
  sorted.forEach(function(item) {
    var row = 0;
    rows.forEach(function(placed, n) {
      if (placed.some(function(p) { return p.prio < item.prio && overlaps(p, item); })) row = Math.max(row, n + 1);
    });
    while (row < rows.length && rows[row].some(function(p) { return overlaps(p, item); })) row++;
    (rows[row] = rows[row] || []).push(item);
    rowByIndex[item.i] = row;
  });
  var out = (ranges || []).map(function(r, i) { return Object.assign({}, r, { row: rowByIndex[i] }); });
  return { ranges: out, laneCount: rows.length };
}

// tlDueOffset: dager (med brøk) fra `now` til kl. 16 på datoen — fristen gjelder
// til kl. 16. Bjelker, utkast og drag regner alle med denne, så de havner på
// nøyaktig samme sted.
function tlDueOffset(dateStr, now) {
  return (new Date(dateStr + 'T16:00:00') - now) / 86400000;
}

// timelineBarStart: hvor bjelken til en sak starter, i dager relativt til
// `now`, når den slutter på effDue. Arbeidsvinduet starter ved arbeidsslutt
// (kl. 16) dagen før første arbeidsdag i vinduet, så vinduet dekker hele
// arbeidsdager og fridager inni det tegnes med. En milepæl er én dag bred.
function timelineBarStart(cas, effDue, now) {
  var spanDays = timelineSpanDays(cas);
  // En milepæl er en dato, ikke arbeid: Fristarkiv og OP-sakens ventefaser.
  // En OP-arbeidsfase er et vindu også når det bare er én dag.
  var milestone = isOpCase(cas) ? isOpWaitPhase(cas) : spanDays === MILESTONE_DAYS && cas.type !== 'oppdrag';
  if (milestone) return tlDueOffset(effDue, now) - MILESTONE_DAYS;
  return tlDueOffset(workWindowStart(effDue, spanDays), now) - 1;
}

// timelineRange: bjelken til en sak, i dager relativt til `now`. start klemmes
// til fortidsvinduet (past) og end til horisonten; end klemmes ikke nedover,
// så en sak som er forfalt lenger enn fortidsvinduet fortsatt kan telles.
function timelineRange(cas, now, horizon, past) {
  var isOp     = cas.type === 'oppdrag';
  // OP: en passert plan før fristen følger fristen (opPlanDue)
  var effDue   = isOpCase(cas) ? opPlanDue(cas, isoLocalDate(now)) : effDueFor(cas);
  var spanDays = timelineSpanDays(cas);
  var milestone = isOpCase(cas) ? isOpWaitPhase(cas) : spanDays === MILESTONE_DAYS && !isOp;
  var effEnd   = tlDueOffset(effDue, now);
  var postponed = postponedDaysFor(cas);
  return {
    start:       Math.max(-past, timelineBarStart(cas, effDue, now)),
    end:         Math.min(horizon, effEnd),
    actualEnd:   Math.min(horizon, tlDueOffset(cas.dueDate, now)),
    hasBuffer:   !isOp && cas.dueDate !== effDue,
    canBuffer:   bufferAppliesTo(cas),
    isMilestone: milestone,
    // Første dag i arbeidsvinduet — fridager mellom den og effDue skraveres
    windowStart: milestone ? null : workWindowStart(effDue, spanDays),
    effDue:      effDue,
    isOppdrag:   isOp,
    isOpCase:    isOpCase(cas),
    opWork:      isOpWorkPhase(cas),
    // Anslått Avgjørelse-blokk, og datoer som bygger på inndatoen
    isProvisional: !!cas.provisional,
    isEstimate:  opDueIsEstimate(cas),
    status:      cas.status,
    // Forfalt fra fristen (for en utsatt sak den faktiske); belegget og
    // forfalt-båndet følger planen (planOverdue).
    isOverdue:   (postponed || isOpCase(cas) ? tlDueOffset(cas.dueDate, now) : effEnd) < 0,
    planOverdue: effEnd < 0,
    // Hva saken koster når den er forfalt: hele arbeidsvinduet (overduePenaltyOffsets)
    overdueWorkdays: workWindowDays(cas),
    postponed:   postponed,
    // Streken fra fristen bort til bjelken trenger plass i raden
    laneStart:   postponed ? Math.max(-past, Math.min(timelineBarStart(cas, effDue, now), tlDueOffset(cas.dueDate, now))) : null,
    unassigned:  isUnassigned(cas),
    // Ny med prioritet: myk frist, ingen straff for forfalt (isPrioritySoft)
    prio:        isPrioritySoft(cas),
    // …og den faktiske fristen er passert: da ingen forfalt-bånd
    prioLate:    isPriorityPastDue(cas, isoLocalDate(now)),
    id:          cas.id,
    caseNumber:  cas.caseNumber,
    title:       cas.title || '',
    dueDate:     cas.dueDate
  };
}

// ── Utført arbeid i tidslinjens fortid ──────────────
// historyEntryDate: den lokale datoen et historikk-innslag gjelder. Innslag
// lagres som tidsstempel (appendHistory) eller, rettet for hånd, som dato.
function historyEntryDate(h) {
  if (!h || typeof h.date !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(h.date)) return h.date;
  var d = new Date(h.date);
  return isNaN(d.getTime()) ? null : isoLocalDate(d);
}

// historyWorkPeriods: arbeidet som er gjort i en sak, ut fra historikken. Hver
// overgang ut av en arbeidsstatus er et utført vindu som slutter den dagen:
// brev sendt (Ny/Viderebehandling → Fristarkiv, med runde), avsluttet rett fra
// Ny/Viderebehandling, oppdrag fullført, og en OP-arbeidsfase som er ført
// videre. En retting tilbake fra Fristarkiv til Ny tar det siste brevet bort
// igjen, som lettersSent. days er arbeidsvinduet: oppdragets varighet, ellers
// standarden for statusen det ble jobbet i (dagens innstilling).
function historyWorkPeriods(c) {
  if (!c || !Array.isArray(c.history)) return [];
  var out = [];
  var rounds = 0;
  c.history.forEach(function(h) {
    if (!h || typeof h !== 'object' || h.type !== 'status' || !h.from) return;
    var end = historyEntryDate(h);
    if (!end) return;
    if (c.type === 'oppdrag') {
      if (h.to === 'avsluttet' && h.from !== 'avsluttet') out.push({ end: end, from: h.from, kind: 'done', round: null, days: workWindowDays(c) });
      return;
    }
    if (isOpCase(c)) {
      var ph = opPhase(h.from);
      var forward = h.to === 'avsluttet' || opPhaseIndex(h.to) > opPhaseIndex(h.from);
      if (ph && ph.work && forward) out.push({ end: end, from: h.from, kind: 'phase', round: null, days: workWindowDays({ type: 'op', status: h.from }) });
      return;
    }
    if (h.from === 'fristarkiv' && h.to === 'ny') {
      for (var i = out.length - 1; i >= 0; i--) {
        if (out[i].kind === 'sent') { out.splice(i, 1); rounds--; break; }
      }
      return;
    }
    if (h.from !== 'ny' && h.from !== 'viderebehandling') return;
    var days = workWindowDays({ status: h.from });
    if (h.to === 'fristarkiv') { rounds++; out.push({ end: end, from: h.from, kind: 'sent', round: rounds, days: days }); }
    else if (h.to === 'avsluttet') out.push({ end: end, from: h.from, kind: 'closed', round: null, days: days });
  });
  return out;
}

// historyBarLabel: saksnummeret, med runden når saken har sendt flere brev.
function historyBarLabel(caseNumber, round, multi) {
  return String(caseNumber || '') + (multi && round ? ' · R' + round : '');
}

// historyBarInfo: hva som ble gjort og når, til popupen.
function historyBarInfo(r) {
  var d = String(r.effDue || '').split('-').reverse().join('.');
  if (r.kind === 'sent') return 'Brev sendt ' + d + ' (runde ' + r.round + ')';
  if (r.kind === 'closed') return 'Avsluttet ' + d;
  if (r.kind === 'phase') return opPhaseLabel(r.from) + ' fullført ' + d;
  return 'Fullført ' + d;
}

// historyNowText: hvor saken står nå, etter det som ble gjort — til popupen.
// En sak som ble avsluttet i dette vinduet, sier ikke «avsluttet» to ganger.
function historyNowText(c, kind) {
  if (!c) return '';
  if (c.status === 'avsluttet') return kind === 'closed' || kind === 'done' ? '' : ' · saken er avsluttet';
  var cfg = STATUS_CONFIG[c.status];
  return cfg ? ' · nå i ' + cfg.label : '';
}

// timelineHistoryRanges: bjelkene for utført arbeid, i dager relativt til
// `now`, som timelineRange. Vinduet regnes bakover fra dagen arbeidet ble
// gjort, over arbeidsdager (fridager hoppes over). Bare vinduer som slutter
// innenfor fortidsvinduet (past) tas med, og ingen etter i dag — en dato
// tastet feil fram i tid skal ikke se ut som planlagt arbeid. Bjelkene er til å se på: ingen
// buffer, aldri forfalt, ikke i belegget eller planen.
function timelineHistoryRanges(allCases, now, past) {
  var out = [];
  var today = isoLocalDate(now);
  (allCases || []).forEach(function(c) {
    if (!c || c.provisional) return;
    var periods = historyWorkPeriods(c);
    var multi = periods.filter(function(p) { return p.kind === 'sent'; }).length > 1;
    periods.forEach(function(p) {
      if (p.end > today) return;
      var end = tlDueOffset(p.end, now);
      if (end < -past) return;
      var ws = workWindowStart(p.end, p.days);
      out.push({
        isHistory: true, kind: p.kind, from: p.from, round: p.round,
        label: historyBarLabel(c.caseNumber, p.round, multi),
        start: Math.max(-past, tlDueOffset(ws, now) - 1),
        end: end, windowStart: ws, effDue: p.end,
        isOverdue: false, planOverdue: false, canBuffer: false, hasBuffer: false, postponed: 0,
        status: c.status, id: c.id, caseNumber: c.caseNumber, title: c.title || '', dueDate: p.end
      });
    });
  });
  return out;
}

// Hvor mange dager før i dag tidslinjen høyst viser når den åpnes. Forfalte
// saker ligger til venstre for i dag og ville ellers havnet utenfor synsfeltet
// — nettopp de sakene som haster mest. Eldre forfalte saker telles i stedet i
// forfalt-pinnen i venstre kant.
var TL_OVERDUE_LEAD_MAX = 14;

// timelineLeadDays: hvor langt bak i dag synsfeltet skal starte. Nok til å vise
// hele bjelken til de nylig forfalte sakene, men aldri mer enn maxLead; saker
// som er forfalt lenger enn det, påvirker ikke utsnittet.
function timelineLeadDays(ranges, maxLead) {
  var lead = 0;
  (ranges || []).forEach(function(r) {
    if (!r.isOverdue || r.end < -maxLead) return;
    lead = Math.max(lead, Math.min(maxLead, Math.ceil(-r.start) + 1));
  });
  return lead;
}

// Hvor langt inn i synsfeltet «i dag» står når tidslinjen åpnes, som andel av
// den synlige bredden: litt fortid til venstre, mest fremtid til høyre.
var TL_TODAY_INSET = 0.2;

// timelineViewLead: dager før i dag synsfeltet starter. 20 % av horisonten,
// eller mer når nylig forfalte saker trenger det (timelineLeadDays).
function timelineViewLead(horizon, overdueLead) {
  return Math.max(Math.round(horizon * TL_TODAY_INSET), overdueLead || 0);
}

var TL_MONTHS_SHORT = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

// timelineTodayLabel: etiketten på «i dag»-linja — «I dag 3. des».
function timelineTodayLabel(now) {
  return 'I dag ' + now.getDate() + '. ' + TL_MONTHS_SHORT[now.getMonth()];
}

// overdueLeftOf: forfalte saker som slutter til venstre for `day` (og dermed er
// skjult når synsfeltet starter der), eldste først.
function overdueLeftOf(ranges, day) {
  return (ranges || [])
    .filter(function(r) { return r.isOverdue && r.end < day; })
    .sort(function(a, b) { return a.end - b.end; });
}

// timelineDayAtPx: hvilken dag (relativt til i dag) et pikselpunkt i sporet
// svarer til. Sporet starter `past` dager før i dag.
function timelineDayAtPx(px, pxPerDay, past) {
  return px / pxPerDay - past;
}

// timelineDragBuffer: ny buffer når en bjelke dras dx piksler. Til venstre gir
// større buffer (tidligere frist), til høyre mindre. Holdes mellom min (0 når
// den ikke gis; se minBufferFor) og max.
function timelineDragBuffer(origBuffer, dx, pxPerDay, max, min) {
  var b = origBuffer - Math.round(dx / pxPerDay);
  return Math.max(min == null ? 0 : min, Math.min(max, b));
}

// Omtrentlig bredde per tegn i bjelke-etiketten og plassen rundt den (px).
var TL_LABEL_CHAR_PX = 7;
var TL_LABEL_PAD_PX  = 14;

// timelineBarLabel: etiketten en bjelke har plass til. Får ikke hele
// saksnummeret plass, vises de siste sifrene («…1005») — det er dem som skiller
// sakene fra hverandre, ikke årstallet foran. Er det ikke plass til fire
// sifre, vises ingenting; saksnummeret står uansett i popupen.
function timelineBarLabel(caseNumber, widthPx) {
  var cn = String(caseNumber || '');
  var room = Math.floor((widthPx - TL_LABEL_PAD_PX) / TL_LABEL_CHAR_PX);
  if (room >= cn.length) return cn;
  if (room < 5) return '';
  return '…' + cn.slice(-(room - 1));
}

// timelineBarText: etiketten for en sak, med « · prio» for en Ny-sak med
// prioritet når hele teksten får plass; ellers som timelineBarLabel.
function timelineBarText(caseNumber, prio, widthPx) {
  var withPrio = String(caseNumber || '') + ' · prio';
  if (prio && Math.floor((widthPx - TL_LABEL_PAD_PX) / TL_LABEL_CHAR_PX) >= withPrio.length) return withPrio;
  return timelineBarLabel(caseNumber, widthPx);
}

// Hvor mange piksler av en bjelke som må synes før den regnes som synlig.
// En stripe på et par piksler i kanten ser du ikke, så da vises kantpilen.
var TL_EDGE_MIN_VISIBLE_PX = 6;

// timelineEdgeSide: hvilken side av synsfeltet en bjelke ligger utenfor
// ('left' / 'right'), eller null når den synes. Alle verdier er piksler i
// samme koordinatsystem.
function timelineEdgeSide(barLeft, barRight, viewLeft, viewRight) {
  if (barRight <= viewLeft + TL_EDGE_MIN_VISIBLE_PX) return 'left';
  if (barLeft >= viewRight - TL_EDGE_MIN_VISIBLE_PX) return 'right';
  return null;
}

// timelineEdgeLabel: teksten i kantpilen — saksnummeret med en pil mot siden
// bjelken ligger på.
function timelineEdgeLabel(caseNumber, side) {
  return side === 'left' ? '← ' + caseNumber : caseNumber + ' →';
}

// timelineLinkBars: hvilke av sakens bjelker som markeres når saken pekes på.
// «Utført»-bjelker (data-history) markeres bare sammen med sakens egen bjelke;
// er saken skjult (sakstypevalget), markeres ingenting. Sakens egne bjelker
// står først, så kantpilen peker mot dem.
function timelineLinkBars(bars) {
  var live = [], past = [];
  Array.prototype.forEach.call(bars, function(b) { (b.dataset.history ? past : live).push(b); });
  return live.length ? live.concat(past) : [];
}

// timelineDueInfo: frist-linjen i tidslinje-popupen. Viser den faktiske fristen,
// og når saken har buffer også datoen nedtellingen faktisk måles mot. For en
// utsatt sak (postponed dager) måles nedtellingen mot fristen, og datoen den
// er planlagt til står sist.
function timelineDueInfo(dueTxt, effTxt, days, wdays, postponed) {
  var parts = [];
  if (dueTxt) parts.push('frist ' + dueTxt);
  if (effTxt && !postponed) parts.push('buffret til ' + effTxt);
  if (days !== null && days !== undefined) parts.push(days < 0 ? Math.abs(days) + 'd forfalt' : days === 0 ? 'i dag' : days + 'd');
  if (wdays !== null && wdays !== undefined) parts.push(wdays + ' arb.dager');
  if (effTxt && postponed) parts.push('planlagt ' + effTxt + ' (+' + postponed + ' d)');
  return parts.join(' · ');
}

var TIMELINE_BELEGG_WHY = {
  medl: 'sendt til medlesing', prio_overdue: 'prioritet, fristen er passert', unassigned: 'ikke fordelt ennå',
  oppdrag: 'Oppdrag er slått av', vb_off: 'Viderebehandling er slått av'
};

// timelineDetailModel: innholdet i detaljpanelet i stor visning (⤢), for en
// bjelke, et forfalt-bånd, utført arbeid, ferie eller en rød dag. Tar rene
// verdier (bygget av bigTlDetailInput) og gir rå tekst — den som viser den
// skal bruke esc. Ren funksjon — se test/timelineDetail.test.js.
function timelineDetailModel(i) {
  var m = { cn: i.cn || '', title: i.title || '', owner: '', fields: [], note: '', hints: [] };
  if (i.kind === 'vacation' || i.kind === 'holiday') {
    var vac = i.kind === 'vacation';
    m.cn = (vac ? '⛱ ' : '') + (i.label || (vac ? 'Ferie' : 'Rød dag'));
    m.title = '';
    if (i.from && i.to) m.fields.push({ k: 'Dato', v: i.from === i.to ? formatDate(i.from) : formatDate(i.from) + ' – ' + formatDate(i.to) });
    if (i.days !== null && i.days !== undefined) m.fields.push({ k: 'Lengde', v: i.days + (i.days === 1 ? ' dag' : ' dager') });
    return m;
  }
  if (i.kind === 'history') {
    m.owner = 'Utført arbeid';
    m.fields.push({ k: 'Utført', v: i.historyText || '' });
    return m;
  }
  // Søkerens tur først: et Oppdrag i Fristarkiv er ikke arbeid (som i Belegg-kortet)
  if (i.applicantTurn) m.owner = 'Søkerens frist — ingen belegg';
  else if (i.type === 'oppdrag') m.owner = 'Oppdrag' + (i.duration ? ' · ' + i.duration + ' arb.dager' : '');
  else m.owner = i.soft ? 'Din frist (myk)' : 'Din frist';
  if (i.opPhase) m.owner += ' · ' + i.opPhase;

  var fr = [];
  if (i.due) fr.push(formatDate(i.due));
  // Nedtellingen måles mot den bufrede datoen (deadlineFor), så si hvilken (som popupen)
  if (i.effDue && i.due && i.effDue !== i.due && !i.postponed) fr.push('buffret til ' + formatDate(i.effDue));
  if (i.days !== null && i.days !== undefined) fr.push(i.days < 0 ? Math.abs(i.days) + ' d forfalt' : i.days === 0 ? 'i dag' : i.days + ' d');
  if (i.wdays !== null && i.wdays !== undefined) fr.push(i.wdays + ' arb.dager');
  if (fr.length) m.fields.push({ k: 'Frist', v: fr.join(' · ') });
  if (i.effDue && i.due && i.effDue !== i.due) {
    m.fields.push({ k: 'Planlagt ferdig', v: formatDate(i.effDue) +
      (i.postponed ? ' (+' + i.postponed + ' d etter fristen)' : typeof i.bufferDays === 'number' ? ' (buffer ' + i.bufferDays + ' d)' : '') });
  }
  if (i.winFrom && i.winTo) m.fields.push({ k: 'Arbeidsvindu', v: formatDate(i.winFrom) + ' – ' + formatDate(i.winTo) });
  if (i.beleggDays !== null && i.beleggDays !== undefined) {
    // Grunnene er nøklene fra beleggExclusionReason (samme som «Hva teller?»), i korte ord
    var why = TIMELINE_BELEGG_WHY[i.beleggReason] ? ' (' + TIMELINE_BELEGG_WHY[i.beleggReason] + ')' : '';
    m.fields.push({ k: 'Belegg', v: i.beleggDays > 0 ? 'Teller ' + i.beleggDays + ' arb.dager i belegget' : 'Teller ikke i belegget' + why });
  }
  m.note = String(i.notes || '').trim();

  if (i.overdueBand) m.hints.push((i.overdueDays || 0) + ' arb.dager bokført i belegget fra i dag');
  if (i.postponed && !i.overdueBand) m.hints.push('Utsatt ' + i.postponed + (i.postponed === 1 ? ' dag' : ' dager') + ' etter fristen. Fristen flytter seg ikke.');
  if (i.provisional) m.hints.push('Avgjørelse, anslått fra datoene som er kjent. Teller i belegget fra nå.');
  else if (i.est) m.hints.push('Anslag, regnet fra inndatoen.');
  if (i.prio) m.hints.push('Prioritet fra annen søknad — myk frist, ingen straff når den faktiske fristen er passert.');
  if (i.planHint) m.hints.push(i.planHint);
  // Står allerede som grunn i Belegg-feltet når det er derfor saken ikke teller
  if (i.unassigned && i.beleggReason !== 'unassigned') m.hints.push('Ikke fordelt ennå');
  if (i.draggable) m.hints.push('Dra for å endre bufferen' + (i.canPostpone ? ', også forbi fristen' : '') + ' · Alt + ←/→');
  return m;
}

// timelineCaseFacts: det panelet trenger om en sak utover det bjelken bærer:
// hvem sin tur det er, OP-fasen, hva saken teller i belegget og arbeidsvinduet.
// Delt med belegget (countsInBelegg, beleggCaseDays), så panelet og Belegg-kortet
// er enige. En sak sendt til medlesing har ingen arbeidsvindu: arbeidet er gjort.
// Oppdrag har også arbeidsvindu: varigheten (workWindowDays) i arbeidsdager som
// slutter på den faktiske fristen (effDueFor bufrer aldri et Oppdrag). Fristarkiv
// og Avsluttet har ingen. today er lokal midnatt. Ren funksjon — se test/timelineDetail.test.js.
function timelineCaseFacts(c, today, log) {
  var f = { applicantTurn: false, isOppdrag: false, opPhase: '', beleggDays: null, beleggReason: '', winFrom: '', winTo: '' };
  if (!c) return f;
  var todayIso = isoLocalDate(today);
  f.isOppdrag = c.type === 'oppdrag';
  f.applicantTurn = c.status === 'fristarkiv' || isOpWaitPhase(c);
  if (isOpCase(c)) f.opPhase = opPhaseLabel(c.status);
  if (f.applicantTurn) return f;
  var counts = countsInBelegg(c, log);
  // Sendt til medlesing: arbeidet er gjort, med mindre bryteren «medlesing teller»
  // er på. Da teller saken (countsInBelegg) og panelet må si det samme som Belegg-kortet.
  if (isMedlDone(c, log) && !counts) { f.beleggDays = 0; f.beleggReason = beleggExclusionReason(c, log) || 'medl'; return f; }
  if (counts) {
    // «prio_overdue» bare når belegget sier det: både planen og den faktiske fristen er passert
    var bd = beleggCaseDays(c, today, 0, 3650);
    f.beleggDays = bd.days;
    if (bd.kind === 'prio_overdue') f.beleggReason = 'prio_overdue';
  } else {
    // Teller den ikke, sier belegget hvorfor (samme grunn som i «Hva teller?»)
    f.beleggDays = 0;
    f.beleggReason = beleggExclusionReason(c, log) || '';
  }
  var planDue = opPlanDue(c, todayIso);
  if (c.status !== 'avsluttet' && planDue && planDue >= todayIso) {
    f.winFrom = workWindowStart(planDue, workWindowDays(c));
    f.winTo = planDue;
  }
  return f;
}

// timelineSummaryItem: én sak som element til timelineSummaryModel. En sak med
// prioritet koster ingenting bare når belegget sier det (beleggCaseDays kind
// 'prio_overdue': både planen og den faktiske fristen er passert); er planen i
// framtiden, teller den i belegget og kan være forfalt. En sak som ikke er
// fordelt, koster ingenting når «Ikke fordelt»-bryteren er av (samme grunn som
// i «Hva teller?»). Oppdrag og Viderebehandling utenfor belegget har en ekte
// frist og kan fortsatt være forfalt.
function timelineSummaryItem(c, todayIso, log) {
  var d = deadlineFor(c);
  var prioFree = isPriorityPastDue(c, todayIso) && !!c.dueDate &&
    beleggCaseDays(c, new Date(todayIso + 'T00:00:00'), 0, 1).kind === 'prio_overdue';
  var notCounted = !countsInBelegg(c, log);
  return { days: d ? daysUntil(d) : 0,
    applicantTurn: c.status === 'fristarkiv' || isOpWaitPhase(c),
    costsNothing: prioFree || (notCounted && (isMedlDone(c, log) || beleggExclusionReason(c, log) === 'unassigned')) };
}

// timelineSummaryItems: bjelkene i utsnittet som elementer, én per sak. bars:
// [{ history, c, provisional }]. En OP-sak i ventefase har også en anslått
// Avgjørelse-bjelke: da er det din tur (opProvisionalCase), ikke søkerens.
function timelineSummaryItems(bars, todayIso, log) {
  var seen = {}, prov = {}, items = [];
  (bars || []).forEach(function(b) { if (b.c && b.provisional) prov[b.c.id] = true; });
  (bars || []).forEach(function(b) {
    if (b.history) { items.push({ history: true }); return; }
    if (!b.c || seen[b.c.id]) return;
    seen[b.c.id] = true;
    var c = prov[b.c.id] ? (opProvisionalCase(b.c) || b.c) : b.c;
    items.push(timelineSummaryItem(c, todayIso, log));
  });
  return items;
}

// timelineSummaryModel: tallene i panelet når ingenting er valgt. items er
// bjelkene i utsnittet: { days, applicantTurn, history, costsNothing }. Utført
// arbeid og søkerens frister (Fristarkiv, OP-ventefaser) er ikke din frist og
// telles ikke. En sak som ikke koster noe (sendt til medlesing, prioritet over
// fristen) telles med, men er ikke forfalt eller nær: belegget bokfører ingenting.
// Ren funksjon — se test/timelineDetail.test.js.
function timelineSummaryModel(items) {
  var s = { total: 0, overdue: 0, soon: 0 };
  (items || []).forEach(function(it) {
    if (it.history || it.applicantTurn) return;
    s.total++;
    if (it.costsNothing) return;
    if (it.days < 0) s.overdue++;
    else if (it.days <= 7) s.soon++;
  });
  return s;
}

function timelineSummaryText(s) {
  if (!s.total) return 'Ingen saker i utsnittet';
  var parts = [s.total + (s.total === 1 ? ' sak' : ' saker') + ' i utsnittet'];
  if (s.overdue) parts.push(s.overdue + ' forfalt');
  else if (!s.soon) parts.push('ingen forfalt');
  if (s.soon) parts.push(s.soon + ' med frist innen 7 dager');
  return parts.join(' · ');
}

// Høyder i sporet (px). Én rad gir full bjelkehøyde; flere rader gir smalere,
// ensartede rader. Forfalt-båndene ligger under bjelkene.
var TL_LANE = { pad: 4, gap: 3, full: 40, lane: 18, band: 5, bandGap: 2, bandTop: 3 };

// timelineLaneGeometry: høydene sporet tegnes med for `lanes` rader og `bands`
// forfalt-bånd. laneH (valgfri) gir alle radene den høyden — stor visning,
// se timelineFillLaneH. Uten laneH: én rad er TL_LANE.full, flere er TL_LANE.lane.
function timelineLaneGeometry(lanes, bands, laneH) {
  lanes = Math.max(1, lanes || 0);
  bands = Math.max(0, bands || 0);
  var barH     = laneH ? laneH : lanes <= 1 ? TL_LANE.full : TL_LANE.lane;
  var contentH = lanes * barH + (lanes - 1) * TL_LANE.gap;
  var bandsH   = bands ? TL_LANE.bandTop + bands * TL_LANE.band + (bands - 1) * TL_LANE.bandGap : 0;
  return { barH: barH, contentH: contentH, bandsH: bandsH, trackH: TL_LANE.pad + contentH + bandsH + TL_LANE.pad };
}

// Utkast i egne rader («Til fordeling»): radene ligger i et felt under sakene.
// h er høyden feltet legger til sporet, tops er radenes avstand fra feltets
// topp. Ingen utkast gir ingen høyde. Ren funksjon — se test/fordeling.test.js.
function timelineDraftLanes(rows) {
  rows = Math.max(0, rows || 0);
  var tops = [];
  for (var i = 0; i < rows; i++) tops.push(TL_LANE.pad + i * (TL_LANE.lane + TL_LANE.gap));
  return { h: rows ? 2 * TL_LANE.pad + rows * TL_LANE.lane + (rows - 1) * TL_LANE.gap : 0, tops: tops };
}

// Stor visning (⤢): radene strekkes for å fylle høyden, men aldri lavere enn
// min (da scroller visningen loddrett) eller høyere enn max.
var TL_BIG_LANE = { min: 28, max: 48 };

// timelineFillLaneH: radhøyden (hele piksler) som får `lanes` rader og `bands`
// forfalt-bånd til å fylle availH, holdt innenfor TL_BIG_LANE. Ren funksjon —
// se test/bigTimeline.test.js.
function timelineFillLaneH(lanes, bands, availH) {
  lanes = Math.max(1, lanes || 0);
  bands = Math.max(0, bands || 0);
  if (!(availH > 0)) return TL_BIG_LANE.min;
  var bandsH = bands ? TL_LANE.bandTop + bands * TL_LANE.band + (bands - 1) * TL_LANE.bandGap : 0;
  var room = availH - 2 * TL_LANE.pad - bandsH - (lanes - 1) * TL_LANE.gap;
  var h = Math.floor(room / lanes);
  return Math.max(TL_BIG_LANE.min, Math.min(TL_BIG_LANE.max, h));
}

// visibleLaneCount: hvor mange rader bjelkene i utsnittet fromDay–toDay
// bruker (minst én). Sporet får bare så mange rader, så en opphopning langt
// utenfor bildet ikke gjør bjelkene du ser, tynne.
function visibleLaneCount(ranges, fromDay, toDay) {
  var n = 1;
  (ranges || []).forEach(function(r) {
    if (r.end > fromDay && r.start < toDay) n = Math.max(n, r.row + 1);
  });
  return n;
}

// timelineOverdueBands: forfalt-båndene — ett per sak belegget bokfører som
// forfalt (planen er passert; Ny, Viderebehandling og OP-saker i en
// arbeidsfase, fordelt, ikke oppdrag).
// En utsatt sak er forfalt fra fristen, men bokføres først når planen er
// passert, som belegget (planOverdue). Hvert bånd ligger over de samme
// arbeidsdagene som belegget bokfører saken på: offsetsFor(n) gir de n første
// arbeidsdagene fra i dag (overduePenaltyOffsets), og n er sakens arbeidsvindu
// (r.overdueWorkdays). En liste i stedet for en funksjon brukes for alle.
// Dagene slås sammen til sammenhengende stykker [fra, til) i dager etter i dag.
// En OP-sak med to forfalte blokker (fasen og den anslåtte Avgjørelse) får ett
// bånd, så langt som den lengste.
function timelineOverdueBands(ranges, offsetsFor) {
  function segments(offsets) {
    var segs = [];
    (offsets || []).forEach(function(d) {
      var last = segs[segs.length - 1];
      if (last && last[1] === d) last[1] = d + 1; else segs.push([d, d + 1]);
    });
    return segs;
  }
  var byId = {}, order = [];
  (ranges || []).forEach(function(r) {
    if (!(r.planOverdue && !r.isOppdrag && !r.unassigned && !r.medlDone && !r.prioLate &&
      (r.status === 'ny' || r.status === 'viderebehandling' || (r.isOpCase && r.opWork)))) return;
    var offsets = typeof offsetsFor === 'function' ? offsetsFor(r.overdueWorkdays) : offsetsFor;
    if (!offsets || !offsets.length) return;
    var prev = byId[r.id];
    if (prev && prev.days >= offsets.length) return;
    var band = { id: r.id, caseNumber: r.caseNumber, days: offsets.length, segments: segments(offsets) };
    if (!prev) order.push(r.id);
    byId[r.id] = band;
  });
  return order.map(function(id) { return byId[id]; });
}

// bufferWord: en buffer i dra-brikken — negativ buffer er en utsettelse.
function bufferWord(n) {
  return n < 0 ? 'utsatt ' + (-n) : String(n);
}

// timelineDragChip: teksten i brikken over en bjelke som dras — bufferen før
// og nå, og datoene det gir. warn: saken er utsatt mer enn POSTPONE_WARN_DAYS (ikke når noLimit:
// Ny med prioritet har ingen grense).
// blocked: bjelken er dratt mot fristen og kan ikke gå forbi den.
function timelineDragChip(origBuffer, newBuffer, typeDefault, effTxt, dueTxt, blocked, noLimit) {
  var head = 'Buffer ' + bufferWord(origBuffer) + ' → ' + bufferWord(newBuffer) +
             (Math.abs(newBuffer) === 1 ? ' dag' : ' dager') +
             (newBuffer === typeDefault ? ' · standard' : '');
  var warn = !noLimit && -newBuffer > POSTPONE_WARN_DAYS;
  var sub = blocked ? 'Bare viderebehandling kan flyttes etter fristen'
          : warn ? 'Over ' + POSTPONE_WARN_DAYS + ' dager etter fristen · planlagt ' + effTxt
          : newBuffer < 0 ? 'planlagt ' + effTxt + ' · frist ' + dueTxt
          : (newBuffer > 0 ? 'buffret til ' + effTxt + ' · ' : '') + 'frist ' + dueTxt;
  return { head: head, sub: sub, warn: warn };
}

// Popupen i tidslinjen venter litt før den vises, så den ikke blafrer når du
// bare fører musen over sporet. Står en popup allerede (eller ble den nettopp
// lukket), byttes den med en gang når du går videre til neste bjelke.
var TL_POPUP_DELAY_MS = 500;
var TL_POPUP_WARM_MS  = 300;
// Luft mellom popupen og sporet, og til vinduskanten (px); pilen står i den.
var TL_POPUP_GAP_PX   = 8;

// timelinePopupDelay: hvor lenge popupen skal vente (ms) — 0 når en popup
// står, eller ble lukket for under TL_POPUP_WARM_MS siden.
function timelinePopupDelay(isVisible, msSinceHidden) {
  return isVisible || msSinceHidden < TL_POPUP_WARM_MS ? 0 : TL_POPUP_DELAY_MS;
}

// timelinePopupPosition: hvor popupen står (vinduskoordinater). Over sporet
// (trackTop–trackBottom), så den ikke dekker bjelkene; under når det ikke er
// plass over; passer den ingen av stedene, på siden med mest plass, holdt
// innenfor vinduet. Vannrett midtstilt på anchorX (musen, eller midt på
// bjelken med tastaturet) og innenfor vinduet. arrowX er hvor pilen peker,
// målt fra popupens venstre kant; below sier at pilen peker opp.
function timelinePopupPosition(anchorX, trackTop, trackBottom, popupW, popupH, viewportW, viewportH) {
  var gap = TL_POPUP_GAP_PX;
  var left = Math.max(gap, Math.min(anchorX - popupW / 2, viewportW - popupW - gap));
  var arrowX = Math.max(10, Math.min(popupW - 10, anchorX - left));
  var roomAbove = trackTop - gap - gap;
  var roomBelow = viewportH - trackBottom - gap - gap;
  var below = popupH > roomAbove && (popupH <= roomBelow || roomBelow > roomAbove);
  var top = below
    ? Math.max(gap, Math.min(trackBottom + gap, viewportH - popupH - gap))
    : Math.max(gap, trackTop - gap - popupH);
  return { left: Math.round(left), top: Math.round(top), arrowX: Math.round(arrowX), below: below };
}

// timelineKeyBuffer: ny buffer når Alt + pil trykkes på en bjelke. Pil til
// venstre flytter bjelken tidligere (større buffer), til høyre senere — som
// når den dras, og med samme grenser. null for andre taster.
function timelineKeyBuffer(origBuffer, key, max, min) {
  var step = key === 'ArrowLeft' ? 1 : key === 'ArrowRight' ? -1 : 0;
  if (!step) return null;
  return Math.max(min == null ? 0 : min, Math.min(max, origBuffer + step));
}

var cases = loadCases();

// Saksdetaljer (pt_sak_<id>) for saker som ikke finnes lenger. Alt med
// prefikset regnes som saksdata, så innstillinger må aldri lagres under det.
// Ren funksjon — se test/dataIntegrity.test.js.
function orphanSakKeys(keys, ids, prefix) {
  return keys.filter(function(k) {
    return typeof k === 'string' && k.indexOf(prefix) === 0 && !ids[k.slice(prefix.length)];
  });
}

// Rydd opp foreldreløse pt_sak_*-nøkler (saker slettet før opprydding ble innført).
// Kjøres fra init() når fanen vet at den skriver: en annen fane kan stå midt
// mellom å skrive pt_sak_X og pt_cases, og da ville X sett foreldreløs ut.
function cleanupOrphanSakKeys() {
  var raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch(e) { return; }
  if (!raw) return; // ingen sakliste — ikke rydd (kan være første oppstart)
  var ids = {};
  try { (JSON.parse(raw) || []).forEach(function(c) { if (c && c.id) ids[c.id] = true; }); }
  catch(e) { return; } // korrupt sakliste — ikke rydd
  var keys = [];
  for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
  orphanSakKeys(keys, ids, SAK_KEY_PREFIX).forEach(function(k) { try { pdRemoveItem(k); } catch(e) { /* beste forsøk; prøves igjen ved neste oppstart */ } });
}

// ── CPC-database ───────────────────────────────────
var _cpcDb = null;
var _cpcKeys = null;
var _cpcIndex = null; // cpcBuildIndex(_cpcKeys): nøkler uten mellomrom og skråstrek, for søk
var _CPC_DB_NAME = 'PatentDeskCPC';
var _CPC_STORE   = 'classes';
var _CPC_KEY     = 'all';
var _CPC_VERSION = 1; // øk ved framtidige endringer i CPC-lagerets struktur

// ── CPC-søk ────────────────────────────────────────
// Søk og Enter ser bort fra mellomrom og skråstrek: «b63b3514» finner B63B35/14.
// Uten skråstrek blir noen koder like (A44B1/126 og A44B11/26), så indeksen
// holder en liste per nøkkel. Rene funksjoner — se test/cpcSearch.test.js.
function cpcFlat(s) {
  return String(s == null ? '' : s).replace(/[\s\/]+/g, '').toUpperCase();
}

function cpcBuildIndex(keys) {
  var flat = new Array(keys.length);
  var byFlat = Object.create(null);
  for (var i = 0; i < keys.length; i++) {
    var f = cpcFlat(keys[i]);
    flat[i] = f;
    (byFlat[f] || (byFlat[f] = [])).push(keys[i]);
  }
  return { flat: flat, byFlat: byFlat };
}

// Eksakt treff først, så koder som begynner med teksten, i CPC-rekkefølge.
function cpcMatches(query, keys, index, limit) {
  var q = cpcFlat(query);
  if (!q || !keys || !index) return [];
  var out = (index.byFlat[q] || []).slice(0, limit);
  for (var i = 0; i < keys.length && out.length < limit; i++) {
    if (index.flat[i].indexOf(q) === 0 && out.indexOf(keys[i]) === -1) out.push(keys[i]);
  }
  return out;
}

// Hva Enter i CPC-feltet skal lagre: exact (databasens kode), ambiguous,
// unknown eller nodb (databasen ikke lastet). code er alltid uten mellomrom.
function cpcResolveInput(text, db, index) {
  var raw = String(text == null ? '' : text).replace(/\s+/g, '').toUpperCase();
  if (!raw) return { status: 'empty', code: '' };
  if (!db || !index) return { status: 'nodb', code: raw };
  if (db[raw]) return { status: 'exact', code: raw };
  var m = index.byFlat[cpcFlat(raw)] || [];
  if (m.length === 1) return { status: 'exact', code: m[0] };
  if (m.length > 1) return { status: 'ambiguous', code: raw, codes: m.slice() };
  return { status: 'unknown', code: raw };
}

function cpcInputMessage(res) {
  if (res.status === 'ambiguous') {
    return res.code + ' kan være ' + res.codes.join(' eller ') + '. Velg en av dem i lista.';
  }
  if (res.status === 'unknown') {
    return 'Fant ikke ' + res.code + ' i CPC-databasen. Trykk Enter igjen for å legge den til likevel.';
  }
  return '';
}

function cpcSearch(query) {
  if (!_cpcDb || !query) return [];
  return cpcMatches(query, _cpcKeys, _cpcIndex, 10).map(function(code) {
    return { code: code, title: _cpcDb[code].t };
  });
}

// ── CPC-UI-funksjoner er definert i SEKSJON 5 ──────
// _cpcSetBanner, _cpcSetLoaded, _cpcShowNotice, _cpcHideNotice,
// _cpcCheckFirstTime, _cpcUpdateSettingsStatus

function _cpcLoaded(data) {
  // Valider at det er nytt format ({t, l}) og ikke gammelt (streng-verdier)
  var keys = Object.keys(data);
  if (keys.length > 0 && typeof data[keys[0]] === 'string') {
    showToast('Gammelt CPC-format oppdaget — last inn ny cpc_v2.json.');
    return;
  }
  _cpcDb   = data;
  _cpcKeys = keys;
  // Forhåndsnormaliser nøklene én gang, så søk slipper replace/toUpperCase per nøkkel per tastetrykk
  _cpcIndex = cpcBuildIndex(keys);
  _cpcSetLoaded();
  _cpcHideNotice();
}

// ── IndexedDB helpers ──────────────────────────────
function _cpcOpenDb(cb) {
  var req;
  // indexedDB.open kan kaste synkront (privat modus, blokkert lagring)
  try { req = indexedDB.open(_CPC_DB_NAME, _CPC_VERSION); }
  catch(e) { cb(e); return; }
  req.onupgradeneeded = function(e) {
    // Idempotent oppretting, så fremtidige versjonsløft ikke kaster «store finnes allerede»
    var db = e.target.result;
    if (!db.objectStoreNames.contains(_CPC_STORE)) db.createObjectStore(_CPC_STORE);
  };
  req.onsuccess = function(e) { cb(null, e.target.result); };
  req.onerror   = function(e) { cb((e.target && e.target.error) || new Error('IndexedDB utilgjengelig')); };
}

function _cpcSaveToDb(data, cb) {
  _cpcOpenDb(function(err, db) {
    if (err) { cb(err); return; }
    var tx = db.transaction(_CPC_STORE, 'readwrite');
    tx.objectStore(_CPC_STORE).put(data, _CPC_KEY);
    tx.oncomplete = function() { cb(null); };
    tx.onerror    = function(e) { cb(e.target.error); };
  });
}

function _cpcLoadFromDb(cb) {
  _cpcOpenDb(function(err, db) {
    if (err) { cb(err); return; }
    var req = db.transaction(_CPC_STORE, 'readonly').objectStore(_CPC_STORE).get(_CPC_KEY);
    req.onsuccess = function(e) { cb(null, e.target.result || null); };
    req.onerror   = function(e) { cb(e.target.error); };
  });
}

function _cpcTryLoadFromDb() {
  _cpcSetBanner('<span class="cpc-banner-loading"><span class="spinner" aria-hidden="true"></span>Laster…</span>');
  _cpcLoadFromDb(function(err, data) {
    if (err || !data) {
      _cpcSetBanner(
        '<span class="cpc-banner-text">Autofullfør ikke tilgjengelig</span>' +
        '<button class="cpc-load-banner-btn" id="btn-cpc-load">Last inn</button>'
      );
      _initCpcLoadButton();
      _cpcCheckFirstTime();
      return;
    }
    _cpcLoaded(data);
    _cpcHideNotice();
  });
}

// Migrer pt_sak_*: fjern desc fra klasser i eksisterende data.
// Engangsjobb — flagget hindrer at alle nøkler itereres ved hver oppstart.
// Kjøres fra init() når fanen vet at den skriver.
function stripStoredClassDescs() {
  // NB: flagget må ikke starte med pt_sak_ — da ville oppryddingen av foreldreløse nøkler slettet det
  try { if (localStorage.getItem('pt_desc_stripped') === '1') return; } catch(e) { return; }
  for (var i = 0; i < localStorage.length; i++) {
    var key = localStorage.key(i);
    if (!key || key.indexOf(SAK_KEY_PREFIX) !== 0) continue;
    try {
      var d = JSON.parse(localStorage.getItem(key));
      if (d && Array.isArray(d.classes) && d.classes.some(function(c) { return c.desc !== undefined; })) {
        d.classes = d.classes.map(cpcKeepClassFields);
        pdSetItem(key, JSON.stringify(d));
      }
    } catch(e) { /* gjenværende desc er ufarlig; korrupt JSON meldes av loadSakData */ }
  }
  try { pdSetItem('pt_desc_stripped', '1'); } catch(e) { /* flagget mangler: jobben kjøres igjen neste gang */ }
}

var stats = loadStats();
var medlesing = fillMedlesingDue(loadMedlesing());
var activeMedlesingId = null;
var vacations = loadVacations();
var productionGoal = loadGoal();
var beleggHorizon  = loadBeleggHorizon();
var beleggCounts   = loadBeleggCounts();
var typeBuffers    = loadTypeBuffers();
var workWindows    = loadWorkWindows();
var deadlines      = loadDeadlines();
var opPlan         = loadOpPlan();
var homeDeadlineFilter = loadHomeDeadlineFilter();
var docLayout = loadDocLayout();
var activeCase = loadActiveCase();
var unassignedReminder = loadUnassignedReminder();
var medleserList = loadMedleserList();
var medlLog      = loadMedlLog();
var _tlView = loadTlView();
var _tlConfig = {
  'home-timeline':  { horizon: _tlView.home.horizon, axisMode: _tlView.home.axisMode, typeFilter: _tlView.home.typeFilter.slice(), showHistory: _tlView.home.showHistory },
  'cases-timeline': { horizon: _tlView.home.horizon, axisMode: _tlView.home.axisMode, typeFilter: ['ny', 'oppdrag'] },
  'modal-timeline': { horizon: _tlView.modal.horizon, axisMode: _tlView.modal.axisMode, typeFilter: MODAL_TIMELINE_TYPES.slice() },
  // Stor visning (⤢): kopieres fra tidslinjen den åpnes fra, lagres ikke
  'big-timeline':   { horizon: _tlView.home.horizon, axisMode: _tlView.home.axisMode, typeFilter: [] },
};
// «Til fordeling» viser det samme som «Legg til saker»: samme innstillinger
_tlConfig['fd-timeline'] = _tlConfig['modal-timeline'];
// Saksliste-tidslinjen forhåndskrysser av sakstypen(e) som svarer til siden du
// står på; brukeren kan fritt overstyre valget mens den står på siden.
// Nullstilles kun når aktiv side faktisk endres, ikke ved hver render().
var _tlPageDefaults = {
  ny:               ['ny', 'oppdrag'],
  fristarkiv:       ['fristarkiv'],
  viderebehandling: ['viderebehandling'],
  oppdrag:          ['oppdrag'],
  op:               ['op']
};
var _tlLastCasesPage = null;

