'use strict';
// «Hva teller?» — the breakdown behind the Belegg figure on Hjem. It must use
// the same numbers as the figure: the parts add up to the shown total, and a
// case is either an item or excluded with a reason, never both and never lost.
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

const FNS = ['beleggBreakdown', 'beleggCaseDays', 'beleggExclusionReason', 'computeBelegg', 'countsInBelegg',
  'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart',
  'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor',
  'canPostpone', 'deadlineFor', 'postponedDaysFor',
  'isMedlDone', 'medlPhaseStart', 'canSendToMedleser'];

function load(cases, opts) {
  opts = opts || {};
  return loadFunctions(FNS, {
    vars: ['OVERDUE_PENALTY_WORKDAYS', 'WORK_WINDOW_DEFAULTS', 'BELEGG_EXCLUSION_ORDER'],
    globals: {
      cases: cases,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      vacations: opts.vacations || [],
      typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 },
      isNonWorkday: opts.isNonWorkday || (() => false),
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
    sak({ id: 'nodue', caseNumber: 'NO20250011', dueDate: '' }),
    op('op_formalia', { received: inDays(-1), replyDue: inDays(10) }, { id: 'opf', caseNumber: 'OP 2026/00001', dueDate: inDays(5) }),
    op('op_svar', { replyDue: inDays(10) }, { id: 'ops', caseNumber: 'OP 2026/00002', dueDate: inDays(10) }),
  ];
}

// ── AC1: the parts add up to the figure ─────────────────────────────────────

test('AC1: items sum to computeBelegg().busy and pct matches the shown figure', () => {
  const f = load(fixture());
  [30, 60, 90, 200].forEach((h) => {
    const b = f.beleggBreakdown(h, MEDL);
    const r = f.computeBelegg(h, MEDL);
    const sum = b.items.reduce((s, i) => s + i.days, 0);
    assert.strictEqual(sum, r.busy, 'sum at horizon ' + h);
    assert.strictEqual(b.busy, r.busy);
    assert.strictEqual(b.pct, r.pct1);
    assert.strictEqual(b.avail, r.avail);
    assert.strictEqual(b.potentialPct, r.potentialPct);
  });
});

test('AC1: every case is accounted for exactly once (item or excluded)', () => {
  const list = fixture();
  const b = load(list).beleggBreakdown(60, MEDL);
  const own = b.items.filter((i) => !i.provisional).map((i) => i.id);
  const excl = [].concat(...Object.values(b.excluded)).map((x) => x.id);
  list.forEach((c) => {
    const n = own.filter((id) => id === c.id).length + excl.filter((id) => id === c.id).length;
    assert.strictEqual(n, 1, c.id);
  });
});

// ── AC2–5: what each case contributes ───────────────────────────────────────

function item(b, id, prov) { return b.items.find((i) => i.id === id && !!i.provisional === !!prov); }

test('AC2: Ny and Viderebehandling count their work window', () => {
  const b = load(fixture()).beleggBreakdown(60, MEDL);
  assert.deepStrictEqual(plain(item(b, 'ny')).kind, 'window');
  assert.strictEqual(item(b, 'ny').days, 10);
  assert.strictEqual(item(b, 'ny').windowDays, 10);
  assert.strictEqual(item(b, 'ny').source, 'ny');
  assert.strictEqual(item(b, 'vb').days, 3);
  assert.strictEqual(item(b, 'vb').source, 'viderebehandling');
});

test('AC2: a window cut by the end of the period counts only the days inside it', () => {
  const b = load([sak({ id: 'a', dueDate: inDays(33) })]).beleggBreakdown(30);
  // Window covers offsets 24..33; the period is 0..29 → 6 days
  assert.strictEqual(item(b, 'a').days, 6);
  assert.strictEqual(item(b, 'a').windowDays, 10);
});

test('AC3: an overdue case costs the flat penalty', () => {
  const f = load(fixture());
  const b = f.beleggBreakdown(60, MEDL);
  assert.strictEqual(item(b, 'late').kind, 'overdue');
  assert.strictEqual(item(b, 'late').days, f.OVERDUE_PENALTY_WORKDAYS);
});

test('AC4: a postponed soft case follows its plan date, not the penalty', () => {
  const b = load(fixture()).beleggBreakdown(60, MEDL);
  const p = item(b, 'post');
  assert.strictEqual(p.kind, 'window');
  assert.strictEqual(p.due, inDays(3));
  assert.strictEqual(p.days, 3);
});

test('AC5: OP work phase and the provisional Avgjørelse block are items; the wait phase is excluded', () => {
  const b = load(fixture()).beleggBreakdown(200, MEDL);
  assert.strictEqual(item(b, 'opf').source, 'op');
  assert.strictEqual(item(b, 'opf').phase, 'Formalia');
  assert.strictEqual(item(b, 'opf').days, 1);
  assert.strictEqual(item(b, 'opf', true).source, 'op_provisional');
  assert.strictEqual(item(b, 'opf', true).days, 10);
  assert.strictEqual(item(b, 'ops', true).source, 'op_provisional');
  assert.ok(b.excluded.op_wait.some((x) => x.id === 'ops'));
  assert.ok(!item(b, 'ops'));
});

// ── AC6–8: what is left out, and why ────────────────────────────────────────

test('AC6: excluded cases carry the right reason', () => {
  const b = load(fixture()).beleggBreakdown(60, MEDL);
  const ids = (k) => b.excluded[k].map((x) => x.id);
  assert.deepStrictEqual(plain(ids('fristarkiv')), ['fa']);
  assert.deepStrictEqual(plain(ids('oppdrag')), ['opp']);
  assert.deepStrictEqual(plain(ids('unassigned')), ['un']);
  assert.deepStrictEqual(plain(ids('avsluttet')), ['done']);
  assert.deepStrictEqual(plain(ids('medl')), ['medl']);
  assert.deepStrictEqual(plain(ids('op_wait')), ['ops']);
  assert.deepStrictEqual(plain(ids('no_due')), ['nodue']);
});

test('AC6: without a medlesing log the case counts again', () => {
  const b = load(fixture()).beleggBreakdown(60, []);
  assert.ok(item(b, 'medl'));
  assert.strictEqual(b.excluded.medl.length, 0);
});

test('AC7: a counted case outside the period is listed as later, not as an item', () => {
  const b = load(fixture()).beleggBreakdown(60, MEDL);
  assert.ok(!item(b, 'far'));
  assert.deepStrictEqual(plain(b.excluded.later.map((x) => x.id)), ['far']);
});

test('AC8: beleggExclusionReason is null exactly when countsInBelegg is true', () => {
  const f = load(fixture());
  fixture().concat([null, sak({ status: 'weird' }), op('avsluttet')]).forEach((c) => {
    [[], MEDL].forEach((log) => {
      assert.strictEqual(f.beleggExclusionReason(c, log) === null, f.countsInBelegg(c, log), JSON.stringify(c));
    });
  });
});

test('AC6: every reason has a place in the display order', () => {
  const f = load([]);
  const b = f.beleggBreakdown(60, []);
  assert.deepStrictEqual(plain(Object.keys(b.excluded).sort()), plain(f.BELEGG_EXCLUSION_ORDER.slice().sort()));
});

// ── AC9: weekends, holidays, vacation ───────────────────────────────────────

test('AC9: non-workdays are skipped in both the windows and the capacity; the sum still holds', () => {
  const weekend = (d) => d.getDay() === 0 || d.getDay() === 6;
  const vacations = [{ from: inDays(40), to: inDays(44) }];
  const inVac = (d) => { const s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return s >= vacations[0].from && s <= vacations[0].to; };
  const f = load(fixture(), { isNonWorkday: (d) => weekend(d) || inVac(d), vacations: vacations });
  const b = f.beleggBreakdown(60, MEDL);
  const r = f.computeBelegg(60, MEDL);
  assert.strictEqual(b.items.reduce((s, i) => s + i.days, 0), r.busy);
  assert.strictEqual(b.avail + b.offDays, 60);
  assert.strictEqual(b.vac, 5);
  assert.ok(b.offDays >= 16 + 3, 'at least 8 weekends plus the vacation weekdays');
  // The Ny window is 10 workdays, all inside the period even when stretched back
  assert.strictEqual(item(b, 'ny').days, 10);
});

// ── AC10–11: empty data and order ───────────────────────────────────────────

test('AC10: no cases gives an empty breakdown at 0 %', () => {
  const b = load([]).beleggBreakdown(60, []);
  assert.deepStrictEqual(plain(b.items), []);
  assert.strictEqual(b.busy, 0);
  assert.strictEqual(b.pct, 0);
  Object.keys(b.excluded).forEach((k) => assert.strictEqual(b.excluded[k].length, 0, k));
});

test('AC11: items are sorted by days, largest first, then by date', () => {
  const b = load(fixture()).beleggBreakdown(200, MEDL);
  for (let i = 1; i < b.items.length; i++) {
    const a = b.items[i - 1], c = b.items[i];
    assert.ok(a.days > c.days || (a.days === c.days && a.due <= c.due), a.id + ' before ' + c.id);
  }
});

// ── AC10/12: the panel text ─────────────────────────────────────────────────

function loadHtml(cases) {
  return loadFunctions(FNS.concat(['beleggBreakdownHtml', 'esc', 'formatDate']), {
    vars: ['OVERDUE_PENALTY_WORKDAYS', 'WORK_WINDOW_DEFAULTS', 'BELEGG_EXCLUSION_ORDER', 'BELEGG_EXCLUSION_LABELS'],
    globals: {
      cases: cases,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      vacations: [], typeBuffers: { ny: 0, viderebehandling: 0 },
      planRules: { soft: { ny: false, viderebehandling: true }, maxPostpone: 14 },
      opPlan: { formaliaDays: 1, replyDays: 112 }, isNonWorkday: () => false, medlLog: [],
    },
  });
}

test('AC10: the empty panel says nothing counts and shows 0 %', () => {
  const f = loadHtml([]);
  const html = f.beleggBreakdownHtml(f.beleggBreakdown(60, []));
  assert.match(html, /Ingen saker teller i belegget nå/);
  assert.match(html, /0 %/);
  assert.doesNotMatch(html, /<table/);
});

test('AC12: the panel lists items with the sum, reasons with counts, and escapes case text', () => {
  const list = fixture().concat([sak({ id: 'evil', caseNumber: '<img src=x onerror=alert(1)>', dueDate: inDays(25) })]);
  const f = loadHtml(list);
  const b = f.beleggBreakdown(60, MEDL);
  const html = f.beleggBreakdownHtml(b);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x/);
  assert.match(html, new RegExp(b.pct + ' %'));
  assert.match(html, new RegExp('>' + b.busy + '<'));
  assert.match(html, /Forfalt/);
  assert.match(f.beleggBreakdownHtml(f.beleggBreakdown(200, MEDL)), /Avgjørelse \(anslått\)/);
  assert.match(html, /data-sak-id="late"/);
  // Reasons, each with its count
  assert.match(html, /Fristarkiv[^<]*<\/span> <span class="bw-count">1</);
  assert.match(html, /Oppdrag/);
  assert.match(html, /medlesing/i);
  // Avsluttet: count only, no list of case numbers
  assert.doesNotMatch(html, /NO20250008/);
});

// ── Review follow-ups ───────────────────────────────────────────────────────

test('R1: «Frist» is the real deadline; a postponed case that is overdue says so, with its plan date', () => {
  const f = loadHtml(fixture());
  const b = f.beleggBreakdown(60, MEDL);
  const p = item(b, 'post');
  assert.strictEqual(p.deadline, inDays(-2));
  assert.strictEqual(p.overdue, true);
  assert.strictEqual(p.due, inDays(3)); // counting still follows the plan
  assert.strictEqual(item(b, 'ny').deadline, inDays(20));
  assert.strictEqual(item(b, 'ny').overdue, false);
  const html = f.beleggBreakdownHtml(b);
  const row = html.split('<tr').find((r) => r.indexOf('data-sak-id="post"') > -1);
  assert.match(row, /forfalt/);
  assert.match(row, /planlagt/);
  const nyRow = html.split('<tr').find((r) => r.indexOf('data-sak-id="ny"') > -1);
  assert.doesNotMatch(nyRow, /planlagt|forfalt/);
});

// The app shows deadlineFor everywhere (Frister list, case page): with a
// positive buffer that is the buffered date, so the panel shows the same.
test('R1: a Ny case with a buffer shows the same date as the Frister list (deadlineFor)', () => {
  const list = [sak({ id: 'buf', dueDate: inDays(30), caseBuffer: 5 })];
  const f = loadHtml(list);
  const b = f.beleggBreakdown(60, []);
  assert.strictEqual(item(b, 'buf').deadline, f.deadlineFor(list[0]));
  assert.strictEqual(item(b, 'buf').deadline, inDays(25));
  assert.doesNotMatch(f.beleggBreakdownHtml(b), /planlagt/);
});

test('R5: potentialCount counts only unassigned cases that add something in the period', () => {
  const list = [sak({ id: 'u1', unassigned: true, dueDate: inDays(10) }), sak({ id: 'u2', unassigned: true, dueDate: inDays(300) })];
  const b = load(list).beleggBreakdown(60, []);
  assert.strictEqual(b.excluded.unassigned.length, 2);
  assert.strictEqual(b.potentialCount, 1);
});

test('C4/C15: reason texts do not point at lines that may be missing, and explain Oppdrag', () => {
  const f = loadHtml([sak({ id: 'u', unassigned: true, dueDate: inDays(300) }), sak({ id: 'o', type: 'oppdrag', dueDate: inDays(5) })]);
  const html = f.beleggBreakdownHtml(f.beleggBreakdown(60, []));
  assert.doesNotMatch(html, /tillegget over/);
  assert.match(html, /Oppdrag — tar tid i planen, men teller ikke i belegget/);
});
