'use strict';
// Browser test for the Content-Security-Policy in <head>: the app loads and its
// main pages render with no CSP violation, both as a file (file://) and from a
// local server (http://localhost, like Start-Apper.ps1). Allowed hosts pass,
// any other host is blocked. External hosts are simulated with page.route.
//
// NOT part of `npm test`. Run with:  node --test test/e2e/csp.e2e.js
// If Playwright or Chromium is unavailable, every test is skipped, not failed.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');
const APP_URL = pathToFileURL(APP_FILE).href;

let chromium = null;
let browser = null;
let server = null;
let serverUrl = null;
let skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }

before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; return; }
  server = http.createServer((req, res) => {
    if (req.url.startsWith('/docs?')) { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('dokument'); return; }
    if (req.url === '/' || req.url.startsWith('/PatentDesk.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(APP_FILE));
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  serverUrl = 'http://localhost:' + server.address().port + '/PatentDesk.html';
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const PAGES = ['hjem', 'ny', 'viderebehandling', 'fristarkiv', 'oppdrag', 'op', 'medlesing', 'avsluttet', 'statistikk', 'innstillinger'];

async function openApp(url) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  const cspConsole = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) cspConsole.push(m.text()); });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations.push(e.violatedDirective + ' ' + e.blockedURI);
    });
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
  });
  const ok = (body) => ({ status: 200, body, headers: { 'access-control-allow-origin': '*' } });
  await page.route('https://ops.epo.org/**', (r) => r.fulfill(ok('{}')));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill(ok('x')));
  await page.route('https://example.com/**', (r) => r.fulfill(ok('x')));
  await page.goto(url);
  return { page, errors, cspConsole, close: () => ctx.close() };
}

async function visitAllPages(page) {
  for (const p of PAGES) {
    await page.evaluate((name) => navigateTo(name), p);
    await page.waitForTimeout(30);
  }
}

async function fetchStatus(page, url) {
  return page.evaluate((u) => fetch(u).then((r) => r.status, () => 'blocked'), url);
}

for (const mode of ['file', 'localhost']) {
  e2e('CSP (' + mode + '): every main page renders with no violation', async () => {
    const s = await openApp(mode === 'file' ? APP_URL : serverUrl);
    await visitAllPages(s.page);
    assert.deepEqual(await s.page.evaluate(() => window.__cspViolations), []);
    assert.deepEqual(s.cspConsole, []);
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  e2e('CSP (' + mode + '): EPO OPS and the update host pass, other hosts are blocked', async () => {
    const s = await openApp(mode === 'file' ? APP_URL : serverUrl);
    assert.equal(await fetchStatus(s.page, 'https://ops.epo.org/3.2/auth/accesstoken'), 200);
    assert.equal(await fetchStatus(s.page, 'https://raw.githubusercontent.com/SpaceSphereWheatley/patentdesk/main/PatentDesk.html'), 200);
    assert.equal(await fetchStatus(s.page, 'https://example.com/leak'), 'blocked');
    const v = await s.page.evaluate(() => window.__cspViolations);
    assert.equal(v.length, 1);
    assert.match(v[0], /^connect-src https:\/\/example\.com/);
    await s.close();
  });
}

e2e('CSP (localhost): same-origin /docs loads by fetch and in a document pane iframe', async () => {
  const s = await openApp(serverUrl);
  assert.equal(await fetchStatus(s.page, '/docs?root=C%3A%5Cx&case=1&file=a.pdf'), 200);
  await s.page.evaluate(() => {
    const f = document.createElement('iframe');
    f.id = '__csp_frame';
    f.src = '/docs?root=C%3A%5Cx&case=1&file=a.pdf';
    document.body.appendChild(f);
  });
  await s.page.waitForFunction(() => {
    const d = document.getElementById('__csp_frame').contentDocument;
    return d && d.body && d.body.textContent === 'dokument';
  });
  assert.deepEqual(await s.page.evaluate(() => window.__cspViolations), []);
  await s.close();
});

e2e('CSP (file): a file: document pane iframe is allowed by frame-src', async () => {
  const s = await openApp(APP_URL);
  await s.page.evaluate((u) => {
    const f = document.createElement('iframe');
    f.src = u;
    document.body.appendChild(f);
  }, pathToFileURL(path.join(__dirname, '..', 'fixtures')).href + '/');
  await s.page.waitForTimeout(200);
  assert.deepEqual(await s.page.evaluate(() => window.__cspViolations), []);
  await s.close();
});
