'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Objekter fra sandkassen har en annen Object-prototype; kopier før deepStrictEqual.
const plain = (v) => JSON.parse(JSON.stringify(v));

// ── Statistikk: «Status [år]» ─────────────────────────────────
const { yearStatus, nyProjection } = loadFunctions(
  ['yearStatus', 'nyProjection', 'statWorkdays', 'nyLogCount', 'logCoversYear']);

// Bare helg er fri, med mindre testen gir en egen liste.
const weekendsOff = (d) => d.getDay() === 0 || d.getDay() === 6;
const iso = (y, m, d) => new Date(y, m, d, 12).toISOString();
const ny = (y, m, d) => ({ type: 'ny', date: iso(y, m, d) });

// 2026: 261 arbeidsdager uten helg. Før 10.12. (torsdag): 245. Igjen fra og med 10.12.: 16.
const NOW = new Date(2026, 11, 10, 9);
const proj = { forecastTotal: 119, hasForecast: true, projected: 116 };

function base(over) {
  return Object.assign({ year: 2026, now: NOW, goal: 120, done: 112, proj: proj, log: [], isOff: weekendsOff }, over);
}

test('yearStatus: current year with a goal gives done, schedule, need and forecast', () => {
  const s = plain(yearStatus(base()));
  assert.strictEqual(s.mode, 'cur');
  assert.strictEqual(s.pct, 93);
  assert.strictEqual(s.sched, Math.round(120 * 245 / 261)); // 113
  assert.strictEqual(s.diff, 112 - s.sched);
  assert.strictEqual(s.need, 8);
  assert.strictEqual(s.left, 16);
  assert.strictEqual(s.perWeek, Math.ceil(8 / 16 * 5)); // 3
  assert.deepStrictEqual(s.anslag, { value: 119, kind: 'tidslinje', linear: 116 });
  assert.strictEqual(s.badge, 'near');
});

test('yearStatus: schedule skips weekends, holidays and vacation', () => {
  // Hele desember fri (ferie) — de dagene teller verken som gått eller igjen.
  const decOff = (d) => weekendsOff(d) || d.getMonth() === 11;
  const s = yearStatus(base({ isOff: decOff }));
  // Arbeidsdager i året: 261 − 23 (desember) = 238; alle er passert.
  assert.strictEqual(s.sched, 120);
  assert.strictEqual(s.left, 0);
  assert.strictEqual(s.perWeek, null);
  assert.strictEqual(s.need, 8);
});

test('yearStatus: today does not count as passed, so the morning is not behind', () => {
  const jan1 = yearStatus(base({ now: new Date(2026, 0, 1, 8), done: 0 }));
  assert.strictEqual(jan1.sched, 0);
  assert.strictEqual(jan1.diff, 0);
});

test('yearStatus: goal reached gives no need and no per-week figure', () => {
  const s = yearStatus(base({ done: 125 }));
  assert.strictEqual(s.need, 0);
  assert.strictEqual(s.perWeek, null);
});

test('yearStatus: badge thresholds follow the forecast (≥100 % ok, ≥90 % near, else low)', () => {
  const b = (v) => yearStatus(base({ proj: { forecastTotal: v, hasForecast: true, projected: 0 } })).badge;
  assert.strictEqual(b(120), 'ok');
  assert.strictEqual(b(108), 'near');
  assert.strictEqual(b(107), 'low');
});

test('yearStatus: without a timeline forecast the linear one is used', () => {
  const s = plain(yearStatus(base({ proj: { forecastTotal: 112, hasForecast: false, projected: 116 } })));
  assert.deepStrictEqual(s.anslag, { value: 116, kind: 'lineær', linear: 116 });
});

test('yearStatus: no forecast at all gives no anslag and no badge', () => {
  const s = yearStatus(base({ done: 0, proj: { forecastTotal: 0, hasForecast: false, projected: 0 } }));
  assert.strictEqual(s.anslag, null);
  assert.strictEqual(s.badge, null);
});

test('yearStatus: without a goal there is no schedule, need, percent or badge', () => {
  const s = plain(yearStatus(base({ goal: 0 })));
  assert.strictEqual(s.goal, 0);
  assert.strictEqual(s.pct, null);
  assert.strictEqual(s.sched, null);
  assert.strictEqual(s.need, null);
  assert.strictEqual(s.badge, null);
  assert.strictEqual(s.anslag.value, 119);
});

test('yearStatus: same time last year needs a log that covers January last year', () => {
  const log = [ny(2025, 0, 20), ny(2025, 5, 1), ny(2025, 11, 10), ny(2025, 11, 11), ny(2026, 1, 1)];
  const s = plain(yearStatus(base({ log: log })));
  // 1.1.2025–10.12.2025 inklusive: 20.1., 1.6., 10.12.
  assert.deepStrictEqual(s.prev, { count: 3, diff: 109, label: 'samme tid i fjor' });

  const late = [ny(2025, 1, 2), ny(2025, 5, 1)]; // første oppføring i februar
  assert.strictEqual(yearStatus(base({ log: late })).prev, null);
  assert.strictEqual(yearStatus(base({ log: [] })).prev, null);
});

test('yearStatus: a non-ny entry from January also counts as coverage', () => {
  const log = [{ type: 'videre', date: iso(2024, 11, 2) }, ny(2025, 3, 1)];
  assert.strictEqual(plain(yearStatus(base({ log: log }))).prev.count, 1);
});

test('yearStatus: 29 February maps to 28 February last year', () => {
  const log = [ny(2027, 0, 5), ny(2027, 1, 28), ny(2027, 2, 1)];
  const s = plain(yearStatus(base({ year: 2028, now: new Date(2028, 1, 29, 9), done: 4, log: log })));
  assert.strictEqual(s.prev.count, 2);
});

test('yearStatus: a past year shows the result against the goal and the full year before', () => {
  const log = [ny(2024, 0, 3), ny(2024, 6, 1), ny(2025, 2, 2)];
  const s = plain(yearStatus(base({ year: 2025, done: 110, log: log })));
  assert.strictEqual(s.mode, 'past');
  assert.strictEqual(s.pct, 92);
  assert.strictEqual(s.badge, 'near');
  assert.strictEqual(s.sched, null);
  assert.strictEqual(s.need, null);
  assert.strictEqual(s.anslag, null);
  assert.deepStrictEqual(s.prev, { count: 2, diff: 108, label: '2024' });
  assert.strictEqual(yearStatus(base({ year: 2025, done: 120 })).badge, 'ok');
  assert.strictEqual(yearStatus(base({ year: 2025, done: 0 })).badge, 'low');
  assert.strictEqual(yearStatus(base({ year: 2025, done: 0, goal: 0 })).badge, null);
});

test('yearStatus: a future year shows only what is planned, with no verdict', () => {
  const s = plain(yearStatus(base({ year: 2027, done: 0, proj: { forecastTotal: 7, hasForecast: true, projected: 0 } })));
  assert.strictEqual(s.mode, 'future');
  assert.strictEqual(s.planned, 7);
  assert.strictEqual(s.badge, null);
  assert.strictEqual(s.sched, null);
  assert.strictEqual(s.prev, null);
});

test('yearStatus: empty data gives zeros and no errors', () => {
  const s = plain(yearStatus({ year: 2026, now: NOW, goal: 0, done: 0,
    proj: { forecastTotal: 0, hasForecast: false, projected: 0 }, log: [], isOff: weekendsOff }));
  assert.strictEqual(s.done, 0);
  assert.strictEqual(s.anslag, null);
  assert.strictEqual(s.prev, null);
});

test('yearStatus: only ny entries count toward last year', () => {
  const log = [ny(2025, 0, 2), { type: 'videre', date: iso(2025, 2, 1) }, { type: 'oppdrag', date: iso(2025, 2, 1) },
    { type: 'op', date: iso(2025, 2, 1) }];
  assert.strictEqual(yearStatus(base({ log: log })).prev.count, 1);
});

// ── Grafens tall (flyttet ut av renderChart) ──────────────────
test('nyProjection: cumulative production, timeline forecast and linear trend', () => {
  const nyRaw = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 2];
  const p = plain(nyProjection(nyRaw, { 11: 5 }, 2026, { cutoff: 11, projCutoff: 10, future: false }));
  assert.strictEqual(p.cumNy, 112);
  assert.strictEqual(p.forecastTotal, 117);
  assert.strictEqual(p.hasForecast, true);
  assert.strictEqual(p.projected, Math.round(110 / 334 * 365));
  assert.deepStrictEqual(p.forecastVals.slice(10), [null, 117]);
});

test('nyProjection: a future year has only the forecast', () => {
  const p = plain(nyProjection(new Array(12).fill(0), { 2: 3, 5: 4 }, 2027, { cutoff: -1, projCutoff: -1, future: true }));
  assert.strictEqual(p.cumNy, 0);
  assert.strictEqual(p.forecastTotal, 7);
  assert.strictEqual(p.projected, 0);
});
