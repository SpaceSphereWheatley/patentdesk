'use strict';
// Browser test for the update check at startup and its banner. GitHub and the
// local server are simulated with page.route. The app skips the startup check
// in an automated browser (navigator.webdriver), so these tests turn that off.
//
// NOT part of `npm test`. Run with:  node --test test/e2e/updateBanner.e2e.js
// If Playwright or Chromium is unavailable, every test is skipped, not failed.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');
const APP_URL = 'http://localhost:9/PatentDesk.html';
const NEW = 'v99.0.0';
const NEW_HTML = "<!DOCTYPE html>\n<html><head><title>PatentDesk</title></head><script>\nvar APP_VERSION    = '" + NEW + "';\n</script></html>";
const BANNER = '#pd-banners .pdb-update';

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
  test(name, async (t) => {
    if (skipReason) { t.skip(skipReason); return; }
    await fn(t);
  });
}

async function open(o) {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const log = [];
  const cors = { 'access-control-allow-origin': '*', 'content-type': 'text/plain; charset=utf-8' };
  // o.gates[n]: a promise that answer n of the version check waits for
  let checks = 0;
  await ctx.route('http://localhost:9/**', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/PatentDesk.html') { log.push('page'); return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(APP_FILE) }); }
    if (u.pathname === '/update/ping' && o.canInstall) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"canApply":true}' });
    if (u.pathname === '/update/apply') { log.push('apply'); await o.applyGate; return route.fulfill(o.applyFails ? { status: 500, body: '' } : { status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, version: NEW }) }); }
    if (u.pathname === '/docs/list') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"exists":true,"files":["Claims.pdf"]}' });
    return route.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://raw.githubusercontent.com/**', async (route) => {
    const u = route.request().url();
    if (u.includes('/01-config-templates.js')) { log.push('check'); await (o.gates || [])[checks++]; return o.offline ? route.abort() : route.fulfill({ status: 200, headers: cors, body: "var APP_VERSION = '" + (o.remote || NEW) + "';" }); }
    if (u.includes('/PatentDesk.html')) { log.push('file'); return route.fulfill({ status: 200, headers: cors, body: NEW_HTML }); }
    return route.abort();
  });
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_doc_root', 'C:\\Saker');
    localStorage.setItem('pt_cases', JSON.stringify(['a', 'b'].map((id, i) => ({
      id, caseNumber: '2026041' + i, status: 'ny', dueDate: '2027-12-17', title: 'Sak ' + id, notes: '', tags: '', type: 'sak',
      createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }], duration: null, caseBuffer: null }))));
  });
  const page = await ctx.newPage();
  await page.goto(APP_URL);
  return { ctx, page, log };
}

e2e('ny versjon varsles ved oppstart, uten at noe hentes; «Ikke nå» gjelder til neste åpning', async () => {
  const { ctx, page, log } = await open({ canInstall: true });
  await page.waitForSelector(BANNER);
  assert.match(await page.textContent(BANNER), /v99\.0\.0 er tilgjengelig\. Du har v\d/);
  assert.deepEqual(await page.$$eval(BANNER + ' .pdb-btn', (b) => b.map((x) => x.textContent)), ['Installer', 'Hva er nytt', 'Ikke nå']);
  assert.deepEqual(log, ['page', 'check']);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.click(BANNER + ' >> text=Ikke nå');
  await page.waitForSelector(BANNER, { state: 'detached' });
  await page.reload();
  await page.waitForSelector(BANNER);
  await ctx.close();
});

e2e('«Installer» installerer og laster siden på nytt', async () => {
  const { ctx, page, log } = await open({ canInstall: true });
  await page.click(BANNER + ' >> text=Installer');
  await page.waitForFunction((s) => /^\S*\s*Installert v99/.test((document.querySelector(s) || {}).textContent || ''), BANNER);
  await page.waitForEvent('load');
  assert.deepEqual(log.slice(0, 5), ['page', 'check', 'file', 'apply', 'page']);
  await ctx.close();
});

e2e('installasjon som feiler, gir lenke til GitHub', async () => {
  const { ctx, page } = await open({ canInstall: true, applyFails: true });
  await page.click(BANNER + ' >> text=Installer');
  const a = page.locator(BANNER + ' a.pdb-btn');
  await a.waitFor();
  assert.equal(await a.getAttribute('href'), 'https://github.com/SpaceSphereWheatley/patentdesk/blob/main/PatentDesk.html');
  await page.click(BANNER + ' >> text=Lukk');
  await page.waitForSelector(BANNER, { state: 'detached' });
  await ctx.close();
});

e2e('uten serverstøtte lagrer «Last ned» filen', async () => {
  const { ctx, page } = await open({});
  await page.waitForSelector(BANNER);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(BANNER + ' >> text=Last ned')]);
  assert.equal(fs.readFileSync(await dl.path(), 'utf8'), NEW_HTML);
  await page.waitForFunction((s) => /Lastet ned v99/.test(document.querySelector(s).textContent), BANNER);
  await ctx.close();
});

e2e('nyeste versjon og frakoblet viser ingenting; menyknappen virker fortsatt', async () => {
  for (const o of [{ remote: 'v0.0.1' }, { offline: true }]) {
    const { ctx, page, log } = await open(o);
    await page.waitForFunction(() => document.getElementById('btn-check-update') && !document.getElementById('btn-check-update').disabled);
    await page.click('#btn-check-update');
    await page.waitForFunction(() => /nyeste versjon|Kunne ikke/.test(document.getElementById('update-status').textContent));
    assert.equal(log.filter((x) => x === 'check').length, 2);
    assert.equal(await page.locator(BANNER).count(), 0);
    await ctx.close();
  }
});

e2e('en fane til (kun lesing) sjekker ikke', async () => {
  const { ctx, page, log } = await open({});
  await page.waitForSelector(BANNER);
  const p2 = await ctx.newPage();
  await p2.goto(APP_URL);
  await p2.waitForSelector('#pd-banners .pdb-info');
  assert.equal(log.filter((x) => x === 'check').length, 1);
  assert.equal(await p2.locator(BANNER).count(), 0);
  await ctx.close();
});

// ── Én installasjon om gangen ──────────────────────
const gate = () => { let open; const p = new Promise((r) => { open = r; }); p.open = open; return p; };
const status = (page) => page.textContent('#update-status');

e2e('«Installer» i linjen mens menyen sjekker: menyen tilbyr ikke en installasjon til', async () => {
  const menuCheck = gate(), apply = gate();
  const { ctx, page, log } = await open({ canInstall: true, gates: [null, menuCheck], applyGate: apply });
  await page.waitForSelector(BANNER);
  await page.click('#btn-check-update');
  await page.click(BANNER + ' >> text=Installer');
  menuCheck.open();
  await page.waitForResponse(/01-config-templates/);
  await page.waitForTimeout(200); // the check's answer is handled; nothing may appear
  assert.equal(await status(page), '');
  assert.equal(await page.isDisabled('#btn-check-update'), true);
  apply.open();
  await page.waitForEvent('load');
  assert.equal(log.filter((x) => x === 'apply').length, 1);
  await ctx.close();
});

e2e('et sent svar fra oppstartssjekken viser ingen linje under installasjon fra menyen', async () => {
  const startCheck = gate(), apply = gate();
  const { ctx, page, log } = await open({ canInstall: true, gates: [startCheck], applyGate: apply });
  await page.click('#btn-check-update');
  await page.click('#update-status >> text=Installer');
  startCheck.open();
  await page.waitForTimeout(300); // the late answer is handled; nothing may appear
  assert.match(await status(page), /Installerer/);
  assert.equal(await page.locator(BANNER).count(), 0);
  apply.open();
  await page.waitForEvent('load');
  assert.equal(log.filter((x) => x === 'apply').length, 1);
  await ctx.close();
});

// ── Rullet side, Dokumenter og Fokus ───────────────
e2e('rullet side: linjen venter til neste side, også når siden tegnes på nytt, og hindrer ikke «Ikke nå» på en annen linje', async () => {
  const startCheck = gate();
  const { ctx, page } = await open({ gates: [startCheck] });
  await page.waitForSelector('#pd-banners .pdb-warn');
  await page.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 60); });
  startCheck.open();
  await page.waitForFunction(() => _pdUpdate !== null);
  assert.equal(await page.locator(BANNER).count(), 0);
  await page.evaluate(() => render());
  assert.equal(await page.locator(BANNER).count(), 0, 'render() on the same page');
  await page.click('#pd-banners .pdb-warn >> text=Ikke nå');
  await page.waitForSelector('#pd-banners .pdb-warn', { state: 'detached' });
  assert.equal(await page.locator(BANNER).count(), 0);
  await page.evaluate(() => navigateTo('ny'));
  await page.waitForSelector(BANNER);
  await ctx.close();
});

e2e('linjen er skjult i Fokus og i Dokumenter-fanen', async () => {
  const { ctx, page } = await open({});
  await page.waitForSelector(BANNER);
  await page.evaluate(() => navigateTo('sak/a'));
  await page.waitForSelector(BANNER);
  await page.click('#dp-focus-toggle');
  await page.waitForSelector(BANNER, { state: 'hidden' });
  await page.click('#dp-focus-toggle');
  await page.waitForSelector(BANNER);
  await page.click('#sak-tab-docs');
  await page.waitForSelector(BANNER, { state: 'hidden' });
  await ctx.close();
});
