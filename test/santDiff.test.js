'use strict';
// «Sjekk mot SANT» (src/js/19b-sant-diff.js). The SANT copy format is not known
// yet, so the adapter (parseSantOverview) is a stub that rejects all text. The
// diff engine, apply and rendering work on rows { caseNo, dueDate, status,
// title, kind } and are tested here directly. Dates are fixed.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'parseSantOverview', 'santCnKey', 'santNormTitle', '_santHas', 'santDiff', 'santApplyPatch',
  'santCountChecked', 'santDiffHtml', 'santRefreshView', '_santStatusPill', '_santCaseCell',
  'appendHistory', 'isValidDate', 'parseDate', 'sanitizeText', 'esc', 'toDisplay', 'daysBetweenIso', '_santDateKey',
  'deadlineFor', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'typeBufferFor',
  'canPostpone', 'postponedDaysFor', 'isUnassigned', 'canBeUnassigned',
], { vars: ['STATUS_CONFIG', 'SANT_FORMAT_UNSUPPORTED'],
  globals: { typeBuffers: { ny: 0, viderebehandling: 0 }, planRules: { soft: { ny: false, viderebehandling: true } },
    isNonWorkday: (d) => [0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay()), vacations: [] } });
const plain = (x) => JSON.parse(JSON.stringify(x));
const TODAY = '2026-12-08';

function row(caseNo, o) { return Object.assign({ caseNo: caseNo, dueDate: '2027-05-25', title: 'Title of ' + caseNo }, o || {}); }
function mk(o) {
  return Object.assign({ id: 'id_' + o.caseNumber, type: 'sak', status: 'ny', title: 'Title of ' + o.caseNumber,
    dueDate: '2027-05-25', history: [] }, o);
}
function diff(rows, cases) { return F.santDiff(rows, cases, TODAY); }

// ── Adapter (stub) ────────────────────────────────
test('parseSantOverview is a stub: empty is empty, any text is rejected with a message', () => {
  assert.strictEqual(F.parseSantOverview('').empty, true);
  assert.strictEqual(F.parseSantOverview('  \n ').empty, true);
  for (const t of ['20261406\nPat. Upri 7mnd\n25.05.2027', '20261406\tTitle\t25.05.2027', '<b>x</b>']) {
    const r = F.parseSantOverview(t);
    assert.strictEqual(r.error, 'Formatet fra SANT er ikke støttet ennå.');
    assert.deepStrictEqual(plain(r.rows), []);
  }
});

test('santRefreshView: empty hint, stub message, and a diff when rows exist', () => {
  assert.strictEqual(F.santRefreshView('', [], TODAY).res, null);
  const v = F.santRefreshView('anything', [], TODAY);
  assert.strictEqual(v.res, null);
  assert.ok(v.html.indexOf('ikke støttet ennå') !== -1);
});

test('santCnKey ignores case and whitespace', () => {
  assert.strictEqual(F.santCnKey(' op 2026/00012 '), F.santCnKey('OP 2026/00012'));
  assert.strictEqual(F.santCnKey('20261406P'), '20261406p');
  assert.notStrictEqual(F.santCnKey('20261406P'), F.santCnKey('20261406'));
});

// ── Diff ──────────────────────────────────────────
test('Ny: different due date is a ticked, applicable difference with day delta', () => {
  const r = diff([row('20261406')], [mk({ caseNumber: '20261406', dueDate: '2027-05-18' })]);
  assert.strictEqual(r.diffs.length, 1);
  const d = r.diffs[0];
  assert.deepStrictEqual(plain([d.field, d.pd, d.sant, d.delta, d.checked, d.overdue]),
    ['dueDate', '2027-05-18', '2027-05-25', 7, true, false]);
  assert.strictEqual(r.same, 0);
});

test('dates in display form are accepted (parseDate)', () => {
  const r = diff([row('20261406', { dueDate: '2027.05.25' })], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.same, 1);
});

test('equal cases count as same and produce nothing else', () => {
  const r = diff([row('20261406')], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.same, 1);
  assert.strictEqual(r.diffs.length + r.unclear.length + r.onlySant.length + r.onlyPd.length, 0);
});

test('fields the adapter does not give are not compared', () => {
  const r = diff([{ caseNo: '20261406' }], [mk({ caseNumber: '20261406', dueDate: '2027-01-01', title: 'X' })]);
  assert.strictEqual(r.same, 1);
});

test('Viderebehandling, Fristarkiv and Oppdrag compare dueDate (not the planned date)', () => {
  const cases = [
    mk({ caseNumber: '20250001', status: 'viderebehandling', dueDate: '2027-01-10', caseBuffer: -5 }),
    mk({ caseNumber: '20250002', status: 'fristarkiv', dueDate: '2027-02-10' }),
    mk({ caseNumber: '20266001', type: 'oppdrag', status: 'ny', dueDate: '2026-12-18' }),
  ];
  const r = diff([row('20250001', { dueDate: '2027-01-10' }), row('20250002', { dueDate: '2027-03-10' }),
    row('20266001', { dueDate: '2026-12-20' })], cases);
  assert.deepStrictEqual(plain(r.diffs.map((d) => [d.cn, d.field, d.sant])),
    [['20250002', 'dueDate', '2027-03-10'], ['20266001', 'dueDate', '2026-12-20']]);
  assert.strictEqual(r.same, 1);
});

test('overdue PatentDesk case with a later SANT date is flagged overdue and applicable', () => {
  const r = diff([row('20260871', { dueDate: '2027-01-15' })], [mk({ caseNumber: '20260871', dueDate: '2026-12-01' })]);
  assert.strictEqual(r.diffs[0].overdue, true);
  assert.strictEqual(r.diffs[0].delta, 45);
});

test('weekend date from SANT is taken as is', () => {
  // 2027-01-16 is a Saturday
  const r = diff([row('20261406', { dueDate: '2027-01-16' })], [mk({ caseNumber: '20261406', dueDate: '2027-01-15' })]);
  assert.strictEqual(r.diffs[0].sant, '2027-01-16');
});

test('invalid date from the adapter is unclear, not applied', () => {
  const r = diff([row('20261406', { dueDate: '2027-02-31' })], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.deepStrictEqual(plain(r.unclear.map((u) => u.reason)), ['bad-date']);
});

test('title difference is unticked; case and whitespace do not count', () => {
  const r1 = diff([row('20261406', { title: 'A  NEW title ' })], [mk({ caseNumber: '20261406', title: 'a new title' })]);
  assert.strictEqual(r1.diffs.length, 0);
  const r2 = diff([row('20261406', { title: 'Mobile device for storage' })], [mk({ caseNumber: '20261406', title: 'Mobile storage' })]);
  assert.strictEqual(r2.diffs[0].field, 'title');
  assert.strictEqual(r2.diffs[0].checked, false);
});

test('status from SANT that differs is unclear (shown, never applied)', () => {
  const r = diff([row('20261406', { status: 'viderebehandling' })], [mk({ caseNumber: '20261406', status: 'fristarkiv' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.deepStrictEqual(plain(r.unclear.map((u) => [u.reason, u.pd, u.sant])), [['status', 'fristarkiv', 'viderebehandling']]);
});

test('Avsluttet in SANT, open here: status row, no date compare', () => {
  const r = diff([row('20261406', { status: 'avsluttet', dueDate: '2027-09-09' })], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.deepStrictEqual(plain(r.unclear.map((u) => u.reason)), ['status']);
});

test('OP case: date difference is unclear (not applicable), with estimate flag', () => {
  const op = mk({ caseNumber: 'OP 2026/00012', type: 'op', status: 'op_formalia', dueDate: '2026-10-21',
    op: { received: '2026-10-20', dueManual: false } });
  const r = diff([row('op 2026/00012', { dueDate: '2026-12-20' })], [op]);
  assert.strictEqual(r.diffs.filter((d) => d.field === 'dueDate').length, 0);
  assert.strictEqual(r.unclear.length, 1);
  assert.strictEqual(r.unclear[0].reason, 'op-date');
  assert.strictEqual(r.unclear[0].estimate, true);
  assert.strictEqual(r.unclear[0].sant, '2026-12-20');
});

test('Avsluttet in PatentDesk but listed in SANT (no status given) is unclear, no date diff', () => {
  const r = diff([row('20249912', { dueDate: '2027-03-01' })], [mk({ caseNumber: '20249912', status: 'avsluttet', dueDate: '2026-06-01' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.deepStrictEqual(plain(r.unclear.map((u) => u.reason)), ['closed']);
});

test('Avsluttet on both sides is the same', () => {
  const r = diff([row('20249912', { status: 'avsluttet', dueDate: '2027-03-01' })], [mk({ caseNumber: '20249912', status: 'avsluttet' })]);
  assert.strictEqual(r.same, 1);
});

test('only in SANT / only in PatentDesk; Avsluttet and unassigned are never "only in PatentDesk"', () => {
  const cases = [
    mk({ caseNumber: '20261406' }),
    mk({ caseNumber: '20260001', status: 'fristarkiv' }),
    mk({ caseNumber: '20260002', status: 'avsluttet' }),
    mk({ caseNumber: '20260003', unassigned: true }),
    mk({ caseNumber: 'OPPDRAG-1', type: 'oppdrag' }),
  ];
  const r = diff([row('20261406'), row('20261511', { title: 'Heat exchanger' }), row('20200001', { status: 'avsluttet' })], cases);
  assert.deepStrictEqual(plain(r.onlySant.map((x) => [x.cn, x.title])), [['20261511', 'Heat exchanger']]);
  assert.deepStrictEqual(plain(r.onlyPd.map((x) => x.cn)), ['20260001', 'OPPDRAG-1']);
});

test('unassigned PatentDesk case listed in SANT gets a note', () => {
  const r = diff([row('20260003')], [mk({ caseNumber: '20260003', unassigned: true })]);
  assert.deepStrictEqual(plain(r.unclear.map((u) => u.reason)), ['unassigned']);
});

test('P-suffix variant is unclear, not merged, and not listed twice', () => {
  const r = diff([row('20261406P')], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.onlySant.length, 0);
  assert.strictEqual(r.onlyPd.length, 0);
  assert.strictEqual(r.unclear[0].reason, 'near');
  assert.strictEqual(r.unclear[0].near, '20261406');
});

test('same number twice: equal is counted once, conflicting is unclear', () => {
  const same = diff([row('20261406'), row('20261406')], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(same.total, 1);
  assert.strictEqual(same.same, 1);
  const conflict = diff([row('20261406'), row('20261406', { dueDate: '2027-06-01' })],
    [mk({ caseNumber: '20261406', dueDate: '2027-01-01' })]);
  assert.strictEqual(conflict.diffs.length, 0);
  assert.deepStrictEqual(plain(conflict.unclear.map((u) => u.reason)), ['paste-conflict']);
});

test('two PatentDesk cases with the same number are unclear', () => {
  const r = diff([row('20261406', { dueDate: '2027-06-01' })],
    [mk({ caseNumber: '20261406', id: 'a' }), mk({ caseNumber: '20261406 ', id: 'b' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.deepStrictEqual(plain(r.unclear.map((u) => u.reason)), ['pd-dup']);
});

test('empty data and junk rows', () => {
  const r = F.santDiff([], [], TODAY);
  assert.strictEqual(r.total, 0);
  assert.strictEqual(r.diffs.length + r.unclear.length + r.onlySant.length + r.onlyPd.length, 0);
  const j = F.santDiff([null, {}, { caseNo: '  ' }], [mk({ caseNumber: '20261406' })], TODAY);
  assert.strictEqual(j.total, 0);
  assert.strictEqual(j.onlyPd.length, 1);
  assert.strictEqual(F.santDiff(null, null, TODAY).total, 0);
});

test('santCountChecked counts ticked applicable rows', () => {
  const r = diff([row('20261406', { dueDate: '2027-06-01', title: 'X' }), row('20250002', { dueDate: '2027-03-10' })],
    [mk({ caseNumber: '20261406' }), mk({ caseNumber: '20250002', status: 'fristarkiv' })]);
  assert.strictEqual(F.santCountChecked(r), 2);
  r.diffs.forEach((d) => { d.checked = true; });
  assert.strictEqual(F.santCountChecked(r), 3);
  assert.strictEqual(F.santCountChecked(null), 0);
});

// ── Apply ─────────────────────────────────────────
test('santApplyPatch: due date adds a frist history entry; title is sanitised', () => {
  const c = mk({ caseNumber: '20261406', dueDate: '2027-05-18', history: [{ type: 'status', to: 'ny' }] });
  const p = F.santApplyPatch(c, { dueDate: '2027-05-25', title: 'New\u0007 title' });
  assert.strictEqual(p.dueDate, '2027-05-25');
  assert.strictEqual(p.title, 'New title');
  assert.strictEqual(p.history.length, 2);
  assert.deepStrictEqual(plain({ type: p.history[1].type, from: p.history[1].from, to: p.history[1].to }),
    { type: 'frist', from: '2027-05-18', to: '2027-05-25' });
  assert.strictEqual(c.history.length, 1, 'input is not mutated');
  assert.ok(!('caseBuffer' in p), 'buffer is untouched');
});

test('santApplyPatch refuses OP dates, Avsluttet, invalid dates and no-ops', () => {
  const op = mk({ caseNumber: 'OP 2026/00012', type: 'op', status: 'op_formalia', dueDate: '2026-10-21' });
  assert.strictEqual(F.santApplyPatch(op, { dueDate: '2026-12-20' }), null);
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x', status: 'avsluttet' }), { dueDate: '2027-01-01' }), null);
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x' }), { dueDate: '2027-02-31' }), null);
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x' }), { dueDate: '2027-05-25', title: 'Title of x' }), null);
  assert.strictEqual(F.santApplyPatch(null, { dueDate: '2027-05-25' }), null);
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x' }), { title: '   ' }), null);
});

// ── Rendering: pasted text is untrusted ───────────
const XSS = '<img src=x onerror="alert(1)">';
test('santDiffHtml escapes every text from SANT and from the cases', () => {
  const rows = [
    row('20261406', { title: XSS, kind: XSS, dueDate: '2027-06-01' }),
    row('20261511', { title: XSS + '"><script>alert(2)</script>', kind: XSS, status: XSS }),
    row('20261777P', { title: XSS, kind: XSS }),
    row('OP 2026/00012', { title: XSS, kind: XSS, dueDate: '2026-12-20' }),
    row('20262222', { status: XSS, kind: XSS }),
    row('20263333', { dueDate: XSS }),
    row(XSS, { title: XSS }),
  ];
  const cases = [
    mk({ caseNumber: '20261406', title: 'Plain', dueDate: '2027-01-01' }),
    mk({ caseNumber: '20261777' }),
    mk({ caseNumber: 'OP 2026/00012', type: 'op', status: 'op_formalia', dueDate: '2026-10-21', title: XSS }),
    mk({ caseNumber: '20262222' }),
    mk({ caseNumber: '20263333' }),
    mk({ caseNumber: '<b>PD-only</b>', title: XSS }),
  ];
  const r = diff(rows, cases);
  assert.ok(r.unclear.some((u) => u.reason === 'status'));
  assert.ok(r.unclear.some((u) => u.reason === 'bad-date'));
  const html = F.santDiffHtml(r);
  assert.ok(html.length > 0);
  assert.ok(!/<img/i.test(html), 'no raw <img>');
  assert.ok(!/<script/i.test(html), 'no raw <script>');
  assert.ok(!/<b>PD-only/.test(html), 'no raw <b> from a stored case number');
  assert.ok(html.indexOf('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;') !== -1, 'escaped text is shown');
});

test('santDiffHtml: nothing to show gives the "alt stemmer" message', () => {
  const html = F.santDiffHtml(diff([row('20261406')], [mk({ caseNumber: '20261406' })]));
  assert.ok(/stemmer/.test(html));
});

test('one undo restores dueDate, title and history of every case (multi snapshot)', () => {
  const U = loadFunctions(['santApplyPatch', 'undoPatchSnapshot', 'casesAfterUndo', 'appendHistory',
    'isValidDate', 'parseDate', 'sanitizeText']);
  const before = [mk({ caseNumber: 'a', dueDate: '2027-01-01', title: 'Old', history: [] }),
    mk({ caseNumber: 'b', status: 'fristarkiv', dueDate: '2027-02-01' })];
  const changes = [{ id: 'id_a', dueDate: '2027-01-08', title: 'New' }, { id: 'id_b', dueDate: '2027-03-01' }];
  const items = [], byId = {};
  changes.forEach((ch) => {
    const c = before.find((x) => x.id === ch.id);
    const p = U.santApplyPatch(c, ch);
    byId[c.id] = p;
    items.push({ caseId: c.id, before: U.undoPatchSnapshot(c, p, {}).before });
  });
  const after = before.map((c) => Object.assign({}, c, byId[c.id]));
  assert.strictEqual(after[0].dueDate, '2027-01-08');
  assert.strictEqual(after[0].title, 'New');
  const undone = U.casesAfterUndo(after, { mode: 'multi', items });
  assert.deepStrictEqual(plain(undone), plain(before));
});

// ── «Under arbeid» while the reader is a stub ─────
test('the "Under arbeid" marker stays on while parseSantOverview is the stub', () => {
  const W = loadFunctions(['parseSantOverview', 'santWipSync'], { vars: ['SANT_FORMAT_UNSUPPORTED', 'SANT_READER_READY'] });
  const stub = !!W.parseSantOverview('20261406\n25.05.2027').error;
  // Flip SANT_READER_READY in the same PR that writes the reader
  assert.strictEqual(W.SANT_READER_READY, !stub);
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.match(html, /id="btn-sant-check"[^>]*>Sjekk mot SANT<span class="sd-wip-badge" data-sant-wip[^>]*>Under arbeid<\/span>/);
  assert.match(html, /id="sd-wip-note" data-sant-wip[\s\S]{0,200}ikke støttet ennå/);
});

test('santWipSync shows the markers and labels the button until the reader is ready', () => {
  function el() { return { hidden: null, title: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }; }
  const marks = [el(), el()], btn = el();
  const doc = { querySelectorAll: () => marks, getElementById: () => btn };
  const W = loadFunctions(['santWipSync'], { globals: { document: doc } });
  W.santWipSync(false);
  assert.deepStrictEqual(marks.map((m) => m.hidden), [false, false]);
  assert.match(btn.attrs['aria-label'], /under arbeid/i);
  assert.strictEqual(btn.title, btn.attrs['aria-label']);
  W.santWipSync(true);
  assert.deepStrictEqual(marks.map((m) => m.hidden), [true, true]);
  assert.doesNotMatch(btn.attrs['aria-label'], /under arbeid/i);
});

// ── Review fixes ──────────────────────────────────
// Real deadline logic (deadlineFor/effDueFor) with weekends off, no vacations
const weekend = (d) => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w === 0 || w === 6; };
const R = loadFunctions([
  'santCnKey', 'santNormTitle', '_santHas', '_santDateKey', 'santDiff', 'santCarryTicks',
  'isValidDate', 'parseDate', 'daysBetweenIso',
  'deadlineFor', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'typeBufferFor',
  'canPostpone', 'postponedDaysFor', 'isUnassigned', 'canBeUnassigned',
], { globals: { typeBuffers: { ny: 0, viderebehandling: 0 }, planRules: { soft: { ny: false, viderebehandling: true } },
  isNonWorkday: weekend, vacations: [] } });

test('overdue flag follows deadlineFor: a buffered Ny case whose planned date has passed is flagged', () => {
  const c = mk({ caseNumber: '20261406', dueDate: '2026-12-10', caseBuffer: 3 });
  assert.ok(R.deadlineFor(c) < TODAY, 'precondition: the planned date is before today');
  const r = R.santDiff([row('20261406', { dueDate: '2026-12-17' })], [c], TODAY);
  assert.strictEqual(r.diffs[0].overdue, true);
  assert.strictEqual(r.diffs[0].pd, '2026-12-10', 'compared on the real dueDate');
});

test('Fristarkiv is never flagged overdue (applicant\'s deadline); a passed date is marked neutrally', () => {
  const c = mk({ caseNumber: '20250002', status: 'fristarkiv', dueDate: '2026-12-01' });
  const r = R.santDiff([row('20250002', { dueDate: '2027-01-15' })], [c], TODAY);
  assert.strictEqual(r.diffs[0].overdue, false);
  assert.strictEqual(r.diffs[0].applicantPast, true);
  const html = F.santDiffHtml(Object.assign(r, { diffs: r.diffs.map((d) => Object.assign({}, d)) }));
  assert.ok(!/is-overdue/.test(html));
  assert.ok(/søkerens frist/i.test(html));
});

test('prototype-like case numbers neither crash nor vanish (both directions)', () => {
  for (const cn of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const onlySant = R.santDiff([row(cn)], [], TODAY);
    assert.deepStrictEqual(plain(onlySant.onlySant.map((x) => x.cn)), [cn], 'only in SANT: ' + cn);
    const onlyPd = R.santDiff([], [mk({ caseNumber: cn })], TODAY);
    assert.deepStrictEqual(plain(onlyPd.onlyPd.map((x) => x.cn)), [cn], 'only in PatentDesk: ' + cn);
    const both = R.santDiff([row(cn, { dueDate: '2027-06-01' })], [mk({ caseNumber: cn })], TODAY);
    assert.deepStrictEqual(plain(both.diffs.map((d) => d.field)), ['dueDate'], 'matched: ' + cn);
    const twice = R.santDiff([row(cn), row(cn)], [mk({ caseNumber: cn })], TODAY);
    assert.strictEqual(twice.same, 1, 'duplicate: ' + cn);
  }
});

test('the same date written two ways is not a paste conflict', () => {
  const r = R.santDiff([row('20261406', { dueDate: '2027-01-05' }), row('20261406', { dueDate: '2027.01.05' })],
    [mk({ caseNumber: '20261406', dueDate: '2027-01-05' })], TODAY);
  assert.strictEqual(r.unclear.length, 0);
  assert.strictEqual(r.same, 1);
});

test('santCarryTicks keeps the owner\'s ticks for rows that are still there', () => {
  const cases = [mk({ caseNumber: '20261406', dueDate: '2027-01-01' }), mk({ caseNumber: '20250002', dueDate: '2027-01-01' })];
  const rows = [row('20261406', { title: 'New A' }), row('20250002', { title: 'New B' })];
  const before = R.santDiff(rows, cases, TODAY);
  before.diffs.forEach((d) => { d.checked = !d.checked; }); // owner flips every tick
  // «Bruk» on the first case's date only
  const after = R.santDiff(rows, [Object.assign({}, cases[0], { dueDate: '2027-05-25' }), cases[1]], TODAY);
  R.santCarryTicks(before, after);
  assert.deepStrictEqual(plain(after.diffs.map((d) => [d.id, d.checked])),
    [['id_20261406:title', true], ['id_20250002:dueDate', false], ['id_20250002:title', true]]);
  assert.strictEqual(R.santCarryTicks(null, after), after);
});
