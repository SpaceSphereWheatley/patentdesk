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
  await ctx.route('http://localhost:9/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/PatentDesk.html') { log.push('page'); return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(APP_FILE) }); }
    if (u.pathname === '/update/ping' && o.canInstall) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"canApply":true}' });
    if (u.pathname === '/update/apply') { log.push('apply'); return route.fulfill(o.applyFails ? { status: 500, body: '' } : { status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, version: NEW }) }); }
    return route.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://raw.githubusercontent.com/**', (route) => {
    const u = route.request().url();
    if (u.includes('/01-config-templates.js')) { log.push('check'); return o.offline ? route.abort() : route.fulfill({ status: 200, headers: cors, body: "var APP_VERSION = '" + (o.remote || NEW) + "';" }); }
    if (u.includes('/PatentDesk.html')) { log.push('file'); return route.fulfill({ status: 200, headers: cors, body: NEW_HTML }); }
    return route.abort();
  });
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    localStorage.setItem('pt_onboarding_completed', '1');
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
