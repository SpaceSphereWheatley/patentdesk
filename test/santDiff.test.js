'use strict';
// «Sjekk mot SANT» (src/js/19b-sant-diff.js). The reader (parseSantOverview)
// turns the SANT case list into rows { caseNo, dueDate, title, kind }; the
// diff engine, apply and rendering work on rows { caseNo, dueDate, status,
// title, kind } and are tested here directly. Dates are fixed.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'parseSantOverview', '_santCells', 'santTitleCut', 'santCnKey', 'santNormTitle', '_santHas', 'santDiff', 'santApplyPatch',
  'santCountChecked', 'santClean', 'santFold', 'santDiffHtml', 'santRefreshView', '_santStatusPill', '_santCaseCell',
  'appendHistory', 'isValidDate', 'parseDate', 'sanitizeText', 'esc', 'toDisplay', 'daysBetweenIso', '_santDateKey',
  'deadlineFor', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'typeBufferFor',
  'canPostpone', 'postponedDaysFor', 'isUnassigned', 'canBeUnassigned',
], { vars: ['STATUS_CONFIG', 'SANT_MAX_CHARS', 'SANT_TITLE_MAX', 'SANT_KIND_MAX'],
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

// ── Reader (parseSantOverview) ────────────────────
// test/fixtures/sant-overview.txt: the owner's copy of the SANT case list,
// anonymised (case numbers and initials changed; layout, tabs and dates kept).
const fs = require('node:fs');
const path = require('node:path');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'fixtures', 'sant-overview.txt'), 'utf8');

test('parseSantOverview: empty is empty', () => {
  assert.strictEqual(F.parseSantOverview('').empty, true);
  assert.strictEqual(F.parseSantOverview('  \n\t ').empty, true);
  assert.strictEqual(F.parseSantOverview(null).empty, true);
});

test('parseSantOverview reads the SANT sample: number, date, kind, title', () => {
  const r = F.parseSantOverview(SAMPLE);
  assert.ok(!r.error);
  assert.deepStrictEqual(plain(r.rows), [
    { caseNo: '20259001', dueDate: '2026-06-27', kind: 'Oppdatere realitetsbehandling', title: 'Avkortet tittel(...)' },
    { caseNo: '20259002', dueDate: '2026-12-24', kind: 'Oppdatere realitetsbehandling', title: 'Avkortet tittel(...)' },
    // only 5 cells on the «Redigere» line: the title column is not certain, so no title
    { caseNo: '20259003', dueDate: '2027-01-06', kind: 'Oppdatere realitetsbehandling' },
    { caseNo: '20239004', dueDate: '2027-01-06', kind: 'Oppdatere realitetsbehandling', title: 'Full tittel' },
    { caseNo: '20259005', dueDate: '2027-01-16', kind: 'Oppdatere realitetsbehandling', title: 'Full tittel' },
    { caseNo: '20239006', dueDate: '2027-01-20', kind: 'Oppdatere realitetsbehandling', title: 'Avkortet tittel (...)' },
  ]);
});

test('parseSantOverview: LF and CRLF give the same rows; lines before the first case are ignored', () => {
  const lf = F.parseSantOverview(SAMPLE.replace(/\r\n/g, '\n'));
  const crlf = F.parseSantOverview(SAMPLE.replace(/\r?\n/g, '\r\n'));
  assert.deepStrictEqual(plain(lf.rows), plain(crlf.rows));
  const withHeader = F.parseSantOverview('Mine oppgaver\nSaksnr\tFrist\tHandling\n' + SAMPLE);
  assert.deepStrictEqual(plain(withHeader.rows), plain(lf.rows));
});

test('parseSantOverview: «P» numbers, «Utløpt frist», invalid dates passed on for santDiff to flag', () => {
  const r = F.parseSantOverview('20261406P\tUtløpt frist 2026.02.31\tRedigere\t\nOppdatere realitetsbehandling\t');
  assert.deepStrictEqual(plain(r.rows), [{ caseNo: '20261406P', dueDate: '2026-02-31', kind: 'Oppdatere realitetsbehandling' }]);
  const d = F.santDiff(r.rows, [mk({ caseNumber: '20261406P' })], TODAY);
  assert.deepStrictEqual(plain(d.unclear.map((u) => u.reason)), ['bad-date']);
});

test('parseSantOverview: only patent numbers (8 digits, optional P) followed by a date start a case', () => {
  const t = ['OP 2026/00012\t2027.01.06\tRedigere', '2025123\t2027.01.06', '202512345\t2027.01.06',
    '20251234\tRedigere\t2027.01.06', 'Frist 2027.01.06\t20251234'].join('\n');
  assert.deepStrictEqual(plain(F.parseSantOverview(t).rows), []);
  assert.strictEqual(F.santRefreshView(t, [], TODAY).res, null);
  assert.ok(/Fant ingen saker/.test(F.santRefreshView(t, [], TODAY).html));
});

test('parseSantOverview: output has only the four keys, all strings, never a status', () => {
  const r = F.parseSantOverview(SAMPLE + '\n20260001\t2027.02.02\tRedigere\t\nAvsluttet\t\nRedigere\tABC\tA\tB\tJa\tT');
  r.rows.forEach((x) => {
    Object.keys(x).forEach((k) => assert.ok(['caseNo', 'dueDate', 'kind', 'title'].includes(k), k));
    Object.values(x).forEach((v) => assert.strictEqual(typeof v, 'string'));
    assert.ok(!('status' in x));
  });
});

test('parseSantOverview: injected markup, quotes and zero-width characters still match and are escaped', () => {
  const evil = SAMPLE.replace('20259002', '2025\u200B9002').replace('Full tittel', '<img src=x onerror="alert(1)">"\'')
    .replace('Oppdatere realitetsbehandling', '<script>x</script>');
  const r = F.parseSantOverview(evil);
  assert.strictEqual(r.rows.length, 6);
  const res = F.santDiff(r.rows, [mk({ caseNumber: '20259002' }), mk({ caseNumber: '20239004' })], TODAY);
  assert.ok(!res.onlySant.some((x) => x.cn.indexOf('9002') !== -1), 'zero-width number still matches');
  const html = F.santDiffHtml(res);
  assert.ok(!/<img|<script/i.test(html));
  assert.ok(/&lt;img/.test(html));
});

test('parseSantOverview: a 100 kB line is handled fast (no regex blow-up), and long kinds are cut', () => {
  const big = 'a'.repeat(100000);
  const lines = [big, '9'.repeat(100000), '2025\t'.repeat(20000), 'Utløpt frist '.repeat(8000) + '2026.01.01',
    '20251234\t' + ' '.repeat(100000) + '2027.01.06\tRedigere', '20251234\t2027.01.06\t' + big];
  const t0 = Date.now();
  lines.forEach((l) => F.parseSantOverview(l));
  const r = F.parseSantOverview(lines[5]);
  assert.ok(Date.now() - t0 < 1000, 'took ' + (Date.now() - t0) + ' ms');
  assert.ok(r.rows[0].kind.length <= 200);
});

test('parseSantOverview: many short lines after one case stay fast (no quadratic copying)', () => {
  const t = '20251234\t2027.01.06\tRedigere\n' + 'x\n'.repeat(200000);
  const t0 = Date.now();
  const r = F.parseSantOverview(t);
  assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + ' ms');
  assert.strictEqual(r.rows.length, 1);
  assert.strictEqual(r.rows[0].kind, 'x');
});

test('parseSantOverview: invisible characters inside «Redigere» do not change kind or title', () => {
  const t = '20251234\t2027.01.06\tRedige\u200Bre\t\nOppdatere realitetsbehandling\t\nRe\u00ADdigere\tABC\tS\tF\tJa\tTittel\t';
  assert.deepStrictEqual(plain(F.parseSantOverview(t).rows),
    [{ caseNo: '20251234', dueDate: '2027-01-06', kind: 'Oppdatere realitetsbehandling', title: 'Tittel' }]);
});

test('parseSantOverview: no task line means no kind (never the initials on the «Redigere» line)', () => {
  const t = '20251234\t2027.01.06\tRedigere\nRedigere\tABC\tS\tF\tJa\tT';
  assert.deepStrictEqual(plain(F.parseSantOverview(t).rows), [{ caseNo: '20251234', dueDate: '2027-01-06', title: 'T' }]);
});

test('the dialog hint does not promise a status comparison', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const hint = /<p class="sd-hint">([^<]*)<\/p>/.exec(html)[1];
  assert.doesNotMatch(hint, /Sammenligner[^.]*status/i);
  assert.match(hint, /Status leses ikke/);
});

test('santRefreshView: the SANT sample gives a diff', () => {
  const v = F.santRefreshView(SAMPLE, [mk({ caseNumber: '20239004', title: 'Full tittel', dueDate: '2027-01-01' })], TODAY);
  assert.ok(v.res);
  assert.strictEqual(v.res.total, 6);
  assert.deepStrictEqual(plain(v.res.diffs.map((d) => [d.cn, d.field, d.sant])), [['20239004', 'dueDate', '2027-01-06']]);
});

// ── Truncated titles («(...)» from SANT) ──────────
test('a truncated SANT title that matches the start of ours counts as the same', () => {
  const c = mk({ caseNumber: '20261406', title: 'Anordning for lagring av energi i et batteri' });
  for (const t of ['Anordning for lagring(...)', 'anordning  for LAGRING (...)', 'Anordning for lagring (…)']) {
    const r = diff([row('20261406', { title: t })], [c]);
    assert.strictEqual(r.same, 1, t);
    assert.strictEqual(r.diffs.length + r.unclear.length, 0, t);
  }
});

test('santTitleCut: long whitespace runs stay fast (100 kB)', () => {
  const t0 = Date.now();
  F.santTitleCut('( '.repeat(50000));
  F.santTitleCut('\u2028'.repeat(100000) + '(.)');
  assert.strictEqual(F.santTitleCut('Ventil ' + ' '.repeat(100000) + '(...)'), null, 'over the title cap: not a cut title');
  assert.ok(Date.now() - t0 < 200, 'took ' + (Date.now() - t0) + ' ms');
  assert.strictEqual(F.santTitleCut('Ventil (...)'), 'Ventil');
  assert.strictEqual(F.santTitleCut('Ventil(…)'), 'Ventil');
  assert.strictEqual(F.santTitleCut('Ventil'), null);
});

test('a truncated SANT title that does not match is unclear, never offered', () => {
  const r = diff([row('20261406', { title: 'Ventil for(...)' })], [mk({ caseNumber: '20261406', title: 'Anordning for lagring' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.deepStrictEqual(plain(r.unclear.map((u) => u.reason)), ['short-title']);
  assert.ok(/avkortet/.test(F.santDiffHtml(r)));
  // only the marker: nothing to compare
  const bare = diff([row('20261406', { title: '(...)' })], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(bare.same, 1);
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
    mk({ caseNumber: '20260004', status: 'viderebehandling' }),
    mk({ caseNumber: '20260001', status: 'fristarkiv' }),
    mk({ caseNumber: '20260002', status: 'avsluttet' }),
    mk({ caseNumber: '20260003', unassigned: true }),
    mk({ caseNumber: 'OPPDRAG-1', type: 'oppdrag' }),
  ];
  const r = diff([row('20261406'), row('20261511', { title: 'Heat exchanger' }), row('20200001', { status: 'avsluttet' })], cases);
  assert.deepStrictEqual(plain(r.onlySant.map((x) => [x.cn, x.title])), [['20261511', 'Heat exchanger']]);
  assert.deepStrictEqual(plain(r.onlyPd.map((x) => x.cn)), ['20260004']);
});

test('SANT lists only patent tasks: Fristarkiv, Oppdrag and OP cases are counted, not listed as "only in PatentDesk"', () => {
  const cases = [
    mk({ caseNumber: '20260001', status: 'fristarkiv' }),
    mk({ caseNumber: '20260005', status: 'fristarkiv' }),
    mk({ caseNumber: 'OPPDRAG-1', type: 'oppdrag' }),
    mk({ caseNumber: 'OPPDRAG-2', type: 'oppdrag', status: 'fristarkiv' }),
    mk({ caseNumber: 'OP 2026/00012', type: 'op', status: 'op_formalia' }),
    mk({ caseNumber: '20260002', status: 'avsluttet' }),
  ];
  const r = diff([row('20260005', { dueDate: '2027-06-01' })], cases);
  assert.deepStrictEqual(plain(r.onlyPd), []);
  assert.deepStrictEqual(plain(r.notCompared), { fristarkiv: 1, other: 3 });
  // a Fristarkiv case that SANT does list is still compared
  assert.deepStrictEqual(plain(r.diffs.map((d) => d.cn)), ['20260005']);
  const html = F.santDiffHtml(r);
  assert.ok(/1 sak i Fristarkiv/.test(html));
  assert.ok(/1 sak i Fristarkiv og 3 oppdrag\/OP-saker er ikke sammenlignet/.test(html));
  assert.ok(!/Bare i PatentDesk/.test(html));
  assert.ok(!/Alt stemmer/.test(html), 'not "all equal" when there is a difference');
  // nothing else: still «Alt stemmer», with the note
  const quiet = F.santDiffHtml(diff([], [mk({ caseNumber: '20260001', status: 'fristarkiv' })]));
  assert.ok(/Alt stemmer/.test(quiet) && /1 sak i Fristarkiv er ikke sammenlignet/.test(quiet));
  const one = F.santDiffHtml(diff([], [mk({ caseNumber: 'OPPDRAG-1', type: 'oppdrag' })]));
  assert.ok(/1 oppdrag\/OP-sak er ikke sammenlignet/.test(one));
  assert.ok(!/ikke sammenlignet/.test(F.santDiffHtml(diff([], []))));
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
  assert.deepStrictEqual(plain(F.santDiff(null, null, TODAY).notCompared), { fristarkiv: 0, other: 0 });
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
    row('20262222', { status: 'fristarkiv', kind: XSS }),
    row('20264444', { status: XSS, kind: XSS }),
    row('20263333', { dueDate: XSS }),
    row(XSS, { title: XSS }),
  ];
  const cases = [
    mk({ caseNumber: '20261406', title: 'Plain', dueDate: '2027-01-01' }),
    mk({ caseNumber: '20261777' }),
    mk({ caseNumber: 'OP 2026/00012', type: 'op', status: 'op_formalia', dueDate: '2026-10-21', title: XSS }),
    mk({ caseNumber: '20262222' }),
    mk({ caseNumber: '20263333' }),
    mk({ caseNumber: '20264444' }),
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
    'isValidDate', 'parseDate', 'sanitizeText', 'santClean'], { vars: ['SANT_TITLE_MAX'] });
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

// ── «Under arbeid» follows the reader ─────────────
test('the reader is done, so the "Under arbeid" marker is off', () => {
  const W = loadFunctions(['parseSantOverview', '_santCells', 'santClean', 'parseDate'], { vars: ['SANT_READER_READY', 'SANT_KIND_MAX'] });
  assert.strictEqual(W.parseSantOverview(SAMPLE).rows.length, 6);
  assert.strictEqual(W.SANT_READER_READY, true);
});

test('the button is shown on every case list page, not elsewhere', () => {
  const P = loadFunctions(['santButtonVisible'], { vars: ['PAGES'] });
  for (const p of ['ny', 'fristarkiv', 'viderebehandling', 'avsluttet', 'oppdrag', 'op']) assert.strictEqual(P.santButtonVisible(p), true, p);
  for (const p of ['hjem', 'statistikk', 'innstillinger', 'sak', 'medlesing', '', undefined, 'constructor', '__proto__']) {
    assert.strictEqual(P.santButtonVisible(p), false, String(p));
  }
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
  'santCnKey', 'santClean', 'santFold', 'santNormTitle', 'santTitleCut', '_santHas', '_santDateKey', 'santDiff', 'santCarryTicks',
  'isValidDate', 'parseDate', 'daysBetweenIso', 'sanitizeText',
  'deadlineFor', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor', 'typeBufferFor',
  'canPostpone', 'postponedDaysFor', 'isUnassigned', 'canBeUnassigned',
], { vars: ['STATUS_CONFIG', 'SANT_TITLE_MAX'], globals: { typeBuffers: { ny: 0, viderebehandling: 0 }, planRules: { soft: { ny: false, viderebehandling: true } },
  isNonWorkday: weekend, vacations: [], workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 } } });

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

// ── Cross-review (security): hardening ────────────
// A small quote-aware tag scanner, so attribute break-outs show up as extra
// attributes (a raw-string check for "<img" cannot see them).
const ALLOWED_TAGS = new Set(['div', 'span', 'section', 'h3', 'p', 'button', 'input', 'strong']);
function scanTags(html) {
  const tags = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'=<>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
  let m, last = 0;
  while ((m = re.exec(html))) {
    // everything between tags must be text without a stray "<"
    assert.ok(html.slice(last, m.index).indexOf('<') === -1, 'stray < in text: ' + html.slice(last, m.index));
    last = re.lastIndex;
    const attrs = {};
    const dec = (v) => v == null ? v : v.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const ar = /([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let a;
    while ((a = ar.exec(m[3]))) attrs[a[1].toLowerCase()] = dec(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] != null ? a[4] : '');
    if (!m[1]) tags.push({ name: m[2].toLowerCase(), attrs });
  }
  assert.ok(html.slice(last).indexOf('<') === -1, 'stray < at the end');
  return tags;
}
const EVIL_ID = 'x" onfocus="alert(1)" data-x="';
const EVIL_CN = '1" onmouseover="alert(2)" x="';

test('santDiffHtml: no attribute break-out from ids or case numbers (parsed tags and attributes)', () => {
  const cases = [
    mk({ id: EVIL_ID, caseNumber: '20261406', title: 'Plain', dueDate: '2027-01-01' }),
    mk({ id: 'c2', caseNumber: EVIL_CN, title: 'Plain', dueDate: '2027-01-01' }),
    mk({ id: EVIL_ID + '2', caseNumber: '20261777', title: XSS }),
    mk({ id: EVIL_ID + '3', caseNumber: '20269999', title: 'Only PD' }),
  ];
  const r = diff([row('20261406', { dueDate: '2027-06-01', title: 'New' }), row(EVIL_CN, { title: 'Other' }),
    row('20261777P', {})], cases);
  const tags = scanTags(F.santDiffHtml(r));
  assert.ok(tags.length > 10);
  const allowedAttrs = new Set(['class', 'type', 'data-sd-id', 'data-sd-open', 'data-sd-apply', 'data-feature', 'aria-label', 'aria-hidden', 'checked', 'disabled']);
  tags.forEach((t) => {
    assert.ok(ALLOWED_TAGS.has(t.name), 'unexpected tag ' + t.name);
    Object.keys(t.attrs).forEach((k) => {
      assert.ok(!/^on/.test(k), 'event attribute ' + k);
      assert.ok(allowedAttrs.has(k), 'unexpected attribute ' + k);
    });
  });
  // the ids survive as whole attribute values, not as extra attributes
  assert.ok(tags.some((t) => t.attrs['data-sd-id'] === EVIL_ID + ':dueDate'));
  assert.ok(tags.some((t) => t.attrs['data-sd-open'] === EVIL_ID + '3'));
});

test('santClean / santCnKey: zero-width, soft hyphen, BOM and bidi characters do not split a case number', () => {
  assert.strictEqual(F.santCnKey('2026\u200B1406'), '20261406');
  assert.strictEqual(F.santCnKey('\uFEFF20261406\u00AD'), '20261406');
  assert.strictEqual(F.santCnKey('\u202E20261406\u202C\u2066'), '20261406');
  const r = diff([row('20261\u200B406')], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.onlySant.length, 0);
  assert.strictEqual(r.onlyPd.length, 0);
  assert.strictEqual(F.santClean('A\u202Eb\u200Bc'), 'Abc');
});

test('santApplyPatch: bidi/zero-width characters are stripped from an applied title', () => {
  const p = F.santApplyPatch(mk({ caseNumber: 'x' }), { title: 'Heat \u202Eexchanger\u200B' });
  assert.strictEqual(p.title, 'Heat exchanger');
  // a title that differs only by invisible characters is not a change
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x' }), { title: 'Title\u200B of x' }), null);
  assert.strictEqual(diff([row('x', { dueDate: '', title: 'Title\u200B of x' })], [mk({ caseNumber: 'x' })]).diffs.length, 0);
});

test('titles over SANT_TITLE_MAX are refused, not cut', () => {
  assert.strictEqual(F.SANT_TITLE_MAX, 200);
  const ok = 'a'.repeat(200), long = 'a'.repeat(201);
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x' }), { title: ok }).title, ok);
  assert.strictEqual(F.santApplyPatch(mk({ caseNumber: 'x' }), { title: long }), null);
  // a due date in the same change is still applied
  const p = F.santApplyPatch(mk({ caseNumber: 'x' }), { title: long, dueDate: '2027-06-01' });
  assert.ok(p.dueDate);
  assert.strictEqual(p.title, undefined);
  // the diff does not offer it as a change; it is shown as unclear
  const r = diff([row('x', { dueDate: '', title: long })], [mk({ caseNumber: 'x' })]);
  assert.strictEqual(r.diffs.length, 0);
  assert.strictEqual(r.unclear.length, 1);
  assert.strictEqual(r.unclear[0].reason, 'long-title');
  assert.ok(/for lang/.test(F.santDiffHtml(r)));
});

test('santRefreshView: a paste over SANT_MAX_CHARS gets a message at once, without parsing', () => {
  const big = 'x'.repeat(F.SANT_MAX_CHARS + 1);
  const t0 = Date.now();
  const v = F.santRefreshView(big, [], TODAY);
  assert.ok(Date.now() - t0 < 500);
  assert.strictEqual(v.res, null);
  assert.ok(/for lang/.test(v.html));
  assert.ok(v.html.indexOf('ikke støttet ennå') === -1, 'size check comes before the parser');
});

test('an unknown status from a row is dropped (treated as missing) and never reaches the pill', () => {
  for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'bogus']) {
    const r = diff([row('20261406', { status: bad })], [mk({ caseNumber: '20261406' })]);
    assert.strictEqual(r.unclear.length, 0, bad);
    assert.strictEqual(r.same, 1, bad);
    assert.strictEqual(r.onlySant.length, 0);
  }
  const r2 = diff([row('20269999', { status: 'constructor' })], []);
  assert.strictEqual(r2.onlySant[0].status, '');
});

test('_santStatusPill does not read inherited properties of STATUS_CONFIG', () => {
  assert.ok(F._santStatusPill('sak', 'constructor').indexOf('constructor') !== -1);
  assert.ok(F._santStatusPill('sak', 'constructor').indexOf('function') === -1);
  assert.ok(/s-ny/.test(F._santStatusPill('sak', 'ny')));
});

test('read-only tab: «Bruk» and the checkboxes are disabled, with a note', () => {
  const r = diff([row('20261406', { dueDate: '2027-06-01' })], [mk({ caseNumber: '20261406' })]);
  const open = F.santDiffHtml(r);
  const ro = F.santDiffHtml(r, { readOnly: true });
  assert.ok(!/disabled/.test(open));
  assert.ok(/data-sd-apply="[^"]*"[^>]*disabled|disabled[^>]*data-sd-apply/.test(ro));
  assert.ok(/class="sd-check"[^>]*disabled|disabled[^>]*class="sd-check"/.test(ro));
  assert.ok(/skrivebeskyttet/.test(ro));
  assert.ok(!/skrivebeskyttet/.test(open));
  assert.ok(!/skrivebeskyttet/.test(F.santDiffHtml(diff([row('20261406')], [mk({ caseNumber: '20261406' })]), { readOnly: true })), 'no note when nothing to apply');
});

test('the stored/offered title is SANT\'s text: NFKC only folds the comparison keys', () => {
  const t = 'Method for CO\u2082 capture in 5 \u00B5m \u00BD m\u00B2 \u2163';
  const p = F.santApplyPatch(mk({ caseNumber: 'x' }), { title: t });
  assert.strictEqual(p.title, t);
  const r = diff([row('x', { dueDate: '', title: t })], [mk({ caseNumber: 'x', title: 'Other' })]);
  assert.strictEqual(r.diffs[0].sant, t);
  // same text in compatibility form is not a difference
  assert.strictEqual(diff([row('x', { dueDate: '', title: 'Method for CO\u2082 capture' })],
    [mk({ caseNumber: 'x', title: 'Method for CO2 capture' })]).diffs.length, 0);
  assert.strictEqual(F.santClean('CO\u2082\u200B'), 'CO\u2082');
});

test('_santStatusPill escapes the status label directly', () => {
  const XSS2 = '<img src=x onerror=alert(1)>';
  const h = F._santStatusPill('sak', XSS2);
  assert.ok(h.indexOf('<img') === -1 && /&lt;img/.test(h));
});

test('only-in-SANT row shows the cleaned case number and title (no bidi reversal)', () => {
  const r = diff([row('\u202E20269999', { title: 'A\u202Eb' })], []);
  assert.strictEqual(r.onlySant[0].cn, '20269999');
  assert.strictEqual(r.onlySant[0].title, 'Ab');
});

test('debounce: a pending refresh is cancelled on close/apply and never runs late', () => {
  let timers = [], calls = [];
  const D = loadFunctions(['santScheduleRefresh', 'santCancelPending'], { vars: ['_santInputTimer'],
    globals: { _santRefresh: (k) => calls.push(k),
      setTimeout: (fn) => { timers.push(fn); return timers.length; },
      clearTimeout: (id) => { if (id) timers[id - 1] = null; } } });
  D.santScheduleRefresh();
  D.santCancelPending();
  timers.forEach((f) => f && f());
  assert.deepStrictEqual(calls, []);
  D.santScheduleRefresh();
  D.santScheduleRefresh();
  timers.forEach((f) => f && f());
  assert.deepStrictEqual(calls, [false]);
});

// ── Review round 3 (santdiff): shown text is cleaned, offered title matches apply ──
test('shown case number, kind and bad date are cleaned with santClean (S4)', () => {
  const RLO = '‮';
  const near = diff([row(RLO + '20269999', { kind: 'Pat' + RLO })], [mk({ caseNumber: '20269999P' })]);
  const u = near.unclear.find((x) => x.reason === 'near');
  assert.ok(u, 'near row exists');
  assert.strictEqual(u.cn, '20269999');
  assert.strictEqual(u.kind, 'Pat');
  const only = diff([row('20261111', { kind: 'Pat' + RLO })], []);
  assert.strictEqual(only.onlySant[0].kind, 'Pat');
  const bad = diff([row('20261406', { dueDate: '99.99' + RLO + '.2027' })], [mk({ caseNumber: '20261406' })]);
  const b = bad.unclear.find((x) => x.reason === 'bad-date');
  assert.ok(b, 'bad-date row exists');
  assert.strictEqual(b.sant, '99.99.2027');
});

test('a title that differs only by a control character is not offered', () => {
  const r = diff([row('20261406', { title: 'Title of\u0007 20261406' })], [mk({ caseNumber: '20261406' })]);
  assert.strictEqual(r.diffs.filter((d) => d.field === 'title').length, 0);
});

test('closeAllBackdrops cancels a pending SANT refresh (Esc)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '08-ui-dialogs-status.js'), 'utf8');
  const body = src.slice(src.indexOf('function closeAllBackdrops'));
  assert.match(body.slice(0, body.indexOf('\n}')), /santCancelPending\(\)/);
});
