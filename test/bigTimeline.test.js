'use strict';
// Stor visning av Arbeidsplan (⤢): radene strekkes for å fylle høyden,
// mellom TL_BIG_LANE.min og TL_BIG_LANE.max piksler per rad.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { timelineLaneGeometry, timelineFillLaneH } = loadFunctions(
  ['timelineLaneGeometry', 'timelineFillLaneH'],
  { vars: ['TL_LANE', 'TL_BIG_LANE'] }
);
const plain = (v) => JSON.parse(JSON.stringify(v));

// ── timelineLaneGeometry med fast radhøyde ─────────────────────────────────

test('timelineLaneGeometry: a given lane height is used for every lane', () => {
  // 3 × 30 + 2 × 3 = 96; pad 4 over og under
  assert.deepStrictEqual(plain(timelineLaneGeometry(3, 0, 30)), { barH: 30, contentH: 96, bandsH: 0, trackH: 104 });
});

test('timelineLaneGeometry: one lane with a given height is that height, not the 40 px default', () => {
  assert.deepStrictEqual(plain(timelineLaneGeometry(1, 0, 48)), { barH: 48, contentH: 48, bandsH: 0, trackH: 56 });
});

test('timelineLaneGeometry: overdue bands still get room with a given lane height', () => {
  assert.deepStrictEqual(plain(timelineLaneGeometry(2, 1, 28)), { barH: 28, contentH: 59, bandsH: 8, trackH: 75 });
});

test('timelineLaneGeometry without a lane height is unchanged (normal timelines)', () => {
  assert.deepStrictEqual(plain(timelineLaneGeometry(1, 0)), { barH: 40, contentH: 40, bandsH: 0, trackH: 48 });
  assert.deepStrictEqual(plain(timelineLaneGeometry(3, 0)), { barH: 18, contentH: 60, bandsH: 0, trackH: 68 });
});

// ── timelineFillLaneH ──────────────────────────────────────────────────────

test('timelineFillLaneH: few lanes in a tall view are capped at the maximum', () => {
  assert.strictEqual(timelineFillLaneH(3, 0, 700), 48);
  assert.strictEqual(timelineFillLaneH(1, 0, 700), 48);
});

test('timelineFillLaneH: many lanes in a short view never go below the minimum (the view scrolls)', () => {
  assert.strictEqual(timelineFillLaneH(40, 0, 500), 28);
});

test('timelineFillLaneH: in between, the lanes fill the height exactly (rounded down)', () => {
  // 10 rader, 9 mellomrom à 3, pad 4 + 4: (400 - 8 - 27) / 10 = 36.5 → 36
  assert.strictEqual(timelineFillLaneH(10, 0, 400), 36);
  const geo = timelineLaneGeometry(10, 0, 36);
  assert.ok(geo.trackH <= 400, 'fits: ' + geo.trackH);
});

test('timelineFillLaneH: overdue bands take their room first', () => {
  // 2 bånd = 3 + 2 × 5 + 2 = 15: (400 - 8 - 15 - 27) / 10 = 35
  assert.strictEqual(timelineFillLaneH(10, 2, 400), 35);
});

test('timelineFillLaneH: no usable height (not laid out yet) gives the minimum', () => {
  assert.strictEqual(timelineFillLaneH(5, 0, 0), 28);
  assert.strictEqual(timelineFillLaneH(5, 0, NaN), 28);
  assert.strictEqual(timelineFillLaneH(0, 0, 300), 48, 'zero lanes counts as one');
});
