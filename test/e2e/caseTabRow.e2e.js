'use strict';
// Browser tests for the fixed tab row on the case page and «Fokus» across the
// tabs. NOT part of `npm test`; run with: node --test test/e2e/caseTabRow.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { xlsx, CLAIMS, analysis, DOCS } = require('../xlsxFixture');

let chromium = null, browser = null, skipReason = null, server = null, base = '';
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');
const EXPORT = 'IPRally_Test_case_2026-12-04_1307_GMT.xlsx';
const GOOD = Buffer.from(xlsx({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis(DOCS) }));

before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; return; }
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (type, body) => { res.writeHead(200, { 'Content-Type': type }); res.end(body); };
    if (url.pathname === '/PatentDesk.html') send('text/html; charset=utf-8', fs.readFileSync(APP_FILE));
    else if (url.pathname === '/docs/list') send('application/json', JSON.stringify({ exists: true, files: ['Claims.pdf', 'Figures.pdf', EXPORT] }));
    else if (url.pathname === '/docs' && url.searchParams.get('file') === EXPORT) send('application/octet-stream', GOOD);
    else if (url.pathname === '/docs') send('text/html', '<p>doc</p>');
    else { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port + '/PatentDesk.html';
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const ID = 'rowA';
async function open(opts) {
  opts = Object.assign({ caseOver: {}, width: 1440, url: base, layout: null, claims: 12 }, opts || {});
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const mk = (id, nr, over) => Object.assign({
    id, caseNumber: nr, status: 'ny', dueDate: '2027-12-17', title: 'Forankringssystem for flytende havvind', notes: '', tags: '',
    createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
    type: 'sak', duration: null, caseBuffer: null
  }, over);
  await page.addInitScript(([cs, layout, n]) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_doc_root', 'C:\\Saker');
    localStorage.setItem('pt_cases', JSON.stringify(cs));
    cs.forEach((c) => localStorage.setItem('pt_sak_' + c.id, JSON.stringify({ numClaims: n, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [], claims: [], files: [] })));
    if (layout) localStorage.setItem('pt_doc_layout', JSON.stringify(layout));
  }, [[mk(ID, '20260412', opts.caseOver), mk('rowB', '20260413', {})], opts.layout, opts.claims]);
  await page.goto(opts.url);
  await page.evaluate((id) => navigateTo('sak/' + id), ID);
  await settle(page);
  if (opts.url === base && !opts.caseOver.type) await page.locator('#sak-tab-kk').waitFor();
  return { page, errors, close: () => ctx.close() };
}
// The sidebar and the pinned header settle within a transition
const settle = (p) => p.waitForTimeout(550);
const scroll = async (p, y) => { await p.evaluate((v) => window.scrollTo(0, v), y); await p.waitForTimeout(120); };
const rect = (p, sel) => p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }, sel);
const places = async (p) => ({ ov: await rect(p, '#sak-tab-overview'), kk: await rect(p, '#sak-tab-kk'), docs: await rect(p, '#sak-tab-docs'), focus: await rect(p, '#dp-focus-toggle') });
const folded = (p) => p.evaluate(() => document.getElementById('main-drawer').classList.contains('collapsed'));
const vis = (p, sel) => p.locator(sel).isVisible();

for (const width of [1100, 1280, 1440, 1920]) {
  e2e('AC1: tabs and «Fokus» stay at the same place on every tab, at the top and scrolled, with and without focus (' + width + ' px)', async () => {
    const s = await open({ width });
    const p = s.page;
    for (const focus of [false, true]) {
      if (focus) { await p.click('#dp-focus-toggle'); await settle(p); }
      const want = await places(p);
      for (const t of ['overview', 'kk', 'docs']) {
        await p.click('#sak-tab-' + t);
        await settle(p);
        assert.deepEqual(await places(p), want, t + ' at the top, focus ' + focus);
        await scroll(p, 700);
        assert.deepEqual(await places(p), want, t + ' scrolled, focus ' + focus);
      }
      await p.click('#sak-tab-overview');
    }
    assert.deepEqual(s.errors, []);
    await s.close();
  });
}

e2e('AC2/3: scrolled, the row takes over from the header: case number, status, Saksmappe and the forward button; no section links', async () => {
  const s = await open();
  const p = s.page;
  assert.equal(await p.locator('.sak-anchor').count(), 0);
  for (const sel of ['#dp-id', '#btn-sak-forward-sticky']) assert.equal(await vis(p, sel), false, sel + ' at the top');
  for (const t of ['overview', 'kk']) {
    await p.click('#sak-tab-' + t);
    if (t === 'kk') await p.waitForSelector('#kk-table .kk-cell');
    await scroll(p, 700);
    for (const sel of ['#btn-sak-back-bar', '#sak-sticky-cn', '#sak-status-chip-bar', '#btn-sak-docs-sticky', '#btn-sak-forward-sticky']) {
      assert.equal(await vis(p, sel), true, sel + ' on ' + t);
    }
    assert.equal(await p.locator('#sak-sticky-cn').innerText(), '20260412');
    await scroll(p, 0);
    assert.equal(await vis(p, '#dp-id'), false, 'gone again at the top of ' + t);
  }
  await s.close();
});

e2e('AC3: checklist progress shows on Oversikt only, and «Lagret» after a change', async () => {
  const s = await open();
  const p = s.page;
  await scroll(p, 700);
  // Items that do not fit fall below the 35 px strip and are clipped
  const shown = () => p.evaluate(() => { const b = document.getElementById('dp-prog'); const i = b.querySelector('.sak-sticky-progress'); return i.offsetHeight > 0 && i.getBoundingClientRect().top < b.getBoundingClientRect().bottom; });
  assert.equal(await shown(), true);
  await p.evaluate(() => noteSaved());
  assert.match(await p.locator('#sak-saved').innerText(), /Lagret/);
  await p.click('#sak-tab-kk');
  await scroll(p, 700);
  assert.equal(await shown(), false);
  await s.close();
});

for (const caseOver of [{}, { status: 'fristarkiv' }, { status: 'viderebehandling' }, { status: 'avsluttet' }, { type: 'oppdrag', duration: 3 }]) {
  e2e('the row never overlaps itself or widens the page at any width: ' + JSON.stringify(caseOver), async () => {
    const s = await open({ caseOver });
    const p = s.page;
    for (const focus of [false, true]) {
      if (focus) await p.click('#dp-focus-toggle');
      for (const width of [820, 1000, 1100, 1280, 1440, 1920]) {
        await p.setViewportSize({ width, height: 500 });
        await settle(p);
        for (const t of ['overview', 'docs']) {
          await p.click('#sak-tab-' + t);
          if (t === 'overview') await scroll(p, 600);
          const r = await p.evaluate(() => {
            const row = [...document.getElementById('dp-bar-in').children].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
            const mid = [...document.querySelectorAll('#dp-case > *')].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
            const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
            const bad = (l) => l.some((a, i) => l.slice(i + 1).some((b) => hit(a, b)));
            const m = document.getElementById('dp-mid').getBoundingClientRect();
            const head = ['#sak-status-chip', '#sak-meta-line', '.sak-topbar-right'].map((q) => document.querySelector('#view-sak > .top-bar ' + q).getBoundingClientRect()).filter((b) => b.width);
            return { head: bad(head), row: bad(row), mid: bad(mid), out: mid.some((b) => b.right > m.right + 1 || b.left < m.left - 1), over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
          });
          assert.deepEqual(r, { head: false, row: false, mid: false, out: false, over: 0 }, JSON.stringify({ caseOver, focus, width, t }));
        }
      }
    }
    await s.close();
  });
}

e2e('leaving or entering focus while scrolled never leaves the row empty', async () => {
  const s = await open({ layout: { focus: true } });
  const p = s.page;
  await scroll(p, 900);
  for (const step of ['left', 'entered', 'left again']) {
    await p.click('#dp-focus-toggle');
    await settle(p);
    for (const sel of ['#sak-sticky-cn', '#sak-status-chip-bar', '#btn-sak-forward-sticky']) assert.equal(await vis(p, sel), true, sel + ', focus ' + step);
  }
  await scroll(p, 0);
  assert.equal(await vis(p, '#dp-id'), false);
  await s.close();
});

e2e('AC3: the row keeps its content at ordinary widths; only labels shrink', async () => {
  for (const status of ['ny', 'viderebehandling']) {
    const s = await open({ caseOver: { status } });
    const p = s.page;
    const inStrip = (sel) => p.evaluate((q) => { const e = document.querySelector(q), b = document.getElementById('dp-prog').getBoundingClientRect(), r = e.getBoundingClientRect(); return r.width > 0 && r.top < b.bottom - 1 && r.left >= b.left - 1; }, sel);
    for (const focus of [false, true]) {
      if (focus) await p.click('#dp-focus-toggle');
      for (const width of [860, 1100, 1280, 1366, 1440]) {
        if (width === 860 && !focus) continue; // 520 px: the header is one scroll away
        await p.setViewportSize({ width, height: 900 });
        await settle(p);
        await scroll(p, 0); await scroll(p, 900);
        await p.evaluate(() => noteSaved());
        const at = JSON.stringify({ status, focus, width });
        for (const sel of ['#btn-sak-back-bar', '#sak-sticky-cn', '#sak-status-chip-bar', '#btn-sak-docs-sticky', '#btn-sak-forward-sticky']) assert.equal(await vis(p, sel), true, sel + ' ' + at);
        if (width >= 1280) {
          assert.equal(await vis(p, '#btn-sak-forward-sticky .btn-label'), true, 'action label ' + at);
          assert.equal(await inStrip('#sak-saved'), true, 'Lagret ' + at);
          if (width >= 1366) assert.equal(await p.evaluate(() => { const c = document.getElementById('sak-status-chip-bar'); return c.scrollWidth <= c.clientWidth; }), true, 'the whole status ' + at);
        }
      }
    }
    await s.close();
  }
});

e2e('AC3: a new case without claims shows the checklist progress, not the claims progress', async () => {
  const s = await open({ claims: 0 });
  const p = s.page;
  await p.setViewportSize({ width: 1920, height: 500 });
  await settle(p);
  await scroll(p, 600);
  assert.equal(await vis(p, '#sak-sticky-cl-pct'), true);
  assert.equal(await vis(p, '#sak-sticky-cr-pct'), false);
  await s.close();
});

e2e('AC4: the documents keep their height at ordinary widths, in every status', async () => {
  for (const status of ['ny', 'fristarkiv', 'viderebehandling']) {
    const s = await open({ caseOver: { status } });
    const p = s.page;
    await p.click('#sak-tab-docs');
    for (const [focus, max] of [[false, 112], [true, 56]]) {
      if (focus) await p.click('#dp-focus-toggle');
      for (const width of [1280, 1366, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        await settle(p);
        const top = (await rect(p, '#dp-body'))[1];
        assert.ok(top <= max, 'documents start at ' + top + ' px: ' + JSON.stringify({ status, focus, width }));
      }
    }
    await s.close();
  }
});

e2e('the status chip in the row opens the same menu, by mouse and keyboard, and the header chip still works', async () => {
  const s = await open();
  const p = s.page;
  await scroll(p, 700);
  const y = await p.evaluate(() => scrollY);
  await p.click('#sak-status-chip-bar');
  await p.waitForTimeout(120);
  assert.equal(await p.evaluate(() => scrollY), y, 'focus in the row does not scroll the page');
  assert.equal(await vis(p, '#sak-status-menu'), true);
  const m = await rect(p, '#sak-status-menu');
  assert.ok(m[1] > 30 && m[1] < 80, 'under the row: ' + m[1]);
  await p.keyboard.press('Escape');
  assert.equal(await vis(p, '#sak-status-menu'), false);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'sak-status-chip-bar');
  await scroll(p, 0);
  await p.click('#sak-status-chip');
  assert.equal(await vis(p, '#sak-status-menu'), true);
  assert.equal(await p.locator('#sak-status-chip').getAttribute('aria-expanded'), 'true');
  assert.equal(await p.locator('#sak-status-chip-bar').getAttribute('aria-expanded'), 'false');
  await s.close();
});

e2e('Saksmappe: the button has the new name and opens the file list, also from the row', async () => {
  const s = await open();
  const p = s.page;
  assert.equal((await p.locator('#btn-sak-docs').innerText()).trim(), 'Saksmappe');
  await scroll(p, 700);
  await p.click('#btn-sak-docs-sticky');
  assert.equal(await vis(p, '#sak-docs-dropdown'), true);
  const d = await rect(p, '#sak-docs-dropdown');
  assert.ok(d[0] >= 0 && d[0] + d[2] <= 1440, 'inside the window');
  await s.close();
});

e2e('AC5: focus follows across tabs, cases and reload; hides header and sidebar, keeps deadline and the way out', async () => {
  const s = await open();
  const p = s.page;
  assert.equal(await folded(p), false);
  await p.click('#sak-tab-kk');
  await p.click('#dp-focus-toggle');
  await settle(p);
  const check = async (where) => {
    assert.equal(await folded(p), true, 'sidebar folded: ' + where);
    assert.equal(await vis(p, '#view-sak > .top-bar'), false, 'header hidden: ' + where);
    for (const sel of ['#btn-sak-back-bar', '#sak-sticky-cn', '#sak-status-chip-bar']) assert.equal(await vis(p, sel), true, sel + ': ' + where);
    assert.match(await p.locator('#dp-focus-toggle').textContent(), /Avslutt fokus/);
  };
  await check('kk');
  await p.click('#sak-tab-docs'); await check('docs');
  assert.equal(await vis(p, '#btn-sak-forward-sticky'), false, 'no room on Dokumenter');
  await p.click('#sak-tab-overview'); await check('overview');
  assert.equal(await vis(p, '#sak-frist'), true, 'the deadline is never hidden');
  assert.equal(await vis(p, '#btn-sak-forward-sticky'), true);
  await p.evaluate(() => navigateTo('sak/rowB'));
  await settle(p); await check('next case');
  await p.evaluate(() => navigateTo('hjem'));
  await settle(p);
  assert.equal(await folded(p), false, 'sidebar back outside the case');
  assert.equal(await p.evaluate(() => localStorage.getItem('pt_drawer_collapsed')), null);
  await p.evaluate(() => navigateTo('sak/rowA'));
  await settle(p); await check('back in a case');
  await p.reload();
  await settle(p); await check('after reload');
  await p.click('#dp-focus-toggle');
  await settle(p);
  assert.equal(await folded(p), false);
  assert.equal(await vis(p, '#view-sak > .top-bar'), true);
  await p.click('#dp-focus-toggle');
  await p.click('#btn-sak-back-bar');
  await p.waitForTimeout(200);
  assert.notEqual(await p.evaluate(() => document.body.dataset.page), 'sak');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('focus: read-only and red storage banners stay, yellow ones do not take the space', async () => {
  const s = await open({ layout: { focus: true } });
  const p = s.page;
  const shown = (cls) => p.evaluate((c) => {
    const row = document.getElementById('pd-banners');
    row.hidden = false; row.innerHTML = '<div class="pdb ' + c + '">x</div>';
    return row.firstChild.getClientRects().length > 0;
  }, cls);
  assert.equal(await shown('pdb-danger'), true);
  assert.equal(await shown('pdb-info'), true);
  assert.equal(await shown('pdb-warn'), false);
  await s.close();
});

e2e('AC6: opened as a plain file there are no tabs, but the row and «Fokus» work', async () => {
  const s = await open({ url: pathToFileURL(APP_FILE).href });
  const p = s.page;
  assert.equal(await vis(p, '#sak-tabs'), false, 'one tab is no choice');
  await scroll(p, 700);
  assert.equal(await vis(p, '#sak-sticky-cn'), true);
  await scroll(p, 0);
  await p.click('#dp-focus-toggle');
  await settle(p);
  assert.equal(await vis(p, '#view-sak > .top-bar'), false);
  assert.equal(await vis(p, '#btn-sak-back-bar'), true);
  await p.click('#dp-focus-toggle');
  assert.equal(await vis(p, '#view-sak > .top-bar'), true);
  await s.close();
});

e2e('AC6: an Oppdrag gets the case number in the row and no checklist progress', async () => {
  const s = await open({ caseOver: { type: 'oppdrag', duration: 3 } });
  const p = s.page;
  await p.setViewportSize({ width: 1440, height: 400 });
  await scroll(p, 400);
  assert.equal(await vis(p, '#sak-sticky-cn'), true);
  assert.equal(await vis(p, '#sak-sticky-cl-pct'), false);
  await s.close();
});

e2e('switching from a scrolled page to Dokumenter starts at the top and fills the window', async () => {
  const s = await open();
  const p = s.page;
  await scroll(p, 900);
  await p.click('#sak-tab-docs');
  await settle(p);
  const r = await p.evaluate(() => ({ y: scrollY, gap: innerHeight - document.getElementById('dp-body').getBoundingClientRect().bottom }));
  assert.equal(r.y, 0);
  assert.ok(r.gap >= 0 && r.gap < 40, 'gap ' + r.gap);
  await s.close();
});
