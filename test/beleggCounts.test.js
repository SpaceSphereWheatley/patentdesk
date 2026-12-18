'use strict';
// «Hva teller i belegget»: four switches in Innstillinger › Belegg
// (pt_belegg_counts, exported as beleggCounts). They change only the Belegg
// card and «Hva teller?»; the defaults give exactly the old behaviour.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadFunctions, extractFunctionSource } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

function inDays(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const FNS = ['beleggBreakdown', 'beleggCaseDays', 'beleggCaseOffsets', 'beleggExclusionReason', 'computeBelegg', 'countsInBelegg',
  'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart',
  'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor',
  'canPostpone', 'deadlineFor', 'postponedDaysFor', 'beleggBreakdownHtml', 'esc',
  'isMedlDone', 'medlPhaseStart', 'canSendToMedleser', 'normalizeBeleggCounts', 'readImportSettings', 'isValidChecklistTemplate'];

function load(cases, opts) {
  opts = opts || {};
  return loadFunctions(FNS, {
    vars: ['WORK_WINDOW_DEFAULTS', 'BELEGG_EXCLUSION_ORDER', 'BELEGG_EXCLUSION_LABELS', 'BELEGG_COUNTS_DEFAULTS', 'BELEGG_COUNT_SWITCHES'],
    globals: {
      cases: cases,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      vacations: opts.vacations || [],
      typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 },
      isNonWorkday: opts.isNonWorkday || (() => false),
      medlLog: opts.medlLog || [],
      beleggCounts: opts.counts,
      formatDate: (s) => s,
    },
  });
}

function sak(o) {
  return Object.assign({ id: 'x', caseNumber: 'NO20250001', type: 'sak', status: 'ny', title: 'T', dueDate: inDays(30) }, o);
}
const ALL_OFF = { oppdrag: false, unassigned: false, medl: false, viderebehandling: true };
const MEDL = [{ id: 'm1', caseId: 'medl', caseNumber: 'NO20250009', reader: 'Kari', sent: inDays(-2), returned: null }];

function fixture() {
  return [
    sak({ id: 'ny', caseNumber: 'NO20250001', dueDate: inDays(20) }),
    sak({ id: 'vb', caseNumber: 'NO20250002', status: 'viderebehandling', dueDate: inDays(5) }),
    sak({ id: 'late', caseNumber: 'NO20250003', dueDate: inDays(-4) }),
    sak({ id: 'fa', caseNumber: 'NO20250005', status: 'fristarkiv', dueDate: inDays(10) }),
    sak({ id: 'opp', caseNumber: 'Oppdrag A', type: 'oppdrag', duration: 4, dueDate: inDays(8) }),
    sak({ id: 'un', caseNumber: 'NO20250007', unassigned: true, dueDate: inDays(12) }),
    sak({ id: 'medl', caseNumber: 'NO20250009', dueDate: inDays(15), history: [{ status: 'ny', date: inDays(-30) }] }),
    sak({ id: 'done', caseNumber: 'NO20240001', status: 'avsluttet', dueDate: inDays(-100) }),
  ];
}

// ── normalizeBeleggCounts ───────────────────────────

test('normalizeBeleggCounts: defaults are today\'s behaviour (only Viderebehandling on)', () => {
  const f = load([]);
  assert.deepStrictEqual(plain(f.normalizeBeleggCounts(null)), ALL_OFF);
  assert.deepStrictEqual(plain(f.normalizeBeleggCounts('x')), ALL_OFF);
  assert.deepStrictEqual(plain(f.normalizeBeleggCounts([true])), ALL_OFF);
});

test('normalizeBeleggCounts: only real booleans are taken; unknown keys dropped', () => {
  const f = load([]);
  assert.deepStrictEqual(plain(f.normalizeBeleggCounts({ oppdrag: true, unassigned: 'yes', medl: 1, viderebehandling: false, x: true })),
    { oppdrag: true, unassigned: false, medl: false, viderebehandling: false });
});

// ── AC1: defaults = unchanged ───────────────────────

test('AC1: with defaults (or no setting at all) the figure is the same as before', () => {
  const a = load(fixture(), { medlLog: MEDL });
  const b = load(fixture(), { medlLog: MEDL, counts: ALL_OFF });
  assert.deepStrictEqual(plain(a.computeBelegg(60)), plain(b.computeBelegg(60)));
  // Ny 20 d → 10, VB 5 d → 3, late → 10 = 23
  assert.strictEqual(b.computeBelegg(60).busy, 23);
});

// ── AC2–4: Oppdrag ─────────────────────────────────

test('AC2: Oppdrag on → an Oppdrag books its duration up to its real due date', () => {
  const opp = sak({ id: 'opp', type: 'oppdrag', duration: 5, dueDate: inDays(14), caseBuffer: 3 });
  const off = load([opp], { counts: ALL_OFF });
  const on  = load([opp], { counts: Object.assign({}, ALL_OFF, { oppdrag: true }) });
  assert.strictEqual(off.computeBelegg(60).busy, 0);
  assert.strictEqual(on.computeBelegg(60).busy, 5);
  assert.strictEqual(on.beleggCaseDays(opp, (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })(), 0, 60).planDue, inDays(14));
});

test('AC3: Oppdrag on, overdue → its whole duration is booked from today', () => {
  const opp = sak({ id: 'opp', type: 'oppdrag', duration: 4, dueDate: inDays(-3) });
  const on = load([opp], { counts: Object.assign({}, ALL_OFF, { oppdrag: true }) });
  assert.strictEqual(on.computeBelegg(60).busy, 4);
  assert.strictEqual(on.beleggBreakdown(60).items[0].kind, 'overdue');
});

test('AC4: Oppdrag on → a finished (Avsluttet) Oppdrag never counts', () => {
  const opp = sak({ id: 'opp', type: 'oppdrag', duration: 4, status: 'avsluttet', dueDate: inDays(5) });
  const on = load([opp], { counts: Object.assign({}, ALL_OFF, { oppdrag: true }) });
  assert.strictEqual(on.countsInBelegg(opp), false);
  assert.strictEqual(on.beleggExclusionReason(opp), 'avsluttet');
});

// ── AC5: Ikke fordelt ──────────────────────────────

test('AC5: Ikke fordelt on → counts in the main figure and the potential add-on is gone', () => {
  const un = sak({ id: 'un', unassigned: true, dueDate: inDays(12) });
  const off = load([un], { counts: ALL_OFF });
  const on  = load([un], { counts: Object.assign({}, ALL_OFF, { unassigned: true }) });
  assert.strictEqual(off.computeBelegg(60).busy, 0);
  assert.ok(off.computeBelegg(60).potentialPct > 0);
  const r = on.computeBelegg(60);
  assert.strictEqual(r.busy, 10);
  assert.strictEqual(r.potentialBusy, 0);
  assert.strictEqual(r.potentialPct, 0);
  const b = on.beleggBreakdown(60);
  assert.strictEqual(b.potentialCount, 0);
  assert.strictEqual(b.excluded.unassigned.length, 0);
  assert.match(on.beleggBreakdownHtml(b), /ikke fordelt/);
});

// ── AC6: Sendt til medlesing ───────────────────────

test('AC6: Medlesing on → a case sent to medlesing books its window, overdue penalty too', () => {
  const m = sak({ id: 'medl', dueDate: inDays(15), history: [{ status: 'ny', date: inDays(-30) }] });
  const late = sak({ id: 'medl2', dueDate: inDays(-2), history: [{ status: 'ny', date: inDays(-30) }] });
  const log = MEDL.concat([{ id: 'm2', caseId: 'medl2', caseNumber: 'X', reader: 'Ola', sent: inDays(-3), returned: null }]);
  const off = load([m, late], { medlLog: log, counts: ALL_OFF });
  const on  = load([m, late], { medlLog: log, counts: Object.assign({}, ALL_OFF, { medl: true }) });
  assert.strictEqual(off.computeBelegg(60).busy, 0);
  assert.strictEqual(on.computeBelegg(60).busy, 20);
  const b = on.beleggBreakdown(60);
  assert.strictEqual(b.excluded.medl.length, 0);
  assert.match(on.beleggBreakdownHtml(b), /hos medleser/);
});

// ── AC15: Viderebehandling ─────────────────────────

test('AC15: Viderebehandling off → VB cases (also overdue and postponed) book 0 days, with a reason', () => {
  const vb   = sak({ id: 'vb', status: 'viderebehandling', dueDate: inDays(5) });
  const vbL  = sak({ id: 'vbl', status: 'viderebehandling', dueDate: inDays(-6) });
  const vbP  = sak({ id: 'vbp', status: 'viderebehandling', dueDate: inDays(-2), caseBuffer: -5 });
  const ny   = sak({ id: 'ny', dueDate: inDays(20) });
  const off = load([vb, vbL, vbP, ny], { counts: Object.assign({}, ALL_OFF, { viderebehandling: false }) });
  assert.strictEqual(off.computeBelegg(60).busy, 10);
  const b = off.beleggBreakdown(60);
  assert.deepStrictEqual(plain(b.excluded.vb_off.map((x) => x.id).sort()), ['vb', 'vbl', 'vbp']);
  assert.ok(off.BELEGG_EXCLUSION_ORDER.indexOf('vb_off') !== -1);
  assert.ok(off.BELEGG_EXCLUSION_LABELS.vb_off);
  assert.match(off.beleggBreakdownHtml(b), /Viderebehandling \(slått av\)/);
});

// ── AC7–8: never/always ────────────────────────────

test('AC7: Fristarkiv, Avsluttet and OP wait phases never count, whatever the switches', () => {
  const ALL_ON = { oppdrag: true, unassigned: true, medl: true, viderebehandling: true };
  const f = load([], { counts: ALL_ON });
  assert.strictEqual(f.countsInBelegg(sak({ status: 'fristarkiv', dueDate: inDays(5) })), false);
  assert.strictEqual(f.countsInBelegg(sak({ status: 'fristarkiv', unassigned: true, dueDate: inDays(5) })), false);
  assert.strictEqual(f.countsInBelegg(sak({ status: 'avsluttet', dueDate: inDays(5) })), false);
  assert.strictEqual(f.countsInBelegg(sak({ type: 'op', status: 'op_svar', dueDate: inDays(5), op: {} })), false);
  assert.strictEqual(f.countsInBelegg(sak({ dueDate: '' })), false);
});

test('AC8: a postponed VB case keeps its planned window with the other switches on', () => {
  const vbP = sak({ id: 'vbp', status: 'viderebehandling', dueDate: inDays(-2), caseBuffer: -10 });
  const off = load([vbP], { counts: ALL_OFF });
  const on  = load([vbP], { counts: { oppdrag: true, unassigned: true, medl: true, viderebehandling: true } });
  assert.deepStrictEqual(plain(on.computeBelegg(60)), plain(off.computeBelegg(60)));
  assert.strictEqual(on.computeBelegg(60).busy, 3);
});

test('AC8: OP work phases and Ny cases are not affected by the switches', () => {
  const opW = sak({ type: 'op', status: 'op_formalia', dueDate: inDays(5), op: {} });
  const ny  = sak({ dueDate: inDays(5) });
  [ALL_OFF, { oppdrag: true, unassigned: true, medl: true, viderebehandling: false }].forEach((c) => {
    const f = load([], { counts: c });
    assert.strictEqual(f.countsInBelegg(opW), true);
    assert.strictEqual(f.countsInBelegg(ny), true);
  });
});

// ── AC9: workdays ──────────────────────────────────

test('AC9: weekends/holidays inside a switched-in case\'s window are not counted', () => {
  // Every third day off: a 4-day Oppdrag window still costs 4 workdays
  const nonWork = (d) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 86400000) % 3 === 2; };
  const opp = sak({ id: 'opp', type: 'oppdrag', duration: 4, dueDate: inDays(20) });
  const on = load([opp], { counts: Object.assign({}, ALL_OFF, { oppdrag: true }), isNonWorkday: nonWork });
  assert.strictEqual(on.computeBelegg(60).busy, 4);
});

// ── AC10: labels ───────────────────────────────────

test('AC10 (4.108.0 AC8): switched-off groups point to the switches above in the panel', () => {
  const f = load(fixture(), { medlLog: MEDL, counts: ALL_OFF });
  const html = f.beleggBreakdownHtml(f.beleggBreakdown(60), { counts: ALL_OFF });
  ['oppdrag', 'unassigned', 'medl'].forEach((k) => assert.match(f.BELEGG_EXCLUSION_LABELS[k], /\(kan slås på over\)/));
  assert.match(html, /kan slås på over/);
  assert.doesNotMatch(html, /i Innstillinger\)/);
});

test('AC10: an Oppdrag in the breakdown is labelled as an Oppdrag', () => {
  const opp = sak({ id: 'opp', type: 'oppdrag', duration: 4, dueDate: inDays(8) });
  const on = load([opp], { counts: Object.assign({}, ALL_OFF, { oppdrag: true }) });
  const b = on.beleggBreakdown(60);
  assert.strictEqual(b.items[0].source, 'oppdrag');
  assert.match(on.beleggBreakdownHtml(b), /Oppdrag · varighet 4 d/);
});

// ── AC11: empty data ───────────────────────────────

test('AC11: no cases → 0 % and no error, whatever the switches', () => {
  const f = load([], { counts: { oppdrag: true, unassigned: true, medl: true, viderebehandling: false } });
  const r = f.computeBelegg(60);
  assert.strictEqual(r.pct1, 0);
  assert.strictEqual(r.potentialPct, 0);
  assert.strictEqual(f.beleggBreakdown(60).items.length, 0);
});

// ── AC13: export/import ────────────────────────────

test('AC13: beleggCounts survives an import; old files and junk change nothing', () => {
  const f = load([]);
  const bc = { oppdrag: true, unassigned: false, medl: true, viderebehandling: false };
  assert.deepStrictEqual(plain(f.readImportSettings(JSON.parse(JSON.stringify({ beleggCounts: bc }))).beleggCounts), bc);
  assert.ok(!('beleggCounts' in f.readImportSettings({ cases: [] })));
  assert.ok(!('beleggCounts' in f.readImportSettings({ beleggCounts: [true] })));
  assert.ok(!('beleggCounts' in f.readImportSettings({ beleggCounts: 'x' })));
  assert.deepStrictEqual(plain(f.readImportSettings({ beleggCounts: { oppdrag: 'ja' } }).beleggCounts), ALL_OFF);
});

// ── Review fixes ───────────────────────────────────

test('AC7: an Oppdrag in Fristarkiv (old/imported data) never counts, reason Fristarkiv', () => {
  const opp = sak({ id: 'opp', type: 'oppdrag', duration: 4, status: 'fristarkiv', dueDate: inDays(5) });
  const on = load([opp], { counts: Object.assign({}, ALL_OFF, { oppdrag: true }) });
  assert.strictEqual(on.countsInBelegg(opp), false);
  assert.strictEqual(on.beleggExclusionReason(opp), 'fristarkiv');
});

test('AC10/15: the reason names the switch that is actually off', () => {
  const vbMedl = sak({ id: 'medl', status: 'viderebehandling', dueDate: inDays(15), history: [{ status: 'viderebehandling', date: inDays(-30) }] });
  const vbUn = sak({ id: 'un', status: 'viderebehandling', unassigned: true, dueDate: inDays(15) });
  const f = load([], { medlLog: MEDL, counts: { oppdrag: false, unassigned: true, medl: true, viderebehandling: false } });
  assert.strictEqual(f.countsInBelegg(vbMedl, MEDL), false);
  assert.strictEqual(f.beleggExclusionReason(vbMedl, MEDL), 'vb_off');
  assert.strictEqual(f.beleggExclusionReason(vbUn, MEDL), 'vb_off');
  // With its switch off, the medlesing reason is still given
  const g = load([], { medlLog: MEDL, counts: Object.assign({}, ALL_OFF, { viderebehandling: false }) });
  assert.strictEqual(g.beleggExclusionReason(vbMedl, MEDL), 'medl');
});

test('AC13: the export file carries beleggCounts', () => {
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');
  assert.match(extractFunctionSource(HTML, 'makeExportPayload'), /beleggCounts:\s*beleggCounts/);
  const imp = extractFunctionSource(HTML, 'act_DATA_IMPORT');
  assert.match(imp, /'beleggCounts' in s\) \{ beleggCounts = s\.beleggCounts; saveBeleggCounts\(beleggCounts\)/);
});

// ── 4.108.0: the switches inside «Hva teller?» ─────

const SWITCH_KEYS = ['oppdrag', 'unassigned', 'medl', 'viderebehandling'];
function switchesIn(html) {
  const out = {};
  const re = /<input type="checkbox"[^>]*data-bw-count="([a-z]+)"[^>]*>/g;
  let m;
  while ((m = re.exec(html))) out[m[1]] = m[0];
  return out;
}

test('panel AC1: the four switches show with the stored values', () => {
  const counts = { oppdrag: true, unassigned: false, medl: true, viderebehandling: false };
  const f = load(fixture(), { medlLog: MEDL, counts });
  const sw = switchesIn(f.beleggBreakdownHtml(f.beleggBreakdown(60), { counts }));
  assert.deepStrictEqual(Object.keys(sw), SWITCH_KEYS);
  SWITCH_KEYS.forEach((k) => {
    assert.strictEqual(/\schecked/.test(sw[k]), counts[k], k + ' checked state');
    assert.match(sw[k], new RegExp('id="bw-count-' + k + '"'));
    assert.doesNotMatch(sw[k], /disabled/);
  });
});

test('panel AC7: every switch sits inside its own <label> with visible text', () => {
  const f = load(fixture(), { counts: ALL_OFF });
  const html = f.beleggBreakdownHtml(f.beleggBreakdown(60), { counts: ALL_OFF });
  ['Oppdrag', 'Ikke fordelt', 'Hos medleser', 'Viderebehandling'].forEach((t) => {
    assert.match(html, new RegExp('<label[^>]*><input type="checkbox"[^>]*>\\s*' + t + '</label>'));
  });
  assert.match(html, /<fieldset class="bw-counts"><legend[^>]*>Ta med<\/legend>/);
});

test('panel AC5: a read-only tab shows the switches disabled', () => {
  const f = load(fixture(), { counts: ALL_OFF });
  const sw = switchesIn(f.beleggBreakdownHtml(f.beleggBreakdown(60), { counts: ALL_OFF, readOnly: true }));
  SWITCH_KEYS.forEach((k) => assert.match(sw[k], /\sdisabled/));
});

test('panel AC6: with no cases the switches still show, with the empty text', () => {
  const f = load([], { counts: ALL_OFF });
  const html = f.beleggBreakdownHtml(f.beleggBreakdown(60), { counts: ALL_OFF });
  assert.strictEqual(Object.keys(switchesIn(html)).length, 4);
  assert.match(html, /Ingen saker teller i belegget nå/);
});

test('panel: without opts (old callers) no switches are drawn', () => {
  const f = load(fixture(), { counts: ALL_OFF });
  assert.strictEqual(Object.keys(switchesIn(f.beleggBreakdownHtml(f.beleggBreakdown(60)))).length, 0);
});

test('panel AC2/3: the change handler syncs Innstillinger and redraws the card', () => {
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');
  const act = extractFunctionSource(HTML, 'act_SETTINGS_BELEGG_COUNTS_CHANGE');
  assert.match(act, /_renderBeleggCountInputs\(\)/);
  assert.match(act, /renderBeleggCard\(\)/);
  assert.match(extractFunctionSource(HTML, 'renderBeleggWhy'), /beleggBreakdownHtml\(beleggBreakdown\(beleggHorizon\), \{ counts: beleggCounts, readOnly: /);
  assert.match(HTML, /'belegg-why-count':/);
});
