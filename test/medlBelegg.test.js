'use strict';
// Saker sendt til medlesing teller ikke i belegget. Når saken er sendt til
// medleser (åpen eller kommet tilbake) i den fasen den står i nå, er arbeidet
// så godt som ferdig: resten er lite og påvirker ikke belegget, planen,
// ferie-konflikten eller forfalt-båndet. Fristen er uendret.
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

function c(overrides) {
  return Object.assign({ id: 'a', caseNumber: 'NO20250001', status: 'ny', type: 'sak', title: 'T', dueDate: inDays(30) }, overrides);
}
function e(overrides) {
  return Object.assign({ id: 'm1', caseId: 'a', caseNumber: 'NO20250001', reader: 'Kari', sent: '2026-11-20', returned: null }, overrides);
}
// Saken gikk fra Fristarkiv til Viderebehandling 1. desember (svar mottatt).
const VB_HISTORY = [
  { type: 'status', date: '2026-10-01T09:00:00.000Z', from: 'ny', to: 'fristarkiv' },
  { type: 'status', date: '2026-12-01T09:00:00.000Z', from: 'fristarkiv', to: 'viderebehandling' }
];

const MEDL_FNS = ['isMedlDone', 'medlPhaseStart', 'canSendToMedleser', 'isApplication', 'isOpCase', 'isUnassigned', 'canBeUnassigned', 'isoLocalDate'];

// ── isMedlDone ──────────────────────────────────────

test('isMedlDone: a Ny case out at a medleser, or back from one, is done', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  assert.strictEqual(isMedlDone(c(), [e()]), true);
  assert.strictEqual(isMedlDone(c(), [e({ returned: '2026-11-25' })]), true);
});

test('isMedlDone: Viderebehandling sent in this round is done', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  const vb = c({ status: 'viderebehandling', history: VB_HISTORY });
  assert.strictEqual(isMedlDone(vb, [e({ sent: '2026-12-03' })]), true);
  assert.strictEqual(isMedlDone(vb, [e({ sent: '2026-12-01' })]), true);
});

test('isMedlDone: a medlesing from an earlier round does not count', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  const vb = c({ status: 'viderebehandling', history: VB_HISTORY });
  assert.strictEqual(isMedlDone(vb, [e({ sent: '2026-09-20', returned: '2026-09-25' })]), false);
});

test('isMedlDone: no medlesing, another case, or empty log is not done', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  assert.strictEqual(isMedlDone(c(), []), false);
  assert.strictEqual(isMedlDone(c(), null), false);
  assert.strictEqual(isMedlDone(c(), [e({ caseId: 'b' })]), false);
});

test('isMedlDone: Fristarkiv, Avsluttet, oppdrag, OP and unassigned cases are never done', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  assert.strictEqual(isMedlDone(c({ status: 'fristarkiv' }), [e()]), false);
  assert.strictEqual(isMedlDone(c({ status: 'avsluttet' }), [e()]), false);
  assert.strictEqual(isMedlDone(c({ type: 'oppdrag' }), [e()]), false);
  assert.strictEqual(isMedlDone(c({ type: 'op', status: 'op_formalia' }), [e()]), false);
  assert.strictEqual(isMedlDone(c({ unassigned: true }), [e()]), false);
  assert.strictEqual(isMedlDone(null, [e()]), false);
});

// ── Belegget ────────────────────────────────────────

function loadBelegg(cases) {
  return loadFunctions(
    ['computeBelegg', 'beleggCaseDays', 'countsInBelegg', 'countsAsPotentialBelegg', 'workWindowDays', 'workWindowStart', 'addDaysLocal',
     'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'].concat(MEDL_FNS),
    {
      vars: ['OVERDUE_PENALTY_WORKDAYS'],
      globals: {
        cases: cases,
        workWindows: { ny: 14, viderebehandling: 3, oppdrag: 2 },
        vacations: [],
        typeBuffers: { ny: 0, viderebehandling: 0 },
        isNonWorkday: () => false,
        opProvisionalCases: () => [],
        opPlanDue: (x) => x.dueDate,
        isOpWorkPhase: () => false,
      },
    }
  );
}

test('countsInBelegg: a case sent to medlesing does not count', () => {
  const { countsInBelegg } = loadFunctions(['countsInBelegg', 'isOpWorkPhase'].concat(MEDL_FNS));
  assert.strictEqual(countsInBelegg(c(), [e()]), false);
  assert.strictEqual(countsInBelegg(c(), [e({ returned: '2026-11-25' })]), false);
  assert.strictEqual(countsInBelegg(c(), []), true);
  // Uten logg er alt som før
  assert.strictEqual(countsInBelegg(c()), true);
});

test('computeBelegg: Ny and Viderebehandling at a medleser add nothing', () => {
  const cases = [c({ id: 'a' }), c({ id: 'b', status: 'viderebehandling', history: VB_HISTORY }), c({ id: 'k' })];
  const { computeBelegg } = loadBelegg(cases);
  const log = [e({ caseId: 'a' }), e({ id: 'm2', caseId: 'b', sent: '2026-12-03', returned: '2026-12-05' })];
  // Bare k teller: 14 dager
  assert.strictEqual(computeBelegg(70, log).busy, 14);
  assert.strictEqual(computeBelegg(70, []).busy, 14 + 3 + 14);
});

test('computeBelegg: an overdue case at a medleser gets no overdue penalty', () => {
  const cases = [c({ id: 'a', dueDate: inDays(-5) })];
  const { computeBelegg } = loadBelegg(cases);
  assert.strictEqual(computeBelegg(70, [e()]).busy, 0);
  assert.strictEqual(computeBelegg(70, []).busy, 3);
});

test('computeBelegg: an earlier round\'s medlesing leaves Viderebehandling counting', () => {
  const cases = [c({ id: 'a', status: 'viderebehandling', history: VB_HISTORY })];
  const { computeBelegg } = loadBelegg(cases);
  assert.strictEqual(computeBelegg(70, [e({ sent: '2026-09-20', returned: '2026-09-25' })]).busy, 3);
});

// ── Planlegg ────────────────────────────────────────

test('planCounts: a case sent to medlesing takes no time in the plan; oppdrag still does', () => {
  const { planCounts } = loadFunctions(['planCounts', 'isOpWorkPhase'].concat(MEDL_FNS));
  assert.strictEqual(planCounts(c(), [e()]), false);
  assert.strictEqual(planCounts(c(), []), true);
  assert.strictEqual(planCounts(c()), true);
  assert.strictEqual(planCounts(c({ type: 'oppdrag' }), [e()]), true);
});

// ── Ferie ───────────────────────────────────────────

test('periodOverlapsVacation: a case sent to medlesing has no vacation conflict', () => {
  const { periodOverlapsVacation } = loadFunctions(
    ['periodOverlapsVacation', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor',
     'workWindowDays', 'workWindowStart', 'addDaysLocal', 'isOpWaitPhase'].concat(MEDL_FNS),
    { globals: { workWindows: { ny: 14 }, typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false,
      vacations: [{ from: '2026-12-10', to: '2026-12-12' }] } }
  );
  const k = c({ dueDate: '2026-12-14' });
  assert.strictEqual(periodOverlapsVacation(k), true);
  assert.strictEqual(periodOverlapsVacation(k, []), true);
  assert.strictEqual(periodOverlapsVacation(k, [e()]), false);
});

// ── Forfalt-båndet ──────────────────────────────────

test('timelineOverdueBands: no band for a case sent to medlesing', () => {
  const { timelineOverdueBands } = loadFunctions(['timelineOverdueBands']);
  const base = { id: 'a', caseNumber: 'A', isOppdrag: false, unassigned: false, status: 'ny', isOverdue: true, planOverdue: true };
  const done = Object.assign({}, base, { id: 'b', medlDone: true });
  assert.deepStrictEqual(plain(timelineOverdueBands([base, done], [0, 1, 2])).map((b) => b.id), ['a']);
});

// ── Saker uten loggoppføring for statusen ───────────
// Viderebehandling der byttet mangler i historikken (gamle eller importerte
// data): appen vet ikke når runden startet. Bare en medlesing som er ute nå
// teller; en som er kommet tilbake kan være fra en tidligere runde.

test('isMedlDone: Viderebehandling without its history entry counts only an open medlesing', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  const vb = c({ status: 'viderebehandling', history: [VB_HISTORY[0]] });
  assert.strictEqual(isMedlDone(vb, [e({ sent: '2026-09-20', returned: '2026-09-25' })]), false);
  assert.strictEqual(isMedlDone(vb, [e({ sent: '2026-12-03' })]), true);
  assert.strictEqual(isMedlDone(c({ status: 'viderebehandling' }), [e({ returned: '2026-11-25' })]), false);
});

test('isMedlDone: Ny without history still counts a returned medlesing (Ny has no earlier round)', () => {
  const { isMedlDone } = loadFunctions(MEDL_FNS);
  assert.strictEqual(isMedlDone(c({ status: 'ny' }), [e({ returned: '2026-11-25' })]), true);
});
