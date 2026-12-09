'use strict';
// «Prioritet fra annen søknad» (hasPriority): en Ny søknad som krever
// prioritet fra en annen søknad, har myk frist uten grense for utsettelse,
// skyves først av «⇄ Planlegg», og koster ingenting i belegget når den
// planlagte datoen er passert (ingen straff for forfalt, intet forfalt-bånd,
// ikke med i planen). Flagget virker bare i Ny.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (o) => JSON.parse(JSON.stringify(o));
const ny = (extra) => Object.assign({ id: 'n', caseNumber: 'N', type: 'sak', status: 'ny', dueDate: '2026-12-20' }, extra);

// ── Predikatene ─────────────────────────────────────────────────────────────

test('isPrioritySoft: only a Ny application with the flag', () => {
  const { hasPriorityClaim, isPrioritySoft } = loadFunctions(['hasPriorityClaim', 'isPrioritySoft']);
  assert.strictEqual(hasPriorityClaim(ny({ hasPriority: true })), true);
  assert.strictEqual(hasPriorityClaim(ny()), false);
  assert.strictEqual(hasPriorityClaim(ny({ hasPriority: 'yes' })), false);
  assert.strictEqual(hasPriorityClaim(ny({ type: 'oppdrag', hasPriority: true })), false);
  assert.strictEqual(hasPriorityClaim(ny({ type: 'op', status: 'op_formalia', hasPriority: true })), false);
  assert.strictEqual(hasPriorityClaim(null), false);
  assert.strictEqual(isPrioritySoft(ny({ hasPriority: true })), true);
  ['viderebehandling', 'fristarkiv', 'avsluttet'].forEach((s) =>
    assert.strictEqual(isPrioritySoft(ny({ status: s, hasPriority: true })), false, s));
  assert.strictEqual(isPrioritySoft(ny()), false);
});

test('priorityFromDates: a priority date before the filing date means a priority claim', () => {
  const { priorityFromDates } = loadFunctions(['priorityFromDates']);
  assert.strictEqual(priorityFromDates('2026-06-01', '2025-06-03'), true);
  assert.strictEqual(priorityFromDates('2026-06-01', '2026-06-01'), false);
  assert.strictEqual(priorityFromDates('2026-06-01', ''), false);
  assert.strictEqual(priorityFromDates('', '2025-06-03'), false);
  assert.strictEqual(priorityFromDates(null, undefined), false);
});

test('priorityPatch: set for applications, removed otherwise', () => {
  const { priorityPatch } = loadFunctions(['priorityPatch']);
  assert.deepStrictEqual(plain(priorityPatch(ny(), true)), { hasPriority: true });
  assert.deepStrictEqual(plain(priorityPatch(ny({ hasPriority: true }), false)), {});
  assert.deepStrictEqual(plain(priorityPatch(ny({ type: 'oppdrag' }), true)), {});
  assert.deepStrictEqual(plain(priorityPatch(ny({ type: 'op' }), true)), {});
  // Flagget hører til søknaden og blir med gjennom statusene
  assert.deepStrictEqual(plain(priorityPatch(ny({ status: 'fristarkiv' }), true)), { hasPriority: true });
});

// ── Myk frist ───────────────────────────────────────────────────────────────

const DUE_DEPS = ['isoLocalDate', 'getEffectiveDueDate', 'effDueFor', 'bufferAppliesTo', 'typeBufferFor',
  'bufferDaysFor', 'canPostpone', 'postponedDaysFor', 'deadlineFor', 'minBufferFor', 'hasPriorityClaim', 'isPrioritySoft'];

function loadDue(rules) {
  return loadFunctions(DUE_DEPS.concat(['isSoftDeadline', 'normalizePlanRules']), {
    vars: ['POSTPONE_WARN_DAYS', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX'],
    globals: {
      typeBuffers: { ny: 0, viderebehandling: 0 },
      isNonWorkday: () => false,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 },
      planRules: rules,
    },
  });
}

test('canPostpone and isSoftDeadline: a Ny case with priority is soft even when Ny is firm', () => {
  const rules = { soft: { ny: false, viderebehandling: false }, maxPostpone: 14 };
  const f = loadDue(rules);
  const p = ny({ hasPriority: true });
  assert.strictEqual(f.canPostpone(p), true);
  assert.strictEqual(f.isSoftDeadline(p, f.normalizePlanRules(rules)), true);
  assert.strictEqual(f.minBufferFor(p), -Infinity);
  // Uten flagget: som før
  assert.strictEqual(f.canPostpone(ny()), false);
  assert.strictEqual(f.isSoftDeadline(ny(), f.normalizePlanRules(rules)), false);
  // Flagget virker bare i Ny
  const vbP = ny({ status: 'viderebehandling', hasPriority: true });
  assert.strictEqual(f.canPostpone(vbP), false);
  assert.strictEqual(f.isSoftDeadline(vbP, f.normalizePlanRules(rules)), false);
  assert.strictEqual(f.canPostpone(ny({ status: 'fristarkiv', hasPriority: true })), false);
  assert.strictEqual(f.canPostpone(ny({ type: 'oppdrag', hasPriority: true })), false);
});

test('a postponed Ny case with priority is overdue from the real deadline', () => {
  const f = loadDue({ soft: { ny: false, viderebehandling: true }, maxPostpone: 14 });
  const p = ny({ hasPriority: true, dueDate: '2026-12-01', caseBuffer: -30 });
  assert.strictEqual(f.postponedDaysFor(p), 30);
  assert.strictEqual(f.deadlineFor(p), '2026-12-01');
  assert.strictEqual(f.effDueFor(p), '2026-12-31');
});

// ── Lagring ─────────────────────────────────────────────────────────────────

test('migrateCases keeps hasPriority only when true, and only on applications', () => {
  const { migrateCases } = loadFunctions(['migrateCases', 'parseDate', 'sanitizeText', 'uid', 'normaliseOutcome', 'normalizeOp'],
    { globals: { normalizeOp: (o) => o || {} } });
  const base = { id: 'a', caseNumber: 'A', dueDate: '2026-12-20', title: 'T', status: 'ny', type: 'sak' };
  const [kept, absent, falsy, opp] = migrateCases([
    Object.assign({}, base, { hasPriority: true }),
    base,
    Object.assign({}, base, { hasPriority: false }),
    Object.assign({}, base, { type: 'oppdrag', hasPriority: true }),
  ]);
  assert.strictEqual(kept.hasPriority, true);
  assert.strictEqual('hasPriority' in absent, false);
  assert.strictEqual('hasPriority' in falsy, false);
  assert.strictEqual('hasPriority' in opp, false);
});

// ── Belegg: ingen straff for forfalt ────────────────────────────────────────

function inDays(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function loadBelegg(cases) {
  return loadFunctions(
    ['computeBelegg', 'beleggCaseDays', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays',
      'workWindowStart', 'addDaysLocal', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'isoLocalDate', 'canPostpone',
      'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor', 'hasPriorityClaim', 'isPrioritySoft'],
    {
      vars: ['OVERDUE_PENALTY_WORKDAYS'],
      globals: {
        cases: cases, workWindows: { ny: 14, viderebehandling: 3, oppdrag: 2 }, vacations: [],
        typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false,
      },
    });
}

test('computeBelegg: an overdue Ny case with priority costs nothing; without priority it costs the penalty', () => {
  const overdue = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(-5) };
  assert.strictEqual(loadBelegg([overdue]).computeBelegg(70, []).busy, 3);
  assert.strictEqual(loadBelegg([Object.assign({}, overdue, { hasPriority: true })]).computeBelegg(70, []).busy, 0);
});

test('computeBelegg: a Ny case with priority that is not overdue counts its window as before', () => {
  const c = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(30) };
  const plainBusy = loadBelegg([c]).computeBelegg(70, []).busy;
  assert.strictEqual(loadBelegg([Object.assign({}, c, { hasPriority: true })]).computeBelegg(70, []).busy, plainBusy);
  // Utsatt forbi fristen, men planen ikke passert: vinduet etter planen teller
  const postponed = Object.assign({}, c, { hasPriority: true, dueDate: inDays(-5), caseBuffer: -35 });
  assert.strictEqual(loadBelegg([postponed]).computeBelegg(70, []).busy, plainBusy);
});

test('timelineOverdueBands: no band for a Ny case with priority', () => {
  const { timelineOverdueBands } = loadFunctions(['timelineOverdueBands']);
  const base = { id: 'a', caseNumber: 'A', status: 'ny', planOverdue: true };
  const prio = Object.assign({}, base, { id: 'b', prio: true });
  assert.deepStrictEqual(plain(timelineOverdueBands([base, prio], [0, 1, 2])).map((b) => b.id), ['a']);
});

// ── Tidslinjens etikett ─────────────────────────────────────────────────────

test('timelineBarText: adds «prio» when it fits, else just the case number', () => {
  const { timelineBarText } = loadFunctions(['timelineBarText', 'timelineBarLabel'],
    { vars: ['TL_LABEL_PAD_PX', 'TL_LABEL_CHAR_PX'] });
  assert.strictEqual(timelineBarText('NO20261234', true, 1000), 'NO20261234 · prio');
  assert.strictEqual(timelineBarText('NO20261234', false, 1000), 'NO20261234');
  // For trang til «prio»: som før
  const { timelineBarLabel } = loadFunctions(['timelineBarLabel'], { vars: ['TL_LABEL_PAD_PX', 'TL_LABEL_CHAR_PX'] });
  assert.strictEqual(timelineBarText('NO20261234', true, 60), timelineBarLabel('NO20261234', 60));
});

// ── «⇄ Planlegg» ────────────────────────────────────────────────────────────

const TODAY = '2026-12-01'; // tirsdag
function weekend(d) { return d.getDay() === 0 || d.getDay() === 6; }

function loadPlan() {
  return loadFunctions(['planSchedule', 'planCounts', 'planTypeKey', 'normalizePlanRules', 'isSoftDeadline',
    'workWindowDays', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor',
    'typeBufferFor', 'canPostpone', 'hasPriorityClaim', 'isPrioritySoft'], {
    vars: ['TYPE_BUFFER_MAX', 'OVERDUE_PENALTY_WORKDAYS', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX', 'PLAN_EXTRA_DAYS'],
    globals: {
      typeBuffers: { ny: 0, viderebehandling: 0 },
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 },
      WORK_WINDOW_DEFAULTS: { ny: 10, viderebehandling: 3, oppdrag: 2 },
      isNonWorkday: weekend,
      isUnassigned: (c) => !!(c && c.unassigned),
      planRules: undefined,
    },
  });
}
function plan(f, cases, softNy) {
  return plain(f.planSchedule({
    cases: cases, today: TODAY, horizonDays: 90, typeFilter: ['ny', 'fristarkiv', 'viderebehandling', 'oppdrag', 'op'],
    rules: f.normalizePlanRules({ soft: { ny: !!softNy, viderebehandling: true }, maxPostpone: 14 }),
    kept: {}, nonWorkday: weekend,
  }));
}

test('planSchedule: a Ny case with priority is the one pushed past its deadline', () => {
  const f = loadPlan();
  // Samme frist; prio-saken sorteres først på nummer, men skal likevel vike
  const a = { id: 'a', caseNumber: 'A', type: 'sak', status: 'ny', dueDate: '2026-12-15', hasPriority: true };
  const b = { id: 'b', caseNumber: 'B', type: 'sak', status: 'ny', dueDate: '2026-12-15' };
  const res = plan(f, [a, b], true);
  assert.strictEqual(res.peakAfter, 1);
  const ca = res.changes.find((c) => c.id === 'a');
  assert.ok(ca && ca.late, 'the priority case is postponed');
  const cb = res.changes.find((c) => c.id === 'b');
  assert.ok(!cb || !cb.late, 'the other case keeps its deadline');
});

test('planSchedule: a Ny case with priority can be postponed beyond maxPostpone', () => {
  const f = loadPlan();
  // Et oppdrag ligger fast til 2027-01-29; prio-saken må etter det for å nå topp 1
  const opp = { id: 'o', caseNumber: 'O', type: 'oppdrag', status: 'ny', dueDate: '2027-01-29', duration: 45 };
  const p = { id: 'p', caseNumber: 'P1', type: 'sak', status: 'ny', dueDate: '2026-12-21', hasPriority: true };
  const res = plan(f, [opp, p], false);
  const cp = res.changes.find((c) => c.id === 'p');
  assert.ok(cp, 'moved');
  assert.ok(cp.buffer < -14, 'postponed more than 14 days: ' + cp.buffer);
  assert.strictEqual(res.peakAfter, 1);
  // Uten prioritet (men myk Ny) holder grensen på 14 dager
  const q = Object.assign({}, p, { id: 'q', hasPriority: undefined });
  const res2 = plan(f, [opp, q], true);
  const cq = res2.changes.find((c) => c.id === 'q');
  assert.ok(!cq || cq.buffer >= -14);
});

test('planSchedule: an overdue Ny case with priority (plan passed) is not part of the plan', () => {
  const f = loadPlan();
  const p = { id: 'p', caseNumber: 'P1', type: 'sak', status: 'ny', dueDate: '2026-11-20', hasPriority: true };
  const b = { id: 'b', caseNumber: 'B', type: 'sak', status: 'ny', dueDate: '2026-12-15' };
  const res = plan(f, [p, b], false);
  assert.strictEqual(res.changes.find((c) => c.id === 'p'), undefined);
  assert.strictEqual(res.peakBefore, 1, 'the overdue priority case adds no load');
});

test('planSchedule: no cases gives no changes', () => {
  const f = loadPlan();
  assert.deepStrictEqual(plan(f, [], false).changes, []);
});

test('beleggCaseDays: an overdue Ny case with priority is «prio_overdue» with 0 days', () => {
  const f = loadFunctions(['beleggCaseDays', 'overduePenaltyOffsets', 'workWindowDays', 'workWindowStart', 'effDueFor',
    'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor', 'hasPriorityClaim', 'isPrioritySoft'], {
    vars: ['OVERDUE_PENALTY_WORKDAYS', 'BELEGG_EXCLUSION_ORDER', 'BELEGG_EXCLUSION_LABELS'],
    globals: { workWindows: { ny: 10 }, typeBuffers: { ny: 0 }, isNonWorkday: () => false },
  });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const c = { id: 'a', caseNumber: 'A', type: 'sak', status: 'ny', dueDate: inDays(-5), hasPriority: true };
  assert.deepStrictEqual(plain(f.beleggCaseDays(c, today, 0, 70)).kind, 'prio_overdue');
  assert.strictEqual(f.beleggCaseDays(c, today, 0, 70).days, 0);
  assert.strictEqual(f.beleggCaseDays(Object.assign({}, c, { hasPriority: undefined }), today, 0, 70).kind, 'overdue');
  assert.ok(f.BELEGG_EXCLUSION_ORDER.indexOf('prio_overdue') >= 0);
  assert.ok(f.BELEGG_EXCLUSION_LABELS.prio_overdue);
});

test('modalCaseBuffer: a negative buffer is kept for a Ny case with priority even when Ny is firm', () => {
  const f = loadFunctions(['modalCaseBuffer', 'canPostpone', 'hasPriorityClaim', 'isPrioritySoft'],
    { globals: { planRules: { soft: { ny: false, viderebehandling: true } } } });
  const orig = { id: 'a', type: 'sak', status: 'ny', caseBuffer: -10, hasPriority: true };
  assert.strictEqual(f.modalCaseBuffer(orig, 'ny', '-10', true), -10);
  assert.strictEqual(f.modalCaseBuffer(null, 'ny', '-10', true), -10);
  // Uten avkrysning: fast frist, som før
  assert.strictEqual(f.modalCaseBuffer(orig, 'ny', '-10', false), 0);
  assert.strictEqual(f.modalCaseBuffer(null, 'ny', '-10'), 0);
});
