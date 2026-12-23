'use strict';
// Formelle feil med undertyper (schema 10). Skrevet før koden.
//
// Data: et krav har `formal` (true|false|null) som før, og `formalTypes`
// (delmengde av FORMAL_TYPES i fast rekkefølge) bare når formal === true.
// [] = uspesifisert. Gamle data (formal: true uten typer) blir uspesifisert.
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

const FNS = ['FORMAL_TYPES', 'FORMAL_TYPE_LABEL', 'normalizeFormalTypes', 'normalizeClaimFormal', 'activeFormalTypes',
  'claimFormalCellHtml', 'claimFormalChipHtml', 'claimFormalPopHtml', 'formalAriaLabel', 'triAriaLabel',
  'toggleFormalType', 'setClaimFormal', 'formalTypesText', 'migrateFormalTypes', 'formalSummary',
  'normalizeClaim', 'makeRoundSnapshot', 'normalizeImportSakDetails', 'applyClaimChange',
  'deriveObjections', 'claimNoveltyDocId', 'groupObjections', 'objectionRowText', 'refusalWarnings', 'claimKeyAction',
  'claimResultLabel', 'undoInvalidatedBy', 'SCHEMA_VERSION', 'effectiveClaimValue', 'claimsAffectedBy'];
const F = load(FNS, { globals: { isNonWorkday: () => false, _sakOpenDocPop: null } });

function claim(num, over) {
  return Object.assign({
    num, novelty: null, inventive: null, formal: null, notes: '', independent: num === 1,
    dep: num === 1 ? null : 1, depManual: false, label: '', noveltyDoc: null, inventiveDocs: []
  }, over || {});
}
function round(n, claims, over) {
  return Object.assign({ n, letter: { date: '2026-06-01', deadline: '2026-09-01' },
    response: { date: '2026-08-20', changes: [] }, claims, docIds: ['D1', 'D2'] }, over || {});
}

// ── Typelisten (D1) ────────────────────────────────────────────────────────
test('FORMAL_TYPES: klarhet, støtte, enhetlighet, annet — med norske etiketter', () => {
  eq(F.FORMAL_TYPES, ['klarhet', 'stotte', 'enhet', 'annet']);
  eq(F.FORMAL_TYPE_LABEL, { klarhet: 'Klarhet', stotte: 'Støtte i beskrivelsen', enhet: 'Enhetlighet', annet: 'Annet' });
});

// ── AC4 normalizeFormalTypes ───────────────────────────────────────────────
test('AC4 normalizeFormalTypes: ukjente, dubletter og ikke-lister faller bort; fast rekkefølge', () => {
  eq(F.normalizeFormalTypes(['annet', 'klarhet', 'klarhet', 'x', 3, null, '__proto__', 'enhet']), ['klarhet', 'enhet', 'annet']);
  eq(F.normalizeFormalTypes(undefined), []);
  eq(F.normalizeFormalTypes('klarhet'), []);
  eq(F.normalizeFormalTypes({ 0: 'klarhet' }), []);
});

// ── Invarianten (AC1, AC7, AC8) ────────────────────────────────────────────
test('AC1 normalizeClaimFormal: formal true uten typer blir uspesifisert ([])', () => {
  const c = claim(1, { formal: true });
  assert.strictEqual(F.normalizeClaimFormal(c), true);
  eq(c.formalTypes, []);
  assert.strictEqual(c.formal, true, 'formal endres aldri');
  assert.strictEqual(F.normalizeClaimFormal(c), false, 'idempotent');
});

test('AC1 normalizeClaimFormal: formal nei/ikke vurdert beholder valgte typer i ro; tomme og ugyldige lister fjernes', () => {
  [false, null].forEach((v) => {
    const c = claim(1, { formal: v, formalTypes: ['enhet', 'klarhet', 'x'] });
    assert.strictEqual(F.normalizeClaimFormal(c), true);
    eq(c.formalTypes, ['klarhet', 'enhet'], 'i ro, ryddet');
    assert.strictEqual(c.formal, v, 'typer gjør aldri formal til ja');
    const e = claim(1, { formal: v, formalTypes: [] });
    assert.strictEqual(F.normalizeClaimFormal(e), true);
    assert.strictEqual('formalTypes' in e, false);
  });
  const c2 = claim(1, { formal: null });
  assert.strictEqual(F.normalizeClaimFormal(c2), false, 'ingenting å endre');
  const c3 = claim(1, { formal: true, formalTypes: ['annet', 'x', 'stotte'] });
  F.normalizeClaimFormal(c3);
  eq(c3.formalTypes, ['stotte', 'annet']);
});

test('activeFormalTypes: typene gjelder bare når formal er ja', () => {
  eq(F.activeFormalTypes(claim(1, { formal: true, formalTypes: ['enhet'] })), ['enhet']);
  eq(F.activeFormalTypes(claim(1, { formal: false, formalTypes: ['enhet'] })), []);
  eq(F.activeFormalTypes(claim(1, { formal: null, formalTypes: ['enhet'] })), []);
  eq(F.activeFormalTypes(claim(1, { formal: true })), []);
  eq(F.activeFormalTypes(null), []);
});

test('AC7 toggleFormalType: setter formal = ja og slår typen av/på; siste type av gir uspesifisert', () => {
  const c = claim(1);
  F.toggleFormalType(c, 'enhet');
  assert.strictEqual(c.formal, true);
  eq(c.formalTypes, ['enhet']);
  F.toggleFormalType(c, 'klarhet');
  eq(c.formalTypes, ['klarhet', 'enhet']);
  F.toggleFormalType(c, 'enhet');
  F.toggleFormalType(c, 'klarhet');
  assert.strictEqual(c.formal, true);
  eq(c.formalTypes, []);
  const c2 = claim(2, { formal: false });
  F.toggleFormalType(c2, 'annet');
  assert.strictEqual(c2.formal, true);
  eq(c2.formalTypes, ['annet']);
  F.toggleFormalType(c2, 'bogus');
  eq(c2.formalTypes, ['annet'], 'ukjent type ignoreres');
});

test('AC8 setClaimFormal: et feilklikk til nei eller ikke vurdert koster ingenting — ja igjen gir typene tilbake', () => {
  const c = claim(1, { formal: true, formalTypes: ['klarhet', 'stotte', 'enhet'] });
  F.setClaimFormal(c, false);
  assert.strictEqual(c.formal, false);
  eq(F.activeFormalTypes(c), [], 'teller ikke ved nei');
  F.setClaimFormal(c, null);
  eq(F.activeFormalTypes(c), [], 'teller ikke ved ikke vurdert');
  F.setClaimFormal(c, true);
  eq(c.formalTypes, ['klarhet', 'stotte', 'enhet'], 'tilbake etter full syklus');
  const u = claim(2, { formal: true, formalTypes: [] });
  F.setClaimFormal(u, false);
  assert.strictEqual('formalTypes' in u, false, 'uspesifisert etterlater ingenting');
  F.setClaimFormal(u, true);
  eq(u.formalTypes, []);
});

test('AC8 typer i ro vises og telles ikke: sammendrag, resultattekst, innvendinger', () => {
  const dormant = claim(1, { novelty: true, inventive: true, formal: false, formalTypes: ['klarhet'] });
  eq(F.formalSummary([dormant]), { klarhet: [], stotte: [], enhet: [], annet: [], uspesifisert: [] });
  assert.strictEqual(F.claimResultLabel(dormant), 'patenterbar');
  eq(F.deriveObjections(round(1, [dormant]), []), []);
  const snap = F.makeRoundSnapshot(1, { docs: [], claims: [dormant] }, '2026-06-01', '2026-09-01');
  assert.strictEqual('formalTypes' in snap.claims[0], false, 'runden fryser bare typer som gjelder');
});

// ── AC2/AC3 migrering 9 → 10 ───────────────────────────────────────────────
test('AC2 migrateFormalTypes: gjeldende krav og alle runder; formal røres ikke', () => {
  const d = {
    numClaims: 3,
    claims: [claim(1, { formal: true }), claim(2, { formal: false }), claim(3, { formal: null, formalTypes: ['klarhet'] })],
    rounds: [round(1, [claim(1, { formal: true }), claim(2, { formal: true, formalTypes: ['enhet', 'zz'] })]), { n: 2 }]
  };
  assert.strictEqual(F.migrateFormalTypes(d), true);
  eq(d.claims[0].formalTypes, []);
  assert.strictEqual('formalTypes' in d.claims[1], false);
  eq(d.claims[2].formalTypes, ['klarhet'], 'typer i ro beholdes');
  eq(d.claims.map((c) => c.formal), [true, false, null]);
  eq(d.rounds[0].claims[0].formalTypes, []);
  eq(d.rounds[0].claims[1].formalTypes, ['enhet']);
  eq(d.rounds[1], { n: 2 }, 'runde uten krav-liste røres ikke');
  assert.strictEqual(F.migrateFormalTypes(d), false, 'idempotent');
});

test('AC2 migrateFormalTypes: tomme og rare data', () => {
  assert.strictEqual(F.migrateFormalTypes(null), false);
  assert.strictEqual(F.migrateFormalTypes({}), false);
  assert.strictEqual(F.migrateFormalTypes({ claims: [null, 'x', [1]], rounds: 'x' }), false);
});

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

test('AC2 SCHEMA_VERSION er 15, og SCHEMA_MIGRATIONS[9] migrerer alle pt_sak_*', () => {
  assert.strictEqual(F.SCHEMA_VERSION, 15); // 15 fra 4.142.0 (ikke vurdert pga. formelle feil)
  const a = { numClaims: 1, claims: [claim(1, { formal: true })], rounds: [round(1, [claim(1, { formal: true })])] };
  const b = { numClaims: 1, claims: [claim(1, { formal: false })], rounds: [] };
  const casesJson = JSON.stringify([{ id: 'a', caseNumber: '1', status: 'ny' }]);
  const ls = fakeStorage({ pt_cases: casesJson, pt_sak_a: JSON.stringify(a), pt_sak_b: JSON.stringify(b),
    pt_sak_bad: '{not json', pt_other: 'keep' });
  const S = load(['SCHEMA_MIGRATIONS'], { globals: { localStorage: ls, showToast: () => {} } });
  assert.strictEqual(typeof S.SCHEMA_MIGRATIONS[9], 'function');
  S.SCHEMA_MIGRATIONS[9]();
  const after = ls.dump();
  const pa = JSON.parse(after.pt_sak_a);
  eq(pa.claims[0].formalTypes, []);
  eq(pa.rounds[0].claims[0].formalTypes, []);
  assert.strictEqual(after.pt_sak_b, JSON.stringify(b), 'uendret sak skrives ikke på nytt');
  assert.strictEqual(after.pt_sak_bad, '{not json');
  assert.strictEqual(after.pt_other, 'keep');
  assert.strictEqual(after.pt_cases, casesJson);
  S.SCHEMA_MIGRATIONS[9]();
  assert.deepStrictEqual(ls.dump(), after, 'idempotent');
});

test('AC3 migrateAll: feiler steg 9 blir versjonen stående på 9 og prøves igjen', () => {
  const ls = fakeStorage({ pt_schema_version: '9', pt_sak_a: JSON.stringify({ claims: [claim(1, { formal: true })] }) });
  let fail = true;
  const realSet = ls.setItem;
  ls.setItem = (k, v) => { if (fail && k === 'pt_sak_a') throw new Error('quota'); realSet(k, v); };
  const S = load(['migrateAll'], { globals: { localStorage: ls, showToast: () => {}, console: { log() {}, warn() {} } } });
  S.migrateAll();
  assert.strictEqual(ls.getItem('pt_schema_version'), '9');
  fail = false;
  S.migrateAll();
  assert.strictEqual(ls.getItem('pt_schema_version'), '15'); // steg 10 (medlesingsfrist), 11 (CPC I/A, ingen omskriving), 12 (NPL-felt) og 13 (NPL-sitering) kjører også; 14 har ingen omskriving
  eq(JSON.parse(ls.getItem('pt_sak_a')).claims[0].formalTypes, []);
});

// ── AC5/AC6 import og eksport ──────────────────────────────────────────────
test('AC5 normalizeImportSakDetails: gammel eksport gir uspesifisert i krav og runder', () => {
  const sd = { numClaims: 2, claims: [claim(1, { formal: true }), claim(2, { formal: false })],
    rounds: [round(1, [claim(1, { formal: true }), claim(2)])] };
  const out = F.normalizeImportSakDetails(sd);
  eq(out.claims[0].formalTypes, []);
  assert.strictEqual('formalTypes' in out.claims[1], false);
  eq(out.rounds[0].claims[0].formalTypes, []);
  assert.strictEqual('formalTypes' in out.rounds[0].claims[1], false);
});

test('AC5/AC6 normalizeImportSakDetails: ny eksport beholder typene; ukjente faller bort', () => {
  const sd = JSON.parse(JSON.stringify({ numClaims: 1,
    claims: [claim(1, { formal: true, formalTypes: ['stotte', 'nope', 'klarhet'] })],
    rounds: [round(1, [claim(1, { formal: true, formalTypes: ['enhet'] })])] }));
  const out = F.normalizeImportSakDetails(sd);
  eq(out.claims[0].formalTypes, ['klarhet', 'stotte']);
  eq(out.rounds[0].claims[0].formalTypes, ['enhet']);
  // Eksporten er saksdetaljene som de er lagret — typene følger med
  assert.ok(JSON.stringify(out).includes('"formalTypes":["klarhet","stotte"]'));
});

// ── AC11 runder og kravkobling ─────────────────────────────────────────────
test('AC11 normalizeClaim/makeRoundSnapshot fryser typene; krav uten formelle feil har samme form som før', () => {
  const n1 = F.normalizeClaim(claim(1, { formal: true, formalTypes: ['annet', 'klarhet'] }), 0);
  eq(n1.formalTypes, ['klarhet', 'annet']);
  const n2 = F.normalizeClaim(claim(2, { formal: false, formalTypes: ['klarhet'] }), 1);
  assert.strictEqual('formalTypes' in n2, false);
  const snap = F.makeRoundSnapshot(1, { docs: [], claims: [claim(1, { formal: true, formalTypes: ['enhet'] })] }, '2026-06-01', '2026-09-01');
  eq(snap.claims[0].formalTypes, ['enhet']);
});

test('AC11 applyClaimChange: uendret kopierer typene, endret tømmer dem', () => {
  const r1 = round(1, [claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['stotte'] })],
    { response: { date: '2026-08-20', changes: ['claims'] } });
  const cur = claim(1, { novelty: null, inventive: null, formal: null });
  const res = F.applyClaimChange(cur, { origin: [1], change: 'uendret', round: 1 }, r1, []);
  assert.strictEqual(res.claim.formal, true);
  eq(res.claim.formalTypes, ['stotte']);
  const res2 = F.applyClaimChange(res.claim, { origin: [1], change: 'endret', round: 1 }, r1, []);
  assert.strictEqual(res2.claim.formal, null);
  assert.strictEqual('formalTypes' in res2.claim, false);
  assert.strictEqual(res2.lost, true);
});

// ── AC10 ingen kaskade ─────────────────────────────────────────────────────
test('AC10 typene arves ikke: claimsAffectedBy og effectiveClaimValue gjelder bare nyhet/OH', () => {
  const claims = [claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet'] }), claim(2)];
  assert.strictEqual(F.effectiveClaimValue(claims, claims[1], 'novelty'), true);
  assert.strictEqual(claims[1].formal, null);
  assert.strictEqual('formalTypes' in claims[1], false);
});

// ── AC12/AC13 innvendinger og avslagsmerknader ────────────────────────────
test('AC12 deriveObjections har typene; radteksten nevner dem; ulike typer er egne rader', () => {
  const r = round(1, [
    claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet'] }),
    claim(2, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet'] }),
    claim(3, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet', 'stotte'] }),
    claim(4, { novelty: true, inventive: true, formal: true })
  ]);
  const list = F.deriveObjections(r, [r]);
  eq(list.map((o) => o.id), ['r1-k1-formelt', 'r1-k2-formelt', 'r1-k3-formelt', 'r1-k4-formelt'], 'id-ene er uendret');
  eq(list[2].types, ['klarhet', 'stotte']);
  eq(list[3].types, []);
  const rows = F.groupObjections(list).map((g) => F.objectionRowText(g, 1, {}));
  eq(rows, [
    'Brev 1 · krav 1–2 · Formelle feil (klarhet)',
    'Brev 1 · krav 3 · Formelle feil (klarhet, støtte i beskrivelsen)',
    'Brev 1 · krav 4 · Formelle feil'
  ]);
});

test('AC13 refusalWarnings: en type som ikke ble reist i brevet gir merknad; uspesifisert sjekkes ikke', () => {
  const H = (from, to, date) => ({ type: 'status', date: date + 'T10:00:00.000Z', from, to });
  const c = { id: 'X', caseNumber: '1', status: 'viderebehandling', type: 'sak', dueDate: '2026-12-15',
    history: [{ type: 'status', date: '2026-03-01T10:00:00.000Z', from: null, to: 'ny' },
      H('ny', 'fristarkiv', '2026-06-01'), H('fristarkiv', 'viderebehandling', '2026-08-21')] };
  const r1 = round(1, [
    claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet'] }),
    claim(2, { novelty: true, inventive: true, formal: true })
  ]);
  const d = { numClaims: 2, docs: [], rounds: [r1], objections: [],
    claims: [
      claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet', 'enhet'] }),
      claim(2, { novelty: true, inventive: true, formal: true, formalTypes: ['annet'] })
    ],
    objectionStates: { 2: { 'r1-k1-formelt': 'maintained', 'r1-k2-formelt': 'maintained' } } };
  eq(plain(F.refusalWarnings(c, d, d.rounds)), ['Krav 1: formelle feil (enhetlighet) er ikke reist i brev 1']);
});

// ── AC7 tastene ────────────────────────────────────────────────────────────
test('AC7 claimKeyAction: 4–7 slår undertypene av/på', () => {
  eq(F.claimKeyAction('4'), { type: 'formalType', formalType: 'klarhet' });
  eq(F.claimKeyAction('5'), { type: 'formalType', formalType: 'stotte' });
  eq(F.claimKeyAction('6'), { type: 'formalType', formalType: 'enhet' });
  eq(F.claimKeyAction('7'), { type: 'formalType', formalType: 'annet' });
  assert.strictEqual(F.claimKeyAction('9'), null); // 8 = ikke vurdert (test/claimSkip.test.js)
});

test('CLAIM_FORMAL_TYPE_TOGGLE gjør et åpent «Angre» ugyldig, som de andre kravendringene', () => {
  assert.strictEqual(F.undoInvalidatedBy({ mode: 'claims', caseId: 'a' }, 'CLAIM_FORMAL_TYPE_TOGGLE', { id: 'a' }), true);
});

// ── Tekster og tellinger (AC14) ────────────────────────────────────────────
test('formalTypesText og claimResultLabel bruker typene', () => {
  assert.strictEqual(F.formalTypesText(['klarhet', 'enhet']), 'klarhet, enhetlighet');
  assert.strictEqual(F.formalTypesText([]), '');
  assert.strictEqual(F.claimResultLabel(claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['stotte'] })),
    'Formelle feil (støtte i beskrivelsen)');
  assert.strictEqual(F.claimResultLabel(claim(1, { novelty: true, inventive: true, formal: true })), 'Formelle feil');
  assert.strictEqual(F.claimResultLabel(claim(1, { novelty: false, inventive: false })), 'Mangler nyhet, Mangler oppfinnelseshøyde',
    'nyhetslåsen er uendret');
});

test('AC14 formalSummary: krav per type og uspesifisert; tom liste gir tomme lister', () => {
  const claims = [
    claim(1, { formal: true, formalTypes: ['klarhet'] }),
    claim(2, { formal: true, formalTypes: ['klarhet', 'stotte'] }),
    claim(3, { formal: false }),
    claim(4, { formal: true, formalTypes: ['enhet'] }),
    claim(5, { formal: true })
  ];
  eq(F.formalSummary(claims), { klarhet: [1, 2], stotte: [2], enhet: [4], annet: [], uspesifisert: [5] });
  eq(F.formalSummary([]), { klarhet: [], stotte: [], enhet: [], annet: [], uspesifisert: [] });
  eq(F.formalSummary(undefined), { klarhet: [], stotte: [], enhet: [], annet: [], uspesifisert: [] });
});

// ── AC1 tegning av ikke-migrerte data ──────────────────────────────────────
test('AC1 claimFormalCellHtml: formal: true uten formalTypes-felt (gammel import) viser ✗ og «velg»', () => {
  const html = F.claimFormalCellHtml({ num: 3, formal: true }, '');
  assert.match(html, /sak-tri-btn-no/);
  assert.match(html, /✗/);
  assert.match(html, /data-doc-pop="3" data-field="formal"/);
  assert.match(html, />velg<\/button>/);
  assert.match(html, /uspesifisert/);
});

test('AC1 claimFormalCellHtml: nei med typer i ro viser bare knappen, uten chip', () => {
  const html = F.claimFormalCellHtml({ num: 2, formal: false, formalTypes: ['klarhet'] }, '');
  assert.doesNotMatch(html, /claim-doc-chip/);
  assert.doesNotMatch(html, /claim-ftype/);
});

// ── AC16 snarveisarket ─────────────────────────────────────────────────────
test('AC16 snarveisarket har en linje for tastene 4–7', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.ok(src.includes('<kbd>4</kbd> <kbd>5</kbd> <kbd>6</kbd> <kbd>7</kbd>'), 'tastene 4–7');
  assert.match(src, /Formelle feil: klarhet[^<]*støtte[^<]*enhetlighet[^<]*annet/);
});

// ── Cross-review (formal-2) ────────────────────────────────────────────────
test('ux#3 snarveisarket: 4–7 står rett under 1 2 3, og notatet sier at sifrene betyr noe annet utenfor tabellen', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const i123 = src.indexOf('<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>');
  const i47 = src.indexOf('<kbd>4</kbd> <kbd>5</kbd> <kbd>6</kbd> <kbd>7</kbd>');
  assert.ok(i123 > 0 && i47 > i123);
  assert.strictEqual(src.slice(i123, i47).split('<tr>').length, 2, 'ingen annen rad mellom');
  assert.match(src, /Der betyr 1–8 dette, ikke sidene over/);
  assert.match(src, /<kbd>4<\/kbd> <kbd>5<\/kbd> <kbd>6<\/kbd> <kbd>7<\/kbd><\/td><td>Formelle feil: klarhet \/ støtte \/ enhetlighet \/ annet/);
});

test('santdiff#2/ux#4 typechipen: tooltip nevner sifrene og at de gjelder i tabellen; aria-haspopup/expanded', () => {
  const html = F.claimFormalChipHtml({ num: 3, formal: true, formalTypes: ['klarhet'] });
  assert.match(html, /title="[^"]*4 klarhet[^"]*5 støtte[^"]*6 enhetlighet[^"]*7 annet[^"]*"/i);
  assert.match(html, /[Nn]år markøren står i kravtabellen/);
  assert.match(html, /aria-haspopup="true"/);
  assert.match(html, /aria-expanded="false"/);
  const open = load(['claimFormalChipHtml', 'claimFormalPopHtml', 'activeFormalTypes', 'FORMAL_TYPES', 'FORMAL_TYPE_LABEL', 'FORMAL_TYPE_SHORT', 'FORMAL_TYPE_KEYS', 'normalizeFormalTypes'],
    { globals: { _sakOpenDocPop: { claimNum: 3, field: 'formal' }, esc: (x) => String(x) } });
  assert.match(open.claimFormalChipHtml({ num: 3, formal: true, formalTypes: [] }), /aria-expanded="true"/);
});

test('santdiff#14 velgeren er en gruppe med navn', () => {
  const html = F.claimFormalPopHtml({ num: 4, formal: true, formalTypes: [] }, []);
  assert.match(html, /<span class="doc-pop" role="group" aria-label="Formelle feil, krav 4">/);
});

test('ux#5 formelle feil-knappen leser opp typene når formelle feil = ja', () => {
  eq(F.formalAriaLabel({ num: 3, formal: true, formalTypes: ['klarhet', 'stotte'] }), 'Krav 3 — formelle feil: ja, klarhet, støtte i beskrivelsen');
  eq(F.formalAriaLabel({ num: 3, formal: true, formalTypes: [] }), 'Krav 3 — formelle feil: ja, uspesifisert');
  eq(F.formalAriaLabel({ num: 3, formal: false, formalTypes: ['klarhet'] }), 'Krav 3 — formelle feil: nei');
  eq(F.formalAriaLabel({ num: 3, formal: null }), 'Krav 3 — formelle feil: ikke vurdert');
});

test('santdiff#9 bare config-filen leser kravets formalTypes uten om activeFormalTypes', () => {
  const dir = path.join(__dirname, '..', 'src', 'js');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
    if (f === '01-config-templates.js') return;
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(src, /normalizeFormalTypes\(\s*[\w.\[\]]*\.formalTypes/, f + ' skal bruke activeFormalTypes');
  });
});

test('santdiff#11 migrering: flere pt_sak_* blandet med andre nøkler og en ødelagt post', () => {
  const sak = (f) => JSON.stringify({ claims: [claim(1, { formal: f })], rounds: [round(1, [claim(1, { formal: f })])] });
  const ls = fakeStorage({ pt_a: 'x', pt_sak_1: sak(true), pt_b: 'y', pt_sak_2: '{bad', pt_sak_3: sak(false), pt_sak_4: sak(true) });
  const S = load(['SCHEMA_MIGRATIONS', 'pdSetItem'], { globals: { localStorage: ls, showToast: () => {} } });
  S.SCHEMA_MIGRATIONS[9]();
  const d = ls.dump();
  eq(JSON.parse(d.pt_sak_1).claims[0].formalTypes, []);
  eq(JSON.parse(d.pt_sak_4).rounds[0].claims[0].formalTypes, []);
  assert.strictEqual(d.pt_sak_3, sak(false));
  assert.strictEqual(d.pt_sak_2, '{bad');
  assert.strictEqual(d.pt_a, 'x');
  assert.strictEqual(d.pt_b, 'y');
});

test('santdiff#13 import: skjult liste beholdes på gjeldende krav, men ikke i frosne runder (bevisst)', () => {
  const sd = JSON.parse(JSON.stringify({ numClaims: 1,
    claims: [claim(1, { formal: false, formalTypes: ['klarhet'] })],
    rounds: [round(1, [claim(1, { formal: false, formalTypes: ['klarhet'] })])] }));
  const out = F.normalizeImportSakDetails(sd);
  eq(out.claims[0].formalTypes, ['klarhet']);
  assert.strictEqual('formalTypes' in out.rounds[0].claims[0], false);
});

test('santdiff#20 refusalWarnings: reist uten type (gammel historikk) gir ingen merknad selv om kravet nå har typer', () => {
  const H = (from, to, date) => ({ type: 'status', date: date + 'T10:00:00.000Z', from, to });
  const c = { id: 'X', caseNumber: '1', status: 'viderebehandling', type: 'sak', dueDate: '2026-12-15',
    history: [{ type: 'status', date: '2026-03-01T10:00:00.000Z', from: null, to: 'ny' },
      H('ny', 'fristarkiv', '2026-06-01'), H('fristarkiv', 'viderebehandling', '2026-08-21')] };
  const r1 = round(1, [claim(1, { novelty: true, inventive: true, formal: true, formalTypes: [] })]);
  const d = { numClaims: 1, docs: [], rounds: [r1], objections: [],
    claims: [claim(1, { novelty: true, inventive: true, formal: true, formalTypes: ['klarhet'] })],
    objectionStates: { 2: { 'r1-k1-formelt': 'maintained' } } };
  eq(F.refusalWarnings(c, d, d.rounds), []);
});

test('santdiff#19 sifrene 4–7 i kravmarkøren er ikke sidenavigasjon: navShortcutPage tas først etter sakClaimCursorActive', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '17-cpc-search-misc.js'), 'utf8');
  const guard = src.indexOf('if (sakClaimCursorActive()) return;');
  const nav = src.indexOf('navShortcutPage(e.key)');
  assert.ok(guard > 0 && nav > guard, 'markørvakten kommer før sidenavigasjonen');
  ['4', '5', '6', '7'].forEach((k) => assert.ok(F.claimKeyAction(k) && F.claimKeyAction(k).type === 'formalType'));
});

// ── Eierens regel (runde 2): typetast på nei/ikke vurdert ──────────────────
test('D14 typetast på nei gir ja med bare den typen; skjult liste erstattes', () => {
  const c = claim(1, { formal: true, formalTypes: ['klarhet', 'stotte'] });
  F.setClaimFormal(c, false);
  F.toggleFormalType(c, 'klarhet');
  assert.strictEqual(c.formal, true);
  eq(c.formalTypes, ['klarhet']);
});

test('D14 typetast på ikke vurdert gir ja med bare den typen', () => {
  const c = claim(1, { formal: true, formalTypes: ['klarhet', 'stotte'] });
  F.setClaimFormal(c, null);
  F.toggleFormalType(c, 'enhet');
  assert.strictEqual(c.formal, true);
  eq(c.formalTypes, ['enhet']);
});

test('D14 Y gir fortsatt hele den skjulte listen tilbake; typetast på ja slår av/på som før', () => {
  const c = claim(1, { formal: true, formalTypes: ['klarhet', 'stotte'] });
  F.setClaimFormal(c, false);
  F.setClaimFormal(c, true);
  eq(c.formalTypes, ['klarhet', 'stotte']);
  F.toggleFormalType(c, 'stotte');
  eq(c.formalTypes, ['klarhet']);
});

test('applyClaimChange: bare skjulte typer som faller bort, gir ikke «lost»', () => {
  const r1 = round(1, [claim(1, { novelty: true, inventive: true, formal: false })],
    { response: { date: '2026-08-20', changes: ['claims'] } });
  const cur = claim(1, { formal: null, formalTypes: ['klarhet'] });
  const res = F.applyClaimChange(cur, { origin: [1], change: 'endret', round: 1 }, r1, []);
  assert.strictEqual(res.lost, false);
  const cur2 = claim(1, { formal: true, formalTypes: ['klarhet'] });
  assert.strictEqual(F.applyClaimChange(cur2, { origin: [1], change: 'endret', round: 1 }, r1, []).lost, true,
    'synlige typer som faller bort, teller fortsatt');
});
