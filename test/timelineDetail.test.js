'use strict';
// Detaljpanelet i stor visning av Arbeidsplan (⤢): innholdet for en bjelke
// (timelineDetailModel) og oppsummeringen når ingenting er valgt
// (timelineSummaryModel). Rene funksjoner; datoformatet stubbes.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Belegg-delene stubbes: her testes bare hva panelet gjør med dem
let medl = false, counts = true, days = 7, reason = null;
const { timelineDetailModel, timelineSummaryModel, timelineSummaryText, timelineCaseFacts, timelineSummaryItem, timelineSummaryItems } = loadFunctions(
  ['timelineDetailModel', 'timelineSummaryModel', 'timelineSummaryText', 'timelineCaseFacts', 'timelineSummaryItem', 'timelineSummaryItems'],
  { vars: ['TIMELINE_BELEGG_WHY'],
  globals: {
    formatDate: (s) => String(s).split('-').reverse().join('.'),
    isMedlDone: () => medl,
    opProvisionalCase: (c) => c.hasProv ? Object.assign({}, c, { status: 'op_avgjorelse', dueDate: '2027-01-02' }) : null,
    countsInBelegg: () => counts,
    beleggExclusionReason: () => reason,
    // Som den ekte: «prio_overdue» bare når både planen og den faktiske fristen er passert
    beleggCaseDays: (c, today) => {
      const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      const prio = c.hasPriority === true && c.status === 'ny' && c.dueDate < iso && (c.planDue || c.dueDate) < iso;
      return { days: prio ? 0 : days, kind: prio ? 'prio_overdue' : 'window' };
    },
    workWindowStart: (due, n) => 'start-' + due + '-' + n,
    deadlineFor: (c) => c.dueDate,
    effDueFor: (c) => c.planDue || c.dueDate,
    workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 },
    WORK_WINDOW_DEFAULTS: { op_avgjorelse: 10 },
    daysUntil: (d) => (d < '2026-12-04' ? -3 : 10)
  } }
);
const TODAY = new Date('2026-12-04T00:00:00');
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

test('Ikke fordelt står bare én gang: som grunn i Belegg, ellers som hint', () => {
  const asReason = timelineDetailModel(Object.assign({}, NY, { unassigned: true, beleggDays: 0, beleggReason: 'unassigned' }));
  assert.match(field(asReason, 'Belegg'), /ikke fordelt ennå/);
  assert.ok(!asReason.hints.some((h) => /Ikke fordelt/.test(h)));
  const counted = timelineDetailModel(Object.assign({}, NY, { unassigned: true }));
  assert.ok(counted.hints.some((h) => /Ikke fordelt ennå/.test(h)), 'teller den, finnes ingen grunn, så hintet står');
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

// ── timelineCaseFacts: hva panelet henter fra saken ────────────────────────

const sak = (o) => Object.assign({ id: 'a', status: 'ny', type: 'sak', dueDate: '2027-01-20' }, o);
const facts = (c) => plain(timelineCaseFacts(c, TODAY, []));
test.beforeEach(() => { medl = false; counts = true; days = 7; reason = null; });

test('facts: Ny har arbeidsvindu og belegg', () => {
  const f = facts(sak());
  assert.strictEqual(f.applicantTurn, false);
  assert.strictEqual(f.beleggDays, 7);
  assert.strictEqual(f.winTo, '2027-01-20');
  assert.match(f.winFrom, /^start-2027-01-20-/);
});

test('facts: Fristarkiv er søkerens tur, uten belegg og arbeidsvindu', () => {
  const f = facts(sak({ status: 'fristarkiv' }));
  assert.strictEqual(f.applicantTurn, true);
  assert.strictEqual(f.beleggDays, null);
  assert.strictEqual(f.winFrom, '');
});

test('facts: OP i ventefase er søkerens tur og får fasenavnet; arbeidsfase er din tur', () => {
  const wait = facts(sak({ type: 'op', status: 'op_svar', op: {} }));
  assert.strictEqual(wait.applicantTurn, true);
  assert.strictEqual(wait.opPhase, 'Venter på svar');
  const work = facts(sak({ type: 'op', status: 'op_avgjorelse', op: {} }));
  assert.strictEqual(work.applicantTurn, false);
  assert.strictEqual(work.opPhase, 'Avgjørelse');
});

test('facts: den anslåtte Avgjørelse-blokken (OP) er din tur, ikke søkerens', () => {
  // opProvisionalCase gir en kopi i fasen op_avgjorelse
  const f = facts(sak({ type: 'op', status: 'op_avgjorelse', provisional: true, op: {} }));
  assert.strictEqual(f.applicantTurn, false);
  assert.strictEqual(f.beleggDays, 7);
});

test('facts: forfalt sak har ikke arbeidsvindu, men teller sine dager', () => {
  const f = facts(sak({ dueDate: '2026-11-25' }));
  assert.strictEqual(f.winFrom, '');
  assert.strictEqual(f.winTo, '');
  assert.strictEqual(f.beleggDays, 7);
});

test('facts: Oppdrag har arbeidsvindu (varigheten, slutter på fristen) og teller i belegget', () => {
  // Eierens beslutning (2026-12): Oppdrag viser Arbeidsvindu som de andre
  const f = facts(sak({ type: 'oppdrag', duration: 3 }));
  assert.strictEqual(f.isOppdrag, true);
  assert.strictEqual(f.winFrom, 'start-2027-01-20-3');
  assert.strictEqual(f.winTo, '2027-01-20');
  assert.strictEqual(f.beleggDays, 7);
});

test('facts: Oppdrag i Fristarkiv eller Avsluttet har ikke arbeidsvindu', () => {
  const fa = facts(sak({ type: 'oppdrag', duration: 3, status: 'fristarkiv' }));
  assert.strictEqual(fa.applicantTurn, true);
  assert.strictEqual(fa.winFrom, '');
  counts = false; reason = 'avsluttet';
  const av = facts(sak({ type: 'oppdrag', duration: 3, status: 'avsluttet' }));
  assert.strictEqual(av.winFrom, '');
  assert.strictEqual(av.winTo, '');
});

test('Oppdrag i Fristarkiv: søkerens frist, som Belegg-kortet («fristarkiv»), ikke «Oppdrag · n arb.dager»', () => {
  const m = timelineDetailModel({ kind: 'case', cn: 'OPP-1', title: 'Sak', status: 'fristarkiv', type: 'oppdrag', duration: 3,
    due: '2026-12-18', effDue: '2026-12-18', days: 14, wdays: 10, applicantTurn: true, beleggDays: null });
  assert.strictEqual(m.owner, 'Søkerens frist — ingen belegg');
  assert.strictEqual(field(m, 'Arbeidsvindu'), undefined);
});

test('Oppdrag med arbeidsvindu: vinduet vises i panelet', () => {
  const m = timelineDetailModel({ kind: 'case', cn: 'OPP-1', title: 'Sak', status: 'ny', type: 'oppdrag', duration: 3,
    due: '2026-12-28', effDue: '2026-12-28', days: 24, wdays: 14, beleggDays: 3, winFrom: '2026-12-23', winTo: '2026-12-28' });
  assert.strictEqual(m.owner, 'Oppdrag · 3 arb.dager');
  assert.strictEqual(field(m, 'Arbeidsvindu'), '23.12.2026 – 28.12.2026');
});

test('facts: sendt til medlesing — ingen arbeidsvindu, 0 belegg og grunnen', () => {
  medl = true; counts = false;
  const f = facts(sak());
  assert.strictEqual(f.beleggDays, 0);
  assert.strictEqual(f.beleggReason, 'medl');
  assert.strictEqual(f.winFrom, '');
});

test('facts: sendt til medlesing, men bryteren lar den telle — panelet er enig med Belegg-kortet', () => {
  medl = true; counts = true; days = 10;
  const f = facts(sak());
  assert.strictEqual(f.beleggDays, 10);
  assert.strictEqual(f.beleggReason, '');
  assert.notStrictEqual(f.winFrom, '', 'arbeidsvinduet vises når saken teller');
});

test('facts: Ny med prioritet over den faktiske fristen koster ingenting', () => {
  days = 0;
  const f = facts(sak({ hasPriority: true, dueDate: '2026-11-25' }));
  assert.strictEqual(f.beleggReason, 'prio_overdue');
  assert.strictEqual(f.beleggDays, 0);
});

test('facts: en sak som ikke teller i belegget gir 0, grunnen fra belegget og beholder vinduet', () => {
  counts = false; reason = 'unassigned';
  const f = facts(sak());
  assert.strictEqual(f.beleggDays, 0);
  assert.strictEqual(f.beleggReason, 'unassigned');
  assert.strictEqual(f.winTo, '2027-01-20');
});

test('facts: Oppdrag med belegg-bryteren av gir grunnen «oppdrag»', () => {
  counts = false; reason = 'oppdrag';
  assert.strictEqual(facts(sak({ type: 'oppdrag', duration: 3 })).beleggReason, 'oppdrag');
});

test('facts: en sak som teller har ingen grunn', () => {
  assert.strictEqual(facts(sak()).beleggReason, '');
});

test('facts: ingen sak (bjelke uten sak) gir tomme fakta', () => {
  assert.deepStrictEqual(plain(timelineCaseFacts(null, TODAY, [])), { applicantTurn: false, isOppdrag: false, opPhase: '', beleggDays: null, beleggReason: '', winFrom: '', winTo: '' });
});

// ── Modellen med fakta ─────────────────────────────────────────────────────

test('OP-fasen står i eierlinjen', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { type: 'op', opPhase: 'Oppstart' }));
  assert.strictEqual(m.owner, 'Din frist · Oppstart');
  const w = timelineDetailModel(Object.assign({}, NY, { type: 'op', applicantTurn: true, opPhase: 'Skriftveksling' }));
  assert.strictEqual(w.owner, 'Søkerens frist — ingen belegg · Skriftveksling');
});

test('Belegg 0 sier hvorfor: medlesing, prioritet, ikke fordelt eller bryteren av', () => {
  const why = (r) => field(timelineDetailModel(Object.assign({}, NY, { beleggDays: 0, beleggReason: r })), 'Belegg');
  assert.strictEqual(why('unassigned'), 'Teller ikke i belegget (ikke fordelt ennå)');
  assert.strictEqual(why('oppdrag'), 'Teller ikke i belegget (Oppdrag er slått av)');
  assert.strictEqual(why('vb_off'), 'Teller ikke i belegget (Viderebehandling er slått av)');
  assert.strictEqual(why('other'), 'Teller ikke i belegget', 'ukjent grunn: ingen parentes');
  assert.strictEqual(why(''), 'Teller ikke i belegget');
});

test('Belegg 0 sier hvorfor: medlesing eller prioritet (eldre test)', () => {
  assert.strictEqual(field(timelineDetailModel(Object.assign({}, NY, { beleggDays: 0, beleggReason: 'medl' })), 'Belegg'), 'Teller ikke i belegget (sendt til medlesing)');
  assert.strictEqual(field(timelineDetailModel(Object.assign({}, NY, { beleggDays: 0, beleggReason: 'prio_overdue' })), 'Belegg'), 'Teller ikke i belegget (prioritet, fristen er passert)');
});

// ── Oppsummeringen følger belegget ─────────────────────────────────────────

test('summary: en sak som ikke koster noe telles med, men er ikke forfalt eller nær', () => {
  const s = timelineSummaryModel([{ days: -4, costsNothing: true }, { days: 3, costsNothing: true }, { days: -1 }]);
  assert.deepStrictEqual(plain(s), { total: 3, overdue: 1, soon: 0 });
});

test('summaryItem: medlesing og prioritet over fristen koster ingenting; vanlig forfalt gjør', () => {
  const todayIso = '2026-12-04';
  assert.strictEqual(timelineSummaryItem(sak({ dueDate: '2026-11-25' }), todayIso, []).costsNothing, false);
  assert.strictEqual(timelineSummaryItem(sak({ dueDate: '2026-11-25', hasPriority: true }), todayIso, []).costsNothing, true);
  medl = true; counts = false;
  assert.strictEqual(timelineSummaryItem(sak(), todayIso, []).costsNothing, true);
  counts = true; // bryteren «medlesing teller» er på: saken koster, og kan bli forfalt
  assert.strictEqual(timelineSummaryItem(sak(), todayIso, []).costsNothing, false);
});

test('summaryItem: prioritet over den faktiske fristen, men planen er ikke passert — teller i belegget, så den er forfalt', () => {
  const todayIso = '2026-12-04';
  const it = timelineSummaryItem(sak({ dueDate: '2026-11-25', planDue: '2026-12-15', hasPriority: true }), todayIso, []);
  assert.strictEqual(it.costsNothing, false);
  assert.strictEqual(timelineSummaryModel([it]).overdue, 1);
});

test('facts: prioritet over fristen, men planen er ikke passert — teller, uten grunnen «prio_overdue»', () => {
  const f = facts(sak({ dueDate: '2026-11-25', planDue: '2026-12-15', hasPriority: true }));
  assert.strictEqual(f.beleggDays, 7);
  assert.strictEqual(f.beleggReason, '');
});

test('summaryItem: Fristarkiv er søkerens tur', () => {
  assert.strictEqual(timelineSummaryItem(sak({ status: 'fristarkiv' }), '2026-12-04', []).applicantTurn, true);
});

// ── Runde 5: Frist og nedtellingen måler mot samme dato ───────────────────

test('Ny med buffer: Frist sier hvilken dato nedtellingen måler mot', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { effDue: '2027-01-15', bufferDays: 5, days: 42, wdays: 26 }));
  assert.strictEqual(field(m, 'Frist'), '20.01.2027 · buffret til 15.01.2027 · 42 d · 26 arb.dager');
});

test('Utsatt sak: nedtellingen måles mot den faktiske fristen, uten «buffret til»', () => {
  const m = timelineDetailModel(Object.assign({}, NY, { effDue: '2027-01-25', postponed: 5, days: 47, wdays: 29 }));
  assert.strictEqual(field(m, 'Frist'), '20.01.2027 · 47 d · 29 arb.dager');
});

// ── Runde 5: oppsummeringen bruker det saken er akkurat nå ─────────────────

test('Oppsummering: OP-sak i ventefase med anslått Avgjørelse-bjelke telles som din frist', () => {
  const c = { id: 'o', type: 'op', op: {}, status: 'op_svar', dueDate: '2026-12-01', hasProv: true };
  const items = timelineSummaryItems([{ c, provisional: false }, { c, provisional: true }], '2026-12-04', []);
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0].applicantTurn, false);
  assert.strictEqual(timelineSummaryModel(items).total, 1);
});

test('Oppsummering: én sak én gang, utført arbeid som historikk, sak uten data hoppes over', () => {
  const c = { id: 'a', status: 'ny', dueDate: '2026-12-01' };
  const items = timelineSummaryItems([{ c }, { c }, { history: true }, { c: null }], '2026-12-04', []);
  assert.deepStrictEqual(plain(items.map((i) => !!i.history)), [false, true]);
});
