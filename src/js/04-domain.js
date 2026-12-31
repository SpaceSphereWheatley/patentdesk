// ════════════════════════════════════════════════════════════════════════════
// SEKSJON 2 · DOMENEFUNKSJONER
// Rene funksjoner uten sideeffekter — ingen DOM, ingen localStorage
// Dato, frist, kravregler, statistikkberegning, eksport/import-formatering
// ════════════════════════════════════════════════════════════════════════════

// ── Hjelpefunksjoner ───────────────────────────────
function daysUntil(dateStr) {
  var today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(dateStr + 'T00:00:00') - today) / 86400000);
}

// Beregner påskedag via Meeus/Jones/Butcher-algoritmen.
// Variabelnavnene (a–m) er algoritmens egne — se https://en.wikipedia.org/wiki/Date_of_Easter#Anonymous_Gregorian_algorithm
function easterSunday(year) {
  var a = year % 19, b = Math.floor(year / 100), c = year % 100;
  var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  var i = Math.floor(c / 4), k = c % 4;
  var l = (32 + 2 * e + 2 * i - h - k) % 7;
  var m = Math.floor((a + 11 * h + 22 * l) / 451);
  var month = Math.floor((h + l - 7 * m + 114) / 31);
  var day   = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

var _holidayCache = {};
// Returns [{date:'YYYY-MM-DD', name:'...'}] for offentlige fridager og fri-aftener.
function getNorwegianHolidays(year) {
  if (_holidayCache[year]) return _holidayCache[year];
  var e = easterSunday(year);
  function addDays(d, n) { var r = new Date(d); r.setDate(r.getDate() + n); return r; }
  function fmt(d) { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  var days = [
    {date: fmt(new Date(year,0,1)),   name: 'Nyttårsdag'},
    {date: fmt(addDays(e,-3)),        name: 'Skjærtorsdag'},
    {date: fmt(addDays(e,-2)),        name: 'Langfredag'},
    {date: fmt(e),                    name: '1. påskedag'},
    {date: fmt(addDays(e,1)),         name: '2. påskedag'},
    {date: fmt(new Date(year,4,1)),   name: 'Arbeidernes dag'},
    {date: fmt(new Date(year,4,17)),  name: 'Grunnlovsdagen'},
    {date: fmt(addDays(e,39)),        name: 'Kristi himmelfartsdag'},
    {date: fmt(addDays(e,49)),        name: '1. pinsedag'},
    {date: fmt(addDays(e,50)),        name: '2. pinsedag'},
    {date: fmt(new Date(year,11,24)), name: 'Julaften'},
    {date: fmt(new Date(year,11,25)), name: '1. juledag'},
    {date: fmt(new Date(year,11,26)), name: '2. juledag'},
    {date: fmt(new Date(year,11,31)), name: 'Nyttårsaften'}
  ];
  _holidayCache[year] = days;
  return days;
}

// holidayYearOffsets: hvilke år (relativt til inneværende år, 0) man må
// hente helligdager for, gitt hvor mange dager tilbake (pastDays) og frem
// (horizonDays) tidslinjen strekker seg. Går tilbake til -1 (i fjor) så
// snart pastDays strekker seg over årsskiftet — ellers mangler helligdager
// fra desember/november i tidslinjens fortidsvindu.
function holidayYearOffsets(pastDays, horizonDays) {
  var from = 0 - Math.ceil(pastDays / 365); // 0 - x (not -x) to avoid a -0 result when pastDays is 0
  var to   = Math.ceil(horizonDays / 365);
  var offsets = [];
  for (var yi = from; yi <= to; yi++) offsets.push(yi);
  return offsets;
}

function isNonWorkday(date) {
  var dow = date.getDay();
  if (dow === 0 || dow === 6) return true;
  var dateStr = date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
  if (getNorwegianHolidays(date.getFullYear()).some(function(h) { return h.date === dateStr; })) return true;
  if (vacations && vacations.some(function(v) { return dateStr >= v.from && dateStr <= v.to; })) return true;
  return false;
}

// Finner neste fridag (offentlig fridag eller ferie) fra og med i dag.
// Returnerer {days, label, date} eller null hvis ingen funnet innen 2 år.
function getNextHoliday() {
  var today = new Date(); today.setHours(0,0,0,0);
  function fmt(d) { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  for (var i = 0; i <= 730; i++) {
    var d = new Date(today); d.setDate(d.getDate() + i);
    if (d.getDay() === 0 || d.getDay() === 6) continue; // vanlige helger teller ikke
    var dateStr = fmt(d);
    var holiday = getNorwegianHolidays(d.getFullYear()).find(function(h) { return h.date === dateStr; });
    if (holiday) return { days: i, label: holiday.name, date: dateStr };
    var vac = vacations.find(function(v) { return dateStr >= v.from && dateStr <= v.to; });
    if (vac) return { days: i, label: vac.label || 'Ferie', date: dateStr };
  }
  return null;
}

function workDaysUntil(dateStr) {
  var today = new Date(); today.setHours(0,0,0,0);
  var target = new Date(dateStr + 'T00:00:00');
  if (target <= today) return 0;
  var count = 0;
  var cur = new Date(today);
  cur.setDate(cur.getDate() + 1);
  while (cur <= target) {
    if (!isNonWorkday(cur)) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function formatDate(dateStr) {
  var d = new Date(dateStr + 'T00:00:00');
  return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
}

// Inclusive antall dager mellom to YYYY-MM-DD-datoer (f.eks. 1.–3. = 3 dager).
function vacationDurationDays(from, to) {
  return Math.round((new Date(to + 'T00:00:00') - new Date(from + 'T00:00:00')) / 86400000) + 1;
}

function formatDateTime(isoStr) {
  var d = new Date(isoStr);
  return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
}

function monthKey(isoStr) {
  var d = new Date(isoStr);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Notatet («Notater», synlig i oversikten) på én linje: linjeskift og ekstra
// mellomrom slås sammen. Ren funksjon — se test/caseNote.test.js.
function caseNotePreview(notes) {
  return String(notes || '').replace(/\s+/g, ' ').trim();
}

// Notatlinjen under tittelen i sakslistene og fristlista. Teksten kuttes med
// «…» i CSS; hele notatet, med linjeskift, står i verktøytipset. Saker uten
// notat får ingen linje. Ren funksjon — se test/caseNote.test.js.
function caseNoteHtml(c) {
  var preview = caseNotePreview(c && c.notes);
  if (!preview) return '';
  return '<span class="case-note" title="' + esc(String(c.notes).trim()) + '">' +
    '<svg class="ti" aria-hidden="true"><use href="#ti-file-text"/></svg>' +
    '<span class="case-note-text">' + esc(preview) + '</span></span>';
}

// Notatet som flagg i sakslistene og fristlista, i samme stil som Pågår,
// Ikke fordelt osv. Teksten kuttes med «…» i CSS; hele notatet står i
// verktøytipset. Ren funksjon — se test/caseFlags.test.js.
function caseNoteFlagHtml(c) {
  var preview = caseNotePreview(c && c.notes);
  if (!preview) return '';
  return '<span class="flag flag-note" title="' + esc(String(c.notes).trim()) + '">' +
    '<svg class="ti" aria-hidden="true"><use href="#ti-file-text"/></svg>' +
    '<span class="flag-text">' + esc(preview) + '</span></span>';
}

// Linjeskift (og mellomrommene rundt dem) blir ett mellomrom. Andre
// mellomrom står, så feltet kan brukes mens man skriver.
function oneLineNote(text) {
  return String(text || '').replace(/[ \t]*[\r\n]+[ \t]*/g, ' ');
}

// Et eldre notat som er lengre enn grensen eller har flere linjer. Det
// beholdes som det er; sakssiden tilbyr å flytte det til Intern.
function visibleNoteOverLimit(notes) {
  var t = String(notes || '').trim();
  return t.length > NOTE_VIS_MAX || /[\r\n]/.test(t);
}

// Advarselen under feltet for et eldre notat over grensen; tom ellers.
function visibleNoteWarnText(notes) {
  if (!visibleNoteOverLimit(notes)) return '';
  var t = String(notes).trim();
  return (/[\r\n]/.test(t) ? 'Notatet har flere linjer.' : 'Notatet er ' + t.length + ' tegn.') +
    ' Maks ' + NOTE_VIS_MAX + ' tegn på én linje; i listene vises det kuttet.';
}

// Telleren under notatfeltet. Teller som maxlength i feltet (rå lengde).
function noteCountText(value) {
  return String(value || '').length + ' / ' + NOTE_VIS_MAX;
}

// «Flytt hele notatet til Intern»: notatet havner under det interne notatet.
function moveNoteToInternal(visNotes, intNotes) {
  var vis = String(visNotes || '').trim();
  var int = String(intNotes || '').replace(/\s+$/, '');
  return { notes: '', sakNotes: !vis ? int : int ? int + '\n\n' + vis : vis };
}

// Escaper tekst og markerer søketreffet med <mark> — trygg mot HTML i lagrede stikkord
function highlightMatch(text, term) {
  text = String(text || ''); term = String(term || '');
  var i = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (i === -1) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + term.length)) + '</mark>' + esc(text.slice(i + term.length));
}

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function parseDate(str)      { return str ? str.replace(/\./g, '-') : ''; }
function toDisplay(dateStr)  { return dateStr ? dateStr.replace(/-/g, '.') : ''; }
function normaliseTags(str)  { return (str || '').split(',').map(function(t){ return t.trim(); }).filter(Boolean).join(', '); }
function sanitizeText(str)   { return (str || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ''); }

// Datoen må finnes: new Date('2026-02-31') ruller over til 3. mars i stedet
// for å feile, så dag og måned sjekkes mot det Date faktisk ga.
function isValidDate(str) {
  var norm = parseDate(str);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(norm)) return false;
  var d = new Date(norm + 'T00:00:00');
  if (isNaN(d.getTime())) return false;
  return d.getFullYear() === +norm.slice(0, 4) && d.getMonth() + 1 === +norm.slice(5, 7) && d.getDate() === +norm.slice(8, 10);
}

// filingDateFromInput: innleveringsdato fra modalfeltet. Tomt felt fjerner
// datoen (''), en gyldig dato gis i ISO-form, og en ugyldig gir null.
function filingDateFromInput(raw) {
  var t = (raw || '').trim();
  if (!t) return '';
  return isValidDate(t) ? parseDate(t) : null;
}

function monthsFromToday(n) { return addMonthsClamped(new Date(), n); }

// Samme dag n måneder senere, som YYYY-MM-DD. Finnes ikke dagen i den
// måneden, blir det månedens siste dag: 31. august + 6 mnd = 28. februar, ikke
// 3. mars. Ren funksjon — se test/logicFixes.test.js.
function addMonthsClamped(date, n) {
  var y = date.getFullYear(), m = date.getMonth() + n;
  var last = new Date(y, m + 1, 0).getDate();
  return isoLocalDate(new Date(y, m, Math.min(date.getDate(), last)));
}

function todayStr() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// dayRolloverDue: om siden skal tegnes på nytt fordi datoen har skiftet siden
// den sist ble tegnet. Appen står gjerne åpen over natten, og da ville «i
// dag»-linjen, forfalt-markeringen og belegget ellers ligget en dag etter.
// Venter mens brukeren holder på med noe (busy), så ingenting som skrives inn
// går tapt — det sjekkes igjen litt senere.
// Ren funksjon — se test/dayRollover.test.js.
function dayRolloverDue(renderedDay, today, busy) {
  if (!renderedDay || renderedDay === today) return false;
  return !busy;
}

function encodeCase(c) {
  var cfg = STATUS_CONFIG[c.status];
  return Object.assign({}, c, { status: cfg !== undefined && cfg.int !== undefined ? cfg.int : c.status });
}

function decodeCase(c) {
  var s = typeof c.status === 'number' ? (INT_TO_STATUS[c.status] || 'ny') : (c.status || 'ny');
  return Object.assign({}, c, { status: s });
}

// Feltene en CPC-klasse lagres og eksporteres med: kode, «I bruk», I/A-merket
// og notatet (schema 12). desc (eldre data) og alt annet fjernes.
function cpcKeepClassFields(cls) {
  var out = { code: cls.code, inUse: cls.inUse };
  if (cls.role === 'I' || cls.role === 'A') out.role = cls.role;
  var note = typeof cls.note === 'string' ? cpcCleanNote(cls.note) : '';
  if (note) out.note = note;
  return out;
}

function _stripClassDesc(sakData) {
  if (!sakData || !Array.isArray(sakData.classes)) return sakData;
  var out = Object.assign({}, sakData);
  out.classes = sakData.classes.map(function(cls) {
    return cpcKeepClassFields(cls);
  });
  return out;
}

function makeExportPayload() {
  // Samle alle pt_sak_*-nøkler
  var sakDetails = {};
  cases.forEach(function(c) {
    var sd = loadSakData(c.id);
    if (sd) { try { sakDetails[c.id] = _stripClassDesc(sd); } catch(e) { console.warn('PatentDesk: saksdata ble ikke med i eksporten (' + c.id + ')', e && e.name); } }
  });
  return {
    version: 2, exported: new Date().toISOString(),
    // Dataversjonen filen er skrevet med; en eldre app advarer/blokkerer (importSchemaCheck)
    schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION,
    statusMap: { '0':'ny','1':'viderebehandling','2':'fristarkiv','3':'avsluttet' },
    cases:      cases.map(encodeCase),
    stats:      stats,
    sakDetails: sakDetails,
    vacations:  vacations,
    goal:       productionGoal,
    beleggHorizon: beleggHorizon,
    beleggCounts: beleggCounts,
    docRoot:    loadDocRoot() || null,
    userName:   loadUserName() || null,
    caseSource: loadCaseSource().url ? loadCaseSource() : null,
    // Bare en egendefinert mal eksporteres; null = standardmalen, så den
    // fortsatt følger med når standardmalen endres i en ny versjon
    checklistTemplate: _customChecklistTemplate(),
    checklistTemplateOp: _customOpChecklistTemplate(),
    conclusionTemplate: _customConclusionTemplate(),
    typeBuffers: typeBuffers,
    workWindows: workWindows,
    workWindowUnit: 'workdays',
    deadlines:  deadlines,
    opPlan:     opPlan,
    planRules:  planRules,
    homeDeadlineFilter: homeDeadlineFilter,
    docLayout:  docLayout,
    activeCase: activeCase,
    unassignedReminder: unassignedReminder,
    medlesing:  medlesing,
    medlesere:  medleserList,
    medlLog:    medlLog,
    devTodos:   devTodos,
    palette:    loadPalette()
  };
}

// 'newer' når filen er skrevet av en app med nyere dataversjon enn denne, så
// felt denne versjonen ikke kjenner kan gå tapt. Mangler eller ugyldig
// schemaVersion (eldre filer) = 'ok'. Ren funksjon — se test/exportSchema.test.js.
function importSchemaCheck(data) {
  var v = data && data.schemaVersion;
  if (typeof v !== 'number' || !isFinite(v) || v < 0 || Math.floor(v) !== v) return 'ok';
  return v > SCHEMA_VERSION ? 'newer' : 'ok';
}

// Advarselen i import-dialogen for en fil fra en nyere app, eller ''.
// appVersion kommer fra filen og tas bare med når den er en ren versjon.
function importNewerNotice(data) {
  if (importSchemaCheck(data) !== 'newer') return '';
  var v = data.appVersion;
  var ver = (typeof v === 'string' && /^v\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v)) ? ' (' + v + ')' : '';
  return 'Filen er fra en nyere PatentDesk' + ver + '. Noen data kan gå tapt ved import — oppdater appen først.';
}

// En mal kan komme fra en importert fil. id-en havner i et HTML-attributt og
// som nøkkel i saksdataene, så den begrenses til trygge tegn (standardmalene og
// editorens cleUid oppfyller dette).
function isValidChecklistTemplate(tpl) {
  return Array.isArray(tpl) && tpl.length > 0 && tpl.every(function(p) {
    return p && typeof p.phase === 'string' && Array.isArray(p.items) && p.items.every(function(i) {
      return i && typeof i.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(i.id) && typeof i.label === 'string';
    });
  });
}

// Den egne OP-malen, eller null når standardmalen gjelder (eksporteres som null).
function _customOpChecklistTemplate() {
  try {
    var tpl = JSON.parse(localStorage.getItem(CHECKLIST_OP_KEY));
    return isValidChecklistTemplate(tpl) ? tpl : null;
  } catch(e) { return null; }
}

function _customChecklistTemplate() {
  try {
    var tpl = JSON.parse(localStorage.getItem(CHECKLIST_KEY));
    return isValidChecklistTemplate(tpl) ? fixChecklistLabels(tpl) : null;
  } catch(e) { return null; }
}

// Navn, sjekkliste-mal, fristbuffer, medlesinger, fristfilteret på Oversikt,
// pågående sak og medleserlista med utsendingsloggen fra en eksportfil, validert.
// Bare felt som finnes og er gyldige tas med, så eldre filer uten feltene ikke
// endrer noe. checklistTemplate: null betyr «bruk standardmalen»;
// activeCase: null betyr «ingen sak markert». Påminnelsen for saker som ikke
// er fordelt, tas bare med når verdien er gyldig.
function readImportSettings(d) {
  var out = {};
  if (typeof d.userName === 'string') out.userName = d.userName.trim();
  if (d.checklistTemplate === null) out.checklistTemplate = null;
  else if (isValidChecklistTemplate(d.checklistTemplate)) out.checklistTemplate = d.checklistTemplate;
  // OP-malen: null = standardmalen (det en eksport med standardmalen har).
  // Som for de andre feltene endrer en fil uten feltet ingenting.
  if (d.checklistTemplateOp === null) out.checklistTemplateOp = null;
  else if (isValidChecklistTemplate(d.checklistTemplateOp)) out.checklistTemplateOp = d.checklistTemplateOp;
  // Konklusjon-malen: null = standardteksten, ellers bare språkene som er gyldige.
  if (d.conclusionTemplate === null) out.conclusionTemplate = null;
  else if (d.conclusionTemplate) {
    var concl = normalizeConclusionTpl(d.conclusionTemplate);
    if (concl) out.conclusionTemplate = concl;
  }
  // Eldre eksportfiler har bare én global fristbuffer; den fyller begge typene.
  var legacyBuf = (typeof d.fristBuffer === 'number' && isFinite(d.fristBuffer) && d.fristBuffer >= 0) ? d.fristBuffer : undefined;
  if ((d.typeBuffers && typeof d.typeBuffers === 'object' && !Array.isArray(d.typeBuffers)) || legacyBuf !== undefined) {
    out.typeBuffers = normalizeTypeBuffers(d.typeBuffers, legacyBuf);
  }
  if (d.workWindows && typeof d.workWindows === 'object' && !Array.isArray(d.workWindows)) {
    // Eksport fra før v4.42.0 har varigheter i kalenderdager
    out.workWindows = normalizeWorkWindows(d.workWindowUnit === 'workdays' ? d.workWindows : migrateWorkWindowsToWorkdays(d.workWindows));
  }
  if (d.deadlines && typeof d.deadlines === 'object' && !Array.isArray(d.deadlines)) {
    out.deadlines = normalizeDeadlines(d.deadlines);
  }
  if (d.opPlan && typeof d.opPlan === 'object' && !Array.isArray(d.opPlan)) {
    out.opPlan = normalizeOpPlan(d.opPlan);
  }
  if (d.planRules && typeof d.planRules === 'object' && !Array.isArray(d.planRules)) {
    out.planRules = normalizePlanRules(d.planRules);
  }
  if (Array.isArray(d.medlesing)) {
    // Eldre filer uten frist: opprettelsesdatoen blir fristen (som migreringen)
    out.medlesing = normalizeMedlesingList(d.medlesing);
  }
  if (d.homeDeadlineFilter && typeof d.homeDeadlineFilter === 'object') {
    out.homeDeadlineFilter = normalizeHomeDeadlineFilter(d.homeDeadlineFilter);
  }
  if (d.docLayout && typeof d.docLayout === 'object' && !Array.isArray(d.docLayout)) {
    out.docLayout = normalizeDocLayout(d.docLayout);
  }
  // Fargepaletten: bare en kjent palett tas med; en eldre fil uten den endrer ingenting
  if (typeof d.palette === 'string' && normalizePalette(d.palette) === d.palette) out.palette = d.palette;
  if (d.activeCase === null) out.activeCase = null;
  else if (d.activeCase !== undefined && normalizeActiveCase(d.activeCase)) out.activeCase = normalizeActiveCase(d.activeCase);
  if (typeof d.unassignedReminder === 'number' && normalizeUnassignedReminder(d.unassignedReminder) === Math.floor(d.unassignedReminder)) {
    out.unassignedReminder = normalizeUnassignedReminder(d.unassignedReminder);
  }
  // Belegg-horisonten har bare tre gyldige valg; målet er et helt tall ≥ 0.
  if ([30, 60, 90].indexOf(d.beleggHorizon) !== -1) out.beleggHorizon = d.beleggHorizon;
  if (d.beleggCounts && typeof d.beleggCounts === 'object' && !Array.isArray(d.beleggCounts)) {
    out.beleggCounts = normalizeBeleggCounts(d.beleggCounts);
  }
  if (typeof d.goal === 'number' && isFinite(d.goal) && d.goal >= 0 && Math.floor(d.goal) === d.goal) out.goal = d.goal;
  if (Array.isArray(d.medlesere)) out.medlesere = normalizeMedleserList(d.medlesere);
  if (Array.isArray(d.medlLog))   out.medlLog   = normalizeMedlLog(d.medlLog);
  // Utviklingslista flettes inn (se DATA_IMPORT); en fil uten feltet endrer ingenting
  if (Array.isArray(d.devTodos))  out.devTodos  = normalizeDevTodos(d.devTodos);
  // null = ingen lenke satt
  if (d.caseSource === null || (d.caseSource && typeof d.caseSource === 'object')) out.caseSource = normalizeCaseSource(d.caseSource);
  return out;
}

// ── Pågående sak ───────────────────────────────────
// En markering for å huske hvilken sak du holder på med. Den er ikke en
// status og påvirker verken belegg eller frister. Maks én sak om gangen, så
// den lagres som én innstilling ({ id, since }) og ikke som et felt på sakene.
// Bare egen arbeid kan markeres: Ny, Viderebehandling, aktive oppdrag og
// OP-saker i en arbeidsfase. I
// Fristarkiv er brevet sendt og fristen søkerens, og en sak som ikke er
// fordelt ennå er ikke din.
// Rene funksjoner — se test/activeCase.test.js.
function canBeActiveCase(c) {
  if (!c || c.status === 'avsluttet') return false;
  if (isUnassigned(c)) return false;
  if (c.type === 'oppdrag') return true;
  if (isOpCase(c)) return isOpWorkPhase(c);
  return c.status === 'ny' || c.status === 'viderebehandling';
}

function normalizeActiveCase(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id === '') return null;
  return { id: raw.id, since: typeof raw.since === 'string' ? raw.since : null };
}

// Samme sak igjen fjerner markeringen; en annen sak flytter den.
function toggleActiveCase(mark, id, nowIso) {
  if (mark && mark.id === id) return null;
  return { id: id, since: nowIso };
}

// Markeringen etter angre. Handlingen som angres kan ha fjernet den (sendt
// til Fristarkiv, avsluttet, slettet), og da kommer den tilbake. Har du
// markert en annen sak i mellomtiden, er det det nyeste valget som gjelder.
function activeCaseAfterUndo(snapshot, current) {
  if (current) return current;
  return (snapshot && snapshot.activeCase) || null;
}

// «Angre» for slettet sitering / færre krav gjenoppretter hele docs/claims.
// Endres sakens krav eller siteringer etterpå, må øyeblikksbildet forkastes,
// ellers ville «Angre» overskrive de senere endringene.
function undoInvalidatedBy(snapshot, actionType, payload) {
  // «Flytt hele notatet til Intern»: en senere endring i et av notatene på
  // saken (også lagring i «Rediger sak») skal ikke overskrives av angre-steget.
  if (snapshot && snapshot.sakNotesBefore !== undefined && payload && payload.id === snapshot.caseId) {
    if (actionType === 'SAK_NOTES_CHANGE' || actionType === 'CASE_EDIT') return true;
    if (actionType === 'CASE_FIELD_UPDATE' && payload.patch && 'notes' in payload.patch) return true;
  }
  // «Sorter etter hierarki»: en senere endring i klassene på saken står.
  if (snapshot && snapshot.mode === 'classes') {
    return !!payload && payload.id === snapshot.caseId &&
      ['CPC_ADD', 'CPC_REMOVE', 'CPC_INUSE_TOGGLE', 'CPC_MOVE', 'CPC_SORT', 'CPC_ROLE_SET', 'CPC_NOTE_SET'].indexOf(actionType) !== -1;
  }
  if (!snapshot || (snapshot.mode !== 'docs' && snapshot.mode !== 'claims')) return false;
  if (!payload || payload.id !== snapshot.caseId) return false;
  return ['CLAIM_TOGGLE', 'CLAIM_SET', 'CLAIM_SKIP_TOGGLE', 'CLAIM_FORMAL_TYPE_TOGGLE', 'CLAIM_DOC_TOGGLE', 'CLAIM_DEP_CHANGE',
    'CLAIM_LABEL_CHANGE', 'CLAIM_NOTE_CHANGE',
    'DOC_ADD', 'DOC_ADD_FROM_CHART', 'DOC_REMOVE', 'DOC_MOVE', 'DOC_RESTORE', 'DOC_FIELD_CHANGE', 'DOC_AUTO_FLAGS',
    'SAK_CLAIM_COUNT_CHANGE', 'CLAIM_MAPPING_CHANGE'].indexOf(actionType) !== -1;
}

// «Angre» for en endring på én sak: verdiene feltene i patch hadde før.
// extra er resten av øyeblikksbildet (pågående sak, medlesingsloggen).
function undoPatchSnapshot(c, patch, extra) {
  var before = {};
  Object.keys(patch).forEach(function(k) { before[k] = Object.prototype.hasOwnProperty.call(c, k) ? c[k] : undefined; });
  return Object.assign({ mode: 'patch', caseId: c.id, before: before, logIds: [], label: c.caseNumber }, extra);
}

// Sakslista etter «Angre». Bare saken handlingen gjaldt røres: en endring
// får tilbake feltene den overskrev, en slettet sak settes inn igjen der den
// sto. Andre saker, og andre felt på samme sak, endret mens varselet sto
// framme, blir stående. Samme array tilbake når det ikke er noe å angre.
// Ren funksjon — se test/logicFixes.test.js.
function casesAfterUndo(current, snap) {
  // Flere saker endret i én handling (automatisk planlegging): hver får
  // tilbake feltene som ble overskrevet
  if (snap.mode === 'multi') {
    return (snap.items || []).reduce(function(acc, item) {
      return casesAfterUndo(acc, { mode: 'patch', caseId: item.caseId, before: item.before });
    }, current);
  }
  if (snap.mode !== 'patch' && snap.mode !== 'reinsert') return current; // f.eks. krav: ikke i sakslista
  var idx = current.findIndex(function(c) { return c.id === snap.caseId; });
  if (snap.mode === 'reinsert') {
    if (idx !== -1) return current;
    var out = current.slice();
    out.splice(Math.min(snap.index, out.length), 0, snap.before);
    return out;
  }
  if (idx === -1) return current;
  return current.map(function(c) {
    if (c.id !== snap.caseId) return c;
    var next = Object.assign({}, c);
    Object.keys(snap.before).forEach(function(k) {
      if (snap.before[k] === undefined) delete next[k]; else next[k] = snap.before[k];
    });
    return next;
  });
}

// Hendelsesloggen etter «Angre»: bare hendelsene handlingen skrev fjernes.
// Ren funksjon — se test/logicFixes.test.js.
function statsLogAfterUndo(log, logIds) {
  var ids = logIds || [];
  return (log || []).filter(function(e) { return ids.indexOf(e.id) === -1; });
}

// Saken markeringen peker på — eller null når den er slettet eller ikke
// lenger kan markeres (sendt til Fristarkiv, avsluttet).
function resolveActiveCase(mark, cases) {
  if (!mark) return null;
  var c = cases.find(function(x) { return x.id === mark.id; });
  return canBeActiveCase(c) ? c : null;
}

// ── Ikke fordelt ───────────────────────────────────
// En sak du har meldt deg på, men ikke fått fordelt ennå. Den er et felt på
// saken ({ unassigned, unassignedSince }), ikke en status: saken er en vanlig
// Ny søknad med frist, og det eneste som er usikkert er om den blir din.
// Til den er bekreftet teller den ikke i belegg, forfalt-tallet eller
// sakstellingene, og den vises grå i lister og tidslinjer.
// Bare Ny søknader kan vente på fordeling. Et flagg som står igjen etter et
// statusbytte, ignoreres — da er saken din.
// Rene funksjoner — se test/unassigned.test.js.
var UNASSIGNED_REMINDER_DEFAULT = 14;
var UNASSIGNED_REMINDER_MAX = 365;
// Nye saker legges inn som ikke fordelt med mindre du fjerner haken —
// gjelder både én sak og «Flere saker». Redigering beholder sakens verdi.
var UNASSIGNED_NEW_DEFAULT = true;

function canBeUnassigned(c) {
  return isApplication(c) && (c.status || 'ny') === 'ny';
}

function isUnassigned(c) {
  return canBeUnassigned(c) && c.unassigned === true;
}

// Feltene som settes når saken markeres eller bekreftes. Tidspunktet for
// markeringen beholdes når en sak som allerede venter, lagres på nytt.
function unassignedPatch(c, on, nowIso) {
  if (!on || !canBeUnassigned(c)) return { unassigned: false, unassignedSince: null };
  return { unassigned: true, unassignedSince: isUnassigned(c) && c.unassignedSince ? c.unassignedSince : nowIso };
}

// priorityPatch: feltet som lagres for «Prioritet fra annen søknad». Bare
// søknader har det; tomt objekt-felt (undefined) fjerner det ved lagring.
function priorityPatch(c, on) {
  return { hasPriority: on && isApplication(c) ? true : undefined };
}

// priorityFromDates: en prioritetsdato før innleveringsdatoen betyr at
// søknaden krever prioritet fra en annen søknad. Brukes til å krysse av
// boksen i «Rediger sak»; den fjernes aldri av seg selv.
function priorityFromDates(filingDate, priorityDate) {
  return !!(filingDate && priorityDate && priorityDate < filingDate);
}

// Påminnelsen: antall dager før en sak som venter, merkes. 0 = av.
function normalizeUnassignedReminder(v) {
  return (typeof v === 'number' && isFinite(v) && v >= 0 && v <= UNASSIGNED_REMINDER_MAX)
    ? Math.floor(v) : UNASSIGNED_REMINDER_DEFAULT;
}

// Kalenderdager siden saken ble markert. Saker uten tidspunkt måles fra
// opprettelsen; mangler begge, er ventetiden ukjent (null). Et tidspunkt
// regnes om til lokal dato, så en sak markert like over midnatt får riktig dag.
function unassignedWaitDays(c, todayIso) {
  var since = (c && (c.unassignedSince || c.createdAt)) || '';
  if (typeof since !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(since)) return null;
  if (since.indexOf('T') > -1 && !isNaN(new Date(since))) {
    var d = new Date(since);
    since = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function utc(iso) { return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
  return Math.round((utc(todayIso) - utc(since)) / 86400000);
}

function isUnassignedStale(c, reminderDays, todayIso) {
  if (!reminderDays || !isUnassigned(c)) return false;
  var d = unassignedWaitDays(c, todayIso);
  return d !== null && d >= reminderDays;
}

// Saker som ville kommet i tillegg i belegget om du får dem. Er bryteren
// «Ikke fordelt» på (beleggCounts.unassigned), teller de allerede i tallet.
function countsAsPotentialBelegg(c) {
  var bc = (typeof beleggCounts !== 'undefined' && beleggCounts) || {};
  return !!c && !!c.dueDate && isUnassigned(c) && bc.unassigned !== true;
}

// ── Hos medleser ───────────────────────────────────
// Din egen sak er sendt til en kollega for medlesing. Ikke en status: belegg
// og frist er uendret, saken er fortsatt ditt arbeid. Hver utsending lagres i
// en egen logg ({ id, caseId, caseNumber, reader, sent, returned }), så
// statistikken over hvem som har lest overlever at saken slettes. Åpen
// utsending = returned er null. (Fanen «Medlesing» er det motsatte: saker
// du selv leser for andre.)
// Rene funksjoner — se test/hosMedleser.test.js.
function canSendToMedleser(c) {
  // En sak som ikke er fordelt ennå, er ikke din å sende.
  if (!isApplication(c) || isUnassigned(c)) return false;
  return c.status === 'ny' || c.status === 'viderebehandling';
}

// En Ny-sak som aldri har vært sendt til medlesing: «Send til medlesing» er
// hovedknappen, og å sende brevet uten medlesing er et aktivt valg. Ligger
// saken hos medleser nå, eller er den kommet tilbake, er valget tatt. Med
// Prioritet fra annen søknad er medlesing valgfritt.
function needsMedlesing(c, log) {
  if (!c || c.status !== 'ny' || !canSendToMedleser(c) || hasPriorityClaim(c)) return false;
  return !(Array.isArray(log) ? log : []).some(function(x) { return x.caseId === c.id; });
}

// medlPhaseStart: lokal dato (YYYY-MM-DD) saken gikk inn i statusen den står i
// nå, fra sakens historikk; '' når saken aldri har byttet til den (den har
// stått der fra starten).
function medlPhaseStart(c) {
  var hist = c && Array.isArray(c.history) ? c.history : [];
  for (var i = hist.length - 1; i >= 0; i--) {
    var h = hist[i];
    if (h && h.type === 'status' && h.to === c.status && h.date) {
      var d = new Date(h.date);
      return isNaN(d) ? '' : isoLocalDate(d);
    }
  }
  return '';
}

// isMedlDone: saken er sendt til medleser i fasen den står i nå (ute eller
// kommet tilbake). Arbeidet er da så godt som ferdig; resten er lite. Saken
// teller derfor ikke i belegget, planen, ferie-konflikten eller
// forfalt-båndet. Fristen er uendret. En medlesing fra en tidligere runde
// teller ikke. Mangler byttet til Viderebehandling i historikken (gamle eller
// importerte data), vet vi ikke når runden startet: da teller bare en
// medlesing som er ute nå. Ny har ingen tidligere runde. Ren funksjon — se
// test/medlBelegg.test.js.
function isMedlDone(c, log) {
  if (!Array.isArray(log) || !log.length || !canSendToMedleser(c)) return false;
  var start = medlPhaseStart(c);
  var unknownStart = !start && c.status === 'viderebehandling';
  return log.some(function(x) {
    return x.caseId === c.id && (unknownStart ? !x.returned : x.sent >= start);
  });
}

function _medlKey(name) { return String(name || '').trim().toLowerCase(); }

function normalizeMedleserList(raw) {
  if (!Array.isArray(raw)) return [];
  var seen = {};
  return raw.reduce(function(out, m) {
    var name = m && typeof m.name === 'string' ? m.name.trim() : '';
    if (!name || seen[_medlKey(name)]) return out;
    seen[_medlKey(name)] = true;
    out.push({ name: name, active: m.active !== false });
    return out;
  }, []);
}

function addMedleser(list, name) {
  var n = String(name || '').trim();
  if (!n || list.some(function(m) { return _medlKey(m.name) === _medlKey(n); })) return list;
  return list.concat([{ name: n, active: true }]);
}

// ── Sakens hendelser ───────────────────────────────
// Én kilde for tidslinjen i fristblokken og Historikk-vinduet: historikken,
// pluss (bare søknader) datoene fra sakdetaljene og medlesingene. major =
// vises også på tidslinjen. histIdx peker inn i c.history (bare de radene kan
// få endret dato). Sortert eldst først; samme dag i den rekkefølgen arbeidet
// går. Rene funksjoner — se test/caseTimeline.test.js.
function caseEvents(c, data, medlLog) {
  var app = isApplication(c);
  var out = [];
  function add(date, rank, label, major, extra) {
    out.push(Object.assign({ date: date || '', rank: rank, label: label, major: major }, extra));
  }
  if (app && data) {
    if (data.priorityDate) add(data.priorityDate, 0, 'Prioritet', true, { key: 'priority' });
    if (data.filingDate) add(data.filingDate, 1, 'Innlevert', true, { key: 'filing' });
  }
  var letters = [];
  var lastClosed = null;
  var added = false;
  (Array.isArray(c.history) ? c.history : []).forEach(function(h, i) {
    if (!h || typeof h !== 'object') return;
    var at = { histIdx: i };
    var date = historyEntryDate(h);
    if (h.type && h.type !== 'status') { add(date, 6, '', false, at); return; }
    var to = h.to || h.status;
    // Eldre data (før v4) har ikke «from» på noen rad: bare den første er «Lagt inn»
    if (!h.from && added) {
      add(date, 7, '', false, at);
    } else if (!h.from) {
      added = true;
      var cfg = STATUS_CONFIG[to] || {};
      add(date, 2, 'Lagt inn' + (cfg.label ? ' som ' + cfg.label : ''), false, at);
    } else if (app && to === 'fristarkiv' && (h.from === 'ny' || h.from === 'viderebehandling')) {
      add(date, 7, (letters.length + 1) + '. uttalelse sendt til søker', true,
        { histIdx: i, letter: true });
      letters.push(out[out.length - 1]);
    } else if (app && h.from === 'fristarkiv' && to === 'viderebehandling') {
      var received = /^\d{4}-\d{2}-\d{2}$/.test(h.received) && isValidDate(h.received) ? h.received : null;
      var what = responseChangesLabel(h.changes);
      add(received || date, 3, 'Mottatt svar' + (what ? ' (' + what + ')' : ''), true,
        { histIdx: i, received: received });
    } else if (app && to === 'avsluttet') {
      add(date, 7, 'Avsluttet', true, at);
      lastClosed = out[out.length - 1];
    } else if (app && h.from === 'avsluttet') {
      add(date, 7, 'Gjenåpnet', true, at);
    } else {
      // En retting tilbake til Ny trekker det siste brevet, som lettersSent
      if (h.from === 'fristarkiv' && to === 'ny' && letters.length) {
        var undone = letters.pop();
        undone.label = '';
        undone.major = false;
      }
      add(date, 7, '', false, at);
    }
  });
  if (lastClosed && c.status === 'avsluttet' && OUTCOMES[c.outcome]) lastClosed.label += ' · ' + OUTCOMES[c.outcome].label;
  if (app) {
    // «Rediger sak» retter bare den siste medlesingen, så bare den får blyant
    var latest = caseMedlFor(Array.isArray(medlLog) ? medlLog : [], c.id);
    (Array.isArray(medlLog) ? medlLog : []).forEach(function(m) {
      var edit = m === latest ? { key: 'medl' } : {};
      if (m.caseId !== c.id) return;
      // Ført inn i ettertid («Rediger sak») er sendt = tilbake: én rad
      add(m.sent, 4, 'Sendt til medlesing (' + m.reader + ')', true, edit);
      if (m.returned && m.returned !== m.sent) add(m.returned, 5, 'Medlest', false);
    });
  }
  // Historikken har sin egen rekkefølge samme dag (den ble ført slik). De
  // andre hendelsene settes inn: prioritet/innlevering først på dagen,
  // medlesing før dagens brev eller avslutning.
  function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }
  var merged = out.filter(function(e) { return e.histIdx != null; })
    .sort(function(a, b) { return byDate(a, b) || a.histIdx - b.histIdx; });
  out.filter(function(e) { return e.histIdx == null; })
    .sort(function(a, b) { return byDate(a, b) || a.rank - b.rank; })
    .forEach(function(x) {
      var at = 0;
      while (at < merged.length) {
        var m = merged[at];
        if (m.date > x.date) break;
        if (m.date === x.date && (x.rank < 2 ? m.histIdx != null : m.histIdx != null && m.rank === 7)) break;
        at++;
      }
      merged.splice(at, 0, x);
    });
  return merged;
}

// Neste frist som nederste rad i tidslinjen og Historikk (bare søknader).
function caseNextEvent(c, events, today) {
  if (!isApplication(c) || c.status === 'avsluttet' || !c.dueDate) return null;
  var overdue = c.dueDate < today;
  // Neste uttalelse: etter den siste på lista; Viderebehandling er minst 2
  var sent = events.reduce(function(n, e) { return e.letter && e.label ? parseInt(e.label, 10) : n; }, 0);
  var round = Math.max(sent + 1, c.status === 'viderebehandling' ? 2 : 1);
  var label = c.status === 'fristarkiv' ? 'Søkers svarfrist' : 'Frist ' + round + '. uttalelse';
  return { date: c.dueDate, label: label + (overdue ? ' (passert)' : ''), next: true, major: true, overdue: overdue };
}

// Tidslinjen: sakshendelsene og neste frist nederst, høyst maxRows rader; de
// eldste faller ut først, men ikke rader med blyant. hidden er antallet som er
// utelatt.
function caseTimeline(c, data, medlLog, today) {
  var maxRows = 6;
  if (!isApplication(c)) return { rows: [], hidden: 0 };
  var events = caseEvents(c, data, medlLog);
  var past = events.filter(function(e) { return e.major && e.date; });
  var next = caseNextEvent(c, events, today);
  var room = maxRows - (next ? 1 : 0);
  // De eldste faller ut først, men aldri en rad med blyant (key)
  var hidden = 0;
  var excess = past.length - room;
  var rows = past.filter(function(e) {
    if (hidden < excess && !e.key) { hidden++; return false; }
    return true;
  });
  if (next) rows.push(next);
  return { rows: rows, hidden: hidden };
}

// Radene i Historikk-vinduet, eldst først. Søknader viser sakshendelsene (alt
// med showAll); oppdrag og OP-saker har ingen slike og viser alltid alt. Rader
// uten egen tekst (rettelser, fristendringer) får den her.
function caseHistoryRows(c, data, medlLog, today, showAll) {
  var app = isApplication(c);
  var events = caseEvents(c, data, medlLog);
  function name(s) { var cfg = STATUS_CONFIG[s] || {}; return cfg.label || s || '?'; }
  var rows = events.filter(function(e) { return !app || showAll || e.major; }).map(function(e) {
    var h = e.histIdx == null ? null : c.history[e.histIdx];
    var label = e.label;
    if (!label && h) {
      if (h.type && h.type !== 'status') label = 'Frist endret ' + toDisplay(h.from || '') + ' → ' + toDisplay(h.to || '');
      else label = h.from ? name(h.from) + ' → ' + name(h.to) : 'Opprettet som ' + name(h.to || h.status);
    }
    return Object.assign({}, e, { label: label, major: !app || e.major });
  });
  var next = caseNextEvent(c, events, today);
  if (next) rows.push(next);
  return rows;
}

// Nøkkeldatoene i fristblokken. Dokumentene blir offentlige 18 måneder etter
// prioritet, ellers innlevering (patentloven § 22). Saksalder er hele måneder
// siden innlevering. null = ingenting å vise; en avsluttet sak har ingen
// (den kan være henlagt før den ble offentlig).
function caseKeyDates(c, data, today) {
  if (!isApplication(c) || c.status === 'avsluttet' || !data) return null;
  // Importerte data er ikke validert: en ugyldig dato regnes som ikke utfylt
  function iso(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && isValidDate(d) ? d : ''; }
  var priority = iso(data.priorityDate);
  var filed = iso(data.filingDate);
  var base = priority || filed;
  if (!base) return null;
  function plusMonths(iso, n) { return addMonthsClamped(new Date(iso + 'T12:00:00'), n); }
  var age = null;
  if (filed && filed <= today) {
    age = (Number(today.slice(0, 4)) - Number(filed.slice(0, 4))) * 12 +
          Number(today.slice(5, 7)) - Number(filed.slice(5, 7));
    if (plusMonths(filed, age) > today) age--;
  }
  return { publicDate: plusMonths(base, 18), from: priority ? 'prioritet' : 'innlevering', ageMonths: age };
}

function normalizeMedlLog(raw) {
  if (!Array.isArray(raw)) return [];
  var iso = /^\d{4}-\d{2}-\d{2}$/;
  return raw.filter(function(x) {
    return x && typeof x === 'object' && typeof x.id === 'string' && x.id !== '' &&
      typeof x.reader === 'string' && x.reader.trim() !== '' &&
      typeof x.sent === 'string' && iso.test(x.sent);
  }).map(function(x) {
    return {
      id: x.id, caseId: typeof x.caseId === 'string' ? x.caseId : '',
      caseNumber: typeof x.caseNumber === 'string' ? x.caseNumber : '',
      reader: x.reader.trim(), sent: x.sent,
      returned: typeof x.returned === 'string' && iso.test(x.returned) ? x.returned : null
    };
  });
}

// Åpne utsendinger, eldst først (den som har ventet lengst står øverst), så
// saksnummer. Lager en ny liste; loggen røres ikke. Brukt av Medlesing-siden.
function openMedlEntries(log) {
  return (Array.isArray(log) ? log : []).filter(function(x) { return !x.returned; }).sort(function(a, b) {
    return a.sent < b.sent ? -1 : a.sent > b.sent ? 1 : String(a.caseNumber).localeCompare(String(b.caseNumber));
  });
}

// Hele historikken for Medlesing-siden: åpne utsendinger først (den som har
// ligget lengst øverst), så de som er kommet tilbake, nyeste først. days er
// tid hos medleser: sendt til tilbake, eller sendt til i dag for en åpen.
// Rene funksjoner — se test/medlesingBothWays.test.js.
function medlHistoryRows(log, today) {
  return (Array.isArray(log) ? log : []).map(function(x) {
    var open = !x.returned;
    var d = daysBetweenIso(x.sent, open ? today : x.returned);
    // Ugyldig dato gir null (vises som «—»); en dato frem i tid gir 0, ikke negativt.
    return Object.assign({}, x, { open: open, days: isFinite(d) ? Math.max(0, d) : null });
  }).sort(function(a, b) {
    if (a.open !== b.open) return a.open ? -1 : 1;
    if (a.open) return a.sent < b.sent ? -1 : a.sent > b.sent ? 1 : String(a.caseNumber).localeCompare(String(b.caseNumber));
    if (a.returned !== b.returned) return a.returned < b.returned ? 1 : -1;
    return a.sent < b.sent ? 1 : a.sent > b.sent ? -1 : 0;
  });
}

// Tallet ved «Medlesing» i menyen: alt som er åpent i begge retninger —
// lesinger du selv gjør for andre og dine saker som ligger ute hos en medleser.
function medlNavCount(readings, log) {
  var reading = (Array.isArray(readings) ? readings : []).filter(function(m) { return !m.completed; }).length;
  return reading + openMedlEntries(log).length;
}

function openMedlFor(log, caseId) {
  return log.find(function(x) { return x.caseId === caseId && !x.returned; }) || null;
}

// Er saken allerede ute, rettes den åpne utsendingen («Endre medlesing»).
function sendToMedleser(log, c, reader, sent, newId) {
  var open = openMedlFor(log, c.id);
  if (open) {
    return log.map(function(x) { return x === open ? Object.assign({}, x, { reader: reader, sent: sent }) : x; });
  }
  return log.concat([{ id: newId, caseId: c.id, caseNumber: c.caseNumber, reader: reader, sent: sent, returned: null }]);
}

function returnFromMedleser(log, caseId, date) {
  return log.map(function(x) {
    return x.caseId === caseId && !x.returned ? Object.assign({}, x, { returned: date }) : x;
  });
}

// Medlesingen saken vises med i «Rediger sak» og på sakssiden: den siste.
function caseMedlFor(log, caseId) {
  return log.reduce(function(best, x) {
    return x.caseId === caseId && (!best || x.sent >= best.sent) ? x : best;
  }, null);
}

// «Rediger sak»: fører inn, retter eller fjerner sakens medlesing i ettertid,
// uansett status. Én per sak: tomt navn fjerner sakens utsendinger. Finnes en,
// rettes den siste (en åpen forblir åpen); ellers legges en lukket til, for
// saken er allerede lest. Samme array tilbake når ingenting endres.
// Rene funksjoner — se test/caseMedlesing.test.js.
function setCaseMedlesing(log, c, reader, date, newId) {
  var r = String(reader || '').trim();
  if (!r) {
    var kept = log.filter(function(x) { return x.caseId !== c.id; });
    return kept.length === log.length ? log : kept;
  }
  var cur = caseMedlFor(log, c.id);
  if (!cur) return log.concat([{ id: newId, caseId: c.id, caseNumber: c.caseNumber, reader: r, sent: date, returned: date }]);
  if (cur.reader === r && cur.sent === date) return log;
  var returned = cur.returned && cur.returned < date ? date : cur.returned;
  return log.map(function(x) { return x === cur ? Object.assign({}, x, { reader: r, sent: date, returned: returned }) : x; });
}

// Valgene i «Rediger sak»: aktive først, så inaktive. Den som står på saken
// tas med selv om vedkommende er fjernet fra lista.
function medlReaderChoices(list, current) {
  var out = list.filter(function(m) { return m.active; }).concat(list.filter(function(m) { return !m.active; }))
    .map(function(m) { return { name: m.name, active: m.active }; });
  if (current && !out.some(function(m) { return _medlKey(m.name) === _medlKey(current); })) {
    out.push({ name: current, active: false });
  }
  return out;
}

// «Ny medlesing» (Jeg medleser) bruker samme kollegaliste som «Send til
// medlesing»: de aktive, i listas rekkefølge. Rene funksjoner — se
// test/medlSharedList.test.js.
function medlNewReaderOptions(list) {
  return (Array.isArray(list) ? list : []).filter(function(m) { return m.active; })
    .map(function(m) { return m.name; });
}

// Valget i nedtrekkslista → { name, addToList } eller { error }. Et nytt navn
// som alt står på lista (også inaktivt) bruker listas skrivemåte og legges
// ikke til på nytt.
function resolveMedlReaderPick(list, value, newName, newOption) {
  if (!value) return { error: 'Velg saksbehandler.' };
  if (value !== newOption) return { name: value, addToList: false };
  var n = sanitizeText(String(newName || '')).trim();
  if (!n) return { error: 'Skriv navnet på den nye saksbehandleren.' };
  var hit = (Array.isArray(list) ? list : []).find(function(m) { return _medlKey(m.name) === _medlKey(n); });
  return hit ? { name: hit.name, addToList: false } : { name: n, addToList: true };
}

// Lukker utsendinger for saker som er slettet eller ikke lenger er ditt
// arbeid (Fristarkiv, Avsluttet). Samme array tilbake når ingenting endres.
function pruneMedlLog(log, cases, today) {
  var changed = false;
  var out = log.map(function(x) {
    if (x.returned) return x;
    var c = cases.find(function(k) { return k.id === x.caseId; });
    if (canSendToMedleser(c)) return x;
    changed = true;
    return Object.assign({}, x, { returned: today });
  });
  return changed ? out : log;
}

// Etter angre: det handlingen lukket (saken gikk til Fristarkiv, ble avsluttet
// eller slettet) åpnes igjen. Endringer gjort etterpå beholdes.
function medlLogAfterUndo(snapshot, current) {
  if (!Array.isArray(snapshot)) return current;
  var wasOpen = {};
  snapshot.forEach(function(x) { if (!x.returned) wasOpen[x.id] = true; });
  return current.map(function(x) {
    return x.returned && wasOpen[x.id] ? Object.assign({}, x, { returned: null }) : x;
  });
}

// Samme dato ett år tilbake (29. februar blir 28.).
function medlCutoff12m(today) {
  var p = today.split('-').map(Number);
  var y = p[0] - 1;
  var last = new Date(Date.UTC(y, p[1], 0)).getUTCDate();
  return y + '-' + String(p[1]).padStart(2, '0') + '-' + String(Math.min(p[2], last)).padStart(2, '0');
}

function daysBetweenIso(from, to) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
}

// Per medleser: antall siste 12 måneder, totalt og sist brukt. Medlesere på
// lista som aldri er brukt tas med (med 0). Flest siste 12 mnd først.
function medleserStats(log, today, list) {
  var cutoff = medlCutoff12m(today);
  var by = {};
  function row(name) {
    var k = _medlKey(name);
    if (!by[k]) by[k] = { name: String(name).trim(), last12: 0, total: 0, lastSent: null };
    return by[k];
  }
  (list || []).forEach(function(m) { row(m.name); });
  log.forEach(function(x) {
    var r = row(x.reader);
    r.total++;
    if (x.sent > cutoff) r.last12++;
    if (!r.lastSent || x.sent > r.lastSent) r.lastSent = x.sent;
  });
  return Object.keys(by).map(function(k) { return by[k]; }).sort(function(a, b) {
    return b.last12 - a.last12 || b.total - a.total || a.name.localeCompare(b.name, 'nb');
  });
}

// Statistikk › Medlesere: begge retninger per kollega. forMe = dine saker de
// har lest (loggen, etter sent); byMe = «Jeg medleser» (readings, etter date,
// pågående og fullførte). Navn matches med _medlKey; listas skrivemåte vinner.
// Alle på lista tas med (med 0). Flest siste 12 mnd i sum først, så totalt,
// så navn. Ren funksjon — se test/medlStatsBoth.test.js.
function medleserStatsBoth(log, readings, today, list) {
  var cutoff = medlCutoff12m(today);
  var by = {}, order = [];
  function row(name) {
    var n = String(name || '').trim();
    if (!n) return null;
    var k = _medlKey(n);
    if (!by[k]) { by[k] = { name: n, forMe12: 0, forMeTotal: 0, byMe12: 0, byMeTotal: 0, last: null }; order.push(k); }
    return by[k];
  }
  function count(r, date, dir) {
    if (!r) return;
    r[dir + 'Total']++;
    if (date > cutoff) r[dir + '12']++;
    if (date && (!r.last || date > r.last)) r.last = date;
  }
  (Array.isArray(list) ? list : []).forEach(function(m) { row(m.name); });
  (Array.isArray(log) ? log : []).forEach(function(x) { count(row(x.reader), x.sent, 'forMe'); });
  (Array.isArray(readings) ? readings : []).forEach(function(m) { if (m) count(row(m.saksbehandler), m.date, 'byMe'); });
  return order.map(function(k) { return by[k]; }).sort(function(a, b) {
    return (b.forMe12 + b.byMe12) - (a.forMe12 + a.byMe12) ||
      (b.forMeTotal + b.byMeTotal) - (a.forMeTotal + a.byMeTotal) ||
      a.name.localeCompare(b.name, 'nb');
  });
}

// Forslaget: den aktive medleseren med færrest medlesinger siste 12 mnd. Ved
// likhet den det er lengst siden du brukte (aldri brukt først), så navn.
function suggestMedleser(list, log, today) {
  var stats = medleserStats(log, today);
  var active = list.filter(function(m) { return m.active; }).map(function(m) {
    var s = stats.find(function(r) { return _medlKey(r.name) === _medlKey(m.name); });
    return { name: m.name, last12: s ? s.last12 : 0, lastSent: s ? s.lastSent : null };
  });
  if (!active.length) return null;
  active.sort(function(a, b) {
    if (a.last12 !== b.last12) return a.last12 - b.last12;
    if (a.lastSent !== b.lastSent) {
      if (!a.lastSent) return -1;
      if (!b.lastSent) return 1;
      return a.lastSent < b.lastSent ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'nb');
  });
  return active[0].name;
}

// ── Jeg medleser: frist, dubletter, sortering, angre ─
// En lesing du gjør for en kollega ({ id, caseNumber, saksbehandler, type,
// date, due, checklist, notat, completed }). due er fristen du har satt selv;
// den er kollegaens sak som venter, så den varsles på Hjem i god tid.
// Rene funksjoner — se test/medlesingDue.test.js.
var MEDL_DUE_WARN_WORKDAYS = 3;

// Lesinger fra før fristen fantes (schema 10) får opprettelsesdatoen som
// frist. Samme objekt tilbake når ingenting mangler.
function normalizeMedlesingRec(m) {
  var iso = /^\d{4}-\d{2}-\d{2}$/;
  var patch = {};
  if (typeof m.due !== 'string' || !iso.test(m.due)) patch.due = typeof m.date === 'string' && iso.test(m.date) ? m.date : '';
  if (!m.checklist || typeof m.checklist !== 'object' || Array.isArray(m.checklist)) patch.checklist = {};
  if (typeof m.notat !== 'string') patch.notat = '';
  if (m.type !== 'normal' && m.type !== 'medium_stor') patch.type = 'normal';
  if (patch.due === m.due) delete patch.due;
  return Object.keys(patch).length ? Object.assign({}, m, patch) : m;
}

// Import: bare kjente felt tas med, i et nytt objekt. En «__proto__»-nøkkel
// fra JSON.parse blir aldri kopiert (den ville byttet prototype).
function pickMedlesingFields(m) {
  var out = {};
  ['id', 'caseNumber', 'saksbehandler', 'type', 'date', 'due', 'checklist', 'notat', 'completed'].forEach(function(k) {
    if (Object.prototype.hasOwnProperty.call(m, k)) out[k] = m[k];
  });
  if (out.checklist && typeof out.checklist === 'object' && !Array.isArray(out.checklist)) {
    var cl = {};
    Object.keys(out.checklist).forEach(function(k) {
      if (k !== '__proto__' && out.checklist[k] === true) cl[k] = true;
    });
    out.checklist = cl;
  }
  if ('completed' in out) out.completed = out.completed === true;
  ['caseNumber', 'saksbehandler'].forEach(function(k) { if (k in out && typeof out[k] !== 'string') out[k] = ''; });
  return out;
}

function normalizeMedlesingList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(function(m) {
    return m && typeof m === 'object' && typeof m.id === 'string' && m.id !== '';
  }).map(function(m) { return normalizeMedlesingRec(pickMedlesingFields(m)); });
}

// Lagret liste (oppstart, migrering): bare frist m.m. fylles inn; en
// oppføring uten id røres ikke, så ingenting går tapt.
function fillMedlesingDue(list) {
  if (!Array.isArray(list)) return [];
  return list.map(function(m) {
    return m && typeof m === 'object' && typeof m.id === 'string' && m.id !== '' ? normalizeMedlesingRec(m) : m;
  });
}

// Saksnummer sammenlignes uten store/små bokstaver og ekstra mellomrom.
function _medlCaseKey(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }

// Annen lesing av samme saksnummer: en pågående foran en fullført.
// → { open, rec } eller null. exceptId: lesingen som redigeres.
function medlesingDuplicate(list, caseNumber, exceptId) {
  var k = _medlCaseKey(caseNumber);
  if (!k) return null;
  var hits = (Array.isArray(list) ? list : []).filter(function(m) {
    return m && m.id !== exceptId && _medlCaseKey(m.caseNumber) === k;
  });
  var open = hits.find(function(m) { return !m.completed; });
  if (open) return { open: true, rec: open };
  return hits.length ? { open: false, rec: hits[0] } : null;
}

// Sjekk ved «+ Ny medlesing» og ved redigering. fields: { caseNumber, date,
// due } med datoer som ISO (tom/ugyldig = ''). → { error, warnings }; en
// advarsel må bekreftes, en feil stopper. only (redigering): feltene som er
// endret; bare de gir advarsler. Uten only gjelder alle.
function checkMedlesingFields(fields, list, today, exceptId, only) {
  function warnFor(k) { return !Array.isArray(only) || only.indexOf(k) !== -1; }
  var iso = /^\d{4}-\d{2}-\d{2}$/;
  var out = { error: null, warnings: [] };
  var cn = String(fields.caseNumber || '').trim();
  if (!cn) { out.error = 'Saksnummer må fylles ut.'; return out; }
  if (!iso.test(fields.date || '')) { out.error = 'Ugyldig dato.'; return out; }
  if (!iso.test(fields.due || '')) { out.error = 'Frist må fylles ut med en gyldig dato.'; return out; }
  if (fields.due < fields.date) { out.error = 'Frist kan ikke være før datoen.'; return out; }
  var dup = medlesingDuplicate(list, cn, exceptId);
  if (dup && dup.open) { out.error = 'Du har allerede en pågående medlesing av ' + dup.rec.caseNumber + '.'; return out; }
  if (dup && warnFor('caseNumber')) out.warnings.push('Du har en fullført medlesing av ' + dup.rec.caseNumber + ' fra før.');
  if (today && fields.date > today && warnFor('date')) out.warnings.push('Datoen er frem i tid.');
  return out;
}

// Redigering i detaljvisningen: ny post med endringene. Flyttes datoen på en
// lesing der fristen er lik datoen (migrerte lesinger), og fristen ville
// havnet før datoen, flyttes fristen med; en frist i samme endring vinner.
function applyMedlesingEdit(rec, ch) {
  var next = Object.assign({}, rec);
  if ('caseNumber' in ch)    next.caseNumber    = sanitizeText(String(ch.caseNumber || '')).trim();
  if ('saksbehandler' in ch) next.saksbehandler = sanitizeText(String(ch.saksbehandler || '')).trim();
  if ('date' in ch)          next.date          = ch.date || '';
  if ('due' in ch)           next.due           = ch.due || '';
  else if ('date' in ch && rec.due && rec.due === rec.date && next.date > rec.due) next.due = next.date;
  return next;
}

// Pågående først, etter frist (uten frist sist), så fullførte, nyeste først.
function sortMedlesingList(list) {
  return (Array.isArray(list) ? list : []).slice().sort(function(a, b) {
    if (!!a.completed !== !!b.completed) return a.completed ? 1 : -1;
    if (!a.completed) {
      if ((a.due || '') !== (b.due || '')) {
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due < b.due ? -1 : 1;
      }
    }
    return (b.date || '').localeCompare(a.date || '');
  });
}

// Kortet på Hjem: pågående lesinger med MEDL_DUE_WARN_WORKDAYS arbeidsdager
// eller færre igjen, forfalte med. workDaysFn(due) teller arbeidsdager fra i
// morgen til og med fristen (helg, helligdager og ferie teller ikke);
// daysFn(due) er kalenderdager fra i dag (negativt = forfalt).
function medlesingDueRows(list, workDaysFn, daysFn) {
  return (Array.isArray(list) ? list : []).filter(function(m) {
    return m && !m.completed && m.due;
  }).map(function(m) {
    return { rec: m, wd: workDaysFn(m.due), d: daysFn(m.due) };
  }).filter(function(r) {
    return r.d < 0 || r.wd <= MEDL_DUE_WARN_WORKDAYS;
  }).sort(function(a, b) {
    return a.rec.due < b.rec.due ? -1 : a.rec.due > b.rec.due ? 1 : String(a.rec.caseNumber).localeCompare(String(b.rec.caseNumber));
  });
}

function medlesingDueBadge(d, wd) {
  if (d < 0) return { cls: 'overdue', text: Math.abs(d) + 'd forfalt' };
  // Ingen arbeidsdag igjen før fristen (den er på en fridag): i dag er siste sjanse
  if (d === 0 || wd === 0) return { cls: 'urgent', text: 'I dag' };
  return { cls: 'urgent', text: wd + (wd === 1 ? ' arb.dag' : ' arb.dager') };
}

// «Angre» for en lesing: snap { mode: 'medlesing', medlId, before, index }.
// before null = lesingen ble opprettet (fjernes igjen). Notatet lagres mens
// du skriver og angres ikke: det som står nå, beholdes.
function medlesingAfterUndo(list, snap) {
  if (!snap || snap.mode !== 'medlesing') return list;
  var idx = list.findIndex(function(m) { return m.id === snap.medlId; });
  if (!snap.before) return idx === -1 ? list : list.filter(function(m) { return m.id !== snap.medlId; });
  if (idx === -1) {
    var out = list.slice();
    out.splice(Math.min(snap.index, out.length), 0, snap.before);
    return out;
  }
  return list.map(function(m) {
    return m.id === snap.medlId ? Object.assign({}, snap.before, { notat: m.notat }) : m;
  });
}

// «Hos medleser»: loggen viser saksnummeret saken har nå. En slettet sak
// beholder nummeret den hadde. Samme array tilbake når ingenting endres.
function medlLogSyncCaseNumbers(log, cases) {
  var changed = false;
  var out = log.map(function(x) {
    var c = cases.find(function(k) { return k.id === x.caseId; });
    if (!c || typeof c.caseNumber !== 'string' || c.caseNumber === x.caseNumber) return x;
    changed = true;
    return Object.assign({}, x, { caseNumber: c.caseNumber });
  });
  return changed ? out : log;
}

// ── Fristlista på Oversikt ─────────────────────────
// Én liste med de fristene du selv velger: per sakstype kan forfalte og
// kommende slås av og på hver for seg. Fristarkiv er søkerens svarfrist og er
// derfor av som standard. horizon begrenser bare kommende (0 = ingen grense) —
// forfalte vises alltid, så en glemt frist ikke kan gjemme seg bak grensen.
// Rene funksjoner — se test/homeDeadlines.test.js.
var HOME_DEADLINE_KINDS    = ['ny', 'viderebehandling', 'fristarkiv', 'oppdrag', 'op'];
var HOME_DEADLINE_HORIZONS = [0, 14, 30, 60, 90];

function defaultHomeDeadlineFilter() {
  return {
    ny:               { overdue: true,  upcoming: true },
    viderebehandling: { overdue: true,  upcoming: true },
    fristarkiv:       { overdue: false, upcoming: false },
    oppdrag:          { overdue: true,  upcoming: true },
    op:               { overdue: true,  upcoming: true },
    horizon: 0
  };
}

function normalizeHomeDeadlineFilter(raw) {
  var f = defaultHomeDeadlineFilter();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return f;
  HOME_DEADLINE_KINDS.forEach(function(k) {
    var r = raw[k];
    if (!r || typeof r !== 'object') return;
    if (typeof r.overdue === 'boolean')  f[k].overdue  = r.overdue;
    if (typeof r.upcoming === 'boolean') f[k].upcoming = r.upcoming;
  });
  if (HOME_DEADLINE_HORIZONS.indexOf(raw.horizon) !== -1) f.horizon = raw.horizon;
  return f;
}

// Hvilken rad i filteret en sak hører til; null for avsluttede saker. OP-saker
// er med i arbeidsfasene; ventefasene er patenthavers eller partenes frister.
function homeDeadlineKind(c) {
  if (!c || c.status === 'avsluttet') return null;
  if (c.type === 'oppdrag') return 'oppdrag';
  if (isOpCase(c)) return isOpWorkPhase(c) ? 'op' : null;
  return HOME_DEADLINE_KINDS.indexOf(c.status) !== -1 ? c.status : null;
}

// daysFn(c) gir dager til sakens frist (negativt = forfalt). Gir [{c, d, kind}]
// sortert etter frist, eldste forfalte først.
function selectHomeDeadlines(list, filter, daysFn) {
  var rows = [];
  list.forEach(function(c) {
    var kind = homeDeadlineKind(c);
    if (!kind) return;
    var d = daysFn(c);
    if (typeof d !== 'number' || !isFinite(d)) return;
    var sel = filter[kind];
    if (d < 0 ? !sel.overdue : (!sel.upcoming || (filter.horizon && d > filter.horizon))) return;
    rows.push({ c: c, d: d, kind: kind });
  });
  rows.sort(function(a, b) { return a.d - b.d; });
  return rows;
}

// Kort tekst som sier hva lista viser, så et skjult valg ikke glemmes
function homeDeadlineFilterSummary(filter) {
  var names = { ny: 'Førstesøknader', viderebehandling: 'Viderebehandlinger', fristarkiv: 'Svarfrister', oppdrag: 'Oppdrag', op: 'OP-saker' };
  var parts = [];
  HOME_DEADLINE_KINDS.forEach(function(k) {
    var s = filter[k];
    if (s.overdue && s.upcoming) parts.push(names[k]);
    else if (s.overdue)          parts.push(names[k] + ' (forfalte)');
    else if (s.upcoming)         parts.push(names[k] + ' (kommende)');
  });
  if (!parts.length) return 'Ingenting valgt';
  if (filter.horizon) parts.push('kommende innen ' + filter.horizon + ' dager');
  return parts.join(' · ');
}

// ── Saksmappe ──────────────────────────────────────
function getDocRoot() { return loadDocRoot(); }
function buildCasePath(caseNumber) {
  var root = getDocRoot().replace(/\//g, '\\').replace(/\\+$/, ''); // normalize slashes, trim trailing
  return root + '\\' + caseNumber;
}


// ── Dokumentpaneler ────────────────────────────────
// Visningen «Dokumenter» på saksiden: 1–5 paneler side om side med saksfilene
// og et kravpanel som kan flyttes, byttes og skjules. Oppsettet er felles for
// alle saker (localStorage, pt_doc_layout) og følger med i eksport og
// sikkerhetskopi. Plassreglene bestemmer hvilken fil som havner i hvilket
// panel: en kommaliste med søkeord, prøvd i rekkefølge (se docSlotMatch). Rene
// funksjoner — se test/docPanes.test.js.
var DOC_PANE_MAX = 5;
var DOC_PANE_MIN = 0.15;
var DOC_CLAIMS_MODES = ['overview'];
var DOC_CLAIMS_SIDES = ['left', 'right'];
var DOC_RULE_MAX = 120;
var DOC_CLAIMS_W_MIN = 160;
var DOC_CLAIMS_W_MAX = 480;

function defaultDocLayout() {
  return {
    count: 2,
    claimsVisible: true,
    claimsSide: 'left',
    claimsMode: 'overview',
    claimsWidth: 250,
    rules: ['claims', 'figures', '', '', ''],
    focus: false,        // fokusmodus: toppfeltet foldes sammen til én stripe
    hideToolbar: false,  // PDF-leserens egen verktøylinje og sidepanel skjules
    widths: { 1: [1], 2: [0.5, 0.5], 3: [1 / 3, 1 / 3, 1 / 3], 4: [0.25, 0.25, 0.25, 0.25], 5: [0.2, 0.2, 0.2, 0.2, 0.2] }
  };
}

// Bredder som andeler av panelflaten: n tall som summerer til 1, hver minst
// DOC_PANE_MIN. Ugyldig inndata gir like brede paneler.
function normalizePaneWidths(raw, count) {
  var n = count;
  if (n <= 1) return [1];
  var equal = [];
  for (var e = 0; e < n; e++) equal.push(1 / n);
  if (!Array.isArray(raw) || raw.length !== n) return equal;
  var total = 0;
  for (var i = 0; i < n; i++) {
    if (typeof raw[i] !== 'number' || !isFinite(raw[i]) || raw[i] <= 0) return equal;
    total += raw[i];
  }
  if (!isFinite(total) || total <= 0) return equal; // summen kan flyte over selv om hvert tall er endelig
  var w = raw.map(function(x) { return x / total; });
  var out = w.slice(), fixed = [], rem = 1;
  for (var pass = 0; pass <= n; pass++) {
    var free = [], freeSum = 0;
    for (var k = 0; k < n; k++) { if (!fixed[k]) { free.push(k); freeSum += w[k]; } }
    if (!free.length) break;
    var scale = rem / freeSum, again = false;
    free.forEach(function(j) {
      if (w[j] * scale < DOC_PANE_MIN - 1e-12) { out[j] = DOC_PANE_MIN; fixed[j] = true; rem -= DOC_PANE_MIN; again = true; }
    });
    if (!again) { free.forEach(function(j) { out[j] = w[j] * scale; }); break; }
  }
  return out;
}

// Skillelinje i mellom panel i og i+1 flyttes delta (andel). Ingen av de to
// går under minstebredden; resten røres ikke.
function dragPaneWidths(widths, i, delta) {
  if (!Array.isArray(widths)) return [];
  var w = widths.slice();
  if (!Number.isInteger(i) || i < 0 || i + 1 >= w.length || typeof delta !== 'number' || !isFinite(delta)) return w;
  var total = w[i] + w[i + 1];
  var a = Math.min(Math.max(w[i] + delta, DOC_PANE_MIN), total - DOC_PANE_MIN);
  w[i] = a;
  w[i + 1] = total - a;
  return w;
}

function normalizeDocLayout(raw) {
  var d = defaultDocLayout();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  if (Number.isInteger(raw.count) && raw.count >= 1 && raw.count <= DOC_PANE_MAX) d.count = raw.count;
  if (typeof raw.claimsVisible === 'boolean') d.claimsVisible = raw.claimsVisible;
  if (typeof raw.focus === 'boolean') d.focus = raw.focus;
  if (typeof raw.hideToolbar === 'boolean') d.hideToolbar = raw.hideToolbar;
  if (DOC_CLAIMS_SIDES.indexOf(raw.claimsSide) !== -1) d.claimsSide = raw.claimsSide;
  if (DOC_CLAIMS_MODES.indexOf(raw.claimsMode) !== -1) d.claimsMode = raw.claimsMode;
  if (typeof raw.claimsWidth === 'number' && isFinite(raw.claimsWidth)) {
    d.claimsWidth = Math.round(Math.min(Math.max(raw.claimsWidth, DOC_CLAIMS_W_MIN), DOC_CLAIMS_W_MAX));
  }
  if (Array.isArray(raw.rules)) {
    d.rules = d.rules.map(function(_, i) {
      var r = raw.rules[i];
      return typeof r === 'string' ? r.trim().slice(0, DOC_RULE_MAX) : '';
    });
  }
  var rw = (raw.widths && typeof raw.widths === 'object' && !Array.isArray(raw.widths)) ? raw.widths : {};
  for (var n = 1; n <= DOC_PANE_MAX; n++) d.widths[n] = normalizePaneWidths(rw[n], n);
  return d;
}

// Rekkefølgen filtypene foretrekkes i når en regel treffer like godt.
var DOC_RULE_TYPE_RANK = { pdf: 0, docx: 1, md: 2 };

// Indeksen til filen (.pdf, .docx eller .md) i files som passer regelen,
// eller -1. Regelen er ett eller flere søkeord skilt med komma, prøvd i
// rekkefølge: første ord som treffer en fil vinner. For hvert ord vinner et
// filnavn (uten filendelse) som er lik ordet over ett som bare inneholder det;
// treffer flere like godt, vinner PDF, så .docx, så .md, og ellers første fil
// i lista. Uten forskjell på store og små bokstaver. Filer i skip hoppes over.
function docSlotMatch(files, rule, skip) {
  if (typeof rule !== 'string' || !Array.isArray(files)) return -1;
  var words = rule.split(',').map(function(w) { return w.trim().toLowerCase(); })
    .filter(function(w) { return w; });
  var skipped = Array.isArray(skip) ? skip : [];
  var entries = files.map(function(f, i) {
    if (skipped.indexOf(i) !== -1) return null;
    if (!f || typeof f.name !== 'string' || !_fileIsPaneDoc(f.name)) return null;
    var ext = _fileExt(f.name);
    return {
      name: _fileResolvedName(f.name).slice(0, -(ext.length + 1)).toLowerCase(),
      rank: DOC_RULE_TYPE_RANK[ext]
    };
  });
  for (var w = 0; w < words.length; w++) {
    var exact = -1, partial = -1;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e === null) continue;
      if (e.name === words[w]) {
        if (exact < 0 || e.rank < entries[exact].rank) exact = i;
      } else if (e.name.indexOf(words[w]) !== -1) {
        if (partial < 0 || e.rank < entries[partial].rank) partial = i;
      }
    }
    if (exact >= 0) return exact;
    if (partial >= 0) return partial;
  }
  return -1;
}

// Filindeks per panel (-1 = tomt). manual[i] er et valg brukeren har gjort i
// panel i og går foran regelen; regler plasserer aldri samme fil to ganger.
// Både for hånd og med regler kan panelet få en .pdf, .docx eller .md.
function docSlotAssign(files, rules, count, manual) {
  var n = (Number.isInteger(count) && count >= 1 && count <= DOC_PANE_MAX) ? count : 2;
  var list = Array.isArray(files) ? files : [];
  var picks = Array.isArray(manual) ? manual : [];
  var rl = Array.isArray(rules) ? rules : [];
  var out = [], used = [], pending = [];
  for (var i = 0; i < n; i++) {
    var m = picks[i], f = list[m];
    if (Number.isInteger(m) && m >= 0 && m < list.length && f && typeof f.name === 'string' && _fileIsPaneDoc(f.name)) {
      out.push(m); used.push(m);
    } else {
      out.push(-1); pending.push(i);
    }
  }
  pending.forEach(function(s) {
    var hit = docSlotMatch(list, rl[s], used);
    if (hit >= 0) { out[s] = hit; used.push(hit); }
  });
  return out;
}

// Raden per krav i kravpanelets oversikt: nummer, avhengighet, nyhet og
// oppfinnelseshøyde (true / false / null = ikke vurdert).
function claimOverviewRows(claims) {
  if (!Array.isArray(claims)) return [];
  var rows = [];
  claims.forEach(function(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return;
    if (!Number.isInteger(c.num) || c.num < 1) return;
    rows.push({
      num: c.num,
      dep: (Number.isInteger(c.dep) && c.dep >= 1) ? c.dep : null,
      novelty: roundTriState(c.novelty),
      inventive: roundTriState(c.inventive)
    });
  });
  return rows.sort(function(a, b) { return a.num - b.num; });
}

// Adressen et panel laster, eller null når appen ikke er åpnet via den lokale
// serveren — da stopper nettleseren file:///-adresser i en iframe.
// En PDF åpnes i full bredde i panelet (view=FitH; leseren lar ikke siden lese
// eller huske zoomen). hideTools ber leseren (Edge/Chromium) skjule
// verktøylinje og sidepanel. .md og .docx hentes av appen selv og får ingen #-del.
// Merk: en senere lenke til en side (#page=N) må slås sammen med denne #-delen
// (#page=3&view=FitH&…), og _dpSetFrame laster da ikke på nytt for et
// sidebytte alene.
function docPaneUrl(root, caseNumber, name, loc, hideTools) {
  if (!_docServedLocally(loc)) return null;
  var url = _docFileUrl(root, caseNumber, name, loc);
  if (!_fileIsPdf(name)) return url;
  return url + '#view=FitH' + (hideTools ? '&toolbar=0&navpanes=0' : '');
}
