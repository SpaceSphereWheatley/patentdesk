'use strict';
// OP-saker: oppgavelista (sjekklisten + milepælene), «Nå» / «Venter på» og
// OP-kortet på Hjem. Se src/js/04a-op-cases.js (opTaskGroups, opNextTask …).
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));
const weekend = (d) => d.getDay() === 0 || d.getDay() === 6;

function load(extra) {
  return loadFunctions([
    'opTaskGroups', 'opNextTask', 'opTasksHtml', 'opNextLineHtml', 'opHomeRows', 'opHomeHtml', '_opMilestoneDue', '_opDaysTo', '_opDaysBadgeHtml',
    'normalizeOp', 'normalizeOpDate', 'normalizeOpText', 'opSuggestedDue', 'checklistOpenKey', 'esc', 'toDisplay',
    'isValidDate', 'parseDate', 'sanitizeText', 'trackHtml', '_trkIcon', 'opTrack', 'currentTrackSlot', 'caseTrack',
  ], Object.assign({
    vars: ['OP_OUTCOMES', 'OP_DATE_FIELDS', 'OP_TEXT_FIELDS', 'OP_TEXT_MAX', 'OP_MAX_OPPONENTS',
      'OP_MILESTONES', 'OP_WAIT_TEXT', 'OP_CHECKLIST_DEFAULT', 'TRK_ICONS', 'TRK_STATE_TEXT'],
    globals: { opPlan: { formaliaDays: 1, replyDays: 112 }, isNonWorkday: weekend },
  }, extra || {}));
}

function opCase(status, op, more) {
  return Object.assign({ id: 'o1', caseNumber: 'OP 2026/00123', type: 'op', status: status,
    dueDate: '2026-12-13', title: '', op: op || {} }, more || {});
}
const TODAY = '2026-12-10';
// En sak i Oppstart: svar mottatt 03.12., møtet innen 13.12.
const OPPSTART = opCase('op_oppstart', { received: '2026-06-15', replyDue: '2026-10-07', replyKind: 'svar', replyDate: '2026-12-03' });

function tasksOf(groups, status) { return groups.find((g) => g.status === status).tasks; }

// ── 1. Gruppene ───────────────────────────────────
test('AC1: one group per phase, in phase order; past = done, current, later', () => {
  const { opTaskGroups, OP_CHECKLIST_DEFAULT } = load();
  const g = plain(opTaskGroups(OPPSTART, {}, OP_CHECKLIST_DEFAULT));
  assert.deepStrictEqual(g.map((x) => x.status), ['op_formalia', 'op_svar', 'op_oppstart', 'op_skrift', 'op_avgjorelse']);
  assert.deepStrictEqual(g.map((x) => x.state), ['past', 'past', 'current', 'later', 'later']);
  assert.deepStrictEqual(g.map((x) => x.label), ['Formalia', 'Venter på svar', 'Oppstart', 'Skriftveksling', 'Avgjørelse']);
});

test('AC2: checklist items and milestones are merged; the meeting milestone sits after «innkalt»', () => {
  const { opTaskGroups, OP_CHECKLIST_DEFAULT } = load();
  const t = plain(tasksOf(opTaskGroups(OPPSTART, {}, OP_CHECKLIST_DEFAULT), 'op_oppstart'));
  assert.deepStrictEqual(t.map((x) => x.kind + ':' + x.id), ['item:op-innkalt', 'ms:meetingDate', 'item:op-mote-sant']);
  assert.strictEqual(t[1].label, 'Oppstartsmøte holdt');
  assert.strictEqual(t[1].date, '2026-12-13');
  assert.strictEqual(t[1].dateIsDue, true);
});

test('AC3: a milestone is done when its date is set, or when the phase it ends has passed', () => {
  const { opTaskGroups, OP_CHECKLIST_DEFAULT } = load();
  const g = plain(opTaskGroups(OPPSTART, {}, OP_CHECKLIST_DEFAULT));
  const svar = tasksOf(g, 'op_svar').find((x) => x.id === 'replyDate');
  assert.strictEqual(svar.done, true);
  assert.strictEqual(svar.date, '2026-12-03');
  assert.strictEqual(svar.dateIsDue, false);
  // Fasen er passert uten dato: milepælen er likevel gjort
  const skrift = opCase('op_avgjorelse', { received: '2026-01-10' });
  const n = tasksOf(plain(opTaskGroups(skrift, {}, OP_CHECKLIST_DEFAULT)), 'op_skrift').find((x) => x.id === 'noticeDate');
  assert.strictEqual(n.done, true);
  // Møtedato satt i Oppstart: gjort, med møtedatoen
  const held = opCase('op_oppstart', Object.assign({}, OPPSTART.op, { meetingDate: '2026-12-09' }));
  const m = tasksOf(plain(opTaskGroups(held, {}, OP_CHECKLIST_DEFAULT)), 'op_oppstart').find((x) => x.id === 'meetingDate');
  assert.deepStrictEqual([m.done, m.date, m.dateIsDue], [true, '2026-12-09', false]);
});

test('AC4: existing checklist ticks are kept; the «varsel» item becomes the milestone (not listed twice)', () => {
  const { opTaskGroups, OP_CHECKLIST_DEFAULT } = load();
  const g = plain(opTaskGroups(OPPSTART, { 'op-formkrav': true, 'op-innkalt': true, 'op-varsel': true }, OP_CHECKLIST_DEFAULT));
  assert.strictEqual(tasksOf(g, 'op_formalia').find((x) => x.id === 'op-formkrav').done, true);
  assert.strictEqual(tasksOf(g, 'op_oppstart').find((x) => x.id === 'op-innkalt').done, true);
  const all = g.reduce((a, x) => a.concat(x.tasks), []);
  assert.strictEqual(all.filter((x) => x.id === 'op-varsel').length, 0);
  // Et gammelt kryss på «varsel» teller som milepælen
  assert.strictEqual(tasksOf(g, 'op_skrift').find((x) => x.id === 'noticeDate').done, true);
});

test('AC5: estimates are marked; control deadline (a) appears only after an unanswered deadline', () => {
  const { opTaskGroups, OP_CHECKLIST_DEFAULT } = load();
  const svar = opCase('op_svar', { received: '2026-10-20' }, { dueDate: '2027-02-09' });
  const g = plain(opTaskGroups(svar, {}, OP_CHECKLIST_DEFAULT));
  const r = tasksOf(g, 'op_svar').find((x) => x.id === 'replyDate');
  assert.deepStrictEqual([r.date, r.est], ['2027-02-09', true]);
  const sent = tasksOf(g, 'op_avgjorelse').find((x) => x.id === 'sentDate');
  assert.strictEqual(sent.est, true);
  assert.ok(!tasksOf(g, 'op_avgjorelse').some((x) => x.id === 'decisionDate'));
  const lapsed = opCase('op_skrift', { received: '2026-01-10', replyDue: '2026-05-01', replyKind: 'utlopt' });
  const a = tasksOf(plain(opTaskGroups(lapsed, {}, OP_CHECKLIST_DEFAULT)), 'op_avgjorelse').find((x) => x.id === 'decisionDate');
  assert.deepStrictEqual([a.date, a.est, a.done], ['2026-08-01', false, false]);
});

test('AC2: a custom template keeps working: unknown groups at the end, a missing anchor puts the milestone last', () => {
  const { opTaskGroups } = load();
  const tpl = [{ phase: 'oppstart', items: [{ id: 'x1', label: 'Eget punkt' }] }, { phase: 'Diverse', items: [{ id: 'x2', label: 'Annet' }] }];
  const g = plain(opTaskGroups(OPPSTART, { x2: true }, tpl));
  assert.deepStrictEqual(tasksOf(g, 'op_oppstart').map((x) => x.id), ['x1', 'meetingDate']);
  const extra = g[g.length - 1];
  assert.deepStrictEqual([extra.status, extra.label, extra.state, extra.tasks[0].done], [null, 'Diverse', 'other', true]);
  assert.deepStrictEqual(plain(opTaskGroups(OPPSTART, {}, null)).length, 5);
});

test('AC1: closed case: every phase is past; not an OP case: empty', () => {
  const { opTaskGroups, OP_CHECKLIST_DEFAULT } = load();
  const g = plain(opTaskGroups(opCase('avsluttet', { received: '2026-01-10' }), {}, OP_CHECKLIST_DEFAULT));
  assert.ok(g.every((x) => x.state === 'past'));
  assert.ok(tasksOf(g, 'op_avgjorelse').find((x) => x.id === 'sentDate').done);
  assert.deepStrictEqual(plain(opTaskGroups({ type: 'sak', status: 'ny' }, {}, OP_CHECKLIST_DEFAULT)), []);
});

// ── 2. «Nå» og «Venter på» ────────────────────────
test('AC6: work phase: «Nå» is the first open task in the phase, with the phase deadline', () => {
  const { opNextTask, OP_CHECKLIST_DEFAULT } = load();
  const n = plain(opNextTask(OPPSTART, {}, OP_CHECKLIST_DEFAULT));
  assert.deepStrictEqual(n, { kind: 'now', text: '2./3. voterende og patentjurist innkalt', also: '', due: '2026-12-13', est: false });
  const n2 = plain(opNextTask(OPPSTART, { 'op-innkalt': true }, OP_CHECKLIST_DEFAULT));
  assert.strictEqual(n2.text, 'Oppstartsmøte holdt');
});

test('AC6: all tasks of a work phase done: «Nå» is the step forward', () => {
  const { opNextTask, OP_CHECKLIST_DEFAULT } = load();
  const held = opCase('op_oppstart', Object.assign({}, OPPSTART.op, { meetingDate: '2026-12-09' }));
  const n = plain(opNextTask(held, { 'op-innkalt': true, 'op-mote-sant': true }, OP_CHECKLIST_DEFAULT));
  assert.strictEqual(n.kind, 'now');
  assert.strictEqual(n.text, 'Før saken videre: Oppstartsmøte holdt');
});

test('AC7: wait phases say what you wait for, plus an open checklist item if any', () => {
  const { opNextTask, OP_CHECKLIST_DEFAULT } = load();
  const svar = opCase('op_svar', { received: '2026-10-20' }, { dueDate: '2027-02-09' });
  const n = plain(opNextTask(svar, {}, OP_CHECKLIST_DEFAULT));
  assert.deepStrictEqual(n, { kind: 'wait', text: 'svar fra patenthaver', also: 'Fordelt av Driftsforum, utvalg avklart', due: '2027-02-09', est: true });
  const n2 = plain(opNextTask(svar, { 'op-fordelt': true, 'op-fristutlop': true }, OP_CHECKLIST_DEFAULT));
  assert.strictEqual(n2.also, '');
  const sk = plain(opNextTask(opCase('op_skrift', { received: '2026-01-10' }, { dueDate: '' }), {}, OP_CHECKLIST_DEFAULT));
  assert.deepStrictEqual([sk.kind, sk.text, sk.due], ['wait', 'partene (skriftveksling)', '']);
});

test('AC8: closed or non-OP cases have no next task', () => {
  const { opNextTask, OP_CHECKLIST_DEFAULT } = load();
  assert.strictEqual(opNextTask(opCase('avsluttet', {}), {}, OP_CHECKLIST_DEFAULT), null);
  assert.strictEqual(opNextTask({ type: 'sak', status: 'ny' }, {}, OP_CHECKLIST_DEFAULT), null);
  assert.strictEqual(opNextTask(null, {}, OP_CHECKLIST_DEFAULT), null);
});

// ── 3. HTML ───────────────────────────────────────
test('AC9: the tasks card: «Nå» box, past phases folded, checkboxes only for items, text escaped', () => {
  const { opTasksHtml, OP_CHECKLIST_DEFAULT } = load();
  const html = opTasksHtml(OPPSTART, { 'op-formkrav': true }, OP_CHECKLIST_DEFAULT, TODAY);
  assert.match(html, /class="op-task-now"/);
  assert.match(html, /2\.\/3\. voterende og patentjurist innkalt/);
  assert.match(html, /<details class="op-task-group is-past"/);
  assert.match(html, /<section class="op-task-group is-current"/);
  // Avkryssing bruker de samme feltene som sjekklisten (CHECKLIST_TOGGLE)
  assert.match(html, /class="sak-checkbox" data-item-id="op-formkrav" checked/);
  assert.doesNotMatch(html, /data-item-id="meetingDate"/);
  assert.match(html, /2026\.12\.13/);
  const evil = opTasksHtml(OPPSTART, {}, [{ phase: 'Oppstart', items: [{ id: 'e1', label: '<img src=x onerror=alert(1)>' }] }], TODAY);
  assert.doesNotMatch(evil, /<img/);
  assert.match(evil, /&lt;img/);
  assert.strictEqual(opTasksHtml({ type: 'sak' }, {}, OP_CHECKLIST_DEFAULT, TODAY), '');
});

test('AC7: a wait phase card says «Venter på» with a dashed (theirs) badge', () => {
  const { opTasksHtml, OP_CHECKLIST_DEFAULT } = load();
  const html = opTasksHtml(opCase('op_svar', { received: '2026-10-20' }, { dueDate: '2027-02-09' }), {}, OP_CHECKLIST_DEFAULT, TODAY);
  assert.match(html, /Venter på/);
  assert.match(html, /svar fra patenthaver/);
  assert.match(html, /days-badge theirs/);
  assert.match(html, /anslag/);
});

test('AC10: the list line: «Nå: …» or «Venter på: …»; nothing for a closed case', () => {
  const { opNextLineHtml, OP_CHECKLIST_DEFAULT } = load();
  assert.match(opNextLineHtml(OPPSTART, {}, OP_CHECKLIST_DEFAULT), /<b>Nå:<\/b> 2\.\/3\. voterende og patentjurist innkalt/);
  assert.match(opNextLineHtml(opCase('op_svar', { received: '2026-10-20' }, { dueDate: '2027-02-09' }), {}, OP_CHECKLIST_DEFAULT),
    /op-next-wait.*Venter på: svar fra patenthaver · frist 2027\.02\.09/);
  assert.strictEqual(opNextLineHtml(opCase('avsluttet', {}), {}, OP_CHECKLIST_DEFAULT), '');
});

// ── 4. Hjem ───────────────────────────────────────
test('AC11: Home rows: active OP cases only, work phases first by deadline, then waiting', () => {
  const { opHomeRows, OP_CHECKLIST_DEFAULT } = load();
  const list = [
    opCase('op_svar', { received: '2026-10-20' }, { id: 'w', dueDate: '2027-02-09' }),
    opCase('op_avgjorelse', { received: '2026-01-10' }, { id: 'b', dueDate: '2027-01-19' }),
    Object.assign({}, OPPSTART, { id: 'a' }),
    opCase('avsluttet', {}, { id: 'x' }),
    { id: 's', type: 'sak', status: 'ny', dueDate: '2026-12-11' },
    opCase('op_skrift', { received: '2026-01-10' }, { id: 'k', dueDate: '' }),
  ];
  const rows = plain(opHomeRows(list, () => ({}), OP_CHECKLIST_DEFAULT));
  assert.deepStrictEqual(rows.map((r) => r.c.id), ['a', 'b', 'w', 'k']);
  assert.deepStrictEqual(rows.map((r) => r.next.kind), ['now', 'now', 'wait', 'wait']);
  assert.deepStrictEqual(plain(opHomeRows([], () => ({}), OP_CHECKLIST_DEFAULT)), []);
});

test('AC11/12: Home card HTML: rows carry data-id (timeline link, click to open), two sections, escaped', () => {
  const { opHomeHtml, opHomeRows, OP_CHECKLIST_DEFAULT } = load();
  const list = [Object.assign({}, OPPSTART, { id: 'a' }),
    opCase('op_svar', { received: '2026-10-20' }, { id: 'w', caseNumber: 'OP 2026/<b>', dueDate: '2027-02-09' })];
  const html = opHomeHtml(opHomeRows(list, () => ({}), OP_CHECKLIST_DEFAULT), TODAY);
  assert.match(html, /class="home-op-row" data-id="a"/);
  assert.match(html, /class="home-op-row is-wait" data-id="w"/);
  assert.match(html, /Din tur/);
  assert.match(html, /Venter/);
  assert.match(html, /3d/);
  assert.doesNotMatch(html, /OP 2026\/<b>/);
  assert.strictEqual(opHomeHtml([], TODAY), '');
});

test('Home card rows start with the mini track (phase label + chevrons) before the days badge, like the deadline list', () => {
  const { opHomeHtml, opHomeRows, OP_CHECKLIST_DEFAULT } = load();
  const html = opHomeHtml(opHomeRows([Object.assign({}, OPPSTART, { id: 'a' })], () => ({}), OP_CHECKLIST_DEFAULT), TODAY);
  const row = html.slice(html.indexOf('class="home-op-row"'));
  assert.ok(row.indexOf('class="trk-mini"') !== -1, 'row has the mini track');
  assert.ok(row.indexOf('class="trk-mini"') < row.indexOf('class="days-badge'), 'track before the days badge');
  assert.match(row, /trk-mini-label trk-active">Oppstart</);
  assert.strictEqual((row.match(/trk-mini-seg /g) || []).length, 5);
  assert.doesNotMatch(html, /home-op-ph/, 'phase label is not repeated on the right');
});

test('review: a passed deadline in a wait phase is red, like Fristarkiv (theirs-overdue)', () => {
  const { _opDaysBadgeHtml } = load();
  assert.match(_opDaysBadgeHtml('2026-12-05', true, TODAY), /class="days-badge theirs theirs-overdue">5d forfalt/);
  assert.match(_opDaysBadgeHtml('2026-12-15', true, TODAY), /class="days-badge theirs">5d/);
  assert.match(_opDaysBadgeHtml('2026-12-05', false, TODAY), /class="days-badge overdue">5d forfalt/);
});
