'use strict';
// Detaljpanelet i stor visning (⤢) mot den EKTE belegg-logikken: countsInBelegg,
// beleggExclusionReason og beleggCaseDays lastes fra appen, og bryterne
// (beleggCounts) slås av og på. timelineDetail.test.js stubber dem; her sjekkes
// at panelet og oppsummeringen er enige med Belegg-kortet. Datoene og
// isNonWorkday er faste, så testene ikke driver med kalenderen.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const TODAY_ISO = '2026-12-04'; // fredag
const TODAY = new Date(TODAY_ISO + 'T00:00:00');
const plain = (x) => JSON.parse(JSON.stringify(x));
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
// Helg og 1. og 2. juledag er fri
const HOLIDAYS = ['2026-12-25', '2026-12-26'];
const isNonWorkday = (d) => d.getDay() === 0 || d.getDay() === 6 || HOLIDAYS.includes(iso(d));

const FNS = ['timelineCaseFacts', 'timelineSummaryItem', 'timelineSummaryItems', 'timelineSummaryModel', 'timelineDetailModel',
  'countsInBelegg', 'beleggExclusionReason', 'beleggCaseDays', 'beleggCaseOffsets', 'isUnassigned', 'canBeUnassigned',
  'workWindowStart', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor',
  'bufferDaysFor', 'canPostpone', 'deadlineFor', 'postponedDaysFor', 'isMedlDone', 'medlPhaseStart', 'canSendToMedleser'];

function load(counts) {
  return loadFunctions(FNS, {
    vars: ['WORK_WINDOW_DEFAULTS', 'TIMELINE_BELEGG_WHY'],
    globals: {
      beleggCounts: counts || {},
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      vacations: [],
      typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 },
      isNonWorkday,
      formatDate: (s) => String(s).split('-').reverse().join('.'),
      daysUntil: (d) => Math.round((new Date(d + 'T00:00:00') - TODAY) / 86400000),
      opProvisionalCase: () => null,
    },
  });
}

const sak = (o) => Object.assign({ id: 'a', caseNumber: 'NO20260001', type: 'sak', status: 'ny', title: 'T', dueDate: '2027-01-20' }, o);
// Sendt til medlesing etter at saken kom i Ny
const medlSak = (o) => sak(Object.assign({ id: 'm', history: [{ type: 'status', to: 'ny', date: '2026-11-01T10:00:00' }] }, o));
const MEDL = [{ id: 'x1', caseId: 'm', reader: 'Kari', sent: '2026-12-01', returned: null }];

// ── Bryterne: panelet sier det samme som Belegg-kortet ─────────────────────

test('real: Ny som teller — dager fra beleggCaseDays, ingen grunn, arbeidsvindu', () => {
  const f = load();
  const facts = plain(f.timelineCaseFacts(sak(), TODAY, []));
  assert.strictEqual(facts.beleggDays, 10);
  assert.strictEqual(facts.beleggReason, '');
  assert.strictEqual(facts.winTo, '2027-01-20');
  assert.strictEqual(facts.winFrom, '2027-01-07');
});

test('real: ikke fordelt — teller ikke med bryteren av, teller med den på', () => {
  const c = sak({ unassigned: true });
  const off = plain(load().timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(off.beleggDays, 0);
  assert.strictEqual(off.beleggReason, 'unassigned');
  const on = plain(load({ unassigned: true }).timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(on.beleggDays, 10);
  assert.strictEqual(on.beleggReason, '');
});

test('real: sendt til medlesing — 0 og «medl» med bryteren av; teller med den på', () => {
  const off = plain(load().timelineCaseFacts(medlSak(), TODAY, MEDL));
  assert.strictEqual(off.beleggDays, 0);
  assert.strictEqual(off.beleggReason, 'medl');
  assert.strictEqual(off.winFrom, '');
  const on = plain(load({ medl: true }).timelineCaseFacts(medlSak(), TODAY, MEDL));
  assert.strictEqual(on.beleggDays, 10);
  assert.strictEqual(on.beleggReason, '');
  assert.strictEqual(on.winTo, '2027-01-20');
});

test('real: både ikke fordelt og sendt til medlesing — panelet gir det Belegg-kortet gir, for hver bryter', () => {
  // En sak som ikke er fordelt, er ikke din å sende (canSendToMedleser), så
  // medlesingen gjør den ikke ferdig: bare «Ikke fordelt»-bryteren avgjør.
  const c = medlSak({ unassigned: true });
  const combos = [{}, { unassigned: true }, { medl: true }, { unassigned: true, medl: true }];
  combos.forEach((bc) => {
    const f = load(bc);
    const facts = plain(f.timelineCaseFacts(c, TODAY, MEDL));
    const counts = f.countsInBelegg(c, MEDL);
    const label = JSON.stringify(bc);
    if (counts) {
      assert.strictEqual(facts.beleggDays, f.beleggCaseDays(c, TODAY, 0, 3650).days, label);
      assert.strictEqual(facts.beleggReason, '', label);
    } else {
      assert.strictEqual(facts.beleggDays, 0, label);
      assert.strictEqual(facts.beleggReason, f.beleggExclusionReason(c, MEDL), label);
    }
    assert.strictEqual(facts.winTo, '2027-01-20', label + ': ikke ferdig, så vinduet står');
    // «forfalt» følger belegget: ikke fordelt og ikke talt → koster ingenting
    assert.strictEqual(f.timelineSummaryItem(c, TODAY_ISO, MEDL).costsNothing, !counts, label);
  });
  const reasonDays = (bc) => { const x = plain(load(bc).timelineCaseFacts(c, TODAY, MEDL)); return [x.beleggDays, x.beleggReason]; };
  assert.deepStrictEqual(reasonDays({}), [0, 'unassigned']);
  assert.deepStrictEqual(reasonDays({ medl: true }), [0, 'unassigned']);
  assert.deepStrictEqual(reasonDays({ unassigned: true }), [10, '']);
  assert.deepStrictEqual(reasonDays({ unassigned: true, medl: true }), [10, '']);
});

test('real: forfalt sak som ikke er fordelt — forfalt bare når «Ikke fordelt»-bryteren er på', () => {
  const c = sak({ unassigned: true, dueDate: '2026-11-30' });
  const off = load();
  assert.strictEqual(off.timelineSummaryItem(c, TODAY_ISO, []).costsNothing, true);
  assert.deepStrictEqual(plain(off.timelineSummaryModel([off.timelineSummaryItem(c, TODAY_ISO, [])])), { total: 1, overdue: 0, soon: 0 });
  const on = load({ unassigned: true });
  assert.strictEqual(on.timelineSummaryItem(c, TODAY_ISO, []).costsNothing, false);
  assert.deepStrictEqual(plain(on.timelineSummaryModel([on.timelineSummaryItem(c, TODAY_ISO, [])])), { total: 1, overdue: 1, soon: 0 });
});

test('real: forfalt Oppdrag og Viderebehandling utenfor belegget er likevel forfalt (fristen er ekte)', () => {
  const opp = sak({ id: 'o', type: 'oppdrag', duration: 2, dueDate: '2026-11-30' });
  const f = load();
  assert.strictEqual(f.countsInBelegg(opp, []), false);
  assert.strictEqual(f.timelineSummaryItem(opp, TODAY_ISO, []).costsNothing, false);
  const vb = sak({ id: 'v', status: 'viderebehandling', dueDate: '2026-11-30' });
  const g = load({ viderebehandling: false });
  assert.strictEqual(g.countsInBelegg(vb, []), false);
  assert.strictEqual(g.timelineSummaryItem(vb, TODAY_ISO, []).costsNothing, false);
});

test('real: fordelt og sendt til medlesing — koster ingenting i oppsummeringen bare med bryteren av', () => {
  const c = medlSak({ dueDate: '2026-11-30' });
  const off = load();
  assert.strictEqual(off.timelineSummaryItem(c, TODAY_ISO, MEDL).costsNothing, true);
  assert.deepStrictEqual(plain(off.timelineSummaryModel([off.timelineSummaryItem(c, TODAY_ISO, MEDL)])), { total: 1, overdue: 0, soon: 0 });
  const on = load({ medl: true });
  assert.strictEqual(on.timelineSummaryItem(c, TODAY_ISO, MEDL).costsNothing, false);
  assert.deepStrictEqual(plain(on.timelineSummaryModel([on.timelineSummaryItem(c, TODAY_ISO, MEDL)])), { total: 1, overdue: 1, soon: 0 });
});

test('real: Viderebehandling slått av gir «vb_off»; på gir dagene', () => {
  const c = sak({ status: 'viderebehandling' });
  assert.strictEqual(plain(load({ viderebehandling: false }).timelineCaseFacts(c, TODAY, [])).beleggReason, 'vb_off');
  assert.strictEqual(plain(load().timelineCaseFacts(c, TODAY, [])).beleggDays, 3);
});

test('real: Oppdrag — «oppdrag» med bryteren av, varigheten med den på', () => {
  const c = sak({ type: 'oppdrag', duration: 4 });
  const off = plain(load().timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(off.beleggDays, 0);
  assert.strictEqual(off.beleggReason, 'oppdrag');
  const on = plain(load({ oppdrag: true }).timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(on.beleggDays, 4);
  assert.strictEqual(on.beleggReason, '');
});

test('real: forfalt Ny — hele vinduet i belegget, ingen arbeidsvindu, forfalt i oppsummeringen', () => {
  const f = load();
  const c = sak({ dueDate: '2026-11-25' });
  const facts = plain(f.timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(facts.beleggDays, 10);
  assert.strictEqual(facts.winFrom, '');
  assert.deepStrictEqual(plain(f.timelineSummaryModel([f.timelineSummaryItem(c, TODAY_ISO, [])])), { total: 1, overdue: 1, soon: 0 });
});

test('real: tom liste gir tom oppsummering', () => {
  const f = load();
  assert.deepStrictEqual(plain(f.timelineSummaryModel(f.timelineSummaryItems([], TODAY_ISO, []))), { total: 0, overdue: 0, soon: 0 });
});

// ── Prioritet: «forfalt» følger belegget (beleggCaseDays) ──────────────────

test('real: prioritet, både faktisk frist og plan passert — koster ingenting, ikke forfalt', () => {
  const f = load();
  const c = sak({ hasPriority: true, dueDate: '2026-11-25' });
  assert.strictEqual(f.beleggCaseDays(c, TODAY, 0, 3650).kind, 'prio_overdue');
  const facts = plain(f.timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(facts.beleggDays, 0);
  assert.strictEqual(facts.beleggReason, 'prio_overdue');
  const it = f.timelineSummaryItem(c, TODAY_ISO, []);
  assert.strictEqual(it.costsNothing, true);
  assert.deepStrictEqual(plain(f.timelineSummaryModel([it])), { total: 1, overdue: 0, soon: 0 });
});

test('real: prioritet over den faktiske fristen, men planen er i framtiden — teller i belegget og er forfalt', () => {
  const f = load();
  // Utsatt 20 dager: planlagt 15.12, faktisk frist 25.11
  const c = sak({ hasPriority: true, dueDate: '2026-11-25', caseBuffer: -20 });
  assert.strictEqual(f.effDueFor(c), '2026-12-15');
  const days = f.beleggCaseDays(c, TODAY, 0, 3650);
  assert.strictEqual(days.kind, 'window');
  const facts = plain(f.timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(facts.beleggDays, days.days);
  assert.ok(facts.beleggDays > 0);
  assert.strictEqual(facts.beleggReason, '', 'teller: ingen grunn');
  const it = f.timelineSummaryItem(c, TODAY_ISO, []);
  assert.strictEqual(it.costsNothing, false);
  assert.deepStrictEqual(plain(f.timelineSummaryModel([it])), { total: 1, overdue: 1, soon: 0 });
});

// ── Oppdrag: arbeidsvindu og Fristarkiv ────────────────────────────────────

test('real: Oppdrag — arbeidsvinduet er varigheten i arbeidsdager, slutter på fristen, hopper over helg og rød dag', () => {
  const f = load({ oppdrag: true });
  // 3 arbeidsdager som slutter man. 28.12: 28.12, (27, 26, 25 fri), 24.12, 23.12
  const c = sak({ type: 'oppdrag', duration: 3, dueDate: '2026-12-28' });
  const facts = plain(f.timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(facts.winFrom, '2026-12-23');
  assert.strictEqual(facts.winTo, '2026-12-28');
  assert.strictEqual(facts.beleggDays, 3);
  const m = f.timelineDetailModel({ kind: 'case', cn: 'OPP', title: 'T', status: 'ny', type: 'oppdrag', duration: 3,
    due: c.dueDate, effDue: f.effDueFor(c), applicantTurn: facts.applicantTurn, beleggDays: facts.beleggDays,
    beleggReason: facts.beleggReason, winFrom: facts.winFrom, winTo: facts.winTo });
  assert.strictEqual(m.fields.find((x) => x.k === 'Arbeidsvindu').v, '23.12.2026 – 28.12.2026');
});

test('real: Oppdrag bufres aldri — vinduet slutter på den faktiske fristen', () => {
  const c = sak({ type: 'oppdrag', duration: 2, dueDate: '2027-01-20', caseBuffer: 5 });
  const facts = plain(load().timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(facts.winTo, '2027-01-20');
  assert.strictEqual(facts.winFrom, '2027-01-19');
});

test('real: Oppdrag uten belegg-bryteren har likevel arbeidsvindu (som en Ny som ikke teller)', () => {
  const facts = plain(load().timelineCaseFacts(sak({ type: 'oppdrag', duration: 2, dueDate: '2027-01-20' }), TODAY, []));
  assert.strictEqual(facts.beleggReason, 'oppdrag');
  assert.strictEqual(facts.winTo, '2027-01-20');
});

test('real: Oppdrag i Fristarkiv — søkerens tur, som Belegg-kortet; ingen arbeidsvindu', () => {
  const f = load({ oppdrag: true });
  const c = sak({ type: 'oppdrag', duration: 3, status: 'fristarkiv', dueDate: '2026-12-18' });
  assert.strictEqual(f.beleggExclusionReason(c, []), 'fristarkiv');
  const facts = plain(f.timelineCaseFacts(c, TODAY, []));
  assert.strictEqual(facts.applicantTurn, true);
  assert.strictEqual(facts.winFrom, '');
  const m = f.timelineDetailModel({ kind: 'case', cn: 'OPP', title: 'T', status: 'fristarkiv', type: 'oppdrag', duration: 3,
    due: c.dueDate, effDue: c.dueDate, applicantTurn: facts.applicantTurn, beleggDays: facts.beleggDays,
    winFrom: facts.winFrom, winTo: facts.winTo });
  assert.strictEqual(m.owner, 'Søkerens frist — ingen belegg');
  assert.ok(!m.fields.some((x) => x.k === 'Arbeidsvindu'));
  assert.strictEqual(f.timelineSummaryItem(c, TODAY_ISO, []).applicantTurn, true);
});

test('real: avsluttet Oppdrag har ikke arbeidsvindu', () => {
  const facts = plain(load({ oppdrag: true }).timelineCaseFacts(sak({ type: 'oppdrag', duration: 3, status: 'avsluttet' }), TODAY, []));
  assert.strictEqual(facts.winFrom, '');
  assert.strictEqual(facts.winTo, '');
});
