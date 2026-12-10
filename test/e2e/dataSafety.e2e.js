'use strict';
// Browser tests for data safety: the write lock (a second tab is read-only),
// the storage and data-folder banners, and the «not saved» message when
// storage is full. NOT part of `npm test`; run with:
//   node --test test/e2e/dataSafety.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');

let server = null, base = '';
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; return; }
  server = http.createServer((req, res) => {
    if (new URL(req.url, 'http://localhost').pathname === '/PatentDesk.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(APP_FILE));
    } else { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port + '/PatentDesk.html';
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const CASE_ID = 'dsA';
const KASE = {
  id: CASE_ID, caseNumber: '20261400', status: 'ny', dueDate: '2026-12-15', title: 'Varmeveksler', notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null,
};
const SAK = { numClaims: 0, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [], claims: [], files: [] };

// One browser context = one origin's storage and locks, shared by its tabs.
// The seed runs once per context (the flag lives in localStorage).
async function context(opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(([c, s, filler, noLocks]) => {
    if (noLocks) { try { Object.defineProperty(Navigator.prototype, 'locks', { get() { return undefined; } }); } catch (e) { /* */ } }
    if (localStorage.getItem('__seeded')) return;
    localStorage.clear();
    localStorage.setItem('__seeded', '1');
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify([c]));
    localStorage.setItem('pt_sak_' + c.id, JSON.stringify(s));
    if (filler) localStorage.setItem('other-app-data', 'x'.repeat(filler));
  }, [KASE, SAK, opts.fillerChars || 0, !!opts.noLocks]);
  return ctx;
}
async function openTab(ctx, settle) {
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForTimeout(settle === undefined ? 400 : settle);
  return page;
}
const banners = (p) => p.evaluate(() => Array.from(document.querySelectorAll('#pd-banners .pdb'), (b) => b.dataset.kind + ':' + b.className.replace(/.*pdb-/, '')));
const casesRaw = (p) => p.evaluate(() => localStorage.getItem('pt_cases'));

e2e('first tab writes; a second tab opens read-only with a banner, a title prefix and no writes', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  assert.equal(await a.evaluate(() => isReadOnlyTab()), false);
  assert.ok(!(await banners(a)).some((k) => k.startsWith('readonly')));

  const b = await openTab(ctx);
  assert.equal(await b.evaluate(() => isReadOnlyTab()), true);
  assert.deepEqual((await banners(b)).filter((k) => k.startsWith('readonly')), ['readonly:info']);
  assert.match(await b.locator('#pd-banners .pdb[data-kind="readonly"]').textContent(), /Åpen i en annen fane — kun lesing/);
  assert.match(await b.title(), /^Kun lesing · PatentDesk/);

  // Every write path in tab B: storage layer, lsSetSafe, dispatch, direct writes
  const before = await casesRaw(a);
  const r = await b.evaluate((id) => {
    const out = {};
    out.pd = pdSetItem('pt_cases', '[]');
    out.rm = pdRemoveItem('pt_sak_' + id);
    out.safe = lsSetSafe('pt_cases', '[]');
    dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Endret i B' } });
    out.memTitle = cases[0].title;
    saveDrawerCollapsed(true);
    usageSetEnabled(true);
    return out;
  }, CASE_ID);
  assert.deepEqual(r, { pd: false, rm: false, safe: false, memTitle: 'Varmeveksler' });
  assert.equal(await casesRaw(a), before);
  assert.equal(await a.evaluate((id) => localStorage.getItem('pt_sak_' + id) !== null, CASE_ID), true);
  assert.equal(await a.evaluate(() => localStorage.getItem('pt_drawer_collapsed')), null);
  assert.equal(await a.evaluate(() => localStorage.getItem('pt_usage_enabled')), null);
  assert.match(await b.locator('.save-toast').allTextContents().then((x) => x.join(' ')), /Kun lesing — endringen ble ikke lagret/);
  // Work file, snapshot and file writes are refused in B
  assert.equal(await b.evaluate(() => _fsWriteText({}, 'x', 'y').then(() => 'wrote', (e) => e.message)), 'Kun lesing');

  // Tab A still writes
  await a.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Endret i A' } }), CASE_ID);
  assert.match(await casesRaw(a), /Endret i A/);
  await ctx.close();
});

e2e('«Ta over» makes the clicking tab the writer with fresh data; the old writer turns read-only', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  // A changes something after B loaded: B's memory is stale
  await a.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Fra A' } }), CASE_ID);
  await Promise.all([
    b.waitForEvent('load'),
    b.locator('#pd-banners [data-pdb-action="takeover"]').click(),
  ]);
  await b.waitForTimeout(400);
  assert.equal(await b.evaluate(() => isReadOnlyTab()), false);
  assert.equal(await b.evaluate(() => cases[0].title), 'Fra A', 'reloaded with the data A saved');
  assert.equal(await a.evaluate(() => isReadOnlyTab()), true);
  assert.match(await a.locator('#pd-banners .pdb[data-kind="readonly"]').textContent(), /Redigeres i en annen fane/);
  await b.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Fra B' } }), CASE_ID);
  await a.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Gammelt fra A' } }), CASE_ID);
  assert.match(await casesRaw(b), /Fra B/);
  await ctx.close();
});

e2e('when the writer closes, the read-only tab says so and stays read-only until «Rediger her»', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  await a.close();
  await b.waitForTimeout(6000); // the closing writer may have said it reloads (pagehide): B waits up to 5 s
  assert.equal(await b.evaluate(() => isReadOnlyTab()), true);
  const ro = b.locator('#pd-banners .pdb[data-kind="readonly"]');
  assert.match(await ro.textContent(), /andre fanen er lukket/);
  await Promise.all([b.waitForEvent('load'), ro.locator('button', { hasText: 'Rediger her' }).click()]);
  await b.waitForTimeout(400);
  assert.equal(await b.evaluate(() => isReadOnlyTab()), false);
  // A third tab is now the read-only one
  const c = await openTab(ctx);
  assert.equal(await c.evaluate(() => isReadOnlyTab()), true);
  await ctx.close();
});

e2e('without the Locks API both tabs write, as before (one-time warning stays)', async () => {
  const ctx = await context({ noLocks: true });
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  assert.equal(await a.evaluate(() => isReadOnlyTab()), false);
  assert.equal(await b.evaluate(() => isReadOnlyTab()), false);
  assert.equal(await b.evaluate(() => _pdTab.lockSupported), false);
  await b.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Fra B' } }), CASE_ID);
  assert.match(await casesRaw(a), /Fra B/);
  await a.waitForTimeout(200);
  assert.match(await a.locator('.save-toast').allTextContents().then((x) => x.join(' ')), /endret i en annen fane/);
  await ctx.close();
});

e2e('storage at ~75 %: yellow banner under the top bar on Hjem and on the case page; settings row shows the parts', async () => {
  const ctx = await context({ fillerChars: Math.round(0.75 * 5 * 1024 * 1024 / 2) });
  const p = await openTab(ctx);
  assert.ok((await banners(p)).includes('storage:warn'));
  assert.equal(await p.evaluate(() => document.querySelector('#view-hjem > .top-bar').nextElementSibling.id), 'pd-banners');
  // Folder banner too (no folder chosen), in the same row
  assert.ok((await banners(p)).includes('folder:warn'));
  await p.evaluate((id) => navigateTo('sak/' + id), CASE_ID);
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.querySelector('#view-sak > .top-bar').nextElementSibling.id), 'pd-banners');
  assert.equal(await p.locator('#pd-banners').isVisible(), true);
  // In flow, below the fixed sticky bar's layer
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('pd-banners')).position), 'static');
  // «Ikke nå» hides the folder banner for this session
  await p.locator('#pd-banners [data-pdb-action="dismiss-folder"]').click();
  assert.deepEqual(await banners(p), ['storage:warn']);
  // Settings row
  await p.locator('#pd-banners [data-pdb-action="storage-settings"]').click();
  await p.waitForTimeout(200);
  const title = await p.locator('#storage-usage .lsu-title').textContent();
  assert.match(title, /^Nettleserlagring: 3,\d MB av ~5 MB \(7\d %\)$/);
  assert.match(await p.locator('#storage-usage [data-lsu="foreign"]').textContent(), /^3,\d MB$/);
  await ctx.close();
});

e2e('storage at ~92 %: red banner with «Eksporter JSON»', async () => {
  const ctx = await context({ fillerChars: Math.round(0.92 * 5 * 1024 * 1024 / 2) });
  const p = await openTab(ctx);
  assert.ok((await banners(p)).includes('storage:danger'));
  assert.equal(await p.locator('#pd-banners .pdb[data-kind="storage"] [data-pdb-action="export"]').count(), 1);
  await ctx.close();
});

e2e('empty install: no crash, folder banner, no storage banner', async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base);
  await p.waitForTimeout(400);
  assert.deepEqual(errors, []);
  const k = await banners(p);
  assert.ok(!k.some((x) => x.startsWith('storage')));
  assert.ok(k.includes('folder:warn'));
  await ctx.close();
});

e2e('storage full on save: a message that the change was NOT saved stays until closed', async () => {
  const ctx = await context();
  const p = await openTab(ctx);
  await p.evaluate(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k === 'pt_cases') throw new DOMException('full', 'QuotaExceededError');
      return orig.call(this, k, v);
    };
  });
  await p.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Får ikke plass' } }), CASE_ID);
  const full = p.locator('#pd-storage-full');
  assert.match(await full.textContent(), /Endringen ble IKKE lagret/);
  assert.equal(await full.locator('[data-pdb-action="export"]').count(), 1);
  await p.waitForTimeout(3500); // a toast would be gone by now
  assert.equal(await full.isVisible(), true);
  await full.locator('[data-pdb-action="close-full"]').click();
  assert.equal(await full.isVisible(), false);
  await ctx.close();
});

// ── Writer/lock lifecycle (opus review 1, security review 1) ──────────────
const roReason = (p) => p.evaluate(() => _pdTab.reason);

e2e('reloading the writer (F5) with a second tab open: the writer stays the writer, the other tab never says it closed', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  assert.equal(await a.evaluate(() => isReadOnlyTab()), false);
  assert.equal(await b.evaluate(() => isReadOnlyTab()), true);
  // B notes every reason it shows while A reloads
  await b.evaluate(() => { window.__reasons = []; const ap = _pdApply; _pdApply = function(ev) { ap(ev); window.__reasons.push(_pdTab.reason); }; });
  await a.reload();
  await a.waitForTimeout(600);
  assert.equal(await a.evaluate(() => isReadOnlyTab()), false, 'the reloaded writer is the writer again');
  assert.equal(await b.evaluate(() => isReadOnlyTab()), true);
  await b.waitForTimeout(2500); // past any grace period
  assert.equal(await roReason(b), 'other');
  assert.ok(!(await b.evaluate(() => window.__reasons)).includes('closed'), 'B never claimed that A closed');
  assert.doesNotMatch(await b.locator('#pd-banners .pdb[data-kind="readonly"]').textContent(), /lukket/);
  await a.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Etter F5' } }), CASE_ID);
  assert.match(await casesRaw(a), /Etter F5/);
  // B still learns when A really closes
  await a.close();
  await b.waitForTimeout(6000);
  assert.equal(await roReason(b), 'closed');
  await ctx.close();
});

// A fake data folder: records each file write (after a short delay, like a disk).
async function fakeFolder(p) {
  await p.evaluate(() => {
    window.__wf = [];
    const fileFor = (name) => ({
      createWritable: async () => ({
        write: async (t) => { await new Promise((r) => setTimeout(r, 300)); window.__wf.push({ name, t, at: Date.now() }); },
        close: async () => {},
      }),
      getFile: async () => ({ text: async () => '' }),
    });
    _bkDirHandle = {
      name: 'fake', queryPermission: async () => 'granted',
      getFileHandle: async (n) => fileFor(n),
      getDirectoryHandle: async () => _bkDirHandle,
    };
    _wfDailyDoneFor = todayStr();
    _wfReady = true;
  });
}

e2e('«Ta over» with a work-file write pending: the old writer writes it before the new writer loads', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  await fakeFolder(a);
  await a.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Venter i A' } }), CASE_ID);
  assert.equal(await a.evaluate(() => !!_wfTimer), true, 'the work-file write is pending (debounce)');
  await Promise.all([b.waitForEvent('load'), b.locator('#pd-banners [data-pdb-action="takeover"]').click()]);
  await b.waitForTimeout(400);
  const writes = await a.evaluate(() => window.__wf);
  const wf = writes.filter((w) => w.name === 'patentdesk-data.json');
  assert.equal(wf.length, 1, 'the pending write was flushed, not dropped');
  assert.match(wf[0].t, /Venter i A/);
  assert.ok(wf[0].at <= await b.evaluate(() => performance.timeOrigin), 'written before B reloaded');
  assert.equal(await b.evaluate(() => isReadOnlyTab()), false);
  assert.equal(await a.evaluate(() => isReadOnlyTab()), true);
  await ctx.close();
});

e2e('a frozen old writer cannot write after «Ta over» (fencing token)', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  // A is "frozen": it never hears «yield», so B takes the lock after the wait.
  await a.evaluate(() => { _pdChannel.onmessage = null; });
  await Promise.all([b.waitForEvent('load', { timeout: 10000 }), b.locator('#pd-banners [data-pdb-action="takeover"]').click()]);
  await b.waitForTimeout(400);
  assert.equal(await b.evaluate(() => isReadOnlyTab()), false);
  await b.evaluate((id) => dispatch('CASE_FIELD_UPDATE', { id: id, patch: { title: 'Fra B' } }), CASE_ID);
  // A wakes: a timer queued earlier runs before A has handled the lost lock
  // (forced here, so the order is certain).
  const r = await a.evaluate(() => {
    _pdTab.readOnly = false; _pdTab.reason = null;
    return { set: pdSetItem('pt_cases', '[]'), rm: pdRemoveItem('pt_sak_dsA'), ro: isReadOnlyTab(), reason: _pdTab.reason };
  });
  assert.deepEqual(r, { set: false, rm: false, ro: true, reason: 'stolen' }, 'the stale writes were refused; A is read-only');
  assert.match(await casesRaw(b), /Fra B/, 'B\'s data is intact');
  assert.equal(await b.evaluate(() => localStorage.getItem('pt_sak_dsA') !== null), true);
  // Nor may it write the work file (or any file) in the data folder.
  const f = await a.evaluate(async () => {
    window.__wfA = [];
    const file = { createWritable: async () => ({ write: async () => {}, close: async () => {} }), getFile: async () => ({ text: async () => '' }) };
    _bkDirHandle = { name: 'f', queryPermission: async () => 'granted', getDirectoryHandle: async () => _bkDirHandle,
      getFileHandle: async (n) => { window.__wfA.push(n); return file; } };
    _wfDailyDoneFor = null; _wfReady = true;
    _pdTab.readOnly = false; _pdTab.reason = null;   // woke again before handling the lost lock
    await _wfWrite();
    _pdTab.readOnly = false; _pdTab.reason = null;
    let direct = 'written';
    try { await _fsWriteText(_bkDirHandle, 'patentdesk-data.json', '{}'); } catch (e) { direct = 'refused'; }
    return { touched: window.__wfA, direct: direct, ro: isReadOnlyTab() };
  });
  assert.deepEqual(f, { touched: [], direct: 'refused', ro: true }, 'the work file was not touched');
  await ctx.close();
});

e2e('banners are not rebuilt when nothing changed (focus and screen readers keep their place)', async () => {
  const ctx = await context({ fillerChars: Math.round(0.75 * 5 * 1024 * 1024 / 2) });
  const p = await openTab(ctx);
  await p.locator('#pd-banners [data-pdb-action="storage-settings"]').focus();
  const same = await p.evaluate(() => {
    const el = document.querySelector('#pd-banners .pdb[data-kind="storage"]');
    pdBannersRender(); pdBannersRender(true);
    return el === document.querySelector('#pd-banners .pdb[data-kind="storage"]') && document.activeElement.dataset.pdbAction === 'storage-settings';
  });
  assert.equal(same, true);
  // A real change still redraws
  await p.locator('#pd-banners [data-pdb-action="dismiss-folder"]').click();
  assert.deepEqual(await banners(p), ['storage:warn']);
  await ctx.close();
});

e2e('read-only tab: saving the OPS keys says it was not saved (and writes nothing)', async () => {
  const ctx = await context();
  const a = await openTab(ctx);
  const b = await openTab(ctx);
  await b.evaluate(() => {
    const k = document.getElementById('input-ops-key');
    k.value = 'nokkel';
    k.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.match(await b.locator('.save-toast').allTextContents().then((x) => x.join(' ')), /Kun lesing — endringen ble ikke lagret/);
  assert.equal(await a.evaluate(() => Object.keys(localStorage).some((k) => /ops/i.test(k))), false);
  await ctx.close();
});
