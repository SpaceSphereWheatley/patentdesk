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
    ['computeBelegg', 'beleggCaseDays', 'beleggCaseOffsets', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays',
      'workWindowStart', 'addDaysLocal', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'isoLocalDate', 'canPostpone',
      'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor', 'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue'],
    {
      
      globals: {
        cases: cases, workWindows: { ny: 14, viderebehandling: 3, oppdrag: 2 }, vacations: [],
        typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false,
      },
    });
}

test('computeBelegg: an overdue Ny case with priority costs nothing; without priority it costs its whole window', () => {
  const overdue = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(-5) };
  assert.strictEqual(loadBelegg([overdue]).computeBelegg(70, []).busy, 14);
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
  const prio = Object.assign({}, base, { id: 'b', prio: true, prioLate: true });
  assert.deepStrictEqual(plain(timelineOverdueBands([base, prio], [0, 1, 2])).map((b) => b.id), ['a']);
  // Planen passert, men ikke den faktiske fristen: båndet vises som for andre
  const early = Object.assign({}, base, { id: 'c', prio: true, prioLate: false });
  assert.deepStrictEqual(plain(timelineOverdueBands([early], [0, 1, 2])).map((b) => b.id), ['c']);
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
  return loadFunctions(['planSchedule', 'planEarliestStart', 'planCounts', 'planTypeKey', 'normalizePlanRules', 'isSoftDeadline',
    'workWindowDays', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor',
    'typeBufferFor', 'canPostpone', 'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue'], {
    vars: ['TYPE_BUFFER_MAX', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX', 'PLAN_EXTRA_DAYS'],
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
  const f = loadFunctions(['beleggCaseDays', 'beleggCaseOffsets', 'overduePenaltyOffsets', 'workWindowDays', 'workWindowStart', 'effDueFor',
    'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor', 'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue', 'isoLocalDate'], {
    vars: ['BELEGG_EXCLUSION_ORDER', 'BELEGG_EXCLUSION_LABELS'],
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

// ── Fristen som teller er den faktiske (dueDate), ikke den planlagte ────────

test('belegg: planned date passed but real deadline not (positive buffer) counts as normal Ny work', () => {
  const c = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(3), caseBuffer: 7, hasPriority: true };
  const noPrio = Object.assign({}, c, { hasPriority: undefined });
  const f = loadBelegg([c]), g = loadBelegg([noPrio]);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  assert.strictEqual(f.beleggCaseDays(c, today, 0, 70).kind, 'overdue');
  assert.strictEqual(f.computeBelegg(70, []).busy, g.computeBelegg(70, []).busy);
  assert.ok(f.computeBelegg(70, []).busy > 0);
});

test('belegg: real deadline passed with a positive buffer is prio_overdue', () => {
  const c = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(-1), caseBuffer: 7, hasPriority: true };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const f = loadBelegg([c]);
  assert.strictEqual(f.beleggCaseDays(c, today, 0, 70).kind, 'prio_overdue');
  assert.strictEqual(f.computeBelegg(70, []).busy, 0);
});

test('belegg: postponed (negative buffer), deadline passed, planned date passed is prio_overdue; planned date ahead still counts', () => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const late = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(-10), caseBuffer: -5, hasPriority: true };
  assert.strictEqual(loadBelegg([late]).beleggCaseDays(late, today, 0, 70).kind, 'prio_overdue');
  const ahead = Object.assign({}, late, { caseBuffer: -30 });
  const r = loadBelegg([ahead]).beleggCaseDays(ahead, today, 0, 70);
  assert.strictEqual(r.kind, 'window');
  assert.ok(r.days > 0);
});

test('planSchedule: planned date passed but real deadline not stays in the plan', () => {
  const f = loadPlan();
  const p = { id: 'p', caseNumber: 'P1', type: 'sak', status: 'ny', dueDate: '2026-12-04', caseBuffer: 7, hasPriority: true };
  const res = plan(f, [p], false);
  assert.strictEqual(res.peakBefore, 1, 'counts as work');
});

test('planSchedule: a prio case with a vacation and a public holiday in the window', () => {
  const holiday = '2026-12-25';
  const isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const nonWd = (d) => weekend(d) || isoOf(d) === holiday || (isoOf(d) >= '2026-12-14' && isoOf(d) <= '2026-12-18');
  const f = loadFunctions(['planSchedule', 'planEarliestStart', 'planCounts', 'planTypeKey', 'normalizePlanRules', 'isSoftDeadline',
    'workWindowDays', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor',
    'typeBufferFor', 'canPostpone', 'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue'], {
    vars: ['TYPE_BUFFER_MAX', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX', 'PLAN_EXTRA_DAYS'],
    globals: {
      typeBuffers: { ny: 0, viderebehandling: 0 },
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 },
      WORK_WINDOW_DEFAULTS: { ny: 10, viderebehandling: 3, oppdrag: 2 },
      isNonWorkday: nonWd,
      isUnassigned: (c) => false,
      planRules: undefined,
    },
  });
  const a = { id: 'a', caseNumber: 'A', type: 'sak', status: 'ny', dueDate: '2026-12-22', hasPriority: true };
  const b = { id: 'b', caseNumber: 'B', type: 'sak', status: 'ny', dueDate: '2026-12-22' };
  const res = plain(f.planSchedule({
    cases: [a, b], today: TODAY, horizonDays: 90, typeFilter: ['ny'],
    rules: f.normalizePlanRules({ soft: { ny: false, viderebehandling: true }, maxPostpone: 14 }),
    kept: {}, nonWorkday: nonWd,
  }));
  const ca = res.changes.find((c) => c.id === 'a');
  const cb = res.changes.find((c) => c.id === 'b');
  assert.ok(ca && ca.late, 'prio case is the one postponed');
  assert.ok(!cb || !cb.late);
  assert.strictEqual(res.peakAfter, 1);
});

test('timelineDragChip: no postponement warning for a prio case, still warns for others', () => {
  const f = loadFunctions(['timelineDragChip', 'bufferWord'], { vars: ['POSTPONE_WARN_DAYS'] });
  const days = f.POSTPONE_WARN_DAYS + 5;
  assert.strictEqual(f.timelineDragChip(0, -days, 0, '1.1', '2.1', false, true).warn, false);
  assert.strictEqual(f.timelineDragChip(0, -days, 0, '1.1', '2.1', false, false).warn, true);
  assert.strictEqual(f.timelineDragChip(0, -days, 0, '1.1', '2.1', false).warn, true);
});

test('beleggBreakdown: a prio_overdue case is listed there, not under «later», and the total matches computeBelegg', () => {
  const FNS = ['beleggBreakdown', 'beleggCaseDays', 'beleggCaseOffsets', 'beleggExclusionReason', 'computeBelegg', 'countsInBelegg',
    'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart',
    'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor',
    'canPostpone', 'deadlineFor', 'postponedDaysFor', 'isMedlDone', 'medlPhaseStart', 'canSendToMedleser',
    'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue', 'isoLocalDate'];
  const cs = [
    { id: 'p', caseNumber: 'P', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(-5), hasPriority: true },
    { id: 'n', caseNumber: 'N', title: 'T', type: 'sak', status: 'ny', dueDate: inDays(20) },
  ];
  const f = loadFunctions(FNS, {
    vars: ['WORK_WINDOW_DEFAULTS', 'BELEGG_EXCLUSION_ORDER'],
    globals: {
      cases: cs, workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 }, vacations: [],
      typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 }, isNonWorkday: () => false, medlLog: [],
    },
  });
  const b = plain(f.beleggBreakdown(60, []));
  assert.deepStrictEqual(b.excluded.prio_overdue.map((r) => r.id), ['p']);
  assert.ok(!b.excluded.later.some((r) => r.id === 'p'));
  assert.ok(!b.items.some((i) => i.id === 'p'));
  assert.strictEqual(b.busy, f.computeBelegg(60, []).busy);
});

test('«Rediger sak»: opening the dialog does not tick the box; only a date change in the dialog does, and never clears', () => {
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/js/18-events-routing-cases.js'), 'utf8');
  const open = src.slice(src.indexOf('function openModal'));
  const body = open.slice(0, open.indexOf('openBackdrop(\'modal-backdrop\')'));
  assert.ok(!/_syncModalPriorityFromDates\(/.test(body), 'openModal must not call the date sync');
  const el = (value, checked) => ({ value, checked: !!checked });
  const mk = (filing, prio, checked) => {
    const g = { fFilingDate: el(filing), fPriorityDate: el(prio), fHasPriority: el('', checked), synced: 0 };
    const f = loadFunctions(['_syncModalPriorityFromDates', 'priorityFromDates'], {
      globals: Object.assign(g, { filingDateFromInput: (v) => v || null, _syncModalBuffer: () => { g.synced++; } }),
    });
    return { f, g };
  };
  let t = mk('2026-06-01', '2025-06-01', false);
  t.f._syncModalPriorityFromDates();
  assert.strictEqual(t.g.fHasPriority.checked, true);
  t = mk('2026-06-01', '2026-06-01', true);
  t.f._syncModalPriorityFromDates();
  assert.strictEqual(t.g.fHasPriority.checked, true, 'never auto-cleared');
  t = mk('2026-06-01', '', false);
  t.f._syncModalPriorityFromDates();
  assert.strictEqual(t.g.fHasPriority.checked, false);
});

// Review round 2: the timeline band follows the real deadline, not the plan
test('timelineRange: prioLate only once the real deadline has passed (positive buffer: still late-eligible as normal work)', () => {
  const { timelineRange } = loadFunctions(['timelineRange', 'timelineBarStart', 'tlDueOffset', 'timelineSpanDays', 'workWindowDays',
    'workWindowStart', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'typeBufferFor', 'canPostpone',
    'postponedDaysFor', 'isUnassigned', 'canBeUnassigned', 'isoLocalDate', 'deadlineFor', 'opDueIsEstimate', 'opPlanDue',
    'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue', 'isSoftDeadline', 'normalizePlanRules'], {
    vars: ['MILESTONE_DAYS', 'WORK_WINDOW_DEFAULTS'],
    globals: { workWindows: { ny: 10 }, typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false, vacations: [],
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 } },
  });
  const now = new Date(2026, 11, 10, 12);
  const base = { id: 'a', caseNumber: 'A', title: 'T', type: 'sak', status: 'ny', hasPriority: true };
  // Planlagt tidligere (positiv buffer): planen er passert, fristen 2026-12-20 er ikke
  assert.strictEqual(timelineRange(Object.assign({}, base, { dueDate: '2026-12-20', caseBuffer: 15 }), now, 365, 180).prioLate, false);
  // Fristen er passert: ingen bånd
  assert.strictEqual(timelineRange(Object.assign({}, base, { dueDate: '2026-12-01', caseBuffer: -20 }), now, 365, 180).prioLate, true);
  // Uten prioritet: aldri prioLate
  assert.strictEqual(timelineRange(Object.assign({}, base, { hasPriority: false, dueDate: '2026-12-01' }), now, 365, 180).prioLate, false);
});

// ── Prio uten 3-månedersgrense ──────────────────────────────────────────────
// En Ny-sak med prioritet kan legges så tidlig du vil før fristen: verken
// 3-månedersgrensen eller taket på 90 dager gjelder. «⇄ Planlegg» bruker det
// bare når «Prio uten 3-månedersgrense» er valgt (planRules.prioNoLimit).

const weekendOnly = (d) => d.getDay() === 0 || d.getDay() === 6;
function loadMaxPrio() {
  return loadFunctions(['maxBufferFor', 'bufferLimitError', 'planEarliestStart', 'workWindowDays', 'isOpCase',
    'bufferDaysFor', 'bufferAppliesTo', 'typeBufferFor', 'canPostpone', 'hasPriorityClaim', 'isPrioritySoft'], {
    vars: ['TYPE_BUFFER_MAX'],
    globals: {
      typeBuffers: { ny: 0, viderebehandling: 0 },
      isNonWorkday: weekendOnly,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 },
      planRules: undefined,
    },
  });
}

test('maxBufferFor: a Ny case with priority has no upper limit', () => {
  const f = loadMaxPrio();
  assert.strictEqual(f.maxBufferFor(ny({ dueDate: '2028-12-14', hasPriority: true })), Infinity);
  // Uten prioritet: 3-månedersgrensen som før
  assert.strictEqual(f.maxBufferFor(ny({ dueDate: '2027-06-01' })), 81);
  // Flagget virker bare i Ny
  assert.strictEqual(f.maxBufferFor(ny({ status: 'viderebehandling', dueDate: '2027-06-01', hasPriority: true })), 90);
});

test('bufferLimitError: no limit for a Ny case with priority; the old message without it', () => {
  const f = loadMaxPrio();
  assert.strictEqual(f.bufferLimitError(ny({ dueDate: '2028-12-14', hasPriority: true }), 600), '');
  assert.match(f.bufferLimitError(ny({ dueDate: '2027-06-01' }), 82), /høyst 81 dager/);
});

test('bufferDaysFor: a large buffer counts in full with priority, and is capped again without it', () => {
  const f = loadMaxPrio();
  assert.strictEqual(f.bufferDaysFor(ny({ dueDate: '2028-12-14', caseBuffer: 600, hasPriority: true })), 600);
  // Prioritet fjernet: det lagrede tallet beholdes, men grensen gjelder igjen
  const c = ny({ dueDate: '2027-06-01', caseBuffer: 300 });
  assert.strictEqual(f.bufferDaysFor(c), 81);
  assert.strictEqual(c.caseBuffer, 300);
});

test('normalizePlanRules: prioNoLimit is off by default and only true when stored as true', () => {
  const f = loadPlan();
  assert.strictEqual(f.normalizePlanRules(null).prioNoLimit, false);
  assert.strictEqual(f.normalizePlanRules({}).prioNoLimit, false);
  assert.strictEqual(f.normalizePlanRules({ prioNoLimit: 'yes' }).prioNoLimit, false);
  assert.strictEqual(f.normalizePlanRules({ prioNoLimit: true }).prioNoLimit, true);
});

function loadPlanMax() {
  return loadFunctions(['planSchedule', 'planEarliestStart', 'planCounts', 'planTypeKey', 'normalizePlanRules', 'isSoftDeadline',
    'workWindowDays', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'maxBufferFor', 'isOpCase',
    'typeBufferFor', 'canPostpone', 'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue'], {
    vars: ['TYPE_BUFFER_MAX', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX', 'PLAN_EXTRA_DAYS'],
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
const calDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
// Frist om 1,5 år, lagt manuelt til 29. januar 2027 (innenfor horisonten)
const farPrio = (extra) => Object.assign({ id: 'p', caseNumber: 'P1', type: 'sak', status: 'ny', dueDate: '2028-06-01',
  hasPriority: true, caseBuffer: calDiff('2027-01-29', '2028-06-01') }, extra);
function planWith(f, cases, over) {
  return plain(f.planSchedule({
    cases: cases, today: TODAY, horizonDays: 90, typeFilter: ['ny', 'fristarkiv', 'viderebehandling', 'oppdrag', 'op'],
    rules: f.normalizePlanRules(Object.assign({ mode: 'early' }, over)), kept: {}, nonWorkday: weekend,
  }));
}

test('planSchedule: without «Prio uten 3-månedersgrense», a prio case placed early stays where it is', () => {
  const f = loadPlanMax();
  assert.strictEqual(planWith(f, [farPrio()], {}).changes.length, 0);
  assert.strictEqual(planWith(f, [farPrio()], { mode: 'late' }).changes.length, 0);
});

test('planSchedule: with «Prio uten 3-månedersgrense», a prio case in the horizon can move far before its deadline', () => {
  const f = loadPlanMax();
  const res = planWith(f, [farPrio()], { prioNoLimit: true });
  const ch = res.changes.find((c) => c.id === 'p');
  assert.ok(ch, 'moved');
  // «Tidlig»: vinduet starter i dag (tirs. 1. des.), 10 arbeidsdager → 14. des.
  assert.strictEqual(ch.to, '2026-12-14');
  assert.strictEqual(ch.buffer, calDiff('2026-12-14', '2028-06-01'));
  assert.ok(ch.to < f.planEarliestStart('2028-06-01'));
});

test('planSchedule: «Prio uten 3-månedersgrense» never pulls in a prio case outside the horizon or an unticked Ny', () => {
  const f = loadPlanMax();
  // Ligger på fristen (2028) — utenfor horisonten, så den hentes ikke inn
  assert.strictEqual(planWith(f, [farPrio({ caseBuffer: null })], { prioNoLimit: true }).changes.length, 0);
  // «Ny» ikke krysset av under «Kan flyttes»
  assert.strictEqual(planWith(f, [farPrio()], { prioNoLimit: true,
    movable: { ny: false, viderebehandling: true, op_avgjorelse: false } }).changes.length, 0);
});

test('planSchedule: «Prio uten 3-månedersgrense» does not touch Ny cases without priority', () => {
  const f = loadPlanMax();
  const n = { id: 'n', caseNumber: 'N', type: 'sak', status: 'ny', dueDate: '2027-06-01' };
  const res = planWith(f, [n], { prioNoLimit: true });
  const ch = res.changes.find((c) => c.id === 'n');
  // Tidligst start 1. mars 2027 som før (se AC12 i autoplan.test.js) — utenfor horisonten, så ingen endring
  assert.ok(!ch || ch.to >= '2027-03-12');
});

// ── «Planlagt ferdig» i «Rediger sak» ───────────────────────────────────────

test('plannedDateFromBuffer / bufferFromPlannedDate: calendar days between the deadline and the date', () => {
  const f = loadFunctions(['plannedDateFromBuffer', 'bufferFromPlannedDate', 'isoLocalDate', 'addDaysLocal']);
  assert.strictEqual(f.bufferFromPlannedDate('2028-12-14', '2027-06-01'), 562);
  assert.strictEqual(f.plannedDateFromBuffer('2028-12-14', 562), '2027-06-01');
  assert.strictEqual(f.bufferFromPlannedDate('2026-11-04', '2026-11-10'), -6);
  assert.strictEqual(f.plannedDateFromBuffer('2026-11-04', -6), '2026-11-10');
  // Over sommertid/vintertid
  assert.strictEqual(f.bufferFromPlannedDate('2027-04-01', '2027-03-01'), 31);
  assert.strictEqual(f.plannedDateFromBuffer('2027-11-01', 7), '2027-10-25');
  assert.strictEqual(f.plannedDateFromBuffer('', 5), '');
  assert.strictEqual(f.plannedDateFromBuffer('2027-11-01', null), '');
  assert.strictEqual(f.bufferFromPlannedDate('', '2027-01-01'), null);
});

test('modalPlannedBuffer: reads the «Planlagt ferdig» field', () => {
  const f = loadFunctions(['modalPlannedBuffer', 'bufferFromPlannedDate', 'filingDateFromInput', 'isValidDate', 'parseDate']);
  // Tomt felt: ingenting fra datofeltet, bufferfeltet gjelder
  assert.deepStrictEqual(plain(f.modalPlannedBuffer('2028-12-14', '', false)), { buffer: null, error: '' });
  assert.deepStrictEqual(plain(f.modalPlannedBuffer('2028-12-14', '2027.06.01', false)), { buffer: 562, error: '' });
  assert.match(f.modalPlannedBuffer('2028-12-14', '2027.13.01', false).error, /åååå\.mm\.dd/);
  // Etter fristen: bare der saken kan utsettes
  assert.match(f.modalPlannedBuffer('2026-11-04', '2026.11.10', false).error, /etter fristen/);
  assert.deepStrictEqual(plain(f.modalPlannedBuffer('2026-11-04', '2026.11.10', true)), { buffer: -6, error: '' });
  // Uten frist kan ingen buffer regnes ut
  assert.deepStrictEqual(plain(f.modalPlannedBuffer('', '2026.11.10', true)), { buffer: null, error: '' });
});

test('planSchedule: without the option, a prio case placed by hand before the 3-month limit stays (deadline within the plan)', () => {
  const f = loadPlanMax();
  // Frist 1. juni 2027 (innenfor planens arbeidsdager); lagt manuelt til 15. jan.
  const p = farPrio({ dueDate: '2027-06-01', caseBuffer: calDiff('2027-01-15', '2027-06-01') });
  assert.strictEqual(planWith(f, [p], {}).changes.length, 0, 'early');
  assert.strictEqual(planWith(f, [p], { mode: 'late' }).changes.length, 0, 'late');
  // Med valget på kan den flyttes (Tidlig: til i dag)
  const ch = planWith(f, [p], { prioNoLimit: true }).changes.find((c) => c.id === 'p');
  assert.ok(ch && ch.to === '2026-12-14');
});
