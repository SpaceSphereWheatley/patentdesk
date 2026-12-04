'use strict';
// Utført arbeid i tidslinjens fortid: vinduene som historikken gir
// (brev sendt, avsluttet, oppdrag fullført, OP-fase utført).
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Helg er fri; 2026-11-20 (fredag) er en «ferie»-dag i testene
const nonWorkday = (d) => d.getDay() === 0 || d.getDay() === 6 || isoDate(d) === '2026-11-20';
function isoDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const F = loadFunctions([
  'historyEntryDate', 'historyWorkPeriods', 'historyNowText', 'timelineHistoryRanges', 'historyBarInfo', 'historyBarLabel',
  'timelineRowPriority', 'assignTimelineRows', 'timelineOverdueBands', 'timelineLeadDays',
  'workWindowStart', 'workWindowDays', 'tlDueOffset', 'isoLocalDate',
  'isOpCase', 'opPhase', 'opPhaseIndex', 'opPhaseLabel',
], {
  vars: ['OP_PHASES', 'WORK_WINDOW_DEFAULTS', 'STATUS_CONFIG'],
  globals: {
    isNonWorkday: nonWorkday,
    workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
  },
});

// Arrayene kommer fra harnessens egen kontekst; sammenlign innholdet
const same = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

const st = (date, from, to, extra) => Object.assign({ type: 'status', date, from, to }, extra);
const created = (date) => ({ type: 'status', date, from: null, to: 'ny' });

// ── historyEntryDate ────────────────────────────────────────────────────────

test('historyEntryDate gives the local date of a timestamp, and accepts a plain date', () => {
  // 23:30 UTC 24. nov er 25. nov i norsk tid
  assert.strictEqual(F.historyEntryDate({ date: '2026-11-24T23:30:00.000Z' }), '2026-11-25');
  assert.strictEqual(F.historyEntryDate({ date: '2026-11-25' }), '2026-11-25');
  assert.strictEqual(F.historyEntryDate({ date: 'tull' }), null);
  assert.strictEqual(F.historyEntryDate({}), null);
  assert.strictEqual(F.historyEntryDate(null), null);
});

// ── historyWorkPeriods ──────────────────────────────────────────────────────

test('a letter sent from Ny is round 1, from Viderebehandling round 2', () => {
  const c = { id: 'a', type: 'sak', status: 'fristarkiv', history: [
    created('2026-09-01T08:00:00.000Z'),
    st('2026-10-01T10:00:00.000Z', 'ny', 'fristarkiv'),
    st('2026-10-20T10:00:00.000Z', 'fristarkiv', 'viderebehandling'),
    st('2026-11-25T10:00:00.000Z', 'viderebehandling', 'fristarkiv'),
  ] };
  same(F.historyWorkPeriods(c), [
    { end: '2026-10-01', from: 'ny', kind: 'sent', round: 1, days: 10 },
    { end: '2026-11-25', from: 'viderebehandling', kind: 'sent', round: 2, days: 3 },
  ]);
});

test('closing directly from Ny or Viderebehandling is a closed period', () => {
  const c = { id: 'a', type: 'sak', status: 'avsluttet', history: [
    created('2026-09-01T08:00:00.000Z'),
    st('2026-10-01T10:00:00.000Z', 'ny', 'avsluttet'),
  ] };
  const p = F.historyWorkPeriods(c);
  assert.strictEqual(p.length, 1);
  assert.strictEqual(p[0].kind, 'closed');
  assert.strictEqual(p[0].days, 10);
});

test('closing from Fristarkiv is no work period — the work was the letter', () => {
  const c = { id: 'a', type: 'sak', status: 'avsluttet', history: [
    st('2026-10-01T10:00:00.000Z', 'ny', 'fristarkiv'),
    st('2026-11-01T10:00:00.000Z', 'fristarkiv', 'avsluttet'),
  ] };
  same(F.historyWorkPeriods(c).map((p) => p.kind), ['sent']);
});

test('a correction back from Fristarkiv to Ny removes the last letter, like lettersSent', () => {
  const c = { id: 'a', type: 'sak', status: 'fristarkiv', history: [
    st('2026-10-01T10:00:00.000Z', 'ny', 'fristarkiv'),
    st('2026-10-01T10:05:00.000Z', 'fristarkiv', 'ny'),
    st('2026-10-03T10:00:00.000Z', 'ny', 'fristarkiv'),
  ] };
  const p = F.historyWorkPeriods(c);
  assert.strictEqual(p.length, 1);
  assert.strictEqual(p[0].end, '2026-10-03');
  assert.strictEqual(p[0].round, 1);
});

test('an oppdrag completed uses its own duration', () => {
  const c = { id: 'o', type: 'oppdrag', status: 'avsluttet', duration: 4, history: [
    created('2026-11-01T08:00:00.000Z'),
    st('2026-11-12T12:00:00.000Z', 'ny', 'avsluttet'),
  ] };
  same(F.historyWorkPeriods(c), [
    { end: '2026-11-12', from: 'ny', kind: 'done', round: null, days: 4 },
  ]);
});

test('an OP case gives a period for each work phase it leaves, not the wait phases', () => {
  const c = { id: 'p', type: 'op', status: 'avsluttet', history: [
    { type: 'status', date: '2026-08-01T08:00:00.000Z', from: null, to: 'op_formalia' },
    st('2026-08-02T10:00:00.000Z', 'op_formalia', 'op_svar'),
    st('2026-10-01T10:00:00.000Z', 'op_svar', 'op_oppstart'),
    st('2026-10-08T10:00:00.000Z', 'op_oppstart', 'op_skrift'),
    st('2026-11-01T10:00:00.000Z', 'op_skrift', 'op_avgjorelse'),
    st('2026-11-27T10:00:00.000Z', 'op_avgjorelse', 'avsluttet'),
  ] };
  same(F.historyWorkPeriods(c).map((p) => [p.kind, p.from, p.days]), [
    ['phase', 'op_formalia', 1], ['phase', 'op_oppstart', 1], ['phase', 'op_avgjorelse', 10],
  ]);
});

test('an OP phase moved backwards is no work period', () => {
  const c = { id: 'p', type: 'op', status: 'op_formalia', history: [
    st('2026-10-08T10:00:00.000Z', 'op_oppstart', 'op_formalia'),
  ] };
  same(F.historyWorkPeriods(c), []);
});

test('no history, only «opprettet», a frist change or bad entries give no periods', () => {
  same(F.historyWorkPeriods({ type: 'sak', status: 'ny' }), []);
  same(F.historyWorkPeriods({ type: 'sak', status: 'ny', history: [created('2026-09-01T08:00:00.000Z')] }), []);
  same(F.historyWorkPeriods({ type: 'sak', status: 'ny', history: [
    { type: 'frist', date: '2026-10-01T08:00:00.000Z', from: '2026-10-10', to: '2026-10-20' },
    null, 'tull', { type: 'status', date: 'tull', from: 'ny', to: 'fristarkiv' },
    { status: 'ny', date: '2026-09-01T08:00:00.000Z' },
  ] }), []);
  same(F.historyWorkPeriods(null), []);
});

// ── timelineHistoryRanges ───────────────────────────────────────────────────

const NOW = new Date('2026-12-03T09:00:00');

test('the window ends on the day it was sent and counts workdays back from it', () => {
  // Sendt fredag 27. nov, 3 arbeidsdager (VB): 25., 26., 27. nov
  const c = { id: 'a', caseNumber: '26/1', title: 'T', type: 'sak', status: 'fristarkiv', history: [
    st('2026-11-20T10:00:00.000Z', 'fristarkiv', 'viderebehandling'),
    st('2026-11-27T10:00:00.000Z', 'viderebehandling', 'fristarkiv'),
  ] };
  const [r] = F.timelineHistoryRanges([c], NOW, 180);
  assert.strictEqual(r.isHistory, true);
  assert.strictEqual(r.windowStart, '2026-11-25');
  assert.strictEqual(r.effDue, '2026-11-27');
  assert.strictEqual(r.end, F.tlDueOffset('2026-11-27', NOW));
  assert.strictEqual(r.start, F.tlDueOffset('2026-11-25', NOW) - 1);
  assert.strictEqual(r.isOverdue, false);
  assert.strictEqual(r.canBuffer, false);
  assert.strictEqual(r.id, 'a');
});

test('weekends, holidays and vacation are skipped when counting back', () => {
  // Sendt mandag 23. nov, 3 arbeidsdager: 23. nov, (helg), (ferie 20.), 19., 18. nov
  const c = { id: 'a', caseNumber: '26/1', type: 'sak', status: 'fristarkiv', history: [
    st('2026-11-15T10:00:00.000Z', 'fristarkiv', 'viderebehandling'),
    st('2026-11-23T10:00:00.000Z', 'viderebehandling', 'fristarkiv'),
  ] };
  assert.strictEqual(F.timelineHistoryRanges([c], NOW, 180)[0].windowStart, '2026-11-18');
});

test('closed cases are included, and windows older than the past window are left out', () => {
  const c = { id: 'a', caseNumber: '26/1', type: 'sak', status: 'avsluttet', history: [
    st('2026-03-01T10:00:00.000Z', 'ny', 'fristarkiv'),       // > 180 dager siden
    st('2026-10-01T10:00:00.000Z', 'fristarkiv', 'viderebehandling'),
    st('2026-10-05T10:00:00.000Z', 'viderebehandling', 'avsluttet'),
  ] };
  const rs = F.timelineHistoryRanges([c], NOW, 180);
  same(rs.map((r) => r.kind), ['closed']);
});

test('a window starting before the past window is clipped to it', () => {
  const c = { id: 'a', caseNumber: '26/1', type: 'sak', status: 'fristarkiv', history: [
    st('2026-06-08T10:00:00.000Z', 'ny', 'fristarkiv'),
  ] };
  const [r] = F.timelineHistoryRanges([c], NOW, 180);
  assert.strictEqual(r.start, -180);
  assert.ok(r.end > -180);
});

test('the round is shown only when the case has more than one letter', () => {
  const one = { id: 'a', caseNumber: '26/1', type: 'sak', status: 'fristarkiv', history: [
    st('2026-11-02T10:00:00.000Z', 'ny', 'fristarkiv'),
  ] };
  const two = { id: 'b', caseNumber: '26/2', type: 'sak', status: 'fristarkiv', history: [
    st('2026-10-01T10:00:00.000Z', 'ny', 'fristarkiv'),
    st('2026-10-20T10:00:00.000Z', 'fristarkiv', 'viderebehandling'),
    st('2026-11-02T10:00:00.000Z', 'viderebehandling', 'fristarkiv'),
  ] };
  const rs = F.timelineHistoryRanges([one, two], NOW, 180);
  same(rs.map((r) => r.label), ['26/1', '26/2 · R1', '26/2 · R2']);
});

test('no cases or no history give no ranges', () => {
  same(F.timelineHistoryRanges([], NOW, 180), []);
  same(F.timelineHistoryRanges(null, NOW, 180), []);
  same(F.timelineHistoryRanges([{ id: 'a', type: 'sak', status: 'ny' }], NOW, 180), []);
});

// ── Rader, forfalt og utsnitt ───────────────────────────────────────────────

test('history bars go below open cases, even below Fristarkiv', () => {
  const ranges = [
    { start: -20, end: -5, isHistory: true },
    { start: -10, end: 5, status: 'fristarkiv' },
    { start: -10, end: 5, status: 'ny' },
  ];
  const rows = F.assignTimelineRows(ranges).ranges.map((r) => r.row);
  same(rows, [2, 1, 0]);
});

test('history bars never give an overdue band or move the opening view', () => {
  const h = { start: -20, end: -5, isHistory: true, isOverdue: false, planOverdue: false, status: 'ny', id: 'a' };
  same(F.timelineOverdueBands([h], [0, 1]), []);
  assert.strictEqual(F.timelineLeadDays([h], 14), 0);
});

// ── Popup og etikett ────────────────────────────────────────────────────────

test('historyBarInfo says what was done and when', () => {
  assert.strictEqual(F.historyBarInfo({ kind: 'sent', round: 1, effDue: '2026-11-25' }), 'Brev sendt 25.11.2026 (runde 1)');
  assert.strictEqual(F.historyBarInfo({ kind: 'closed', effDue: '2026-11-25' }), 'Avsluttet 25.11.2026');
  assert.strictEqual(F.historyBarInfo({ kind: 'done', effDue: '2026-11-25' }), 'Fullført 25.11.2026');
  assert.strictEqual(F.historyBarInfo({ kind: 'phase', from: 'op_oppstart', effDue: '2026-11-25' }), 'Oppstart fullført 25.11.2026');
});

test('historyBarLabel adds the round only when asked', () => {
  assert.strictEqual(F.historyBarLabel('26/1', 2, true), '26/1 · R2');
  assert.strictEqual(F.historyBarLabel('26/1', 1, false), '26/1');
  assert.strictEqual(F.historyBarLabel('26/1', null, true), '26/1');
});

test('historyNowText says where the case is now, but not «avsluttet» twice', () => {
  assert.strictEqual(F.historyNowText({ type: 'sak', status: 'fristarkiv' }, 'sent'), ' · nå i Fristarkiv');
  assert.strictEqual(F.historyNowText({ type: 'sak', status: 'viderebehandling' }, 'sent'), ' · nå i Viderebehandling');
  assert.strictEqual(F.historyNowText({ type: 'sak', status: 'avsluttet' }, 'sent'), ' · saken er avsluttet');
  assert.strictEqual(F.historyNowText({ type: 'sak', status: 'avsluttet' }, 'closed'), '');
  assert.strictEqual(F.historyNowText({ type: 'oppdrag', status: 'avsluttet' }, 'done'), '');
  assert.strictEqual(F.historyNowText({ type: 'op', status: 'op_skrift' }, 'phase'), ' · nå i Skriftveksling');
  assert.strictEqual(F.historyNowText(null, 'sent'), '');
});

test('a window dated after today (a mistyped date) is left out', () => {
  const c = { id: 'a', caseNumber: '26/1', type: 'sak', status: 'fristarkiv', history: [
    st('2027-11-25T10:00:00.000Z', 'ny', 'fristarkiv'),
  ] };
  same(F.timelineHistoryRanges([c], NOW, 180), []);
  // I dag teller med
  const t = { id: 'b', caseNumber: '26/2', type: 'sak', status: 'fristarkiv', history: [
    st('2026-12-03T08:00:00.000Z', 'ny', 'fristarkiv'),
  ] };
  assert.strictEqual(F.timelineHistoryRanges([t], NOW, 180).length, 1);
});
