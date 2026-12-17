'use strict';
// Detaljpanelet i stor visning av Arbeidsplan (⤢): innholdet for en bjelke
// (timelineDetailModel) og oppsummeringen når ingenting er valgt
// (timelineSummaryModel). Rene funksjoner; datoformatet stubbes.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { timelineDetailModel, timelineSummaryModel, timelineSummaryText } = loadFunctions(
  ['timelineDetailModel', 'timelineSummaryModel', 'timelineSummaryText'],
  { globals: { formatDate: (s) => String(s).split('-').reverse().join('.') } }
);
const plain = (v) => JSON.parse(JSON.stringify(v));
const field = (m, k) => (m.fields.find((f) => f.k === k) || {}).v;

const NY = { kind: 'case', cn: '20261235', title: 'Dokumenthåndtering', status: 'ny', type: 'sak',
  due: '2027-01-20', effDue: '2027-01-20', days: 47, wdays: 29, postponed: 0,
  winFrom: '2027-01-05', winTo: '2027-01-20', beleggDays: 10, notes: '' };

// ── AC3, AC4: en Ny-sak ────────────────────────────────────────────────────

test('Ny: din frist, frist med nedtelling, arbeidsvindu og belegg', () => {
  const m = timelineDetailModel(NY);
  assert.strictEqual(m.cn, '20261235');
  assert.strictEqual(m.title, 'Dokumenthåndtering');
  assert.strictEqual(m.owner, 'Din frist');
  assert.strictEqual(field(m, 'Frist'), '20.01.2027 · 47 d · 29 arb.dager');
  assert.strictEqual(field(m, 'Arbeidsvindu'), '05.01.2027 – 20.01.2027');
  assert.strictEqual(field(m, 'Belegg'), 'Teller 10 arb.dager i belegget');
  assert.strictEqual(field(m, 'Planlagt ferdig'), undefined, 'ingen buffer, ingen planlagt dato');
});

test('Ny med buffer: planlagt ferdig står med bufferen', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { effDue: '2027-01-15', bufferDays: 5 }));
  assert.strictEqual(field(m, 'Planlagt ferdig'), '15.01.2027 (buffer 5 d)');
});

test('Forfalt: frist med «forfalt», og forfalt-båndet sier hva belegget bokfører', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { due: '2026-11-25', effDue: '2026-11-25', days: -9, wdays: -7, overdueBand: true, overdueDays: 10 }));
  assert.match(field(m, 'Frist'), /9 d forfalt/);
  assert.ok(m.hints.some((h) => /10 arb\.dager bokført i belegget fra i dag/.test(h)));
});

// ── AC4: hver arbeidsstatus ────────────────────────────────────────────────

test('Fristarkiv: søkerens frist, ingen belegg og ingen arbeidsvindu', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { status: 'fristarkiv', applicantTurn: true, winFrom: '', winTo: '', beleggDays: null }));
  assert.match(m.owner, /Søkerens frist/);
  assert.match(m.owner, /ingen belegg/);
  assert.strictEqual(field(m, 'Arbeidsvindu'), undefined);
  assert.strictEqual(field(m, 'Belegg'), undefined);
});

test('Viderebehandling med myk frist: din frist (myk), og utsettelsen forklares', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { status: 'viderebehandling', soft: true, effDue: '2027-01-25', postponed: 5 }));
  assert.strictEqual(m.owner, 'Din frist (myk)');
  assert.strictEqual(field(m, 'Planlagt ferdig'), '25.01.2027 (+5 d etter fristen)');
  assert.ok(m.hints.some((h) => /Utsatt 5 dager etter fristen\. Fristen flytter seg ikke\./.test(h)));
});

test('Utsatt én dag: entall', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { soft: true, effDue: '2027-01-21', postponed: 1 }));
  assert.ok(m.hints.some((h) => /Utsatt 1 dag etter/.test(h)));
});

test('Oppdrag: varigheten i arbeidsdager, ingen arbeidsvindu', () => {
  const m = timelineDetailModel({ kind: 'case', cn: 'OPP-1', title: 'Sak', status: 'ny', type: 'oppdrag', duration: 3,
    due: '2026-12-18', effDue: '2026-12-18', days: 1, wdays: 1, beleggDays: 3 });
  assert.strictEqual(m.owner, 'Oppdrag · 3 arb.dager');
  assert.strictEqual(field(m, 'Arbeidsvindu'), undefined);
});

test('OP-sak i en ventefase: søkerens tur', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { type: 'op', applicantTurn: true, beleggDays: null }));
  assert.match(m.owner, /Søkerens frist/);
});

test('Anslag og avgjørelse (OP) og prioritet gir hver sin forklaring', () => {
  assert.ok(timelineDetailModel(Object.assign({}, NY, { est: true })).hints.some((h) => /Anslag, regnet fra inndatoen/.test(h)));
  assert.ok(timelineDetailModel(Object.assign({}, NY, { provisional: true })).hints.some((h) => /Avgjørelse, anslått/.test(h)));
  assert.ok(timelineDetailModel(Object.assign({}, NY, { prio: true })).hints.some((h) => /Prioritet fra annen søknad/.test(h)));
});

test('Et «Planlegg»-forslag og ikke-fordelt kommer med', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { planHint: 'Holdes der den er.', unassigned: true }));
  assert.ok(m.hints.includes('Holdes der den er.'));
  assert.ok(m.hints.some((h) => /Ikke fordelt ennå/.test(h)));
});

test('Dra-hintet står bare for bjelker som kan dras, og nevner forbi fristen når det går', () => {
  assert.ok(!timelineDetailModel(NY).hints.some((h) => /Dra for å endre/.test(h)));
  assert.ok(timelineDetailModel(Object.assign({}, NY, { draggable: true })).hints.some((h) => /Dra for å endre bufferen · Alt/.test(h) && !/forbi fristen/.test(h)));
  assert.ok(timelineDetailModel(Object.assign({}, NY, { draggable: true, canPostpone: true })).hints.some((h) => /forbi fristen/.test(h)));
});

test('Belegg 0: «Teller ikke i belegget»', () => {
  assert.strictEqual(field(timelineDetailModel(Object.assign({}, NY, { beleggDays: 0 })), 'Belegg'), 'Teller ikke i belegget');
});

test('Notat: hele notatet, med linjeskift, trimmet; ingen når det er tomt', () => {
  assert.strictEqual(timelineDetailModel(Object.assign({}, NY, { notes: '  Husk krav 3\nRing oppfinner.  ' })).note, 'Husk krav 3\nRing oppfinner.');
  assert.strictEqual(timelineDetailModel(NY).note, '');
  assert.strictEqual(timelineDetailModel(Object.assign({}, NY, { notes: null })).note, '');
});

// ── Utført arbeid, ferie og røde dager ─────────────────────────────────────

test('Utført arbeid: hva som ble gjort', () => {
  const m = timelineDetailModel({ kind: 'history', cn: '20240412', title: 'Kjøl', historyText: 'Brev sendt 10.12.2026 (runde 1) · nå i Fristarkiv' });
  assert.strictEqual(m.owner, 'Utført arbeid');
  assert.strictEqual(field(m, 'Utført'), 'Brev sendt 10.12.2026 (runde 1) · nå i Fristarkiv');
  assert.strictEqual(field(m, 'Belegg'), undefined);
});

test('Ferie: navn, datoer og lengde', () => {
  const m = timelineDetailModel({ kind: 'vacation', label: 'Jul', from: '2026-12-23', to: '2026-12-31', days: 9 });
  assert.strictEqual(m.cn, '⛱ Jul');
  assert.strictEqual(field(m, 'Dato'), '23.12.2026 – 31.12.2026');
  assert.strictEqual(field(m, 'Lengde'), '9 dager');
});

test('Rød dag: én dato, uten ferie-ikon', () => {
  const m = timelineDetailModel({ kind: 'holiday', label: '1. juledag', from: '2026-12-25', to: '2026-12-25', days: 1 });
  assert.strictEqual(m.cn, '1. juledag');
  assert.strictEqual(field(m, 'Dato'), '25.12.2026');
  assert.strictEqual(field(m, 'Lengde'), '1 dag');
});

test('Ferie uten navn: «Ferie»; rød dag uten navn: «Rød dag»', () => {
  assert.strictEqual(timelineDetailModel({ kind: 'vacation' }).cn, '⛱ Ferie');
  assert.strictEqual(timelineDetailModel({ kind: 'holiday' }).cn, 'Rød dag');
});

test('Teksten er rå (uten HTML): escaping skjer der den vises', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { title: '<b>x</b>', notes: '<img src=x>' }));
  assert.strictEqual(m.title, '<b>x</b>');
  assert.strictEqual(m.note, '<img src=x>');
});

// ── AC5: oppsummeringen ────────────────────────────────────────────────────

test('timelineSummaryModel: forfalt og frist innen 7 dager; søkerens frister og utført arbeid teller ikke', () => {
  const s = timelineSummaryModel([
    { days: -3 }, { days: -1 }, { days: 0 }, { days: 7 }, { days: 8 },
    { days: -5, applicantTurn: true }, { days: 2, applicantTurn: true }, { days: 1, history: true }
  ]);
  assert.deepStrictEqual(plain(s), { total: 5, overdue: 2, soon: 2 });
});

test('timelineSummaryModel: tom liste', () => {
  assert.deepStrictEqual(plain(timelineSummaryModel([])), { total: 0, overdue: 0, soon: 0 });
});

test('timelineSummaryText: tom, entall og flertall', () => {
  assert.strictEqual(timelineSummaryText({ total: 0, overdue: 0, soon: 0 }), 'Ingen saker i utsnittet');
  assert.strictEqual(timelineSummaryText({ total: 5, overdue: 2, soon: 2 }), '5 saker i utsnittet · 2 forfalt · 2 med frist innen 7 dager');
  assert.strictEqual(timelineSummaryText({ total: 1, overdue: 0, soon: 1 }), '1 sak i utsnittet · 1 med frist innen 7 dager');
  assert.strictEqual(timelineSummaryText({ total: 3, overdue: 0, soon: 0 }), '3 saker i utsnittet · ingen forfalt');
});
