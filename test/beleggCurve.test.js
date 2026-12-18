'use strict';
// Belegg per dag: the strip under the track in the big Arbeidsplan view (⤢).
// Each workday's value is the sum of beleggCaseDays(c, today, i, i+1) over the
// same cases as the Belegg card, so the curve and the card always agree.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

function midnight() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function inDays(days) {
  const d = midnight();
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const FNS = ['beleggDailyCurve', 'beleggCaseOffsets', 'opPlanDue', 'isOpCase', 'isPriorityPastDue', 'beleggCountedCases', 'beleggCurvePeak', 'beleggCurvePeakText', 'beleggStripCols',
  'beleggCaseDays', 'computeBelegg', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned',
  'workWindowDays', 'workWindowStart', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo',
  'typeBufferFor', 'bufferDaysFor', 'canPostpone', 'deadlineFor', 'postponedDaysFor',
  'isMedlDone', 'medlPhaseStart', 'canSendToMedleser'];

const weekends = (d) => d.getDay() === 0 || d.getDay() === 6;

function load(cases, opts) {
  opts = opts || {};
  return loadFunctions(FNS, {
    vars: ['WORK_WINDOW_DEFAULTS', 'TL_MONTHS_SHORT', 'BELEGG_WEEKDAYS_SHORT', 'BELEGG_CURVE_MAX_PCT'],
    globals: {
      cases: cases,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      vacations: opts.vacations || [],
      typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 },
      isNonWorkday: opts.isNonWorkday || (() => false),
      beleggCounts: opts.beleggCounts || {},
      medlLog: [],
    },
  });
}

function sak(o) {
  return Object.assign({ id: 'x', caseNumber: 'NO20250001', type: 'sak', status: 'ny', title: 'T', dueDate: inDays(30) }, o);
}
function op(status, opData, more) {
  return Object.assign({ id: 'o', caseNumber: 'OP 2026/00123', type: 'op', status: status, title: '',
    dueDate: inDays(20), op: opData || {} }, more || {});
}
const MEDL = [{ id: 'm1', caseId: 'medl', caseNumber: 'NO20250009', reader: 'Kari', sent: inDays(-2), returned: null }];

function fixture() {
  return [
    sak({ id: 'ny', caseNumber: 'NO20250001', dueDate: inDays(20) }),
    sak({ id: 'vb', caseNumber: 'NO20250002', status: 'viderebehandling', dueDate: inDays(5) }),
    sak({ id: 'late', caseNumber: 'NO20250003', dueDate: inDays(-4) }),
    sak({ id: 'post', caseNumber: 'NO20250004', status: 'viderebehandling', dueDate: inDays(-2), caseBuffer: -5 }),
    sak({ id: 'fa', caseNumber: 'NO20250005', status: 'fristarkiv', dueDate: inDays(10) }),
    sak({ id: 'opp', caseNumber: 'Oppdrag A', type: 'oppdrag', duration: 4, dueDate: inDays(8) }),
    sak({ id: 'un', caseNumber: 'NO20250007', unassigned: true, dueDate: inDays(12) }),
    sak({ id: 'done', caseNumber: 'NO20250008', status: 'avsluttet', dueDate: inDays(-100) }),
    sak({ id: 'medl', caseNumber: 'NO20250009', dueDate: inDays(15) }),
    sak({ id: 'far', caseNumber: 'NO20250010', dueDate: inDays(200) }),
    sak({ id: 'prio', caseNumber: 'NO20250012', hasPriority: true, dueDate: inDays(-3) }),
    sak({ id: 'nodue', caseNumber: 'NO20250011', dueDate: '' }),
    op('op_formalia', { received: inDays(-1), replyDue: inDays(10) }, { id: 'opf', caseNumber: 'OP 2026/00001', dueDate: inDays(5) }),
    op('op_svar', { replyDue: inDays(10) }, { id: 'ops', caseNumber: 'OP 2026/00002', dueDate: inDays(10) }),
  ];
}

const busyAt = (curve) => curve.map((d) => d.busy);
const sum = (a) => a.reduce((s, n) => s + n, 0);

// ── AC1/AC2: one item per day, and the curve adds up to the Belegg card ─────

test('AC1: one item per day with offset, date, workday, busy and pct', () => {
  const f = load([]);
  const today = midnight();
  const curve = plain(f.beleggDailyCurve(5, [], today));
  assert.strictEqual(curve.length, 5);
  assert.deepStrictEqual(curve[0], { offset: 0, date: inDays(0), workday: true, busy: 0, pct: 0 });
  assert.strictEqual(curve[4].date, inDays(4));
});

test('AC2: busy over days 0..H-1 equals computeBelegg(H).busy, with weekends, switches off and on', () => {
  const today = midnight();
  [{}, { oppdrag: true, unassigned: true, medl: true }, { viderebehandling: false }].forEach((bc) => {
    const f = load(fixture(), { isNonWorkday: weekends, beleggCounts: bc });
    [30, 60, 90, 200].forEach((h) => {
      const curve = f.beleggDailyCurve(h, MEDL, today);
      assert.strictEqual(sum(busyAt(curve)), f.computeBelegg(h, MEDL, today).busy, 'horizon ' + h + ' ' + JSON.stringify(bc));
    });
  });
});

test('AC2: a curve longer than the horizon still matches the card inside the horizon', () => {
  const f = load(fixture(), { isNonWorkday: weekends });
  const today = midnight();
  const curve = f.beleggDailyCurve(365, MEDL, today);
  assert.strictEqual(sum(busyAt(curve).slice(0, 90)), f.computeBelegg(90, MEDL, today).busy);
});

// ── AC3–AC9: per workflow state ─────────────────────────────────────────────

test('AC3: Ny adds 1 per workday in its window, ending on the planned date', () => {
  const f = load([sak({ id: 'a', dueDate: inDays(20) })]);
  const b = busyAt(f.beleggDailyCurve(30, [], midnight()));
  for (let i = 0; i < 30; i++) assert.strictEqual(b[i], i >= 11 && i <= 20 ? 1 : 0, 'day ' + i);
});

test('AC3: a buffered Ny ends on the buffered date', () => {
  const f = load([sak({ id: 'a', dueDate: inDays(20), caseBuffer: 5 })]);
  const b = busyAt(f.beleggDailyCurve(30, [], midnight()));
  for (let i = 0; i < 30; i++) assert.strictEqual(b[i], i >= 6 && i <= 15 ? 1 : 0, 'day ' + i);
});

test('AC4: Fristarkiv, Avsluttet and an OP wait phase add nothing', () => {
  const f = load([
    sak({ id: 'fa', status: 'fristarkiv', dueDate: inDays(5) }),
    sak({ id: 'done', status: 'avsluttet', dueDate: inDays(5) }),
    op('op_svar', { replyDue: inDays(10) }, { id: 'ops', dueDate: inDays(10) }),
  ]);
  assert.strictEqual(sum(busyAt(f.beleggDailyCurve(30, [], midnight()))), 0);
});

test('AC5: a postponed Viderebehandling follows the plan; the switch turns it off', () => {
  const vb = sak({ id: 'vb', status: 'viderebehandling', dueDate: inDays(5), caseBuffer: -5 });
  const b = busyAt(load([vb]).beleggDailyCurve(20, [], midnight()));
  for (let i = 0; i < 20; i++) assert.strictEqual(b[i], i >= 8 && i <= 10 ? 1 : 0, 'day ' + i);
  const off = load([vb], { beleggCounts: { viderebehandling: false } });
  assert.strictEqual(sum(busyAt(off.beleggDailyCurve(20, [], midnight()))), 0);
});

test('AC6: Oppdrag counts only with the «Oppdrag teller» switch, its duration ending on the due date', () => {
  const o = sak({ id: 'opp', type: 'oppdrag', duration: 4, dueDate: inDays(8) });
  assert.strictEqual(sum(busyAt(load([o]).beleggDailyCurve(20, [], midnight()))), 0);
  const b = busyAt(load([o], { beleggCounts: { oppdrag: true } }).beleggDailyCurve(20, [], midnight()));
  for (let i = 0; i < 20; i++) assert.strictEqual(b[i], i >= 5 && i <= 8 ? 1 : 0, 'day ' + i);
});

test('AC7: an overdue Ny puts its whole window on the first workdays from today', () => {
  const f = load([sak({ id: 'late', dueDate: inDays(-4) })], { isNonWorkday: weekends });
  const curve = f.beleggDailyCurve(30, [], midnight());
  const workdays = curve.filter((d) => d.workday);
  workdays.forEach((d, n) => assert.strictEqual(d.busy, n < 10 ? 1 : 0, d.date));
});

test('AC7: overdue on top of a window gives more than 100 % on a day', () => {
  const f = load([sak({ id: 'late', dueDate: inDays(-4) }), sak({ id: 'a', dueDate: inDays(9) })]);
  const curve = f.beleggDailyCurve(15, [], midnight());
  assert.strictEqual(curve[0].busy, 2);
  assert.strictEqual(curve[0].pct, 200);
});

test('AC8: sent to medlesing, Prioritet past its real deadline and unassigned (switch off) add nothing', () => {
  const f = load([
    sak({ id: 'medl', dueDate: inDays(15) }),
    sak({ id: 'prio', hasPriority: true, dueDate: inDays(-3) }),
    sak({ id: 'un', unassigned: true, dueDate: inDays(12) }),
  ]);
  assert.strictEqual(sum(busyAt(f.beleggDailyCurve(30, MEDL, midnight()))), 0);
  const on = load([sak({ id: 'un', unassigned: true, dueDate: inDays(12) })], { beleggCounts: { unassigned: true } });
  assert.strictEqual(sum(busyAt(on.beleggDailyCurve(30, [], midnight()))), 10);
});

test('AC9: an OP work phase counts, and so does its projected «Avgjørelse» block', () => {
  const f = load([op('op_formalia', { received: inDays(-1), replyDue: inDays(10) }, { id: 'opf', dueDate: inDays(5) })]);
  const today = midnight();
  const curve = f.beleggDailyCurve(365, [], today);
  assert.strictEqual(sum(busyAt(curve)), f.computeBelegg(365, [], today).busy);
  assert.ok(sum(busyAt(curve).slice(0, 6)) >= 1, 'formalia phase before its due date');
  assert.ok(sum(busyAt(curve).slice(6)) >= 1, 'Avgjørelse block later');
});

// ── AC10/AC11: days off and no data ─────────────────────────────────────────

test('AC10: weekends, public holidays and vacation are not workdays: busy 0 and pct null', () => {
  const f = load([sak({ id: 'a', dueDate: inDays(25) })], { isNonWorkday: weekends });
  f.beleggDailyCurve(30, [], midnight()).forEach((d) => {
    const we = weekends(new Date(d.date + 'T00:00:00'));
    assert.strictEqual(d.workday, !we, d.date);
    if (we) { assert.strictEqual(d.busy, 0); assert.strictEqual(d.pct, null); }
  });
});

test('AC11: no cases → all workdays 0 %, peak 0 %, no error', () => {
  const f = load([]);
  const curve = f.beleggDailyCurve(90, undefined, midnight());
  assert.ok(curve.every((d) => d.busy === 0 && d.pct === 0));
  assert.strictEqual(f.beleggCurvePeak(curve, 90).pct, 0);
  const g = load(undefined);
  assert.strictEqual(g.beleggDailyCurve(10, [], midnight()).length, 10);
});

// ── Peak line in the summary ────────────────────────────────────────────────

test('peak: highest workday inside the horizon, earliest on a tie; null without workdays', () => {
  const c = [
    { offset: 0, date: '2026-12-18', workday: true, busy: 1, pct: 100 },
    { offset: 1, date: '2026-12-19', workday: false, busy: 0, pct: null },
    { offset: 2, date: '2026-12-21', workday: true, busy: 3, pct: 300 },
    { offset: 3, date: '2026-12-22', workday: true, busy: 3, pct: 300 },
    { offset: 4, date: '2026-12-23', workday: true, busy: 5, pct: 500 },
  ];
  const f = load([]);
  assert.deepStrictEqual(plain(f.beleggCurvePeak(c, 4)), { pct: 300, date: '2026-12-21' });
  assert.deepStrictEqual(plain(f.beleggCurvePeak(c, 5)), { pct: 500, date: '2026-12-23' });
  assert.strictEqual(f.beleggCurvePeak([c[1]], 5), null);
  assert.strictEqual(f.beleggCurvePeak([], 5), null);
});

test('peak text: «Høyest belegg: 300 % (man 21. des)», empty without a peak', () => {
  const f = load([]);
  assert.strictEqual(f.beleggCurvePeakText({ pct: 300, date: '2026-12-21' }), 'Høyest belegg: 300 % (man 21. des)');
  assert.strictEqual(f.beleggCurvePeakText({ pct: 0, date: '2027-01-04' }), 'Høyest belegg: 0 % (man 4. jan)');
  assert.strictEqual(f.beleggCurvePeakText(null), '');
});

// ── Strip columns: scale 0–200 %, red over 100 %, ▲ when cut ────────────────

test('strip columns: workdays only, height as a share of 200 %, over and capped flags', () => {
  const f = load([]);
  const c = [
    { offset: 0, workday: true, busy: 0, pct: 0 },
    { offset: 1, workday: false, busy: 0, pct: null },
    { offset: 2, workday: true, busy: 1, pct: 100 },
    { offset: 3, workday: true, busy: 2, pct: 200 },
    { offset: 4, workday: true, busy: 3, pct: 300 },
  ];
  assert.strictEqual(f.BELEGG_CURVE_MAX_PCT, 200);
  assert.deepStrictEqual(plain(f.beleggStripCols(c)), [
    { offset: 0, pct: 0, h: 0, over: false, capped: false },
    { offset: 2, pct: 100, h: 0.5, over: false, capped: false },
    { offset: 3, pct: 200, h: 1, over: true, capped: false },
    { offset: 4, pct: 300, h: 1, over: true, capped: true },
  ]);
});

// ── Speed: the curve must not recompute a case's window for every day ───────

test('beleggCaseOffsets: the offsets are exactly the days beleggCaseDays counts one by one', () => {
  const f = load(fixture(), { isNonWorkday: weekends });
  const today = midnight();
  f.beleggCountedCases(MEDL).forEach((c) => {
    const o = plain(f.beleggCaseOffsets(c, today, 0, 200));
    const perDay = [];
    for (let i = 0; i < 200; i++) if (f.beleggCaseDays(c, today, i, i + 1).days === 1) perDay.push(i);
    assert.deepStrictEqual(o.offsets, perDay, c.id);
    assert.strictEqual(o.kind, f.beleggCaseDays(c, today, 0, 200).kind, c.id);
  });
});

test('Speed: the curve for 60 cases over 365 days does a bounded number of calendar lookups', () => {
  const many = [];
  for (let i = 0; i < 60; i++) many.push(sak({ id: 's' + i, caseNumber: 'NO2025' + (2000 + i), dueDate: inDays(5 + ((i * 7) % 300)) }));
  let calls = 0;
  const f = load(many, { isNonWorkday: (d) => { calls++; return weekends(d); } });
  f.beleggDailyCurve(365, [], midnight());
  // 365 for the day list, then a few dozen per case: well under the old ~60 × 250 × window walk
  assert.ok(calls < 60 * 120 + 365 + 200, 'isNonWorkday calls: ' + calls);
});
