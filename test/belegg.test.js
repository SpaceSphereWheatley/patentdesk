'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// computeBelegg is loaded with isNonWorkday stubbed to "every day is a
// workday", so the arithmetic below is plain day counting and the tests don't
// drift when a public holiday moves.
function load(cases) {
  return loadFunctions(
    ['computeBelegg', 'beleggCaseDays', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'addDaysLocal', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'isoLocalDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'],
    {
      vars: ['OVERDUE_PENALTY_WORKDAYS'],
      globals: {
        cases: cases || [],
        workWindows: { ny: 14, viderebehandling: 3, oppdrag: 2 },
        vacations: [],
        typeBuffers: { ny: 0, viderebehandling: 0 },
        isNonWorkday: () => false,
      },
    }
  );
}

// A date `days` from today, as YYYY-MM-DD.
function inDays(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function makeCase(overrides) {
  return Object.assign({
    id: 'x', caseNumber: 'NO20240001', dueDate: inDays(30),
    status: 'ny', type: 'sak', title: 'Test'
  }, overrides);
}

// One Ny case due in 30 days covers offsets 17..30 = its 14-day window, which
// over a 70-day horizon is 20%.
const ONE_CASE_PCT = 20;

test('computeBelegg counts the work window of a single case', () => {
  const { computeBelegg } = load([makeCase({ id: 'a' })]);
  const res = computeBelegg(70);
  assert.strictEqual(res.avail, 70);
  assert.strictEqual(res.busy, 14);
  assert.strictEqual(res.pct1, ONE_CASE_PCT);
});

// Regression: the window used to run from dueOff - window to dueOff
// inclusive, one day more than the window itself.
test('computeBelegg books exactly the configured window, not one day more', () => {
  const { computeBelegg } = load([makeCase({ id: 'a', status: 'viderebehandling' })]);
  assert.strictEqual(computeBelegg(70).busy, 3);
});

// This pins a deliberate design decision, so don't "fix" it into a set of
// unique dates: the work window is an estimate of effort, and belegg is
// effort booked against capacity available. Deduplicating overlapping windows
// would report ten cases due the same day as no busier than one — silent in
// exactly the case that most needs a warning. It follows that the percentage
// can exceed 100, and should: that means overbooked.
test('computeBelegg sums overlapping work windows rather than merging them', () => {
  const { computeBelegg } = load([
    makeCase({ id: 'a' }),
    makeCase({ id: 'b' }),
  ]);
  assert.strictEqual(computeBelegg(70).pct1, ONE_CASE_PCT * 2);
});

test('computeBelegg reports over 100% when the booked work exceeds capacity', () => {
  const many = [];
  for (let i = 0; i < 6; i++) many.push(makeCase({ id: 'c' + i }));
  const { computeBelegg } = load(many);
  const pct = computeBelegg(70).pct1;
  assert.strictEqual(pct, ONE_CASE_PCT * 6);
  assert.ok(pct > 100, 'six concurrent cases should read as overbooked');
});

test('computeBelegg ignores fristarkiv cases', () => {
  const { computeBelegg } = load([
    makeCase({ id: 'a', status: 'ny' }),
    makeCase({ id: 'b', status: 'fristarkiv' }),
  ]);
  assert.strictEqual(computeBelegg(70).pct1, ONE_CASE_PCT);
});

test('computeBelegg counts viderebehandling as real work, over its own window', () => {
  const { computeBelegg } = load([makeCase({ id: 'a', status: 'viderebehandling' })]);
  assert.strictEqual(computeBelegg(70).busy, 3);
});

test('computeBelegg follows the work window settings', () => {
  const fns = loadFunctions(
    ['computeBelegg', 'beleggCaseDays', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'addDaysLocal', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'isoLocalDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'],
    { vars: ['OVERDUE_PENALTY_WORKDAYS'], globals: {
      cases: [makeCase({ id: 'a' }), makeCase({ id: 'b', status: 'viderebehandling' })],
      workWindows: { ny: 10, viderebehandling: 5, oppdrag: 2 },
      vacations: [], typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false,
    } }
  );
  assert.strictEqual(fns.computeBelegg(70).busy, 15);
});

// An overdue case's work window lies entirely in the past, so without a
// penalty it would cost nothing and missing a deadline would make belegg look
// better. The penalty is flat: how far overdue a case is does not change it.
test('computeBelegg charges a flat penalty for an overdue case', () => {
  const { computeBelegg, OVERDUE_PENALTY_WORKDAYS } = load([
    makeCase({ id: 'a', dueDate: inDays(-5) }),
  ]);
  assert.strictEqual(computeBelegg(60).busy, OVERDUE_PENALTY_WORKDAYS);
});

test('the overdue penalty does not grow with how late the case is', () => {
  const dayLate = load([makeCase({ id: 'a', dueDate: inDays(-1) })]).computeBelegg(60).busy;
  const yearLate = load([makeCase({ id: 'a', dueDate: inDays(-365) })]).computeBelegg(60).busy;
  assert.strictEqual(dayLate, yearLate);
});

test('going overdue raises belegg rather than dropping it', () => {
  const dueTomorrow = load([makeCase({ id: 'a', dueDate: inDays(1) })]).computeBelegg(60).busy;
  const justOverdue = load([makeCase({ id: 'a', dueDate: inDays(-1) })]).computeBelegg(60).busy;
  assert.ok(
    justOverdue >= dueTomorrow,
    'an overdue case (' + justOverdue + ') must not cost less than one still due (' + dueTomorrow + ')'
  );
});

test('overdue penalties stack across cases', () => {
  const { computeBelegg, OVERDUE_PENALTY_WORKDAYS } = load([
    makeCase({ id: 'a', dueDate: inDays(-2) }),
    makeCase({ id: 'b', dueDate: inDays(-40) }),
  ]);
  assert.strictEqual(computeBelegg(60).busy, OVERDUE_PENALTY_WORKDAYS * 2);
});

test('the overdue penalty lands in the current period, not the next one', () => {
  // pct2 covers offsets 60..120; the penalty is booked on the days right after
  // today, so the next-period forecast must not carry it.
  const { computeBelegg } = load([makeCase({ id: 'a', dueDate: inDays(-5) })]);
  assert.strictEqual(computeBelegg(60).pct2, 0);
});

test('an overdue fristarkiv case is still ignored entirely', () => {
  const { computeBelegg } = load([
    makeCase({ id: 'a', status: 'fristarkiv', dueDate: inDays(-5) }),
  ]);
  assert.strictEqual(computeBelegg(60).busy, 0);
});

test('computeBelegg ignores avsluttet cases and oppdrag', () => {
  const { computeBelegg } = load([
    makeCase({ id: 'a', status: 'avsluttet' }),
    makeCase({ id: 'b', type: 'oppdrag', status: 'ny', duration: 5 }),
  ]);
  assert.strictEqual(computeBelegg(60).pct1, 0);
});

// ── Ikke fordelte saker ─────────────────────────────
// En sak du har meldt deg på, men ikke fått, er ikke arbeid ennå. Den holdes
// utenfor belegget og vises bare som et mulig tillegg.
test('computeBelegg keeps unassigned cases out of belegg', () => {
  const { computeBelegg } = load([makeCase({ id: 'a', unassigned: true })]);
  const res = computeBelegg(70);
  assert.strictEqual(res.busy, 0);
  assert.strictEqual(res.pct1, 0);
});

test('computeBelegg reports what unassigned cases would add, on top of belegg', () => {
  const { computeBelegg } = load([
    makeCase({ id: 'a' }),
    makeCase({ id: 'b', unassigned: true }),
  ]);
  const res = computeBelegg(70);
  assert.strictEqual(res.pct1, ONE_CASE_PCT);
  assert.strictEqual(res.potentialBusy, 14);
  assert.strictEqual(res.potentialPct, ONE_CASE_PCT);
});

test('computeBelegg reports no potential when nothing is waiting', () => {
  const { computeBelegg } = load([makeCase({ id: 'a' })]);
  assert.strictEqual(computeBelegg(70).potentialPct, 0);
});

// Et gjenglemt flagg på en sak som har gått videre, teller ikke — saken er din.
test('computeBelegg counts a stale flag on a viderebehandling case as real work', () => {
  const { computeBelegg } = load([makeCase({ id: 'a', status: 'viderebehandling', unassigned: true })]);
  assert.strictEqual(computeBelegg(70).busy, 3);
});

test('computeBelegg counts the full workday window even when it stretches past days off', () => {
  // Annenhver dag er fri: vinduet på 14 arbeidsdager strekker seg over 27
  // kalenderdager, men saken koster fortsatt 14 arbeidsdager.
  const { computeBelegg } = loadFunctions(
    ['computeBelegg', 'beleggCaseDays', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'addDaysLocal', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'isoLocalDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'],
    {
      vars: ['OVERDUE_PENALTY_WORKDAYS'],
      globals: {
        cases: [makeCase({ id: 'a', dueDate: inDays(40) })],
        workWindows: { ny: 14, viderebehandling: 3, oppdrag: 2 },
        vacations: [],
        typeBuffers: { ny: 0, viderebehandling: 0 },
        isNonWorkday: (d) => Math.round(d.getTime() / 86400000) % 2 === 0,
      },
    }
  );
  assert.strictEqual(computeBelegg(70).busy, 14);
});
