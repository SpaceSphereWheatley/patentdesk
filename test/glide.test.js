'use strict';
// Belegg- og Planlegg-glid (bare visning): tallet teller opp, søylen og
// bjelkene glir. Ingen beregning endres — det siste trinnet er alltid tallet
// den eksisterende logikken regner ut.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const { beleggCountSteps, beleggColor, beleggBar, timelineGlideMoves } =
  loadFunctions(['beleggCountSteps', 'beleggColor', 'beleggBar', 'timelineGlideMoves']);

// ── beleggCountSteps ──────────────────────────────────
test('count-up starts at the old value and ends exactly at the new one', () => {
  const s = beleggCountSteps(48, 96, 18);
  assert.strictEqual(s[0], 48);
  assert.strictEqual(s[s.length - 1], 96);
  assert.strictEqual(s.length, 19);
});

test('count-up moves one way only, in whole numbers', () => {
  const up = beleggCountSteps(10, 90, 18);
  for (let i = 1; i < up.length; i++) {
    assert.ok(up[i] >= up[i - 1], 'never goes back while counting up');
    assert.strictEqual(up[i], Math.round(up[i]));
  }
  const down = beleggCountSteps(120, 35, 18);
  assert.strictEqual(down[0], 120);
  assert.strictEqual(down[down.length - 1], 35);
  for (let i = 1; i < down.length; i++) assert.ok(down[i] <= down[i - 1]);
});

test('first render, no change, no frames or a bad start show the final value at once', () => {
  assert.deepStrictEqual([...beleggCountSteps(null, 42, 18)], [42]);
  assert.deepStrictEqual([...beleggCountSteps(undefined, 42, 18)], [42]);
  assert.deepStrictEqual([...beleggCountSteps(NaN, 42, 18)], [42]);
  assert.deepStrictEqual([...beleggCountSteps(42, 42, 18)], [42]);
  assert.deepStrictEqual([...beleggCountSteps(10, 42, 0)], [42]);
});

test('the counting colour crosses 60 % and 80 % on the way, and ends on the final colour', () => {
  const s = beleggCountSteps(50, 90, 18);
  const colours = s.map(beleggColor);
  assert.strictEqual(colours[0], 'var(--belegg-low)');
  assert.ok(colours.includes('var(--belegg-mid)'), 'passes through the 60–79 % colour');
  assert.strictEqual(colours[colours.length - 1], 'var(--danger)');
});

test('beleggColor keeps the existing thresholds', () => {
  assert.strictEqual(beleggColor(0), 'var(--belegg-low)');
  assert.strictEqual(beleggColor(59), 'var(--belegg-low)');
  assert.strictEqual(beleggColor(60), 'var(--belegg-mid)');
  assert.strictEqual(beleggColor(79), 'var(--belegg-mid)');
  assert.strictEqual(beleggColor(80), 'var(--danger)');
  assert.strictEqual(beleggColor(250), 'var(--danger)');
});

// ── Endepunktet er tallet computeBelegg gir ───────────
// isNonWorkday er stubbet til «alle dager er arbeidsdager», og datoene er
// relative til i dag, så tallene ikke driver med kalenderen.
const BELEGG_FNS = ['computeBelegg', 'beleggCaseDays', 'beleggCaseOffsets', 'countsInBelegg', 'countsAsPotentialBelegg', 'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'addDaysLocal', 'overduePenaltyOffsets', 'effDueFor', 'getEffectiveDueDate', 'isoLocalDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'];
function belegg(list, counts) {
  return loadFunctions(BELEGG_FNS, { globals: {
    cases: list, workWindows: { ny: 14, viderebehandling: 3, oppdrag: 2 }, vacations: [],
    typeBuffers: { ny: 0, viderebehandling: 0 }, isNonWorkday: () => false,
    beleggCounts: counts || { oppdrag: false, unassigned: false, medl: false, viderebehandling: true },
  } }).computeBelegg(70);
}
function inDays(days) {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function mk(o) { return Object.assign({ id: 'x', caseNumber: 'NO1', dueDate: inDays(30), status: 'ny', type: 'sak', title: 'T' }, o); }

const SCENARIOS = [
  ['empty data', [], undefined, 0],
  ['Ny', [mk({ id: 'a' })], undefined, 20],
  ['Fristarkiv (no belegg)', [mk({ id: 'a', status: 'fristarkiv' })], undefined, 0],
  ['Viderebehandling', [mk({ id: 'a', status: 'viderebehandling' })], undefined, 4],
  ['Oppdrag (counted)', [mk({ id: 'a', type: 'oppdrag', duration: 7 })], { oppdrag: true, unassigned: false, medl: false, viderebehandling: true }, null],
  ['overdue Ny', [mk({ id: 'a', dueDate: inDays(-5) })], undefined, 20],
  ['overbooked', [0, 1, 2, 3, 4].map((i) => mk({ id: 'c' + i })), undefined, 100],
];

for (const [name, list, counts, expected] of SCENARIOS) {
  test('glide ends on computeBelegg\'s number and colour: ' + name, () => {
    const pct = belegg(list, counts).pct1;
    if (expected !== null) assert.strictEqual(pct, expected);
    for (const from of [null, 0, 37, 150]) {
      const s = beleggCountSteps(from, pct, 18);
      assert.strictEqual(s[s.length - 1], pct);
      assert.strictEqual(beleggColor(s[s.length - 1]), beleggColor(pct));
    }
    // Søylen er den samme som før: beleggBar av det endelige tallet
    assert.deepStrictEqual({ ...beleggBar(pct) }, { ...beleggBar(beleggCountSteps(12, pct, 18).slice(-1)[0]) });
  });
}

// ── timelineGlideMoves ────────────────────────────────
test('bars that moved glide from the old to the new position; the end is the new position', () => {
  const P = (left, width, top) => ({ left, width, top });
  const before = { a: P('10%', '5%', '4px'), b: P('20%', '5%', '4px'), c: P('30%', '5%', '4px'), d: P('40%', '5%', '4px') };
  const after  = { a: P('14%', '5%', '4px'), b: P('20%', '5%', '4px'), c: P('30%', '8%', '4px'), d: P('40%', '5%', '30px') };
  const m = timelineGlideMoves(before, after);
  assert.deepStrictEqual([...m.map((x) => x.key)].sort(), ['a', 'c', 'd']);
  const a = m.find((x) => x.key === 'a');
  assert.deepStrictEqual({ ...a.from }, P('10%', '5%', '4px'));
  assert.deepStrictEqual({ ...a.to }, after.a);
});

test('first render, new bars and removed bars do not glide', () => {
  assert.deepStrictEqual([...timelineGlideMoves({}, { a: { left: '1%', width: '1%' } })], []);
  assert.deepStrictEqual([...timelineGlideMoves(null, { a: { left: '1%', width: '1%' } })], []);
  assert.deepStrictEqual([...timelineGlideMoves({ a: { left: '1%', width: '1%' } }, {})], []);
});

// ── Bare visning, og bare uten «redusert bevegelse» ───
const SRC = path.join(__dirname, '..', 'src');
const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');

test('the glide CSS lives only under prefers-reduced-motion: no-preference', () => {
  for (const [file, sel] of [['css/04-home-lists.css', '.belegg-glide'], ['css/07-timeline-rounds.css', '.tl-gliding']]) {
    const css = read(file);
    const i = css.indexOf(sel);
    assert.ok(i > 0, sel + ' is defined in ' + file);
    const before = css.slice(0, i);
    const open = before.lastIndexOf('@media (prefers-reduced-motion: no-preference)');
    assert.ok(open >= 0, sel + ' is inside a no-preference media block');
    // Hver forekomst av velgeren står inne i en slik blokk
    css.split(sel).slice(1).forEach((_, k, arr) => {
      const at = css.split(sel).slice(0, k + 1).join(sel).length;
      const pre = css.slice(0, at);
      const m = pre.lastIndexOf('@media (prefers-reduced-motion: no-preference)');
      const depth = (pre.slice(m).match(/\{/g) || []).length - (pre.slice(m).match(/\}/g) || []).length;
      assert.ok(m >= 0 && depth >= 1, sel + ' occurrence ' + (k + 1) + '/' + arr.length + ' is inside the media block');
    });
  }
});

test('the drag never glides', () => {
  const css = read('css/07-timeline-rounds.css');
  assert.match(css, /\.tl-gliding \.tl-bar:not\(\.dragging\)/);
});

test('the belegg number is in the DOM at once: textContent is the final value', () => {
  const js = read('js/10-ui-import-export-belegg.js');
  const body = js.slice(js.indexOf('function renderBeleggCard('));
  assert.match(body.slice(0, body.indexOf('\n}\n')), /pctEl\.textContent = pct \+ '%'/);
});

test('planApply still stores only planApplyPatches (caseBuffer) via CASES_PLAN_APPLY', () => {
  const js = read('js/15-home-timeline.js');
  const body = js.slice(js.indexOf('function planApply('));
  const fn = body.slice(0, body.indexOf('\n}\n'));
  assert.match(fn, /planApplyPatches\(p\.result\.changes, cases\)/);
  assert.match(fn, /dispatch\('CASES_PLAN_APPLY', \{ patches: patches \}\)/);
  assert.strictEqual((fn.match(/dispatch\(/g) || []).length, 1);
});
