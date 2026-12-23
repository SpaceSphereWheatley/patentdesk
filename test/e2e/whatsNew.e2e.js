'use strict';
// Browser tests for «Hva er nytt» after an update: the first start in a newer
// version shows the versions since the last one, once. NOT part of `npm test`;
// run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { serveApp } = require('./appOrigin');

// The released versions, newest first. The app embeds only the newest 25
// (scripts/build.js), so the tests pick their versions from here.
const VERSIONS = Array.from(fs.readFileSync(path.join(__dirname, '..', '..', 'CHANGELOG.md'), 'utf8')
  .matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)).map((m) => m[1]);
const EMBEDDED = 25;

const APP_URL = 'http://127.0.0.1:9/PatentDesk.html';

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

// Starts the app with the given last-seen version (null = none stored).
async function start(lastSeen, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.addInitScript(([seen, onboarded]) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    if (onboarded) localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '11');
    localStorage.setItem('pt_cases', '[]');
    if (seen) localStorage.setItem('pt_last_seen_version', seen);
  }, [lastSeen, opts.onboarded !== false]);
  await page.goto(APP_URL);
  await page.waitForFunction(() => typeof APP_VERSION === 'string' && document.readyState === 'complete');
  return { page, close: () => ctx.close() };
}
const dialogOpen = (p) => p.evaluate(() => {
  const bd = document.getElementById('changelog-backdrop');
  return !!bd && bd.classList.contains('open');
});
const stored = (p) => p.evaluate(() => localStorage.getItem('pt_last_seen_version'));

e2e('AC1: after an update the dialog shows every version since the last one, newest first', async () => {
  const from = 'v' + VERSIONS[5];
  const s = await start(from); const p = s.page;
  await p.waitForFunction(() => document.getElementById('changelog-title').textContent === 'Hva er nytt');
  assert.equal(await dialogOpen(p), true);
  const info = await p.evaluate(() => ({
    sub: document.getElementById('changelog-sub').textContent,
    vers: Array.from(document.querySelectorAll('#changelog-list .cl-v')).map((e) => e.textContent),
    open: Array.from(document.querySelectorAll('#changelog-list details')).map((d) => d.open),
    app: APP_VERSION
  }));
  assert.equal(info.sub, from + ' → ' + info.app);
  assert.equal(info.vers[0], info.app.replace(/^v/, ''));
  assert.deepEqual(info.vers, VERSIONS.slice(0, 5), 'exactly the versions after the last one seen');
  assert.deepEqual(info.open.map((o, i) => o === (i === 0)), info.open.map(() => true), 'only the newest is open');
  assert.equal(await stored(p), info.app);
  await s.close();
});

e2e('AC1: last seen before the embedded changelog starts: all embedded versions, and a link to the older ones', async () => {
  assert.ok(VERSIONS.indexOf('4.112.0') > EMBEDDED);
  const s = await start('v4.112.0'); const p = s.page;
  await p.waitForFunction(() => document.getElementById('changelog-title').textContent === 'Hva er nytt');
  const vers = await p.evaluate(() => Array.from(document.querySelectorAll('#changelog-list .cl-v')).map((e) => e.textContent));
  assert.deepEqual(vers, VERSIONS.slice(0, EMBEDDED));
  assert.match(await p.textContent('#changelog-foot'), /Eldre versjoner/);
  assert.equal(await p.locator('#changelog-foot a').isVisible(), true);
  await s.close();
});

e2e('AC2: shown once — a reload does not show it again', async () => {
  const s = await start('v4.112.0'); const p = s.page;
  await p.waitForFunction(() => document.getElementById('changelog-title').textContent === 'Hva er nytt');
  await p.reload();
  await p.waitForFunction(() => typeof APP_VERSION === 'string' && document.readyState === 'complete');
  await p.waitForTimeout(300);
  assert.equal(await dialogOpen(p), false);
  await s.close();
});

e2e('AC3: first start on a machine shows nothing and stores the version', async () => {
  const s = await start(null); const p = s.page;
  await p.waitForFunction(() => localStorage.getItem('pt_last_seen_version') === APP_VERSION);
  assert.equal(await dialogOpen(p), false);
  await s.close();
});

e2e('AC4: an older version than last seen shows nothing and lowers the stored version', async () => {
  const s = await start('v99.0.0'); const p = s.page;
  await p.waitForFunction(() => localStorage.getItem('pt_last_seen_version') === APP_VERSION);
  assert.equal(await dialogOpen(p), false);
  await s.close();
});

e2e('AC7: waits for onboarding — nothing stored, shown on the first start after it is completed', async () => {
  const s = await start('v4.112.0', { onboarded: false }); const p = s.page;
  await p.waitForFunction(() => typeof _pdModeKnown !== 'undefined' && _pdModeKnown);
  await p.waitForTimeout(300);
  assert.equal(await dialogOpen(p), false);
  assert.equal(await stored(p), 'v4.112.0');
  await p.evaluate(() => localStorage.setItem('pt_onboarding_completed', '1'));
  await p.reload();
  await p.waitForFunction(() => document.getElementById('changelog-backdrop').classList.contains('open'));
  assert.equal(await p.locator('#changelog-title').textContent(), 'Hva er nytt');
  await s.close();
});

e2e('AC6: a read-only second tab neither shows the dialog nor stores anything', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await serveApp(ctx);
  await ctx.addInitScript(() => {
    if (localStorage.getItem('__seeded')) return;
    localStorage.clear();
    localStorage.setItem('__seeded', '1');
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '11');
    localStorage.setItem('pt_cases', '[]');
  });
  const p1 = await ctx.newPage();
  await p1.goto(APP_URL);
  await p1.waitForFunction(() => localStorage.getItem('pt_last_seen_version') === APP_VERSION);
  await p1.evaluate(() => localStorage.setItem('pt_last_seen_version', 'v4.112.0'));
  const p2 = await ctx.newPage();
  await p2.goto(APP_URL);
  await p2.waitForFunction(() => typeof isReadOnlyTab === 'function' && isReadOnlyTab());
  await p2.waitForTimeout(300);
  assert.equal(await dialogOpen(p2), false);
  assert.equal(await stored(p2), 'v4.112.0');
  await ctx.close();
});
