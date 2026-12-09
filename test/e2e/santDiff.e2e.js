'use strict';
// Browser tests for «Sjekk mot SANT»: the button on Alle saker, the stub
// adapter's message, rendering of a diff, and apply + one undo.
// NOT part of `npm test`; run with: node --test test/e2e/santDiff.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_URL = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;

let chromium = null;
let browser = null;
let skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const CASES = [
  { id: 'c1', caseNumber: '20261406', status: 'ny', type: 'sak', title: 'Mobile storage', dueDate: '2027-05-18', notes: '', tags: '', history: [] },
  { id: 'c2', caseNumber: '20250533', status: 'fristarkiv', type: 'sak', title: 'Valve', dueDate: '2027-02-10', notes: '', tags: '', history: [] },
];

async function freshApp() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((cases) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify(cases));
  }, CASES);
  await page.goto(APP_URL);
  return { page, errors, close: () => ctx.close() };
}

e2e('button only on Alle saker; pasted text gets the "not supported yet" message', async () => {
  const { page, errors, close } = await freshApp();
  await page.evaluate(() => navigateTo('ny'));
  assert.equal(await page.isVisible('#btn-sant-check'), false);
  await page.evaluate(() => navigateTo('avsluttet'));
  // Not finished yet: the badge and the note are visible, and the button says so
  assert.equal(await page.isVisible('#btn-sant-check .sd-wip-badge'), true);
  assert.match(await page.getAttribute('#btn-sant-check', 'aria-label'), /under arbeid/i);
  await page.click('#btn-sant-check');
  await page.waitForSelector('#sant-backdrop.open');
  assert.equal(await page.isVisible('#sd-wip-note'), true);
  assert.match(await page.textContent('#sd-wip-note'), /ikke støttet ennå/);
  assert.match(await page.textContent('#sd-result'), /Lim inn saksoversikten/);
  await page.fill('#sd-paste', '20261406\n<img src=x onerror="window.__x=1">\n25.05.2027');
  // the input handler is debounced (150 ms)
  await page.waitForFunction(() => /ikke støttet ennå/.test(document.getElementById('sd-result').textContent));
  assert.match(await page.textContent('#sd-result'), /ikke støttet ennå/);
  assert.equal(await page.isDisabled('#btn-sd-apply'), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#sant-backdrop'), false);
  assert.deepEqual(errors, []);
  await close();
});

e2e('a diff renders, «Bruk valgte» applies both dates in one step, and one undo restores them', async () => {
  const { page, errors, close } = await freshApp();
  await page.evaluate(() => navigateTo('avsluttet'));
  await page.click('#btn-sant-check');
  // The adapter is a stub, so feed rows straight to the engine
  await page.evaluate(() => {
    _santRes = santDiff([
      { caseNo: '20261406', dueDate: '2027-05-25', title: '<img src=x onerror="window.__x=1">' },
      { caseNo: '20250533', dueDate: '2027-03-10' },
      { caseNo: '20261511', title: 'Heat exchanger', dueDate: '2027-06-02' },
    ], cases, todayStr());
    document.getElementById('sd-result').innerHTML = santDiffHtml(_santRes);
    _santSyncApplyBtn();
  });
  const histBefore = await page.evaluate(() => cases.map((c) => (c.history || []).length));
  assert.equal(await page.textContent('#btn-sd-apply'), 'Bruk valgte (2)');
  assert.equal(await page.locator('#sd-result img').count(), 0);
  await page.click('#btn-sd-apply');
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_cases')));
  assert.deepEqual(stored.map((c) => c.dueDate), ['2027-05-25', '2027-03-10']);
  assert.equal(stored[0].title, 'Mobile storage', 'unticked title is not applied');
  assert.equal(stored[0].history.at(-1).type, 'frist');
  await page.click('#btn-undo-action');
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_cases')));
  assert.deepEqual(stored.map((c) => c.dueDate), ['2027-05-18', '2027-02-10']);
  assert.deepEqual(stored.map((c) => c.history.length), histBefore);
  assert.equal(await page.evaluate(() => window.__x), undefined);
  assert.deepEqual(errors, []);
  await close();
});

e2e('ticks survive a single-row «Bruk», and «Angre» refreshes the open list', async () => {
  const { page, errors, close } = await freshApp();
  await page.evaluate(() => navigateTo('avsluttet'));
  // Stand-in reader (the real one is a stub): JSON rows
  await page.evaluate(() => { window.parseSantOverview = (t) => (String(t).trim() ? { rows: JSON.parse(t) } : { rows: [], empty: true }); });
  await page.click('#btn-sant-check');
  await page.fill('#sd-paste', JSON.stringify([
    { caseNo: '20261406', dueDate: '2027-05-25', title: 'Mobile device for storage' },
    { caseNo: '20250533', dueDate: '2027-03-10' },
  ]));
  await page.waitForSelector('#sd-result .sd-check'); // input is debounced
  const ticks = () => page.$$eval('#sd-result .sd-check', (els) => els.map((e) => [e.dataset.sdId, e.checked]));
  assert.deepEqual(await ticks(), [['c1:dueDate', true], ['c1:title', false], ['c2:dueDate', true]]);
  await page.uncheck('.sd-check[data-sd-id="c2:dueDate"]');
  await page.check('.sd-check[data-sd-id="c1:title"]');
  await page.click('[data-sd-apply="c1:dueDate"]');
  assert.deepEqual(await ticks(), [['c1:title', true], ['c2:dueDate', false]]);
  assert.equal(await page.textContent('#btn-sd-apply'), 'Bruk valgte (1)');
  await page.click('#btn-undo-action');
  // The date difference is back, and the other ticks are as the owner left them
  assert.deepEqual(await ticks(), [['c1:dueDate', true], ['c1:title', true], ['c2:dueDate', false]]);
  assert.deepEqual(errors, []);
  await close();
});

e2e('attribute break-out: ids and case numbers with quotes add no attributes and no elements (parsed DOM)', async () => {
  const { page, errors, close } = await freshApp();
  const out = await page.evaluate(() => {
    const evilId = 'x" onfocus="window.__x=1" data-y="';
    const evilCn = '1" onmouseover="window.__x=2" z="';
    const cs = [
      { id: evilId, caseNumber: '20261406', type: 'sak', status: 'ny', title: 'A', dueDate: '2027-01-01', history: [] },
      { id: 'c2', caseNumber: evilCn, type: 'sak', status: 'ny', title: 'B', dueDate: '2027-01-01', history: [] },
      { id: evilId + '3', caseNumber: '20269999', type: 'sak', status: 'ny', title: 'C', dueDate: '2027-01-01', history: [] },
    ];
    const res = santDiff([{ caseNo: '20261406', dueDate: '2027-06-01', title: 'N' }, { caseNo: evilCn, title: 'M' }], cs, '2026-12-08');
    const box = document.createElement('div');
    box.innerHTML = santDiffHtml(res);
    const tags = new Set(), bad = [];
    box.querySelectorAll('*').forEach((el) => {
      tags.add(el.tagName.toLowerCase());
      for (const a of el.attributes) if (/^on/i.test(a.name) || !/^(class|type|data-sd-id|data-sd-open|data-sd-apply|data-feature|aria-label|aria-hidden|checked|disabled)$/.test(a.name)) bad.push(a.name);
    });
    return { tags: [...tags].sort(), bad, ids: [...box.querySelectorAll('[data-sd-id]')].map((e) => e.getAttribute('data-sd-id')), n: box.querySelectorAll('*').length };
  });
  assert.deepEqual(out.bad, []);
  assert.ok(out.tags.every((t) => ['button', 'div', 'h3', 'input', 'p', 'section', 'span', 'strong'].includes(t)), out.tags.join());
  assert.ok(out.ids.includes('x" onfocus="window.__x=1" data-y=":dueDate'));
  assert.equal(await page.evaluate(() => window.__x), undefined);
  assert.deepEqual(errors, []);
  await close();
});
