// ── Endringslogg-popup ─────────────────────────────
// «Endringslogg» i menyfoten viser de siste versjonene, bygd inn i filen
// (CHANGELOG_EMBEDDED, lagt inn av scripts/build.js fra CHANGELOG.md) — virker
// uten nett. «Hva er nytt» etter «Se etter oppdatering» henter CHANGELOG.md fra
// main og viser bare versjonene som er nyere enn den installerte. Teksten vises
// med mdToHtml (escaper alt). Første oppstart i en ny versjon viser «Hva er
// nytt» av seg selv; det eneste som lagres, er pt_last_seen_version (se under).
// Rene funksjoner — se test/changelog.test.js og test/whatsNew.test.js.
var CHANGELOG_RAW_URL = 'https://raw.githubusercontent.com/SpaceSphereWheatley/patentdesk/main/CHANGELOG.md';
var CHANGELOG_GROUPS = {
  Added: 'Lagt til', Changed: 'Endret', Deprecated: 'Utfaset',
  Removed: 'Fjernet', Fixed: 'Rettet', Security: 'Sikkerhet'
};
var _changelogSeq = 0;

// [{ version: 'vX.Y.Z', date: 'ÅÅÅÅ-MM-DD' | '', body }] i filens rekkefølge
// (nyeste først). Innledning og [Unreleased] tas ikke med.
function parseChangelog(md) {
  if (typeof md !== 'string') return [];
  var text = md.replace(/\r\n?/g, '\n');
  var re = /^## \[(\d+\.\d+\.\d+)\](?:[ \t]*-[ \t]*(\d{4}-\d{2}-\d{2}))?[ \t]*$/gm;
  var heads = [];
  var m;
  while ((m = re.exec(text))) heads.push({ version: 'v' + m[1], date: m[2] || '', start: m.index, bodyStart: m.index + m[0].length });
  return heads.map(function(h, i) {
    var end = i + 1 < heads.length ? heads[i + 1].start : text.length;
    var body = text.slice(h.bodyStart, end).split(/^## /m)[0];
    return { version: h.version, date: h.date, body: body.trim() };
  });
}

function changelogNewerThan(entries, current) {
  return entries.filter(function(e) { return compareVersions(e.version, current) > 0; });
}

// Én versjons tekst som HTML, med gruppenavnene på norsk.
function changelogBodyHtml(body) {
  var src = String(body || '').replace(/^###[ \t]+(\w+)[ \t]*$/gm, function(m, g) {
    return Object.prototype.hasOwnProperty.call(CHANGELOG_GROUPS, g) ? '### ' + CHANGELOG_GROUPS[g] : m;
  });
  return mdToHtml(src);
}

// Én <details> per versjon; bare den første (nyeste) er åpen.
function changelogHtml(entries) {
  if (!entries.length) return '<p class="cl-empty">Ingen versjoner å vise.</p>';
  return entries.map(function(e, i) {
    return '<details class="cl-ver"' + (i === 0 ? ' open' : '') + '>' +
      '<summary class="cl-sum" data-feature="changelog-version"><span class="cl-v">' + esc(e.version.replace(/^v/, '')) + '</span>' +
      (e.date ? '<span class="cl-date"> · ' + esc(e.date) + '</span>' : '') + '</summary>' +
      '<div class="cl-body">' + changelogBodyHtml(e.body) + '</div></details>';
  }).join('');
}

function _changelogFoot(prefix) {
  var foot = document.getElementById('changelog-foot');
  foot.textContent = prefix;
  var a = document.createElement('a'); if (a.dataset) a.dataset.feature = 'changelog-github';
  a.href = CHANGELOG_URL; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.textContent = 'Åpne på GitHub ↗';
  foot.appendChild(a);
}

function _changelogShow(title, sub) {
  document.getElementById('changelog-title').textContent = title;
  document.getElementById('changelog-sub').textContent = sub;
  openBackdrop('changelog-backdrop');
  var scroll = document.getElementById('changelog-scroll');
  if (scroll) scroll.scrollTop = 0;
  setTimeout(function() { document.getElementById('btn-changelog-close').focus(); }, 50);
}

// Den innebygde loggen for versjonen som kjører.
function openChangelog() {
  _changelogSeq++;
  var list = document.getElementById('changelog-list');
  list.innerHTML = changelogHtml(parseChangelog(typeof CHANGELOG_EMBEDDED === 'string' ? CHANGELOG_EMBEDDED : ''));
  _changelogFoot('Eldre versjoner: ');
  _changelogShow('Endringslogg', 'Du har ' + APP_VERSION);
}

// Versjonene på main som er nyere enn den installerte. Kaster aldri; et svar
// som kommer etter at dialogen er åpnet på nytt, ignoreres.
function openChangelogNew(fetchFn, remote) {
  var seq = ++_changelogSeq;
  var list = document.getElementById('changelog-list');
  list.innerHTML = '<p class="cl-empty">Henter …</p>';
  _changelogFoot('');
  _changelogShow('Hva er nytt', APP_VERSION + ' → ' + remote);
  return fetchTextWithTimeout(fetchFn, CHANGELOG_RAW_URL, UPDATE_TIMEOUT_MS).then(function(text) {
    if (seq !== _changelogSeq) return;
    var entries = text === null ? null : changelogNewerThan(parseChangelog(text), APP_VERSION);
    if (entries && entries.length) { list.innerHTML = changelogHtml(entries); return; }
    list.innerHTML = '<p class="cl-empty cl-error">' + (entries ? 'Fant ingen nyere versjoner i endringsloggen.'
      : 'Kunne ikke hente endringsloggen (frakoblet?)') + '</p>';
  });
}

// ── «Hva er nytt» etter en oppdatering ─────────────
// Første oppstart i en nyere versjon viser versjonene siden den forrige, fra
// den innebygde loggen (virker uten nett). pt_last_seen_version er bare for
// denne maskinen: ikke i eksport, ingen SCHEMA_VERSION-betydning.
var LAST_SEEN_VERSION_KEY = 'pt_last_seen_version';

// Hva oppstarten gjør: { show, from, store }. store: versjonen som skal
// lagres, eller null for ingen skriving. Er veiviseren ikke fullført, eller en
// annen dialog åpen (busy), utsettes det: ingenting lagres, så den vises ved en
// senere oppstart. Ren funksjon — se test/whatsNew.test.js.
function whatsNewOnStart(stored, current, onboarded, busy) {
  if (!/^v\d+\.\d+\.\d+$/.test(String(stored || ''))) return { show: false, from: null, store: current };
  var cmp = compareVersions(current, stored);
  if (cmp === 0) return { show: false, from: null, store: null };
  if (cmp < 0) return { show: false, from: null, store: current };
  if (!onboarded || busy) return { show: false, from: null, store: null };
  return { show: true, from: stored, store: current };
}

// Versjonene etter from, fram til den som kjører, fra den innebygde loggen.
function openChangelogSince(from) {
  _changelogSeq++;
  var list = document.getElementById('changelog-list');
  var all = parseChangelog(typeof CHANGELOG_EMBEDDED === 'string' ? CHANGELOG_EMBEDDED : '');
  list.innerHTML = changelogHtml(changelogNewerThan(all, from));
  _changelogFoot('Eldre versjoner: ');
  _changelogShow('Hva er nytt', from + ' → ' + APP_VERSION);
}

// Ved oppstart: bare skriverfanen lagrer og viser (en fane som bare leser,
// gjør ingenting).
function checkWhatsNewOnStart() {
  whenTabModeKnown(function() {
    if (isReadOnlyTab()) return;
    var d = whatsNewOnStart(localStorage.getItem(LAST_SEEN_VERSION_KEY), APP_VERSION,
      !!localStorage.getItem(ONBOARDING_KEY), _anyBackdropOpen());
    if (d.store) pdSetItem(LAST_SEEN_VERSION_KEY, d.store);
    if (d.show) openChangelogSince(d.from);
  });
}

function wireChangelog(doc) {
  var link = doc.getElementById('btn-changelog');
  if (link) link.addEventListener('click', function(e) {
    // Ctrl/⌘-klikk, midtklikk og «Åpne i ny fane» åpner GitHub som før.
    if (e.ctrlKey || e.metaKey || e.shiftKey || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    openChangelog();
  });
  var close = doc.getElementById('btn-changelog-close');
  if (close) close.addEventListener('click', function() { closeBackdrop('changelog-backdrop'); });
  var bd = doc.getElementById('changelog-backdrop');
  if (bd) bd.addEventListener('click', function(e) { if (e.target === this) closeBackdrop('changelog-backdrop'); });
}
wireChangelog(document);
