'use strict';
// Et forfalt arbeid koster hele arbeidsvinduet i belegget, ikke en fast straff
// på 3 dager. Dagene legges på de første arbeidsdagene fra i dag. Tidslinjens
// forfalt-bånd og «⇄ Planlegg» bruker de samme dagene.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

function inDays(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const WW = { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 };

const FNS = ['beleggBreakdown', 'beleggBreakdownHtml', 'beleggCaseDays', 'beleggCaseOffsets', 'beleggExclusionReason', 'computeBelegg', 'countsInBelegg',
  'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'addDaysLocal',
  'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor',
  'canPostpone', 'deadlineFor', 'postponedDaysFor', 'isoLocalDate',
  'opProvisionalCases', 'opProvisionalCase', 'opPlanDates', 'opControlDeadlines', 'addMonthsClamped',
  'isMedlDone', 'medlPhaseStart', 'canSendToMedleser'];

function load(cases, opts) {
  opts = opts || {};
  return loadFunctions(FNS, {
    vars: ['WORK_WINDOW_DEFAULTS', 'BELEGG_EXCLUSION_ORDER', 'BELEGG_EXCLUSION_LABELS'],
    globals: {
      cases: cases,
      workWindows: Object.assign({}, WW, opts.workWindows || {}),
      vacations: opts.vacations || [],
      typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 },
      isNonWorkday: opts.isNonWorkday || (() => false),
      medlLog: [],
      formatDate: (s) => s,
      esc: (s) => String(s),
    },
  });
}

const sak = (o) => Object.assign({ id: 'x', caseNumber: 'NO1', type: 'sak', status: 'ny', dueDate: inDays(30), title: 'T' }, o);

// ── AC1–AC2: Ny og Viderebehandling ─────────────────────────────────────────

test('AC1: an overdue Ny case costs its whole work window (10)', () => {
  assert.strictEqual(load([sak({ dueDate: inDays(-5) })]).computeBelegg(60).busy, 10);
});

test('AC1: the cost follows the Ny window setting', () => {
  assert.strictEqual(load([sak({ dueDate: inDays(-5) })], { workWindows: { ny: 5 } }).computeBelegg(60).busy, 5);
});

test('AC2: an overdue Viderebehandling costs its own window (3)', () => {
  assert.strictEqual(load([sak({ status: 'viderebehandling', dueDate: inDays(-5) })]).computeBelegg(60).busy, 3);
});

test('AC3: a postponed Viderebehandling whose plan is still ahead counts its normal window, not as overdue', () => {
  const f = load([sak({ status: 'viderebehandling', dueDate: inDays(-2), caseBuffer: -10 })]);
  const b = f.beleggBreakdown(60);
  assert.strictEqual(b.items[0].kind, 'window');
  assert.strictEqual(b.items[0].days, 3);
});

// ── AC4: OP ─────────────────────────────────────────────────────────────────

function opCase(status, op, extra) {
  return Object.assign({ id: 'op1', caseNumber: 'OP1', type: 'op', status: status, dueDate: inDays(30),
    op: Object.assign({ number: 'OP1', received: inDays(-200) }, op || {}) }, extra);
}

// beleggCaseDays on the phase itself: the provisional Avgjørelse block of an
// earlier phase is a separate item and is left out here.
function opDays(c) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return load([c]).beleggCaseDays(c, today, 0, 30);
}

test('AC4: an overdue OP work phase costs its phase window; a case duration wins', () => {
  assert.strictEqual(load([opCase('op_avgjorelse', {}, { dueDate: inDays(-5) })]).computeBelegg(30).busy, 10);
  assert.deepStrictEqual(plain(opDays(opCase('op_oppstart', {}, { dueDate: inDays(-5) }))).days, 1);
  assert.strictEqual(load([opCase('op_avgjorelse', {}, { dueDate: inDays(-5), duration: 4 })]).computeBelegg(30).busy, 4);
});

test('AC4: an overdue provisional Avgjørelse block costs its whole window', () => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const f = load([]);
  const prov = Object.assign(opCase('op_avgjorelse', {}, { dueDate: inDays(-5) }), { provisional: true });
  assert.strictEqual(f.beleggCaseDays(prov, today, 0, 30).days, 10);
});

// ── AC5–AC7: hvor dagene legges ─────────────────────────────────────────────

test('AC5: the days land on the first workdays from today, skipping weekends, holidays and vacation', () => {
  const { overduePenaltyOffsets } = loadFunctions(['overduePenaltyOffsets', 'addDaysLocal']);
  // Man. 21.12.2026. Røde dager 24.–26.12 og 31.12–1.1 (stubbet), ferie 28.–30.12.
  const off = new Set(['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2026-12-28', '2026-12-29', '2026-12-30']);
  const nonWorkday = (d) => d.getDay() === 0 || d.getDay() === 6 ||
    off.has(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
  // 21, 22, 23 des, så 4, 5 jan
  assert.deepStrictEqual([...overduePenaltyOffsets(new Date('2026-12-21T00:00:00'), 5, nonWorkday)], [0, 1, 2, 14, 15]);
});

test('AC6: a window longer than period 1 spills into period 2', () => {
  const f = load([sak({ dueDate: inDays(-5) })], { workWindows: { ny: 40 } });
  const r = f.computeBelegg(30);
  assert.strictEqual(r.busy, 30);
  assert.strictEqual(r.pct2, Math.round(10 / 30 * 100));
});

test('AC6: a long window is found even past 60 calendar days', () => {
  const { overduePenaltyOffsets } = loadFunctions(['overduePenaltyOffsets', 'addDaysLocal']);
  const weekend = (d) => d.getDay() === 0 || d.getDay() === 6;
  const out = [...overduePenaltyOffsets(new Date('2026-12-01T00:00:00'), 100, weekend)];
  assert.strictEqual(out.length, 100);
});

test('AC6: still gives up after 60 days off in a row', () => {
  const { overduePenaltyOffsets } = loadFunctions(['overduePenaltyOffsets', 'addDaysLocal']);
  assert.deepStrictEqual([...overduePenaltyOffsets(new Date('2026-10-29T00:00:00'), 10, () => true)], []);
});

test('AC7: the cost does not depend on how long ago the deadline was', () => {
  const day = load([sak({ dueDate: inDays(-1) })]).computeBelegg(60).busy;
  const year = load([sak({ dueDate: inDays(-300) })]).computeBelegg(60).busy;
  assert.strictEqual(day, 10);
  assert.strictEqual(year, 10);
});

test('AC7: going overdue never lowers belegg', () => {
  const tomorrow = load([sak({ dueDate: inDays(1) })]).computeBelegg(60).busy;
  const late = load([sak({ dueDate: inDays(-1) })]).computeBelegg(60).busy;
  assert.ok(late >= tomorrow);
});

test('overdue cases stack on the same days', () => {
  const f = load([sak({ id: 'a', dueDate: inDays(-2) }), sak({ id: 'b', dueDate: inDays(-40) }),
    sak({ id: 'c', status: 'viderebehandling', dueDate: inDays(-3) })]);
  assert.strictEqual(f.computeBelegg(60).busy, 23);
});

// ── AC8–AC9: saker som fortsatt koster 0 ────────────────────────────────────

test('AC8: Fristarkiv, unassigned, oppdrag, closed and OP wait phases still cost nothing when overdue', () => {
  const list = [
    sak({ id: 'f', status: 'fristarkiv', dueDate: inDays(-5) }),
    sak({ id: 'u', unassigned: true, dueDate: inDays(-5) }),
    sak({ id: 'o', type: 'oppdrag', duration: 5, dueDate: inDays(-5) }),
    sak({ id: 'a', status: 'avsluttet', dueDate: inDays(-5) }),
  ];
  assert.strictEqual(load(list).computeBelegg(60).busy, 0);
  // OP i ventefase: selve fasen teller ikke (den anslåtte Avgjørelse-blokken er egen)
  assert.strictEqual(load([]).countsInBelegg(opCase('op_svar', {}, { dueDate: inDays(-5) }), []), false);
});

test('AC8: a case sent to medlesing in this phase costs nothing when overdue', () => {
  const c = sak({ id: 'm', dueDate: inDays(-5), history: [{ type: 'status', date: inDays(-40), to: 'ny' }] });
  const log = [{ id: 'l1', caseId: 'm', sent: inDays(-3), returned: null }];
  assert.strictEqual(load([c]).computeBelegg(60, log).busy, 0);
});

test('AC9: an overdue Ny case with priority still costs nothing', () => {
  assert.strictEqual(load([sak({ dueDate: inDays(-5), hasPriority: true })]).computeBelegg(60).busy, 0);
});

// ── AC10: tidslinjen ────────────────────────────────────────────────────────

const overdueNy = { id: 'a', caseNumber: 'A', isOverdue: true, planOverdue: true, isOppdrag: false, unassigned: false, status: 'ny', overdueWorkdays: 10 };

test('AC10: each band covers its own case\'s days, from the same function as belegg', () => {
  const { timelineOverdueBands } = loadFunctions(['timelineOverdueBands']);
  const vb = Object.assign({}, overdueNy, { id: 'b', caseNumber: 'B', status: 'viderebehandling', overdueWorkdays: 3 });
  const offsets = (n) => Array.from({ length: n }, (_, i) => i);
  const bands = plain(timelineOverdueBands([overdueNy, vb], offsets));
  assert.deepStrictEqual(bands.map((b) => [b.id, b.days, b.segments]), [['a', 10, [[0, 10]]], ['b', 3, [[0, 3]]]]);
});

test('AC10: an OP case with two overdue blocks gets one band, as long as its longest window', () => {
  const { timelineOverdueBands } = loadFunctions(['timelineOverdueBands']);
  const phase = Object.assign({}, overdueNy, { id: 'op', isOpCase: true, opWork: true, status: 'op_oppstart', overdueWorkdays: 1 });
  const prov = Object.assign({}, phase, { overdueWorkdays: 10 });
  const offsets = (n) => Array.from({ length: n }, (_, i) => i);
  const bands = plain(timelineOverdueBands([phase, prov], offsets));
  assert.strictEqual(bands.length, 1);
  assert.strictEqual(bands[0].days, 10);
  assert.deepStrictEqual(bands[0].segments, [[0, 10]]);
});

test('AC10: timelineRange carries the overdue cost of the case', () => {
  const f = loadFunctions(['timelineRange', 'timelineBarStart', 'tlDueOffset', 'timelineSpanDays', 'workWindowDays', 'workWindowStart',
    'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'typeBufferFor', 'canPostpone', 'postponedDaysFor',
    'isUnassigned', 'canBeUnassigned', 'isoLocalDate', 'opDueIsEstimate', 'opPlanDue', 'deadlineFor'], {
    vars: ['MILESTONE_DAYS', 'WORK_WINDOW_DEFAULTS'],
    globals: { workWindows: WW, typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false,
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 }, opPlan: { formaliaDays: 1, replyDays: 112 } },
  });
  const now = new Date(); now.setHours(0, 0, 0, 0);
  assert.strictEqual(f.timelineRange(sak({ dueDate: inDays(-5) }), now, 90, 30).overdueWorkdays, 10);
  assert.strictEqual(f.timelineRange(sak({ status: 'viderebehandling', dueDate: inDays(-5) }), now, 90, 30).overdueWorkdays, 3);
});

// ── AC12: «Hva teller?» ─────────────────────────────────────────────────────

test('AC12: the breakdown row says the overdue case counts its window, and the parts add up', () => {
  const f = load([sak({ id: 'a', dueDate: inDays(-5) }), sak({ id: 'b', dueDate: inDays(20) })]);
  const b = f.beleggBreakdown(60);
  const late = b.items.find((i) => i.id === 'a');
  assert.strictEqual(late.kind, 'overdue');
  assert.strictEqual(late.days, 10);
  assert.strictEqual(b.items.reduce((s, i) => s + i.days, 0), b.busy);
  const html = f.beleggBreakdownHtml(b);
  assert.ok(html.indexOf('Forfalt · vindu 10 d') !== -1, 'row text');
  assert.ok(html.indexOf('fast 3') === -1, 'no fixed-penalty text left');
  assert.ok(/forfalt sak teller hele arbeidsvinduet/.test(html), 'footer explains the rule');
});

// ── AC13: tomme data ────────────────────────────────────────────────────────

test('AC13: no cases gives 0 %', () => {
  const r = load([]).computeBelegg(60);
  assert.strictEqual(r.busy, 0);
  assert.strictEqual(r.pct1, 0);
});
