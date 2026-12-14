'use strict';
// Automatisk planlegging («⇄ Planlegg»): planSchedule foreslår en ny buffer per
// sak, slik at flest mulig saker samtidig blir så lav som reglene tillater.
// Fast frist: aldri etter fristen. Myk frist: etter fristen bare når det
// senker toppen, høyst maxPostpone dager. Etterslep (myke saker der fristen
// alt er passert) settes i kø fra i dag, eldste først.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const TODAY = '2026-12-01'; // tirsdag

function weekend(d) { return d.getDay() === 0 || d.getDay() === 6; }

const PLAN_FNS = ['planSchedule', 'planEarliestStart', 'planCounts', 'planTypeKey', 'normalizePlanRules', 'isSoftDeadline',
  'planApplyPatches', 'planStripText',
  'workWindowDays', 'effDueFor', 'getEffectiveDueDate', 'bufferAppliesTo', 'bufferDaysFor',
  'typeBufferFor', 'canPostpone'];
const PLAN_VARS = ['TYPE_BUFFER_MAX', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX', 'PLAN_EXTRA_DAYS'];

function load(opts) {
  opts = opts || {};
  return loadFunctions(PLAN_FNS.concat(opts.fns || []), {
    vars: PLAN_VARS.concat(opts.vars || []),
    globals: Object.assign({
      typeBuffers: { ny: 0, viderebehandling: 0 },
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      WORK_WINDOW_DEFAULTS: { ny: 10, viderebehandling: 3, oppdrag: 2, op_formalia: 1, op_oppstart: 1, op_avgjorelse: 10 },
      isNonWorkday: weekend,
      isUnassigned: (c) => !!(c && c.unassigned),
      planRules: undefined,
    }, opts.globals || {}),
  });
}

const plain = (o) => JSON.parse(JSON.stringify(o));
let seq = 0;
const ny  = (due, extra) => Object.assign({ id: 'n' + (++seq), caseNumber: 'N' + seq, type: 'sak', status: 'ny', dueDate: due }, extra);
const vb  = (due, extra) => Object.assign({ id: 'v' + (++seq), caseNumber: 'V' + seq, type: 'sak', status: 'viderebehandling', dueDate: due }, extra);
const opp = (due, dur, extra) => Object.assign({ id: 'o' + (++seq), caseNumber: 'O' + seq, type: 'oppdrag', status: 'ny', dueDate: due, duration: dur }, extra);

const ALL_TYPES = ['ny', 'fristarkiv', 'viderebehandling', 'oppdrag', 'op'];

function run(fns, cases, extra) {
  return plain(fns.planSchedule(Object.assign({
    cases: cases, today: TODAY, horizonDays: 90, typeFilter: ALL_TYPES,
    rules: fns.normalizePlanRules(null), kept: {}, nonWorkday: weekend,
  }, extra || {})));
}
const changeOf = (res, id) => res.changes.find((c) => c.id === id);
const rules = (fns, over) => fns.normalizePlanRules(Object.assign({}, plain(fns.normalizePlanRules(null)), over));

// ── Innstillingene ──────────────────────────────────────────────────────────

test('normalizePlanRules: missing or invalid data gives today\'s behaviour', () => {
  const { normalizePlanRules } = load();
  const def = { soft: { ny: false, viderebehandling: true }, maxPostpone: 14, mode: 'late',
    movable: { ny: true, viderebehandling: true, op_avgjorelse: false }, prioNoLimit: false };
  assert.deepStrictEqual(plain(normalizePlanRules(null)), def);
  assert.deepStrictEqual(plain(normalizePlanRules('x')), def);
  assert.deepStrictEqual(plain(normalizePlanRules([])), def);
  assert.deepStrictEqual(plain(normalizePlanRules({ soft: 'x', movable: 3, mode: 'sideways', maxPostpone: 'a' })), def);
});

test('normalizePlanRules: each field is validated on its own; partial data keeps the rest', () => {
  const { normalizePlanRules } = load();
  const r = plain(normalizePlanRules({ soft: { ny: true }, mode: 'early', maxPostpone: 7.8, movable: { op_avgjorelse: true, ny: 'yes' } }));
  assert.deepStrictEqual(r.soft, { ny: true, viderebehandling: true });
  assert.strictEqual(r.mode, 'early');
  assert.strictEqual(r.maxPostpone, 7);
  assert.deepStrictEqual(r.movable, { ny: true, viderebehandling: true, op_avgjorelse: true });
  assert.strictEqual(normalizePlanRules({ maxPostpone: -1 }).maxPostpone, 14);
  assert.strictEqual(normalizePlanRules({ maxPostpone: 91 }).maxPostpone, 14);
  assert.strictEqual(normalizePlanRules({ maxPostpone: 0 }).maxPostpone, 0);
  assert.strictEqual(normalizePlanRules({ maxPostpone: 90 }).maxPostpone, 90);
});

// ── Myk frist styrer også dra og «Rediger sak» ───────────────────────────────

test('canPostpone: follows the firm/soft setting; defaults to Viderebehandling only', () => {
  let f = load();
  assert.strictEqual(f.canPostpone(vb('2026-12-10')), true);
  assert.strictEqual(f.canPostpone(ny('2026-12-10')), false);
  f = load({ globals: { planRules: { soft: { ny: true, viderebehandling: false } } } });
  assert.strictEqual(f.canPostpone(ny('2026-12-10')), true);
  assert.strictEqual(f.canPostpone(vb('2026-12-10')), false);
  // Aldri Fristarkiv, oppdrag eller OP-saker
  assert.strictEqual(f.canPostpone(ny('2026-12-10', { status: 'fristarkiv' })), false);
  assert.strictEqual(f.canPostpone(opp('2026-12-10', 2)), false);
  assert.strictEqual(f.canPostpone({ type: 'op', status: 'op_avgjorelse', dueDate: '2026-12-10' }), false);
});

test('bufferDaysFor: a postponed Ny falls back to its due date when Ny is firm again', () => {
  const soft = load({ globals: { planRules: { soft: { ny: true, viderebehandling: true } } } });
  const firm = load();
  const c = ny('2026-12-10', { caseBuffer: -5 });
  assert.strictEqual(soft.bufferDaysFor(c), -5);
  assert.strictEqual(firm.bufferDaysFor(c), 0);
});

test('modalCaseBuffer: a negative buffer is kept only for a soft type', () => {
  const fns = ['modalCaseBuffer'];
  const soft = load({ fns, globals: { planRules: { soft: { ny: true, viderebehandling: true } } } });
  const firm = load({ fns });
  assert.strictEqual(soft.modalCaseBuffer(null, 'ny', '-4'), -4);
  assert.strictEqual(firm.modalCaseBuffer(null, 'ny', '-4'), 0);
  assert.strictEqual(firm.modalCaseBuffer(null, 'viderebehandling', '-4'), -4);
  assert.strictEqual(soft.modalCaseBuffer(null, 'fristarkiv', '-4'), null);
});

test('isSoftDeadline: only Ny and Viderebehandling can be soft; OP Avgjørelse and oppdrag are always firm', () => {
  const f = load();
  const r = rules(f, { soft: { ny: true, viderebehandling: true } });
  assert.strictEqual(f.isSoftDeadline(ny('2026-12-10'), r), true);
  assert.strictEqual(f.isSoftDeadline(vb('2026-12-10'), r), true);
  assert.strictEqual(f.isSoftDeadline(opp('2026-12-10', 2), r), false);
  assert.strictEqual(f.isSoftDeadline({ type: 'op', status: 'op_avgjorelse', dueDate: '2026-12-10' }, r), false);
});

// ── AC1: ingenting å gjøre ──────────────────────────────────────────────────

test('AC1: no cases, or none that can move, gives no changes', () => {
  const f = load();
  let r = run(f, []);
  assert.deepStrictEqual(r.changes, []);
  assert.strictEqual(r.peakBefore, 0);
  assert.strictEqual(r.peakAfter, 0);
  r = run(f, [opp('2026-12-10', 2)]);
  assert.deepStrictEqual(r.changes, []);
  assert.strictEqual(r.peakBefore, 1);
});

// ── AC2: saker utenfor planen ───────────────────────────────────────────────

test('AC2: Fristarkiv, OP waiting phases, Avsluttet and unassigned never change and are not counted', () => {
  const f = load();
  const list = [
    ny('2026-12-10', { status: 'fristarkiv' }),
    ny('2026-12-10', { status: 'avsluttet' }),
    ny('2026-12-10', { unassigned: true }),
    opp('2026-12-10', 2, { status: 'avsluttet' }),
    { id: 'w', caseNumber: 'OP W', type: 'op', status: 'op_svar', dueDate: '2026-12-10', op: {} },
  ];
  const r = run(f, list);
  assert.deepStrictEqual(r.changes, []);
  assert.strictEqual(r.peakBefore, 0);
  assert.strictEqual(r.peakAfter, 0);
});

// ── AC3: oppdrag tar plass, men flyttes aldri ───────────────────────────────

test('AC3: an oppdrag never moves, but other cases are planned around it', () => {
  const f = load();
  const o = opp('2026-12-18', 2);      // 17.–18. des.
  const n = ny('2026-12-18');          // 7.–18. des.
  const r = run(f, [o, n]);
  assert.strictEqual(changeOf(r, o.id), undefined);
  const c = changeOf(r, n.id);
  assert.strictEqual(c.to, '2026-12-16');
  assert.strictEqual(c.buffer, 2);
  assert.strictEqual(r.peakBefore, 2);
  assert.strictEqual(r.peakAfter, 1);
});

// ── AC4: fast frist ─────────────────────────────────────────────────────────

test('AC4: a firm case never ends after its due date, in either mode', () => {
  const f = load();
  // To Ny med samme frist og for lite plass før den: toppen blir 2, men ingen går forbi fristen
  const a = ny('2026-12-18'), b = ny('2026-12-18');
  ['late', 'early'].forEach((mode) => {
    const r = run(f, [a, b], { rules: rules(f, { mode }) });
    [a, b].forEach((c) => {
      const ch = changeOf(r, c.id);
      if (ch) assert.ok(ch.to <= c.dueDate, mode + ': ' + ch.to);
      if (ch) assert.ok(ch.buffer >= 0);
    });
    assert.ok(r.peakAfter <= r.peakBefore);
  });
});

// ── AC5: myk frist ──────────────────────────────────────────────────────────

test('AC5: a soft case goes past its due date only when there is no room before, and by at most maxPostpone', () => {
  const f = load();
  const o = opp('2026-12-04', 4);   // 1.–4. des. er opptatt
  const n = ny('2026-12-18');       // 7.–18. des.
  const v = vb('2026-12-16');       // 14.–16. des., kolliderer med Ny
  let r = run(f, [o, n, v]);
  assert.strictEqual(changeOf(r, n.id), undefined);
  const c = changeOf(r, v.id);
  assert.strictEqual(c.to, '2026-12-23');
  assert.strictEqual(c.buffer, -7);
  assert.strictEqual(c.late, true);
  assert.strictEqual(r.peakAfter, 1);

  // Med grense 5 dager er det ikke plass: saken blir liggende, og toppen er 2
  r = run(f, [o, n, v], { rules: rules(f, { maxPostpone: 5 }) });
  const c5 = changeOf(r, v.id);
  if (c5) assert.ok(c5.to <= '2026-12-21');
  assert.strictEqual(r.peakAfter, 2);
});

test('AC5: a soft case with room before its due date is not postponed', () => {
  const f = load();
  const v = vb('2026-12-16');
  const r = run(f, [v]);
  assert.strictEqual(changeOf(r, v.id), undefined);
});

// ── AC6: etterslep ──────────────────────────────────────────────────────────

test('AC6: overdue soft cases are queued from today, oldest first, with no limit — in both modes', () => {
  const f = load();
  const old  = vb('2026-10-01');   // 61 dager forfalt — langt over 14
  const mid  = vb('2026-11-20');
  const late = vb('2026-11-25');
  ['late', 'early'].forEach((mode) => {
    const r = run(f, [late, old, mid], { rules: rules(f, { mode }) });
    assert.strictEqual(changeOf(r, old.id).to,  '2026-12-03', mode);   // 1.–3. des.
    assert.strictEqual(changeOf(r, mid.id).to,  '2026-12-08', mode);   // 4., 7., 8. des.
    assert.strictEqual(changeOf(r, late.id).to, '2026-12-11', mode);   // 9.–11. des.
    assert.strictEqual(changeOf(r, old.id).backlog, true);
    assert.strictEqual(r.backlogEnd, '2026-12-11');
    assert.strictEqual(r.backlogLate, false);
    assert.strictEqual(r.peakAfter, 1);
  });
});

// ── AC7: forfalt fast sak ───────────────────────────────────────────────────

test('AC7: an overdue firm case stays and takes up its whole window from today', () => {
  const f = load();
  const late = ny('2026-11-27');
  const v = vb('2026-11-20');
  const r = run(f, [late, v]);
  assert.strictEqual(changeOf(r, late.id), undefined);
  // Ny-vinduet (10) fyller 1.–14. des; Viderebehandling får 15., 16., 17. des.
  assert.strictEqual(changeOf(r, v.id).to, '2026-12-17');
});

test('AC7: two overdue Ny cases overlap over their whole windows, so the peak before is 2', () => {
  const f = load();
  const r = run(f, [ny('2026-11-27'), ny('2026-11-20')]);
  assert.strictEqual(r.peakBefore, 2);
  // 10 felles arbeidsdager (1.–14. des)
  assert.strictEqual(r.overlapBefore, 10);
});

// ── AC8 + AC12: invarianter over mange tilfeldige planer ────────────────────

function rng(seed) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
function isoPlus(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }

test('AC8/AC12: the peak never rises, firm never late, soft within the limit, nothing before today, buffer ≤ 90', () => {
  const f = load();
  const rand = rng(42);
  for (let s = 0; s < 60; s++) {
    const list = [];
    const n = 2 + Math.floor(rand() * 12);
    for (let i = 0; i < n; i++) {
      const due = isoPlus(TODAY, Math.floor(rand() * 100) - 20);
      const k = rand();
      if (k < 0.45) list.push(ny(due, { caseBuffer: rand() < 0.2 ? Math.floor(rand() * 10) : null }));
      else if (k < 0.85) list.push(vb(due, { caseBuffer: rand() < 0.2 ? -Math.floor(rand() * 10) : null }));
      else list.push(opp(due, 1 + Math.floor(rand() * 4)));
    }
    const mode = rand() < 0.5 ? 'late' : 'early';
    const r = run(f, list, { rules: rules(f, { mode }) });
    assert.ok(r.peakAfter <= r.peakBefore, 'peak rose in scenario ' + s);
    if (r.peakAfter === r.peakBefore) assert.ok(r.overlapAfter <= r.overlapBefore, 'overlap rose in scenario ' + s);
    r.changes.forEach((ch) => {
      const c = list.find((x) => x.id === ch.id);
      assert.ok(ch.to >= TODAY, 'before today: ' + s);
      assert.ok(ch.buffer <= 90, 'buffer over 90: ' + s);
      assert.strictEqual(ch.buffer, daysBetween(ch.to, c.dueDate));
      if (c.status === 'ny' || c.type === 'oppdrag') assert.ok(ch.to <= c.dueDate, 'firm late: ' + s);
      if (c.type === 'oppdrag') assert.fail('oppdrag moved: ' + s);
      if (c.status === 'viderebehandling' && c.dueDate >= TODAY) assert.ok(daysBetween(c.dueDate, ch.to) <= 14, 'soft over limit: ' + s);
    });
  }
});

// ── AC9 + AC10: plassering ──────────────────────────────────────────────────

test('AC9: two Ny with the same due date and room before it are placed one after the other', () => {
  const f = load();
  const a = ny('2027-01-15'), b = ny('2027-01-15');
  const r = run(f, [a, b]);
  assert.strictEqual(r.peakBefore, 2);
  assert.strictEqual(r.peakAfter, 1);
  assert.strictEqual(r.changes.length, 1);
  // Den andre slutter arbeidsdagen før den første starter (4. jan., 10 arbeidsdager før 15. jan.)
  assert.strictEqual(r.changes[0].to, '2027-01-01');
});

test('AC10: «Sent» puts a case with free room on its due date; «Tidlig» starts the first window today', () => {
  const f = load();
  const moved = ny('2027-01-15', { caseBuffer: 7 });   // planlagt 8. jan.
  let r = run(f, [moved]);
  assert.strictEqual(changeOf(r, moved.id).to, '2027-01-15');
  assert.strictEqual(changeOf(r, moved.id).buffer, 0);

  const n = ny('2027-01-15');
  r = run(f, [n], { rules: rules(f, { mode: 'early' }) });
  assert.strictEqual(changeOf(r, n.id).to, '2026-12-14');  // 1.–14. des. = 10 arbeidsdager
});

test('AC10: «Sent» leaves a case due on a weekend alone (its window already ends on the Friday)', () => {
  const f = load();
  const n = ny('2026-12-19');  // lørdag
  assert.deepStrictEqual(run(f, [n]).changes, []);
});

// ── AC11: fridager ──────────────────────────────────────────────────────────

test('AC11: vacation is skipped — a case due right after a vacation lands before it', () => {
  const vac = (d) => weekend(d) || (d >= new Date(2026, 11, 21) && d <= new Date(2027, 0, 1));
  const f = load({ globals: { isNonWorkday: vac } });
  const o = opp('2027-01-04', 1);   // mandag etter ferien er opptatt
  const n = ny('2027-01-04');
  const r = run(f, [o, n], { nonWorkday: vac });
  assert.strictEqual(changeOf(r, n.id).to, '2026-12-18');
  assert.strictEqual(r.peakAfter, 1);
});

test('AC11: a window is never squeezed — a case moved earlier gets its full window after today', () => {
  const f = load();
  // To Ny med frist 10. des.: bare 8 arbeidsdager igjen. Den ene kan ikke
  // presses inn foran den andre, så begge blir liggende på fristen.
  const a = ny('2026-12-10'), b = ny('2026-12-10');
  const r = run(f, [a, b]);
  assert.deepStrictEqual(r.changes, []);
  assert.strictEqual(r.peakAfter, 2);
});

// ── AC12: grenser ───────────────────────────────────────────────────────────

test('AC12: «Tidlig» never starts a Ny case more than 3 calendar months before its due date', () => {
  const f = load({ fns: ['planEarliestStart'] });
  const n = ny('2027-06-01');
  const r = run(f, [n], { horizonDays: 365, rules: rules(f, { mode: 'early' }) });
  // Tidligst start 1. mars (mandag): 10 arbeidsdager 1.–12. mars
  assert.strictEqual(changeOf(r, n.id).to, '2027-03-12');
  assert.strictEqual(changeOf(r, n.id).buffer, 81);
});

test('AC12: the 3-month start limit clamps to month end and skips to the next workday', () => {
  const f = load({ fns: ['planEarliestStart'] });
  assert.strictEqual(f.planEarliestStart('2027-05-31'), '2027-02-28');
  assert.strictEqual(f.planEarliestStart('2028-05-31'), '2028-02-29');
  assert.strictEqual(f.planEarliestStart('2027-03-15'), '2026-12-15');
  // Frist 31. mai: tidligst 28. feb. (søndag) → start mandag 1. mars
  const n = ny('2027-05-31');
  const r = run(f, [n], { horizonDays: 365, rules: rules(f, { mode: 'early' }) });
  assert.strictEqual(changeOf(r, n.id).to, '2027-03-12');
});

test('AC12: the 3-month start limit is only for Ny — Viderebehandling keeps the 90-day limit', () => {
  const f = load({ fns: ['planEarliestStart'] });
  const v = vb('2027-06-01');
  const r = run(f, [v], { horizonDays: 365, rules: rules(f, { mode: 'early' }) });
  assert.strictEqual(changeOf(r, v.id).to, '2027-03-03');
});

// ── AC13: horisont og typer ─────────────────────────────────────────────────

test('AC13: cases after the horizon, unticked types and types hidden in the timeline do not move, but take up time', () => {
  const f = load();
  const far = ny('2027-03-15');              // etter 90 dager
  const near = ny('2027-03-15', { caseBuffer: 0 });
  let r = run(f, [far, near], { horizonDays: 90 });
  assert.deepStrictEqual(r.changes, []);

  const n = ny('2026-12-18');
  const v = vb('2026-12-18');
  r = run(f, [n, v], { rules: rules(f, { movable: { ny: false, viderebehandling: true, op_avgjorelse: false } }) });
  assert.strictEqual(changeOf(r, n.id), undefined);
  assert.strictEqual(changeOf(r, v.id).to, '2026-12-04');   // rett før Ny-vinduet

  r = run(f, [n, v], { typeFilter: ['ny'] });                // Viderebehandling er skjult i tidslinjen
  assert.strictEqual(changeOf(r, v.id), undefined);
  assert.strictEqual(changeOf(r, n.id).to, '2026-12-15');   // Ny flyttes rundt den
});

// ── AC14: holdt i ro ────────────────────────────────────────────────────────

test('AC14: a kept case stays, and the others are planned around it', () => {
  const f = load();
  const a = ny('2027-01-15'), b = ny('2027-01-15');
  const r = run(f, [a, b], { kept: { [a.id]: true } });
  assert.strictEqual(changeOf(r, a.id), undefined);
  assert.strictEqual(changeOf(r, b.id).to, '2027-01-01');
});

// ── AC15: å bruke planen ────────────────────────────────────────────────────

test('AC15: planApplyPatches sets only caseBuffer, and the type default becomes null', () => {
  const f = load();
  const n = ny('2027-01-15'), v = vb('2026-12-16');
  const out = plain(f.planApplyPatches([{ id: n.id, buffer: 7 }, { id: v.id, buffer: 0 }], [n, v]));
  assert.deepStrictEqual(out, [{ id: n.id, patch: { caseBuffer: 7 } }, { id: v.id, patch: { caseBuffer: null } }]);
});

test('AC15: undo for a plan restores every case it changed, and nothing else', () => {
  const { casesAfterUndo } = loadFunctions(['casesAfterUndo']);
  const cur = [{ id: 'a', caseBuffer: 7, title: 'ny tittel' }, { id: 'b', caseBuffer: -3 }, { id: 'c', caseBuffer: 2 }];
  const snap = { mode: 'multi', items: [{ caseId: 'a', before: { caseBuffer: undefined } }, { caseId: 'b', before: { caseBuffer: 0 } }] };
  const out = plain(casesAfterUndo(cur, snap));
  assert.deepStrictEqual(out, [{ id: 'a', title: 'ny tittel' }, { id: 'b', caseBuffer: 0 }, { id: 'c', caseBuffer: 2 }]);
});

// ── AC16: stripa ────────────────────────────────────────────────────────────

test('AC16: the strip counts moved cases, shows the peak and the backlog end, and warns when the backlog runs past the horizon', () => {
  const f = load();
  const list = [];
  for (let i = 0; i < 12; i++) list.push(vb(isoPlus('2026-11-01', i)));
  const r = run(f, list, { horizonDays: 30 });
  assert.strictEqual(r.changes.length, 12);
  assert.strictEqual(r.backlogLate, true);
  assert.ok(r.backlogEnd > '2026-12-31');
  const s = plain(f.planStripText(r));
  assert.strictEqual(s.warn, true);
  assert.match(s.text, /12 saker flyttes/);
  assert.match(s.text, /maks samtidige saker 12 → 1/);
  assert.match(s.text, /etterslep ferdig ca\. /);
  assert.match(s.text, /ikke tatt igjen innen horisonten/);

  const one = plain(f.planStripText({ changes: [{}], peakBefore: 2, peakAfter: 1, backlogEnd: null, backlogLate: false }));
  assert.strictEqual(one.warn, false);
  assert.strictEqual(one.text, '1 sak flyttes · maks samtidige saker 2 → 1');
  const none = plain(f.planStripText({ changes: [], peakBefore: 1, peakAfter: 1, backlogEnd: null, backlogLate: false }));
  assert.strictEqual(none.text, 'Planen er allerede i orden');
});

// ── AC18/19: import og eksport ──────────────────────────────────────────────

test('AC19: planRules survives an export and import; files without it change nothing', () => {
  const { readImportSettings } = loadFunctions(
    ['readImportSettings', 'isValidChecklistTemplate', 'normalizeHomeDeadlineFilter', 'defaultHomeDeadlineFilter', 'normalizeWorkWindows',
      'migrateWorkWindowsToWorkdays', 'normalizeTypeBuffers', 'normalizeDeadlines', 'normalizePlanRules'],
    { vars: ['DEADLINE_DEFAULTS', 'DEADLINE_MAX', 'HOME_DEADLINE_KINDS', 'HOME_DEADLINE_HORIZONS', 'WORK_WINDOW_DEFAULTS', 'WORK_WINDOW_MAX',
      'TYPE_BUFFER_DEFAULTS', 'TYPE_BUFFER_MAX', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX'] });
  const pr = { soft: { ny: true, viderebehandling: false }, maxPostpone: 21, mode: 'early', movable: { ny: true, viderebehandling: false, op_avgjorelse: true }, prioNoLimit: true };
  const back = plain(readImportSettings(JSON.parse(JSON.stringify({ planRules: pr }))));
  assert.deepStrictEqual(back.planRules, pr);
  assert.ok(!('planRules' in readImportSettings({ cases: [] })));
  assert.ok(!('planRules' in readImportSettings({ planRules: [1] })));
  assert.strictEqual(readImportSettings({ planRules: { maxPostpone: 'x' } }).planRules.maxPostpone, 14);
});

// ── AC20: OP Avgjørelse ─────────────────────────────────────────────────────

test('AC20: OP Avgjørelse, when ticked, is only moved earlier, never past its due date', () => {
  const f = load();
  const op = { id: 'op1', caseNumber: 'OP 2026/1', type: 'op', status: 'op_avgjorelse', dueDate: '2026-12-18', op: {} };
  const n = ny('2026-12-18');
  const r1 = rules(f, { movable: { ny: false, viderebehandling: true, op_avgjorelse: true } });
  const r = run(f, [op, n], { rules: r1 });
  const c = changeOf(r, op.id);
  assert.ok(!c || c.to <= op.dueDate);
  assert.strictEqual(changeOf(r, n.id), undefined);
  // Ikke krysset av: blir liggende
  const r2 = run(f, [op, n]);
  assert.strictEqual(changeOf(r2, op.id), undefined);
});

test('AC20: the provisional Avgjørelse block is planned through the case\'s caseBuffer', () => {
  const f = load({ globals: { opPlan: null } });
  // Inndato 10.9.: svarfrist 31.12., Avgjørelse anslått 31.3.2027
  const op = { id: 'op2', caseNumber: 'OP 2026/2', type: 'op', status: 'op_svar', dueDate: '2026-12-31', op: { received: '2026-09-10' } };
  const n1 = ny('2027-03-31'), n2 = ny('2027-03-31');
  const r1 = rules(f, { movable: { ny: false, viderebehandling: true, op_avgjorelse: true } });
  const r = run(f, [op, n1, n2], { rules: r1, horizonDays: 180 });
  const c = changeOf(r, op.id);
  assert.ok(c, 'the provisional block should move');
  assert.strictEqual(c.provisional, true);
  assert.ok(c.to < '2027-03-31');
  assert.ok(c.buffer > 0);
});

// ── Ytelse ──────────────────────────────────────────────────────────────────

test('performance: 300 cases are planned in well under two seconds', () => {
  const f = load();
  const rand = rng(7);
  const list = [];
  for (let i = 0; i < 300; i++) {
    const due = isoPlus(TODAY, Math.floor(rand() * 200) - 30);
    list.push(rand() < 0.5 ? ny(due) : vb(due));
  }
  const t = Date.now();
  const r = run(f, list, { horizonDays: 365 });
  assert.ok(Date.now() - t < 2000, 'took ' + (Date.now() - t) + ' ms');
  assert.ok(r.peakAfter <= r.peakBefore);
});

// ── Forslaget i tidslinjen ──────────────────────────────────────────────────

test('planPreviewCases: the timeline draws moved cases with their proposed buffer; the list itself is untouched', () => {
  const f = load({ fns: ['planPreviewCases'] });
  const a = ny('2027-01-15'), b = ny('2027-01-15', { caseBuffer: 3 });
  const list = [a, b];
  const out = plain(f.planPreviewCases(list, [{ id: b.id, buffer: 14 }]));
  assert.strictEqual(out[0].caseBuffer, undefined);
  assert.strictEqual(out[1].caseBuffer, 14);
  assert.strictEqual(b.caseBuffer, 3);
  assert.strictEqual(f.planPreviewCases(list, []), list);
});

test('planBarTag: the tag on a moved bar says how far it moved, or how far past the due date', () => {
  const f = load({ fns: ['planBarTag'] });
  assert.strictEqual(f.planBarTag({ delta: -7, late: false, buffer: 7 }), '7 d tidligere');
  assert.strictEqual(f.planBarTag({ delta: 3, late: false, buffer: 2 }), '3 d senere');
  assert.strictEqual(f.planBarTag({ delta: 12, late: true, buffer: -7 }), 'utsatt 7 d');
});

test('assignTimelineRows: a moved bar keeps its whole lane free, from the old place to the new', () => {
  const { assignTimelineRows } = loadFunctions(['assignTimelineRows', 'timelineRowPriority']);
  const moved = { start: 20, end: 30, laneStart: 5, laneEnd: 30, status: 'ny' };
  const other = { start: 8, end: 12, status: 'ny' };
  const r = plain(assignTimelineRows([moved, other]));
  assert.notStrictEqual(r.ranges[0].row, r.ranges[1].row);
  const r2 = plain(assignTimelineRows([{ start: 20, end: 30, laneEnd: 40, status: 'ny' }, { start: 35, end: 38, status: 'ny' }]));
  assert.notStrictEqual(r2.ranges[0].row, r2.ranges[1].row);
});

test('planRuleLabel: the menu shows each type as firm, or soft with its limit', () => {
  const f = load({ fns: ['planRuleLabel'] });
  const r = rules(f, { soft: { ny: false, viderebehandling: true }, maxPostpone: 21 });
  assert.strictEqual(f.planRuleLabel(r, 'ny'), 'fast');
  assert.strictEqual(f.planRuleLabel(r, 'viderebehandling'), 'myk · 21 d');
});

test('levelling: when the peak cannot drop, overlaps elsewhere are still spread out', () => {
  const f = load();
  // Ny 18.12. kolliderer med et oppdrag og en Viderebehandling som ikke kan
  // flyttes, så toppen blir 2 uansett. De to Ny-sakene i januar skal likevel
  // legges etter hverandre.
  const o = opp('2026-12-04', 2);
  const a = ny('2026-12-18');
  const v = vb('2026-12-16');
  const c = ny('2027-01-15'), d = ny('2027-01-22');
  const r = run(f, [o, a, v, c, d], { typeFilter: ['ny', 'oppdrag'] });
  assert.strictEqual(r.peakAfter, 2);
  const ch = changeOf(r, c.id);
  assert.ok(ch, 'the January case should move');
  assert.ok(ch.to < '2027-01-11', ch.to);
  assert.strictEqual(changeOf(r, v.id), undefined);
});

test('levelling: a soft case is still not postponed just to avoid an overlap that does not lower the peak', () => {
  const f = load();
  // To saker som holdes i ro, gir toppen 2 i januar. I desember får
  // Viderebehandlingen ikke plass før fristen uten å overlappe Ny, men en
  // utsettelse ville ikke senke toppen — så den blir liggende.
  const k1 = ny('2027-01-15'), k2 = ny('2027-01-15');
  const o = opp('2026-12-04', 4);
  const a = ny('2026-12-18');
  const v = vb('2026-12-16');
  const r = run(f, [k1, k2, o, a, v], { kept: { [k1.id]: true, [k2.id]: true } });
  assert.strictEqual(r.peakAfter, 2);
  assert.strictEqual(changeOf(r, v.id), undefined);
  assert.strictEqual(changeOf(r, a.id), undefined);
});

test('the strip also counts days with more than one case, so a move that does not lower the peak still shows what it does', () => {
  const f = load();
  const a = ny('2027-01-15'), b = ny('2027-01-15');
  const r = run(f, [a, b]);
  assert.strictEqual(r.overlapBefore, 10);
  assert.strictEqual(r.overlapAfter, 0);
  assert.strictEqual(f.planStripText(r).text, '1 sak flyttes · maks samtidige saker 2 → 1 · overlapp 10 → 0 dager');
});

test('backlog is queued as early as the peak allows, even with background load', () => {
  const f = load();
  const o = opp('2027-01-26', 40);                 // lang bakgrunnslast fra i dag
  const a = ny('2026-12-03'), b = ny('2026-12-03'); // må overlappe: toppen blir 3
  const v = vb('2026-11-20');
  const r = run(f, [o, a, b, v]);
  const ch = changeOf(r, v.id);
  assert.ok(ch, 'the backlog case should be queued');
  assert.ok(ch.to <= '2026-12-10', ch.to);
});

test('peak and overlap are measured inside the horizon only', () => {
  const f = load();
  const far = [ny('2027-06-01'), ny('2027-06-01'), ny('2027-06-01')]; // etter horisonten
  const a = ny('2027-01-15'), b = ny('2027-01-15');
  const r = run(f, far.concat([a, b]), { horizonDays: 90 });
  assert.strictEqual(r.peakBefore, 2);
  assert.strictEqual(r.peakAfter, 1);
  assert.strictEqual(r.overlapBefore, 10);
  assert.strictEqual(r.overlapAfter, 0);
});

test('heavy fixed load after the horizon never blocks the plan', () => {
  const f = load();
  const far = [];
  for (let i = 0; i < 6; i++) far.push(ny('2027-04-15'));   // etter 90 dager, ligger fast
  const v1 = vb('2026-11-20'), a = ny('2027-01-15'), b = ny('2027-01-15');
  const r = run(f, far.concat([v1, a, b]), { horizonDays: 90 });
  assert.ok(r.changes.length >= 2);
  assert.strictEqual(r.peakAfter, 1);
});

test('planMenuPlacement: the Planlegg menu opens upward when it would run off the bottom', () => {
  const f = loadFunctions(['planMenuPlacement']);
  const planMenuPlacement = (...a) => ({ ...f.planMenuPlacement(...a) });
  // Plenty of room below: down, no height cap
  assert.deepStrictEqual(planMenuPlacement({ top: 100, bottom: 124 }, 255, 1000), { up: false, maxHeight: null });
  // Timeline docked at the bottom (the reported case): up, fits above
  assert.deepStrictEqual(planMenuPlacement({ top: 560, bottom: 584 }, 255, 720), { up: true, maxHeight: null });
  // Fits neither way: the side with more room, capped to that room
  assert.deepStrictEqual(planMenuPlacement({ top: 200, bottom: 224 }, 255, 400), { up: true, maxHeight: 188 });
  assert.deepStrictEqual(planMenuPlacement({ top: 150, bottom: 174 }, 255, 400), { up: false, maxHeight: 214 });
});
