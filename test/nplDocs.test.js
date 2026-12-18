'use strict';
// NPL-mothold (schema 13): Patent | NPL per mothold, med URL og hentet-dato.
// Skrevet før koden.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { extractFunctionSource } = require('./extractFunctions');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');
function topLevelFn(name) {
  const re = new RegExp('(^|\\n)function\\s+' + name.replace(/\$/g, '\\$') + '\\s*\\(');
  const m = re.exec(HTML);
  if (!m) return null;
  return extractFunctionSource(HTML.slice(m.index), name);
}
function topLevelVar(name) {
  const re = new RegExp('(^|\\n)var\\s+' + name.replace(/\$/g, '\\$') + '\\s*=');
  const m = re.exec(HTML);
  if (!m) return null;
  const start = m.index + m[1].length;
  let depth = 0;
  for (let i = start; i < HTML.length; i++) {
    const ch = HTML[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i++; i < HTML.length && HTML[i] !== ch; i++) if (HTML[i] === '\\') i++;
    } else if (ch === '/' && HTML[i + 1] === '/') {
      while (i < HTML.length && HTML[i] !== '\n') i++;
    } else if (ch === '/' && HTML[i + 1] === '*') {
      i = HTML.indexOf('*/', i + 2) + 1;
    } else if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === ';' && depth === 0) return HTML.slice(start, i + 1);
  }
  return null;
}
function load(names, opts) {
  opts = opts || {};
  const globals = Object.assign({ console }, opts.globals || {});
  const chunks = [];
  const seen = new Set(Object.keys(globals));
  const queue = names.slice();
  while (queue.length) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    seen.add(name);
    let src = topLevelFn(name);
    if (!src) src = topLevelVar(name);
    if (!src) continue; // not built yet -> the test using it fails on its own
    chunks.push(src);
    (src.match(/[A-Za-z_$][\w$]*/g) || []).forEach((id) => { if (!seen.has(id)) queue.push(id); });
  }
  const sandbox = Object.assign({}, globals);
  vm.createContext(sandbox);
  chunks.sort((a, b) => (a.startsWith('function') ? 0 : 1) - (b.startsWith('function') ? 0 : 1));
  chunks.forEach((src) => { try { vm.runInContext(src, sandbox); } catch (e) { /* DOM-bound var */ } });
  const out = {};
  names.forEach((n) => { out[n] = vm.runInContext('typeof ' + n + ' === "undefined" ? undefined : ' + n, sandbox); });
  return out;
}

const plain = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const eq = (actual, expected, msg) => assert.deepStrictEqual(plain(actual), expected, msg);

const STUBS = { isNonWorkday: () => false, cpcTooltipHtml: () => '' };
const F = load([
  'docIsNpl', 'safeDocUrl', 'docExtUrl', 'setDocKind', 'nplCitationText', 'nplDateWarning', 'migrateDocCiteFields',
  'ensureSakDocs', 'addCitedDoc', 'docHasDetails', 'suggestDocFlags', 'opsAutoAction',
  'absExportableDocs', 'absDocValue', 'absPubNumber', 'docMatchKey', 'opsPubNumber', 'normalizePubNumber',
  'citeSentence', 'formatCiteDate', 'partialDateFromInput', 'partialDateRange', 'buildCitationIndex', 'citedElsewhere', 'espacenetUrl',
  'mhReadHtml', 'mhEditHtml', 'mhFlagsHtml', 'mhExtLinkHtml', 'mhKindHtml', 'mhReportHtml',
  'URL_MAX_LEN', 'SCHEMA_VERSION'
], { globals: STUBS });

const EVIL = '"><img src=x onerror=alert(1)>';
const patent = (over) => Object.assign({ id: 'D1', ref: 'WO 2020/123456 A1', pubDate: '2020-06-25', effDate: '2019-12-20',
  title: 'Flow meter', applicants: 'ACME AS', inventors: 'Nordmann, Ola', cpc: 'G01F25/15', ipc: '',
  p: false, e: false, d: false, withdrawn: false, npl: false, url: '', retrieved: '', publisher: '', passage: '' }, over || {});
const npl = (over) => Object.assign(patent({ ref: 'Smith et al., Nature 571 (2019)', effDate: '', applicants: '', inventors: '', cpc: '',
  title: 'Ultrasonic flow sensing', npl: true, url: 'https://www.nature.com/articles/x1', pubDate: '2019-07-10', retrieved: '2026-12-17' }), over || {});

// ── 1. Nytt mothold er patent ─────────────────────────────────

test('AC1 addCitedDoc lager et patentmothold med tomme NPL-felt', () => {
  const r = F.addCitedDoc([], 'EP1000023A1');
  const d = r.docs[0];
  assert.strictEqual(d.npl, false);
  assert.strictEqual(d.url, '');
  assert.strictEqual(d.retrieved, '');
});

test('AC1 docIsNpl er bare sann for npl: true', () => {
  assert.strictEqual(F.docIsNpl(patent()), false);
  assert.strictEqual(F.docIsNpl(npl()), true);
  assert.strictEqual(F.docIsNpl({}), false);
  assert.strictEqual(F.docIsNpl(null), false);
  assert.strictEqual(F.docIsNpl({ npl: 'yes' }), false, 'bare true teller');
});

// ── 2/3. Bytte type ───────────────────────────────────────────

test('AC3 setDocKind til NPL fjerner E og beholder alle andre felt', () => {
  const before = patent({ e: true, p: true, d: true });
  const after = F.setDocKind(before, true);
  assert.strictEqual(after.npl, true);
  assert.strictEqual(after.e, false);
  assert.strictEqual(after.p, true);
  assert.strictEqual(after.d, true);
  ['ref', 'pubDate', 'effDate', 'title', 'applicants', 'inventors', 'cpc'].forEach((f) =>
    assert.strictEqual(after[f], before[f], f + ' beholdes'));
  assert.strictEqual(before.npl, false, 'inn-objektet røres ikke');
});

test('AC3 setDocKind tilbake til patent gir patentfeltene tilbake, og NPL-feltene beholdes', () => {
  const back = F.setDocKind(F.setDocKind(patent(), true), false);
  eq(back, plain(patent()));
  const n = F.setDocKind(npl(), false);
  assert.strictEqual(n.npl, false);
  assert.strictEqual(n.url, npl().url);
  assert.strictEqual(n.retrieved, npl().retrieved);
});

// ── 4. Trygg URL ──────────────────────────────────────────────

test('AC4 safeDocUrl godtar bare http og https', () => {
  assert.strictEqual(F.safeDocUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.strictEqual(F.safeDocUrl('  http://example.com  '), 'http://example.com');
  assert.strictEqual(F.safeDocUrl('HTTPS://EXAMPLE.COM'), 'HTTPS://EXAMPLE.COM');
  ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', 'ftp://example.com',
   'example.com', '//example.com', 'https://', 'https:// space.com', 'http://exa mple.com', '', null, undefined, 42, {}]
    .forEach((u) => assert.strictEqual(F.safeDocUrl(u), null, String(u)));
});

test('AC4 safeDocUrl avviser kontrolltegn og for lange adresser', () => {
  assert.strictEqual(F.safeDocUrl('https://example.com/\u0000x'), null);
  assert.strictEqual(F.safeDocUrl('https://example.com/\nx'), null);
  const long = 'https://example.com/' + 'a'.repeat(F.URL_MAX_LEN);
  assert.strictEqual(F.safeDocUrl(long), null);
});

test('AC4 docExtUrl: patent går til Espacenet, NPL til egen URL og aldri til Espacenet', () => {
  assert.match(F.docExtUrl(patent()), /^https:\/\/worldwide\.espacenet\.com\//);
  assert.strictEqual(F.docExtUrl(npl()), 'https://www.nature.com/articles/x1');
  assert.strictEqual(F.docExtUrl(npl({ url: '' })), null);
  assert.strictEqual(F.docExtUrl(npl({ url: 'javascript:alert(1)' })), null);
});

test('AC4 mhExtLinkHtml: NPL med farlig URL blir grå uten href', () => {
  const html = F.mhExtLinkHtml(npl({ url: 'javascript:alert(1)' }));
  assert.ok(!/<a [^>]*href=/.test(html), html);
  assert.match(html, /aria-disabled="true"/);
  assert.ok(!/javascript:/i.test(html));
});

test('AC4 mhExtLinkHtml: NPL med gyldig URL lenker dit, escapet', () => {
  const html = F.mhExtLinkHtml(npl({ url: 'https://example.com/?a=1&b="2"' }));
  assert.match(html, /href="https:\/\/example\.com\/\?a=1&amp;b=&quot;2&quot;"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.ok(!/Espacenet/.test(html), 'ikke Espacenet-tekst for NPL');
});

test('AC4 mhExtLinkHtml: patent er uendret (Espacenet)', () => {
  assert.match(F.mhExtLinkHtml(patent()), /Espacenet/);
});

// ── 5. Datoer og advarsel ─────────────────────────────────────

test('AC5 nplDateWarning når Hentet er før Publisert', () => {
  assert.match(F.nplDateWarning(npl({ pubDate: '2021-03-02', retrieved: '2020-01-15' })), /Hentet er før publisert/);
  assert.strictEqual(F.nplDateWarning(npl({ pubDate: '2021-03-02', retrieved: '2021-03-02' })), '');
  assert.strictEqual(F.nplDateWarning(npl({ pubDate: '', retrieved: '2020-01-15' })), '');
  assert.strictEqual(F.nplDateWarning(npl({ pubDate: '2021-03-02', retrieved: '' })), '');
  assert.strictEqual(F.nplDateWarning(patent({ retrieved: '2000-01-01' })), '', 'bare for NPL');
});

test('AC5 mhEditHtml for NPL: Publisert, Hentet, Tittel og URL; ingen patentfelt', () => {
  const html = F.mhEditHtml(npl(), 2);
  assert.match(html, /data-field="pubDate"/);
  assert.match(html, /data-field="retrieved"/);
  assert.match(html, /class="mh-title-inp"/);
  assert.match(html, /class="mh-url-inp"[^>]*data-field="url"/);
  assert.ok(!/data-field="effDate"/.test(html), 'ingen prioritet/inng.');
  assert.ok(!/mh-party-inp/.test(html), 'ingen søker, oppfinner, CPC eller IPC');
  assert.ok(html.indexOf('pubDate') < html.indexOf('retrieved'));
});

test('AC5 mhEditHtml for NPL viser advarselen når Hentet er før Publisert', () => {
  const html = F.mhEditHtml(npl({ pubDate: '2021-03-02', retrieved: '2020-01-15' }), 0);
  assert.match(html, /class="mh-npl-warn"[^>]*>Hentet er før publisert/);
  const ok = F.mhEditHtml(npl(), 0);
  assert.match(ok, /class="mh-npl-warn"[^>]*hidden/);
});

test('AC5 mhEditHtml for NPL escaper URL og tittel', () => {
  const html = F.mhEditHtml(npl({ url: EVIL, title: EVIL }), 0);
  assert.ok(!/<img/i.test(html), html);
});

test('AC2 mhEditHtml for patent er som før (ingen URL eller Hentet)', () => {
  const html = F.mhEditHtml(patent(), 0);
  assert.match(html, /data-field="effDate"/);
  assert.match(html, /mh-party-inp/);
  assert.ok(!/mh-url-inp/.test(html));
  assert.ok(!/data-field="retrieved"/.test(html));
});

// ── Lesevisning og sitering ───────────────────────────────────

test('AC2 mhReadHtml for NPL: Publisert, Hentet, Tittel, URL og Sitering; ingen patentfelt', () => {
  const html = F.mhReadHtml(npl(), 0);
  ['Publisert', 'Hentet', 'Tittel', 'URL', 'Sitering'].forEach((k) => assert.ok(html.includes('>' + k + '<'), k));
  ['Prioritet/inng.', 'Søker', 'Oppfinner', 'CPC', 'IPC'].forEach((k) => assert.ok(!html.includes('>' + k + '<'), k));
  assert.ok(html.includes('2026.12.17'), 'hentet-dato i visningsformat');
});

test('AC2 mhReadHtml for NPL escaper alle verdier', () => {
  const html = F.mhReadHtml(npl({ ref: EVIL, title: EVIL, url: EVIL }), 0);
  assert.ok(!/<img/i.test(html), html);
});

test('nplCitationText: FORFATTER. Tittel. Utgiver, dato [Hentet …]. (URL) — formatet er endret i schema 14', () => {
  assert.strictEqual(F.nplCitationText(npl({ publisher: 'Nature', passage: 'avsnitt 2' })),
    'SMITH ET AL., NATURE 571 (2019). Ultrasonic flow sensing. Nature, 2019.07.10 [Hentet 2026.12.17 fra internett]. (https://www.nature.com/articles/x1) Relevante deler: avsnitt 2');
});

test('nplCitationText utelater tomme deler', () => {
  assert.strictEqual(F.nplCitationText(npl({ title: '', retrieved: '', pubDate: '' })),
    'SMITH ET AL., NATURE 571 (2019). [Hentet ÅÅÅÅ.MM.DD fra internett]. (https://www.nature.com/articles/x1)');
  assert.strictEqual(F.nplCitationText(npl({ url: '', retrieved: '', pubDate: '' })),
    'SMITH ET AL., NATURE 571 (2019). Ultrasonic flow sensing. [Hentet ÅÅÅÅ.MM.DD fra internett].');
  assert.strictEqual(F.nplCitationText(npl({ ref: '', title: '', url: '', retrieved: '', pubDate: '' })), '');
});

// ── Flagg ─────────────────────────────────────────────────────

test('AC6 P foreslås for NPL ut fra Publisert; E foreslås aldri', () => {
  const app = { filingDate: '2020-01-10', priorityDate: '2019-06-01' };
  const s = F.suggestDocFlags(npl({ pubDate: '2019-08-01', effDate: '2018-01-01' }), app);
  assert.strictEqual(s.p, true);
  const e = F.suggestDocFlags(npl({ pubDate: '2020-03-01', effDate: '2018-01-01' }), app);
  assert.strictEqual(e.e, false, 'skjult prioritetsdato gir ikke E for NPL');
  assert.strictEqual(F.suggestDocFlags(patent({ pubDate: '2020-03-01', effDate: '2018-01-01' }), app).e, true, 'patent som før');
});

test('AC2 mhFlagsHtml for NPL har P og D, ikke E', () => {
  const html = F.mhFlagsHtml(npl(), 0, {});
  assert.match(html, /data-flag="p"/);
  assert.match(html, /data-flag="d"/);
  assert.ok(!/data-flag="e"/.test(html));
  assert.match(F.mhFlagsHtml(patent(), 0, {}), /data-flag="e"/);
});

// ── Bryteren ──────────────────────────────────────────────────

test('mhKindHtml viser Patent | NPL med riktig valg', () => {
  const p = F.mhKindHtml(patent(), 3);
  assert.match(p, /data-mh-kind="patent"[^>]*data-idx="3"[^>]*aria-pressed="true"/);
  assert.match(p, /data-mh-kind="npl"[^>]*aria-pressed="false"/);
  const n = F.mhKindHtml(npl(), 0);
  assert.match(n, /data-mh-kind="npl"[^>]*aria-pressed="true"/);
});

// ── OPS, AbS og «Sitert i andre saker» ────────────────────────

test('OPS slår aldri opp et NPL-mothold', () => {
  const d = npl({ ref: 'EP1000023A1', pubDate: '', title: '', url: '', retrieved: '' });
  assert.strictEqual(F.opsAutoAction('', 'EP1000023A1', d, true), 'none');
  assert.strictEqual(F.opsAutoAction('', 'EP1000023A1', patent({ pubDate: '', effDate: '', title: '', applicants: '', inventors: '', cpc: '' }), true), 'fill');
});

test('AC10 NPL kommer med i AbS-eksporten (4.134.0), med sitatlinjen som verdi', () => {
  const docs = [patent(), npl({ id: 'D2', ref: 'EP1000023A1' })];
  eq(F.absExportableDocs(docs).map((x) => x.doc.id), ['D1', 'D2']);
  assert.strictEqual(F.absDocValue(docs[1]), F.nplCitationText(docs[1]));
});

test('NPL indekseres ikke i «Sitert i andre saker»', () => {
  const list = [{ id: 'a', caseNumber: '1' }, { id: 'b', caseNumber: '2' }];
  const details = {
    a: { docs: [npl({ ref: 'EP1000023A1' })], claims: [] },
    b: { docs: [patent({ ref: 'EP1000023A1' })], claims: [] }
  };
  const idx = F.buildCitationIndex(list, (id) => details[id]);
  eq(F.citedElsewhere(idx, 'EP1000023A1', 'zzz').map((e) => e.caseId), ['b']);
});

// ── Rapport-visningen ─────────────────────────────────────────

test('Rapport: NPL vises med hele siteringen som ett felt (4.133.0)', () => {
  const d = npl({ publisher: 'Nature' });
  const html = F.mhReportHtml([d], [{ X: [], Y: [], A: [] }], []);
  assert.match(html, /class="mr-cite"/);
  assert.match(html, /Sitering: /);
  assert.ok(html.includes(F.nplCitationText(d).replace(/&/g, '&amp;')), 'hele linjen står i ett felt');
  assert.ok(!/Publikasjonsnummer/.test(html));
  assert.ok(!/class="mr-date"|class="mr-app"/.test(html), 'ingen egne dato- og søkerfelt');
  const p = F.mhReportHtml([patent()], [{ X: [], Y: [], A: [] }], []);
  assert.match(p, /Publikasjonsnummer/);
  assert.ok(!/mr-cite/.test(p), 'patent som før');
});

test('Rapport: NPL-sitering escapes, og et trukket NPL-mothold viser siteringen gjennomstreket-klassen', () => {
  const evil = F.mhReportHtml([npl({ ref: EVIL, title: EVIL, publisher: EVIL, url: EVIL })], [{ X: [], Y: [], A: [] }], []);
  assert.ok(!/<img/i.test(evil), evil);
  const gone = F.mhReportHtml([npl({ withdrawn: true })], [{ X: [], Y: [], A: [] }], []);
  assert.match(gone, /mr-row-withdrawn/);
  assert.ok(gone.includes('Ultrasonic flow sensing.'), 'hele siteringen');
});

// ── 8/9. Lagrede og importerte data ──────────────────────────

test('AC8 ensureSakDocs: gamle mothold blir patent med tomme NPL-felt', () => {
  const data = { docs: [{ ref: 'EP1000023A1', pubDate: '2019-01-01', p: true }], claims: [] };
  F.ensureSakDocs(data);
  const d = data.docs[0];
  assert.strictEqual(d.npl, false);
  assert.strictEqual(d.url, '');
  assert.strictEqual(d.retrieved, '');
  assert.strictEqual(d.ref, 'EP1000023A1');
  assert.strictEqual(d.p, true);
});

test('AC9 ensureSakDocs beholder NPL-feltene', () => {
  const data = { docs: [npl()], claims: [] };
  F.ensureSakDocs(data);
  assert.strictEqual(data.docs[0].npl, true);
  assert.strictEqual(data.docs[0].url, 'https://www.nature.com/articles/x1');
  assert.strictEqual(data.docs[0].retrieved, '2026-12-17');
});

test('AC9 ensureSakDocs rydder importerte NPL-felt med feil form', () => {
  const data = { docs: [
    npl({ url: 42, retrieved: '17.12.2026' }),
    npl({ url: 'x\u0000y', retrieved: { a: 1 } }),
    npl({ url: 'https://e.com/' + 'a'.repeat(5000), npl: 'true' })
  ], claims: [] };
  F.ensureSakDocs(data);
  assert.strictEqual(data.docs[0].url, '');
  assert.strictEqual(data.docs[0].retrieved, '');
  assert.strictEqual(data.docs[1].url, 'xy', 'kontrolltegn fjernes');
  assert.strictEqual(data.docs[1].retrieved, '');
  assert.ok(data.docs[2].url.length <= F.URL_MAX_LEN, 'URL kappes');
  assert.strictEqual(data.docs[2].npl, false, 'bare true gjør det til NPL');
});

test('AC3 ensureSakDocs: et NPL-mothold kan ikke være E, og fjernes fra OH-valget bare hvis det var E', () => {
  const data = { docs: [npl({ e: true })], claims: [{ num: 1, noveltyDoc: 'D1', inventiveDocs: ['D1'] }] };
  F.ensureSakDocs(data);
  assert.strictEqual(data.docs[0].e, false);
  eq(data.claims[0].inventiveDocs, ['D1'], 'NPL kan brukes mot oppfinnelseshøyden');
});

test('AC11 docHasDetails: URL eller Hentet alene teller som opplysninger', () => {
  const empty = { pubDate: '', effDate: '', title: '', applicants: '', inventors: '', cpc: '', ipc: '', url: '', retrieved: '' };
  assert.strictEqual(F.docHasDetails(empty), false);
  assert.strictEqual(F.docHasDetails(Object.assign({}, empty, { url: 'https://e.com' })), true);
  assert.strictEqual(F.docHasDetails(Object.assign({}, empty, { retrieved: '2026-01-01' })), true);
});

// ── Migrering 12 → 13 ────────────────────────────────────────

function fakeStorage(init) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m)
  };
}

test('AC8 SCHEMA_VERSION er 14, og SCHEMA_MIGRATIONS[12] gir alle mothold NPL-feltene', () => {
  assert.strictEqual(F.SCHEMA_VERSION, 14);
  const a = { claims: [], docs: [{ id: 'D1', ref: 'EP1000023A1', pubDate: '2019-01-01', p: true }] };
  const b = { claims: [], docs: [] };
  const c = { claims: [], docs: [{ id: 'D1', ref: 'X', npl: true, url: 'https://e.com', retrieved: '2026-01-01' }] };
  const ls = fakeStorage({ pt_sak_a: JSON.stringify(a), pt_sak_b: JSON.stringify(b), pt_sak_c: JSON.stringify(c),
    pt_sak_bad: '{not json', pt_other: 'keep' });
  const S = load(['SCHEMA_MIGRATIONS'], { globals: { localStorage: ls, showToast: () => {} } });
  assert.strictEqual(typeof S.SCHEMA_MIGRATIONS[12], 'function');
  S.SCHEMA_MIGRATIONS[12]();
  const after = ls.dump();
  const da = JSON.parse(after.pt_sak_a).docs[0];
  assert.strictEqual(da.npl, false);
  assert.strictEqual(da.url, '');
  assert.strictEqual(da.retrieved, '');
  assert.strictEqual(da.ref, 'EP1000023A1');
  assert.strictEqual(da.pubDate, '2019-01-01');
  assert.strictEqual(da.p, true);
  assert.strictEqual(after.pt_sak_b, JSON.stringify(b), 'uendret sak skrives ikke på nytt');
  assert.strictEqual(after.pt_sak_c, JSON.stringify(c), 'NPL-mothold er urørt');
  assert.strictEqual(after.pt_sak_bad, '{not json');
  assert.strictEqual(after.pt_other, 'keep');
  S.SCHEMA_MIGRATIONS[12]();
  assert.deepStrictEqual(ls.dump(), after, 'idempotent');
});

// ── Etter review: rapport, OPS, Sitert, knapp, runder, import ─

const G = load(['mhReportHtml', 'opsResultApplies', 'mhCitedFor', 'mhDetailInputValue', 'mhEditBtnHtml',
  'makeRoundSnapshot', 'buildSearchReport', 'docCategoryLabel', 'normalizeImportSakDetails', 'ensureSakDocs',
  'buildCitationIndex'], { globals: STUBS });

test('AC2 Rapport-visningen viser ikke søker for NPL (søkeren beholdes i dataene)', () => {
  const d = npl({ applicants: 'ACME AS' });
  const html = G.mhReportHtml([d], [{ X: [], Y: [], A: [] }], []);
  assert.ok(!html.includes('ACME AS'), html);
  assert.match(G.mhReportHtml([patent()], [{ X: [], Y: [], A: [] }], []), /ACME AS/, 'patent som før');
  assert.strictEqual(d.applicants, 'ACME AS');
});

test('et OPS-svar brukes ikke når motholdet er blitt NPL eller nummeret er endret', () => {
  assert.strictEqual(G.opsResultApplies(patent({ ref: 'EP1000023A1' }), 'EP1000023A1'), true);
  assert.strictEqual(G.opsResultApplies(npl({ ref: 'EP1000023A1' }), 'EP1000023A1'), false);
  assert.strictEqual(G.opsResultApplies(patent({ ref: 'EP1000031A1' }), 'EP1000023A1'), false);
  assert.strictEqual(G.opsResultApplies(null, 'EP1000023A1'), false);
});

test('«Sitert i andre saker» er alltid tom for NPL, også etter en endring i kilden', () => {
  const list = [{ id: 'b', caseNumber: '2' }];
  const idx = G.buildCitationIndex(list, () => ({ docs: [patent({ ref: 'EP1000023A1' })], claims: [] }));
  eq(G.mhCitedFor(idx, npl({ ref: 'EP1000023A1' }), 'a'), []);
  assert.strictEqual(G.mhCitedFor(idx, patent({ ref: 'EP1000023A1' }), 'a').length, 1);
});

test('feltverdien etter et oppslag: Hentet vises som åååå.mm.dd', () => {
  assert.strictEqual(G.mhDetailInputValue(npl(), 'retrieved'), '2026.12.17');
  assert.strictEqual(G.mhDetailInputValue(npl(), 'pubDate'), '2019.07.10');
  assert.strictEqual(G.mhDetailInputValue(npl(), 'url'), 'https://www.nature.com/articles/x1');
  assert.strictEqual(G.mhDetailInputValue(npl({ title: undefined }), 'title'), '');
});

test('«✎ Rediger» nevner NPL-feltene for NPL', () => {
  assert.match(G.mhEditBtnHtml(npl(), 0, false), /title="Rediger utgiver, datoer, tittel, URL og relevante deler"/);
  assert.match(G.mhEditBtnHtml(patent(), 0, false), /title="Rediger datoer, søker, oppfinner og tittel"/);
});

test('AC7 runden tar med NPL-motholdet, og X/Y/A virker for NPL', () => {
  const claims = [{ num: 1, novelty: false, inventive: false, formal: null, independent: true, dep: null,
    noveltyDoc: 'D1', inventiveDocs: [], notes: '', label: '', depManual: false }];
  const docs = [npl({ id: 'D1', p: true })];
  const snap = G.makeRoundSnapshot(1, { claims, docs }, '2026-12-17', '2027-04-17');
  eq(snap.docIds, ['D1']);
  const rows = G.buildSearchReport(claims, docs);
  eq(rows[0].X, [1]);
  assert.strictEqual(G.docCategoryLabel(docs[0], 'X'), 'X,P');
});

test('AC9 import: schema 12-fil blir patent, schema 13-fil beholder NPL-feltene, feil form ryddes', () => {
  const old = G.normalizeImportSakDetails({ docs: [{ id: 'D1', ref: 'EP1000023A1' }], claims: [] });
  const loaded = G.ensureSakDocs({ docs: old.docs, claims: [] });
  assert.strictEqual(loaded.docs[0].npl, false);
  const neu = G.normalizeImportSakDetails({ docs: [npl()], claims: [] });
  assert.strictEqual(neu.docs[0].npl, true);
  assert.strictEqual(neu.docs[0].url, 'https://www.nature.com/articles/x1');
  assert.strictEqual(neu.docs[0].retrieved, '2026-12-17');
  const bad = G.normalizeImportSakDetails({ docs: [npl({ npl: 'yes', url: 42, retrieved: '17.12.2026', e: true })], claims: [] });
  assert.strictEqual(bad.docs[0].npl, false);
  assert.strictEqual(bad.docs[0].url, '');
  assert.strictEqual(bad.docs[0].retrieved, '');
  const e = G.normalizeImportSakDetails({ docs: [npl({ e: true })], claims: [] });
  assert.strictEqual(e.docs[0].e, false, 'NPL er aldri E');
});

test('AC11 et trukket NPL-mothold tegnes som andre trukne i Rapport', () => {
  const html = G.mhReportHtml([npl({ withdrawn: true })], [{ X: [], Y: [], A: [] }], []);
  assert.match(html, /mr-row-withdrawn/);
  assert.match(html, /Ikke lenger relevant/);
});

test('å flytte et NPL-mothold beholder NPL-feltene (moveDocTo, 4.127.0)', () => {
  const M = load(['moveDocTo'], { globals: STUBS });
  const r = M.moveDocTo([patent(), npl({ id: 'D2' })], [], 1, 0);
  assert.strictEqual(r.docs[0].id, 'D1');
  assert.strictEqual(r.docs[0].npl, true);
  assert.strictEqual(r.docs[0].url, 'https://www.nature.com/articles/x1');
  assert.strictEqual(r.docs[0].retrieved, '2026-12-17');
  assert.strictEqual(r.docs[1].npl, false);
});

// ── Schema 14: publisher og passage (NPL-sitering) ───────────

test('AC schema14 SCHEMA_MIGRATIONS[13] gir alle mothold publisher og passage, røres ellers ikke', () => {
  const a = { claims: [], docs: [{ id: 'D1', ref: 'x', npl: true }] };
  const b = { claims: [], docs: [] };
  const c = { claims: [], docs: [{ id: 'D1', ref: 'X', publisher: 'P', passage: 'Q' }] };
  const ls = fakeStorage({ pt_sak_a: JSON.stringify(a), pt_sak_b: JSON.stringify(b), pt_sak_c: JSON.stringify(c),
    pt_sak_bad: '{not json', pt_other: 'keep' });
  const S = load(['SCHEMA_MIGRATIONS'], { globals: { localStorage: ls, showToast: () => {} } });
  assert.strictEqual(typeof S.SCHEMA_MIGRATIONS[13], 'function');
  S.SCHEMA_MIGRATIONS[13]();
  const after = ls.dump();
  const da = JSON.parse(after.pt_sak_a).docs[0];
  assert.strictEqual(da.publisher, '');
  assert.strictEqual(da.passage, '');
  assert.strictEqual(da.npl, true);
  assert.strictEqual(after.pt_sak_b, JSON.stringify(b));
  assert.strictEqual(after.pt_sak_c, JSON.stringify(c));
  assert.strictEqual(after.pt_sak_bad, '{not json');
  assert.strictEqual(after.pt_other, 'keep');
  S.SCHEMA_MIGRATIONS[13]();
  assert.deepStrictEqual(ls.dump(), after, 'idempotent');
});

test('AC schema14 ensureSakDocs: gamle mothold får tomme felt, nye beholdes og renses', () => {
  const data = { docs: [{ ref: 'EP1000023A1' }, npl({ publisher: ' Hook\u0000 Mag ', passage: 42 })], claims: [] };
  F.ensureSakDocs(data);
  assert.strictEqual(data.docs[0].publisher, '');
  assert.strictEqual(data.docs[0].passage, '');
  assert.strictEqual(data.docs[1].publisher, 'Hook Mag');
  assert.strictEqual(data.docs[1].passage, '');
});

test('AC schema14 addCitedDoc lager et mothold med tomme publisher og passage', () => {
  const d = F.addCitedDoc([], 'EP1000023A1').docs[0];
  assert.strictEqual(d.publisher, '');
  assert.strictEqual(d.passage, '');
});

test('AC schema14 import: fil uten feltene lastes uten tap, feil form ryddes', () => {
  const old = G.normalizeImportSakDetails({ docs: [{ id: 'D1', ref: 'x' }], claims: [] });
  const loaded = G.ensureSakDocs({ docs: old.docs, claims: [] });
  assert.strictEqual(loaded.docs[0].publisher, '');
  const neu = G.normalizeImportSakDetails({ docs: [npl({ publisher: 'Nature', passage: 'avsnitt 2' })], claims: [] });
  assert.strictEqual(neu.docs[0].publisher, 'Nature');
  assert.strictEqual(neu.docs[0].passage, 'avsnitt 2');
  const bad = G.normalizeImportSakDetails({ docs: [npl({ publisher: 7, passage: 'a\u0000b' })], claims: [] });
  assert.strictEqual(bad.docs[0].publisher, '');
  assert.strictEqual(bad.docs[0].passage, 'ab');
});

test('AC schema14 bytte Patent ↔ NPL beholder publisher og passage', () => {
  const back = F.setDocKind(F.setDocKind(npl({ publisher: 'P', passage: 'Q' }), false), true);
  assert.strictEqual(back.publisher, 'P');
  assert.strictEqual(back.passage, 'Q');
});

test('AC schema14 docHasDetails: utgiver eller relevante deler alene teller', () => {
  const empty = { pubDate: '', effDate: '', title: '', applicants: '', inventors: '', cpc: '', ipc: '', url: '', retrieved: '', publisher: '', passage: '' };
  assert.strictEqual(F.docHasDetails(Object.assign({}, empty, { publisher: 'P' })), true);
  assert.strictEqual(F.docHasDetails(Object.assign({}, empty, { passage: 'Q' })), true);
});

test('AC schema14 mhEditHtml for NPL: Utgiver, Publisert, Hentet, Tittel, URL og Relevante deler, escapet', () => {
  const html = F.mhEditHtml(npl({ publisher: EVIL, passage: EVIL }), 1);
  assert.match(html, /data-field="publisher"/);
  assert.match(html, /data-field="passage"/);
  assert.ok(!/<img/i.test(html), html);
  assert.ok(!/data-field="publisher"/.test(F.mhEditHtml(patent(), 0)), 'ikke på patent');
  assert.ok(!/data-field="passage"/.test(F.mhEditHtml(patent(), 0)), 'ikke på patent');
});

test('AC schema14 mhReadHtml for NPL viser Utgiver og Relevante deler, escapet; patent har dem ikke', () => {
  const html = F.mhReadHtml(npl({ publisher: 'Nature', passage: 'avsnitt 2' }), 0);
  ['Utgiver', 'Relevante deler', 'Sitering'].forEach((k) => assert.ok(html.includes('>' + k + '<'), k));
  const evil = F.mhReadHtml(npl({ publisher: EVIL, passage: EVIL }), 0);
  assert.ok(!/<img/i.test(evil), evil);
  const p = F.mhReadHtml(patent(), 0);
  assert.ok(!p.includes('>Utgiver<') && !p.includes('>Relevante deler<'));
});

test('AC schema14 mhDetailInputValue: utgiver og relevante deler som skrevet', () => {
  assert.strictEqual(G.mhDetailInputValue(npl({ publisher: 'Nature' }), 'publisher'), 'Nature');
  assert.strictEqual(G.mhDetailInputValue(npl({ passage: 'Q' }), 'passage'), 'Q');
  assert.strictEqual(G.mhDetailInputValue(npl(), 'publisher'), '');
});

test('AC schema14 delvis publiseringsdato vises som åååå.mm i lesevisningen', () => {
  assert.ok(F.mhReadHtml(npl({ pubDate: '2022-09' }), 0).includes('2022.09'));
});

// ── Etter review: escaping i alle felt, delvis dato på patent ─

const HOSTILE = '<img src=x onerror=alert(1)> "q" & \'s\'';
const hostileNpl = () => npl({ ref: HOSTILE, title: HOSTILE, publisher: HOSTILE, passage: HOSTILE, url: HOSTILE, pubDate: '2022-09' });

test('AC11 hostil tekst (< " & \') i alle NPL-felt blir aldri markup, i Rapport, lesing og redigering', () => {
  [
    F.mhReportHtml([hostileNpl()], [{ X: [], Y: [], A: [] }], []),
    F.mhReportHtml([Object.assign(hostileNpl(), { withdrawn: true })], [{ X: [], Y: [], A: [] }], []),
    F.mhReadHtml(hostileNpl(), 0),
    F.mhEditHtml(hostileNpl(), 0)
  ].forEach((html) => {
    assert.ok(!/<img/i.test(html), html);
    assert.ok(!html.includes('<img'), 'ingen løs tag');
    assert.ok(/&quot;/.test(html), '" er escapet');
    assert.ok(/&amp;/.test(html), '& er escapet');
  });
});

test('AC8 en delvis dato som blir igjen på et patent gir E bare når hele perioden er på/etter inngivelsen', () => {
  const app = { filingDate: '2020-01-10', priorityDate: '2019-06-01' };
  const e = (pub) => F.suggestDocFlags(patent({ pubDate: pub, effDate: '2018-01-01' }), app).e;
  assert.strictEqual(e('2020-02'), true);
  assert.strictEqual(e('2020-01'), false, 'januar begynner før inngivelsen');
  assert.strictEqual(e('2020-03-01'), true, 'full dato som før');
  // Perioden begynner på inngivelsesdagen: det er her E-sjekken på periodens start gjør en forskjell
  const onDay = (pub) => F.suggestDocFlags(patent({ pubDate: pub, effDate: '2018-01-01' }),
    { filingDate: '2020-01-01', priorityDate: '2019-06-01' }).e;
  assert.strictEqual(onDay('2020-01'), true);
  assert.strictEqual(onDay('2020'), true);
  assert.strictEqual(onDay('2019-12'), false);
});
