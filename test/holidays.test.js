'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

function load(vacations) {
  return loadFunctions(
    ['easterSunday', 'getNorwegianHolidays', 'isNonWorkday', 'workDaysUntil', 'daysUntil'],
    { globals: { vacations: vacations || [], _holidayCache: {} } }
  );
}

test('easterSunday computes the known Easter Sunday date for a given year', () => {
  const { easterSunday } = load();
  // 1. påskedag 2026 falls on 5 April.
  const d = easterSunday(2026);
  assert.strictEqual(d.getFullYear(), 2026);
  assert.strictEqual(d.getMonth(), 3);
  assert.strictEqual(d.getDate(), 5);
});

test('getNorwegianHolidays returns 14 fixed/movable holidays for a year', () => {
  const { getNorwegianHolidays } = load();
  const holidays = getNorwegianHolidays(2026);
  assert.strictEqual(holidays.length, 14);
  assert.ok(holidays.some((h) => h.date === '2026-01-01' && h.name === 'Nyttårsdag'));
  assert.ok(holidays.some((h) => h.date === '2026-12-25' && h.name === '1. juledag'));
});

test('isNonWorkday flags weekends', () => {
  const { isNonWorkday } = load();
  // 2026-06-20 is a Saturday, 2026-06-22 is a Monday.
  assert.strictEqual(isNonWorkday(new Date(2026, 5, 20)), true);
  assert.strictEqual(isNonWorkday(new Date(2026, 5, 22)), false);
});

test('isNonWorkday flags public holidays', () => {
  const { isNonWorkday } = load();
  assert.strictEqual(isNonWorkday(new Date(2026, 0, 1)), true); // Nyttårsdag
});

test('isNonWorkday flags days within a registered vacation period', () => {
  const { isNonWorkday } = load([{ from: '2026-07-01', to: '2026-07-14' }]);
  assert.strictEqual(isNonWorkday(new Date(2026, 6, 5)), true);
  assert.strictEqual(isNonWorkday(new Date(2026, 6, 20)), false);
});

test('workDaysUntil returns 0 for a date in the past or today', () => {
  const { workDaysUntil } = load();
  const past = new Date(); past.setDate(past.getDate() - 5);
  const iso = past.getFullYear() + '-' + String(past.getMonth() + 1).padStart(2, '0') + '-' + String(past.getDate()).padStart(2, '0');
  assert.strictEqual(workDaysUntil(iso), 0);
});

// workDaysUntil reads «today» from new Date(). A fixed clock keeps the test
// from drifting with the calendar (it failed on 2026-12-18, when the 7-day
// window took in Julaften and 1. juledag).
function loadAt(isoToday, vacations) {
  const fixed = new Date(isoToday + 'T10:00:00').getTime();
  class FixedDate extends Date {
    constructor(...args) { if (args.length === 0) super(fixed); else super(...args); }
    static now() { return fixed; }
  }
  return loadFunctions(
    ['easterSunday', 'getNorwegianHolidays', 'isNonWorkday', 'workDaysUntil'],
    { globals: { vacations: vacations || [], _holidayCache: {}, Date: FixedDate } }
  );
}

test('workDaysUntil excludes weekends from the count', () => {
  // Monday 2026-06-15 → Monday 2026-06-22: Tue–Fri plus Monday, no holidays.
  const { workDaysUntil } = loadAt('2026-06-15');
  assert.strictEqual(workDaysUntil('2026-06-22'), 5);
});

test('workDaysUntil also excludes public holidays (Julaften, 1. juledag)', () => {
  // Friday 2026-12-18 → Friday 2026-12-25: Mon 21, Tue 22, Wed 23 only.
  const { workDaysUntil } = loadAt('2026-12-18');
  assert.strictEqual(workDaysUntil('2026-12-25'), 3);
});

test('daysUntil computes calendar day difference from today', () => {
  const { daysUntil } = load();
  const d = new Date(); d.setDate(d.getDate() + 10);
  const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  assert.strictEqual(daysUntil(iso), 10);
});
