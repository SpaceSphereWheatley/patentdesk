'use strict';
// Browser tests for v4.103.0 «Oppgaver» in OP cases: the tasks card on the
// case page, the «Nå» line in the OP list, and the OP card on Home linked to
// the timeline. NOT part of `npm test`; run with:
//   node --test --test-reporter=dot test/e2e/opTasks.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const APP = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;
const SHOTS = process.env.E2E_SHOTS || '';

function iso(days) {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function op(id, cn, status, due, o) {
  return { id, caseNumber: cn, status, dueDate: due, title: '', notes: '', tags: '', type: 'op', duration: null, caseBuffer: null,
    createdAt: '2026-06-15T08:00:00.000Z', history: [{ status, date: '2026-06-15T08:00:00.000Z' }], op: o };
}
// Oppstart: svar mottatt for 7 dager siden, møtet innen 3 dager (dueManual: datoen står fast i testen)
const CASES = [
  op('a', 'OP 2026/00123', 'op_oppstart', iso(3), { received: iso(-178), replyDue: iso(-64), replyKind: 'svar', replyDate: iso(-7), patentNo: 'NO 345678', holder: 'Acme AS', dueManual: true }),
  op('w', 'OP 2026/00141', 'op_svar', iso(61), { received: iso(-51), replyDue: iso(61), patentNo: 'NO 347001', holder: 'Fjord Tech AS' }),
  { id: 'n1', caseNumber: '20261100', status: 'ny', dueDate: iso(20), title: 'Søknad', notes: '', tags: '', type: 'sak',
    createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }], duration: null, caseBuffer: null }
];

async function newPage(hash, cases) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((cs) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify(cs));
    localStorage.setItem('pt_sak_a', JSON.stringify({ numClaims: 0, checklist: { 'op-formkrav': true, 'op-parter': true, 'op-avvisning': true, 'op-oversendt': true, 'op-fordelt': true },
      classes: [], docs: [], claims: [] }));
  }, cases || CASES);
  await page.goto(APP + '#' + hash);
  await page.waitForTimeout(200);
  return { page, errors, close: () => ctx.close() };
}
async function shot(page, name, sel) {
  if (!SHOTS) return;
  const el = sel ? page.locator(sel) : page;
  await el.screenshot({ path: path.join(SHOTS, name + '.png') });
}

e2e('Home: the OP card lists both cases, work first, and hides nothing else', async () => {
  const s = await newPage('hjem');
  const sec = s.page.locator('#home-op');
  assert.equal(await sec.isVisible(), true);
  const ids = await s.page.$$eval('#home-op-list .home-op-row', (r) => r.map((x) => x.dataset.id));
  assert.deepEqual(ids, ['a', 'w']);
  assert.match(await s.page.textContent('#home-op-list .home-op-row[data-id="a"]'), /Nå: 2\.\/3\. voterende og patentjurist innkalt/);
  assert.match(await s.page.textContent('#home-op-list .home-op-row[data-id="w"]'), /Venter på: svar fra patenthaver/);
  await shot(s.page, 'home-op', '#home-op');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('Home: hovering an OP row marks its bars in the timeline; clicking opens the case', async () => {
  const s = await newPage('hjem');
  await s.page.hover('#home-op-list .home-op-row[data-id="a"]');
  await s.page.waitForTimeout(50);
  assert.equal(await s.page.locator('#home-op-list .home-op-row[data-id="a"].is-linked-row').count(), 1);
  // Oppstart-bjelken og den anslåtte Avgjørelse-blokken
  const linked = await s.page.$$eval('#home-timeline .tl-bar.tl-bar-linked', (b) => b.map((x) => ({ id: x.dataset.id, prov: !!x.dataset.provisional })));
  assert.equal(linked.length, 2, JSON.stringify(linked));
  assert.ok(linked.every((x) => x.id === 'a'));
  assert.deepEqual(linked.map((x) => x.prov).sort(), [false, true]);
  await shot(s.page, 'home-op-linked');
  await s.page.click('#home-op-list .home-op-row[data-id="a"]');
  await s.page.waitForTimeout(300);
  assert.deepEqual(await s.page.evaluate(() => ({ page: activePage, id: activeSakId })), { page: 'sak', id: 'a' });
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('Case page: the tasks card shows «Nå»; ticking it moves «Nå» to the next task and is saved', async () => {
  const s = await newPage('op');
  await s.page.click('#case-list .case-card[data-id="a"]', { position: { x: 300, y: 10 } });
  await s.page.waitForTimeout(300);
  const card = s.page.locator('#sak-op-checklist .op-tasks');
  assert.equal(await card.isVisible(), true);
  assert.match(await s.page.textContent('.op-task-now'), /Nå.*2\.\/3\. voterende og patentjurist innkalt/);
  await shot(s.page, 'case-tasks', '#sak-op-checklist');
  await s.page.check('#sak-op-checklist .sak-checkbox[data-item-id="op-innkalt"]');
  await s.page.waitForTimeout(100);
  assert.match(await s.page.textContent('.op-task-now'), /Oppstartsmøte holdt/);
  const saved = await s.page.evaluate(() => JSON.parse(localStorage.getItem('pt_sak_a')).checklist['op-innkalt']);
  assert.equal(saved, true);
  // Fokus blir på punktet som ble krysset av
  assert.equal(await s.page.evaluate(() => document.activeElement && document.activeElement.dataset.itemId), 'op-innkalt');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('OP list: each card has a «Nå» or «Venter på» line', async () => {
  const s = await newPage('op');
  assert.match(await s.page.textContent('#case-list .case-card[data-id="a"] .op-next-line'), /Nå: 2\.\/3\. voterende/);
  assert.match(await s.page.textContent('#case-list .case-card[data-id="w"] .op-next-line'), /Venter på: svar fra patenthaver · frist/);
  await shot(s.page, 'op-list', '#case-list');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('Home: hovering a timeline bar marks the OP row', async () => {
  const s = await newPage('hjem');
  await s.page.locator('#home-timeline .tl-bar[data-id="a"]').first().hover();
  await s.page.waitForTimeout(50);
  assert.equal(await s.page.locator('#home-op-list .home-op-row[data-id="a"].is-linked-row').count(), 1);
  assert.equal(await s.page.locator('#home-op-list .home-op-row[data-id="w"].is-linked-row').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('Home: Enter on a focused OP row opens the case', async () => {
  const s = await newPage('hjem');
  await s.page.focus('#home-op-list .home-op-row[data-id="w"]');
  await s.page.keyboard.press('Enter');
  await s.page.waitForTimeout(300);
  assert.deepEqual(await s.page.evaluate(() => ({ page: activePage, id: activeSakId })), { page: 'sak', id: 'w' });
  await s.close();
});

e2e('Home: the OP card is hidden with no OP cases, and with only closed ones', async () => {
  const closed = Object.assign({}, CASES[0], { id: 'x', status: 'avsluttet' });
  for (const cs of [[CASES[2]], [CASES[2], closed]]) {
    const s = await newPage('hjem', cs);
    assert.equal(await s.page.locator('#home-op').isHidden(), true);
    assert.equal(await s.page.locator('#home-op-list .home-op-row').count(), 0);
    assert.deepEqual(s.errors, []);
    await s.close();
  }
});

e2e('Read-only tab: ticking a task is refused, the box goes back and nothing is saved', async () => {
  const s = await newPage('op');
  await s.page.click('#case-list .case-card[data-id="a"]', { position: { x: 300, y: 10 } });
  await s.page.waitForTimeout(300);
  const before = await s.page.evaluate(() => localStorage.getItem('pt_sak_a'));
  await s.page.evaluate(() => { window.isReadOnlyTab = () => true; });
  await s.page.click('#sak-op-checklist .sak-checkbox[data-item-id="op-innkalt"]');
  await s.page.waitForTimeout(100);
  assert.equal(await s.page.isChecked('#sak-op-checklist .sak-checkbox[data-item-id="op-innkalt"]'), false);
  assert.equal(await s.page.evaluate(() => localStorage.getItem('pt_sak_a')), before);
  assert.match(await s.page.textContent('.op-task-now'), /2\.\/3\. voterende og patentjurist innkalt/);
  await s.close();
});
