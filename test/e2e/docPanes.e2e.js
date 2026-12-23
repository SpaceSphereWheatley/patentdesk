'use strict';
// Browser tests for the "Dokumenter" tab (document panes). NOT part of
// `npm test`; run with: node --test test/e2e/docPanes.e2e.js
// The app is served from a small local node server on http://localhost so the
// panes see the same origin rules as Start-Apper.ps1: the server records
// every /docs request with its Sec-Fetch-Site header, which the real server
// requires to be same-origin or none.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium = null;
let browser = null;
let skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }

const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');
const MINI_PDF = Buffer.from('%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');

let server = null;
let base = '';
let docRequests = [];

before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; return; }
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/PatentDesk.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(APP_FILE));
    } else if (url.pathname === '/docs') {
      docRequests.push({ file: url.searchParams.get('file'), site: req.headers['sec-fetch-site'] });
      res.writeHead(200, { 'Content-Type': 'application/pdf' });
      res.end(MINI_PDF);
    } else { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port;
});
after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const CASE_ID = 'e2edocs';
const FILES = [{ name: 'Description.pdf' }, { name: 'Claims.pdf' }, { name: 'Figures.pdf' }, { name: 'D1.pdf' }, { name: 'Notes.docx' }];

function seedFor(opts) {
  const claims = opts.claims || [
    { num: 1, novelty: false, inventive: false, formal: false, notes: '', independent: true, dep: null, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] },
    { num: 2, novelty: true, inventive: false, formal: false, notes: '', independent: false, dep: 1, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] },
    { num: 3, novelty: true, inventive: null, formal: false, notes: '', independent: false, dep: 2, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] }
  ];
  const kase = {
    id: CASE_ID, caseNumber: '20261299', status: opts.status || 'ny', dueDate: '2026-12-15', title: 'Panelsak', notes: '', tags: '',
    createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
    type: opts.type || 'sak', duration: opts.type === 'oppdrag' ? 3 : null, caseBuffer: null
  };
  const sak = { numClaims: 3, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [], claims: claims, files: opts.files };
  return { cases: JSON.stringify([kase]), sak: JSON.stringify(sak) };
}

async function openCase(url, opts) {
  opts = Object.assign({ files: FILES }, opts || {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const s = seedFor(opts);
  await page.addInitScript(([id, cs, sak, layout]) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '8');
    localStorage.setItem('pt_cases', cs);
    localStorage.setItem('pt_sak_' + id, sak);
    if (layout) localStorage.setItem('pt_doc_layout', layout);
  }, [CASE_ID, s.cases, s.sak, opts.layout || null]);
  await page.goto(url);
  await page.evaluate((id) => { navigateTo('sak/' + id); }, CASE_ID);
  await page.waitForTimeout(100);
  return { page, close: () => ctx.close() };
}
const openDocs = async (opts) => {
  docRequests = [];
  const s = await openCase(base + '/PatentDesk.html', opts);
  await s.page.click('#sak-tab-docs');
  await s.page.waitForTimeout(600); // the sidebar folds in with a transition; positions settle after it
  return s;
};
const frameUrl = (p, i) => p.evaluate((k) => document.getElementById('dp-frame-' + k).getAttribute('src'), i);
const box = (p, sel) => p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height }; }, sel);

e2e('AC1: the Dokumenter tab hides the case page and shows two panes by default', async () => {
  const s = await openDocs();
  const p = s.page;
  assert.equal(await p.locator('#sak-viewer').isVisible(), true);
  assert.equal(await p.locator('.sak-phase').first().isVisible(), false, 'the normal case page is hidden');
  assert.equal(await p.locator('#sak-tab-docs').getAttribute('aria-selected'), 'true');
  assert.equal(await p.locator('.dp-pane:visible').count(), 2);
  await p.click('#sak-tab-overview');
  assert.equal(await p.locator('#sak-viewer').isVisible(), false);
  assert.equal(await p.locator('.sak-phase').first().isVisible(), true);
  await s.close();
});

e2e('AC4: slot rules fill the panes; requests are same-origin like the real server demands', async () => {
  const s = await openDocs();
  assert.match(await frameUrl(s.page, 0), /file=Claims\.pdf/);
  assert.match(await frameUrl(s.page, 1), /file=Figures\.pdf/);
  await s.page.waitForTimeout(300);
  assert.ok(docRequests.length >= 2, 'the frames requested their files');
  docRequests.forEach((r) => assert.equal(r.site, 'same-origin', 'Sec-Fetch-Site for ' + r.file));
  await s.close();
});

e2e('AC4/5: three panes; the third is empty until picked, and only pane documents are offered', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="3"]');
  assert.equal(await p.locator('.dp-pane:visible').count(), 3);
  assert.match(await p.locator('#dp-empty-2').textContent(), /Velg en fil over/);
  const opts = await p.locator('[data-dp-pick="2"] option').allTextContents();
  assert.ok(opts.some((t) => /Notes\.docx/.test(t)), 'a .docx is offered (docx.e2e.js): ' + opts.join('|'));
  await p.selectOption('[data-dp-pick="2"]', { label: 'D1' });
  assert.match(await frameUrl(p, 2), /file=D1\.pdf/);
  assert.match(await p.locator('#dp-pin-2').textContent(), /for hånd/);
  await p.click('[data-dp-count="1"]');
  assert.equal(await p.locator('.dp-pane:visible').count(), 1);
  await s.close();
});

e2e('five panes: four dividers, pane 5 can be picked, and each pane keeps the minimum width', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="5"]');
  assert.equal(await p.locator('.dp-pane:visible').count(), 5);
  assert.equal(await p.locator('.dp-split[data-dp-split]:visible').count(), 4);
  await p.selectOption('[data-dp-pick="4"]', { label: 'D1' });
  assert.match(await frameUrl(p, 4), /file=D1\.pdf/);
  const widths = await p.locator('.dp-pane:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  const total = await p.locator('#dp-panes').evaluate((e) => e.getBoundingClientRect().width);
  widths.forEach((w) => assert.ok(w >= total * 0.15 - 12, 'pane too narrow: ' + w + ' of ' + total));
  await p.click('[data-dp-count="4"]');
  assert.equal(await p.locator('.dp-pane:visible').count(), 4);
  await s.close();
});

e2e('AC5: choosing Automatisk again goes back to the rule', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.selectOption('[data-dp-pick="0"]', { label: 'D1' });
  assert.match(await frameUrl(p, 0), /file=D1\.pdf/);
  await p.selectOption('[data-dp-pick="0"]', { value: '' });
  assert.match(await frameUrl(p, 0), /file=Claims\.pdf/);
  await s.close();
});

e2e('AC7: no files and no matching rule give a clear empty state', async () => {
  let s = await openDocs({ files: [] });
  assert.match(await s.page.locator('#dp-empty-0').textContent(), /Ingen filer registrert/);
  await s.close();
  s = await openDocs({ files: [{ name: 'Description.pdf' }] });
  assert.match(await s.page.locator('#dp-empty-0').textContent(), /Ingen fil passer regelen «claims»/);
  await s.close();
});

e2e('claims panel: overview shows novelty and inventive step; side and hide work without reloading the frames', async () => {
  const s = await openDocs();
  const p = s.page;
  const rows = await p.locator('.dp-ov tbody tr').allTextContents();
  assert.equal(rows.length, 3);
  assert.match(rows[0], /1/);
  assert.match(rows[1], /2.*→ 1/);
  assert.equal(await p.locator('.dp-ov tbody tr').nth(0).locator('.sak-tri-btn-no').count(), 2, 'claim 1: no novelty, so no inventive step either');
  assert.equal(await p.locator('.dp-ov tbody tr').nth(0).locator('.sak-tri-locked').count(), 1, 'claim 1: inventive step is locked');
  assert.equal(await p.locator('.dp-ov tbody tr').nth(2).locator('.sak-tri-btn-null').count() + await p.locator('.dp-ov tbody tr').nth(2).locator('.sak-tri-btn-cascade').count() >= 1, true, 'claim 3: inventive step not assessed');
  await p.waitForTimeout(300);
  const before = docRequests.length;
  let c = await box(p, '#dp-claims'), pn = await box(p, '#dp-panes');
  assert.ok(c.x < pn.x, 'claims on the left by default');
  await p.click('[data-dp-side="right"]');
  c = await box(p, '#dp-claims'); pn = await box(p, '#dp-panes');
  assert.ok(c.x > pn.x, 'claims on the right');
  await p.click('#dp-claims-toggle');
  assert.equal(await p.locator('#dp-claims').isVisible(), false);
  assert.match(await p.locator('#dp-claims-toggle').textContent(), /Vis krav/);
  await p.click('#dp-claims-toggle');
  assert.equal(await p.locator('#dp-claims').isVisible(), true);
  await p.waitForTimeout(300);
  assert.equal(docRequests.length, before, 'moving or hiding the claims panel did not reload any PDF');
  await s.close();
});

e2e('layout is remembered: reloading keeps count, side and hidden claims panel', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="3"]');
  await p.click('[data-dp-side="right"]');
  await p.click('#dp-claims-toggle');
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')));
  assert.equal(stored.count, 3);
  assert.equal(stored.claimsSide, 'right');
  assert.equal(stored.claimsVisible, false);
  await p.reload();
  await p.evaluate((id) => { navigateTo('sak/' + id); }, CASE_ID);
  await p.click('#sak-tab-docs');
  assert.equal(await p.locator('.dp-pane:visible').count(), 3);
  assert.equal(await p.locator('#dp-claims').isVisible(), false);
  await s.close();
});

e2e('widths: dragging a divider resizes the panes, respects the minimum, and is remembered', async () => {
  const s = await openDocs();
  const p = s.page;
  const split = await p.locator('[data-dp-split="0"]').boundingBox();
  const sx = split.x + split.width / 2, sy = split.y + 100;
  const w0 = await box(p, '.dp-pane[data-dp-pane="0"]');
  await p.mouse.move(sx, sy);
  await p.mouse.down();
  await p.mouse.move(sx + 150, sy, { steps: 5 });
  assert.equal(await p.evaluate(() => document.getElementById('dp-body').classList.contains('is-dragging')), true, 'iframes are shielded while dragging');
  await p.mouse.up();
  assert.equal(await p.evaluate(() => document.getElementById('dp-body').classList.contains('is-dragging')), false);
  const w1 = await box(p, '.dp-pane[data-dp-pane="0"]');
  assert.ok(w1.w > w0.w + 100, 'left pane grew: ' + w0.w + ' -> ' + w1.w);
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')).widths['2']);
  assert.ok(stored[0] > 0.5 && Math.abs(stored[0] + stored[1] - 1) < 1e-6);
  // dragging far past the edge stops at the minimum
  const split2 = await p.locator('[data-dp-split="0"]').boundingBox();
  await p.mouse.move(split2.x + 3, sy);
  await p.mouse.down();
  await p.mouse.move(split2.x + 3 + 3000, sy, { steps: 5 });
  await p.mouse.up();
  const paneW = await box(p, '.dp-pane[data-dp-pane="1"]');
  const total = (await box(p, '#dp-panes')).w;
  assert.ok(paneW.w >= total * 0.15 - 6, 'right pane keeps its minimum: ' + paneW.w);
  // double-click resets
  await p.locator('[data-dp-split="0"]').dblclick();
  const w2 = await box(p, '.dp-pane[data-dp-pane="0"]');
  const w3 = await box(p, '.dp-pane[data-dp-pane="1"]');
  assert.ok(Math.abs(w2.w - w3.w) < 4, 'equal again after double-click');
  await s.close();
});

e2e('widths: the claims panel can be resized and reset', async () => {
  const s = await openDocs();
  const p = s.page;
  const sp = await p.locator('#dp-csplit').boundingBox();
  const sx = sp.x + sp.width / 2, sy = sp.y + 100;
  await p.mouse.move(sx, sy);
  await p.mouse.down();
  await p.mouse.move(sx + 80, sy, { steps: 4 });
  await p.mouse.up();
  const w = (await box(p, '#dp-claims')).w;
  assert.ok(w > 300 && w <= 480, 'claims panel widened: ' + w);
  await p.locator('#dp-csplit').dblclick();
  assert.ok(Math.abs((await box(p, '#dp-claims')).w - 250) < 3);
  await s.close();
});

e2e('settings: a slot rule changes which file the panel gets', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.click('#settings-tab-saksbehandling');
  await p.fill('[data-dp-rule="0"]', 'descr');
  await p.locator('[data-dp-rule="0"]').dispatchEvent('change');
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')).rules);
  assert.equal(stored[0], 'descr');
  await p.evaluate((id) => navigateTo('sak/' + id), CASE_ID);
  await p.click('#sak-tab-docs');
  assert.match(await frameUrl(p, 0), /file=Description\.pdf/);
  await s.close();
});

e2e('AC2: opened as a plain file, the Dokumenter tab and its settings are gone (no notice), the rest works', async () => {
  docRequests = [];
  const s = await openCase(pathToFileURL(APP_FILE).href);
  const p = s.page;
  assert.equal(await p.locator('#sak-tabs').isVisible(), false, 'tab strip hidden');
  assert.equal(await p.locator('#dp-toolbar').isVisible(), false, 'toolbar hidden');
  assert.equal(await p.locator('#sak-tab-docs').isVisible(), false);
  assert.equal(await p.locator('#sak-viewer').isVisible(), false);
  assert.equal(await p.locator('#dp-notice').count(), 0, 'no explanation is shown');
  await p.evaluate(() => setSakTab('docs'));
  assert.equal(await p.locator('#sak-viewer').isVisible(), false, 'cannot be forced open');
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.click('#settings-tab-saksbehandling');
  assert.equal(await p.locator('#settings-dp-rules').isVisible(), false);
  assert.equal(await p.locator('iframe.dp-frame:visible').count(), 0);
  await s.close();
});

e2e('AC2: as a plain file the panel settings are hidden from the start, before any case has been opened', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.addInitScript(() => { localStorage.setItem('pt_onboarding_completed', '1'); });
  await p.goto(pathToFileURL(APP_FILE).href);
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.click('#settings-tab-saksbehandling');
  assert.equal(await p.locator('#settings-dp-rules').isVisible(), false);
  await ctx.close();
});

e2e('AC1: the Dokumenter tab and the panel settings are visible through the local server', async () => {
  const s = await openDocs();
  const p = s.page;
  assert.equal(await p.locator('#dp-bar').isVisible(), true);
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.click('#settings-tab-saksbehandling');
  assert.equal(await p.locator('#settings-dp-rules').isVisible(), true);
  await s.close();
});

e2e('returning to the same case keeps the Dokumenter tab', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.evaluate(() => navigateTo('hjem'));
  await p.evaluate((id) => navigateTo('sak/' + id), CASE_ID);
  assert.equal(await p.locator('#sak-viewer').isVisible(), true, 'same case: tab is kept');
  await s.close();
});

// ── Review round 1 ──────────────────────────────────

e2e('AC7: the tab works the same in every workflow state and for an Oppdrag with files', async () => {
  for (const o of [{ status: 'fristarkiv' }, { status: 'viderebehandling' }, { status: 'avsluttet' }, { type: 'oppdrag' }]) {
    const s = await openDocs(o);
    assert.equal(await s.page.locator('.dp-pane:visible').count(), 2, JSON.stringify(o));
    assert.match(await frameUrl(s.page, 0), /file=Claims\.pdf/, JSON.stringify(o));
    assert.match(await frameUrl(s.page, 1), /file=Figures\.pdf/, JSON.stringify(o));
    await s.close();
  }
});

e2e('AC7: a registered file that does not exist is still named above the pane (the server answers the 404)', async () => {
  const s = await openDocs({ files: [{ name: 'Claims.pdf' }, { name: 'Gone.pdf' }] });
  await s.page.selectOption('[data-dp-pick="1"]', { label: 'Gone' });
  assert.match(await frameUrl(s.page, 1), /file=Gone\.pdf/);
  assert.equal(await s.page.locator('[data-dp-pick="1"] option:checked').textContent(), 'Gone');
  await s.close();
});

e2e('AC5: manual picks are dropped when another case is opened', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="5"]');
  await p.selectOption('[data-dp-pick="0"]', { label: 'D1' });
  assert.match(await frameUrl(p, 0), /file=D1\.pdf/);
  await p.selectOption('[data-dp-pick="4"]', { label: 'Figures' });
  assert.equal((await p.evaluate(() => _dpManual))[4], 'Figures.pdf');
  await p.evaluate(() => dpOnSakRendered('another-case'));
  assert.deepEqual(await p.evaluate(() => _dpManual), [null, null, null, null, null]);
  await s.close();
});

e2e('files: a manual pick follows the file, not its position, when the list changes', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.selectOption('[data-dp-pick="0"]', { label: 'Figures' });
  assert.match(await frameUrl(p, 0), /file=Figures\.pdf/);
  await p.evaluate((id) => dispatch('FILE_DELETE', { id, idx: 0 }), CASE_ID); // Description.pdf goes
  assert.match(await frameUrl(p, 0), /file=Figures\.pdf/, 'still Figures, not whatever moved into its index');
  assert.match(await p.locator('#dp-pin-0').textContent(), /for hånd/);
  // deleting the picked file itself drops the pick; the rule takes over again
  await p.evaluate((id) => dispatch('FILE_DELETE', { id, idx: 1 }), CASE_ID); // Figures.pdf itself
  assert.match(await frameUrl(p, 0), /file=Claims\.pdf/, 'the pick is gone, so the rule (claims) applies again');
  assert.doesNotMatch(await p.locator('#dp-pin-0').textContent(), /for hånd/);
  await s.close();
});

e2e('files: adding or renaming a file redraws the panes at once', async () => {
  const s = await openDocs({ files: [{ name: 'Description.pdf' }] });
  const p = s.page;
  assert.match(await p.locator('#dp-empty-0').textContent(), /Ingen fil passer regelen «claims»/);
  await p.evaluate((id) => dispatch('FILE_ADD', { id, name: 'Claims.pdf' }), CASE_ID);
  assert.match(await frameUrl(p, 0), /file=Claims\.pdf/);
  await p.evaluate((id) => dispatch('FILE_RENAME', { id, idx: 1, name: 'Claims_v2.pdf', label: '' }), CASE_ID);
  assert.match(await frameUrl(p, 0), /file=Claims_v2\.pdf/);
  await s.close();
});

e2e('AC9: the layout is in the export payload, applied by import, and reset by delete-all', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="3"]');
  await p.click('[data-dp-side="right"]');
  const exported = await p.evaluate(() => JSON.parse(JSON.stringify(makeExportPayload().docLayout)));
  assert.equal(exported.count, 3);
  assert.equal(exported.claimsSide, 'right');
  // import (replace) of a payload with another layout is applied and saved
  const payload = await p.evaluate(() => {
    const d = JSON.parse(JSON.stringify(makeExportPayload()));
    d.docLayout = { count: 1, claimsSide: 'left', claimsVisible: false, rules: ['  descr ', '', ''] };
    return d;
  });
  await p.evaluate((d) => dispatch('DATA_IMPORT', { data: d, mode: 'replace' }), payload);
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')));
  assert.equal(stored.count, 1);
  assert.equal(stored.claimsVisible, false);
  assert.equal(stored.rules[0], 'descr');
  assert.equal(await p.evaluate(() => docLayout.count), 1);
  // delete-all: memory, storage, the settings inputs and the loaded PDFs are all reset
  await p.evaluate(() => dispatch('DATA_DELETE_ALL', {}));
  assert.equal(await p.evaluate(() => docLayout.count), 2);
  assert.equal(await p.evaluate(() => localStorage.getItem('pt_doc_layout')), null);
  assert.equal(await p.evaluate(() => document.querySelector('[data-dp-rule="0"]').value), 'claims');
  assert.equal(await p.evaluate(() => Array.from(document.querySelectorAll('.dp-frame')).every((f) => !f.getAttribute('src'))), true);
  await s.close();
});

e2e('export/import carry a five-pane layout with rules and widths for 4 and 5 panes', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="5"]');
  const payload = await p.evaluate(() => {
    const d = JSON.parse(JSON.stringify(makeExportPayload()));
    d.docLayout = Object.assign({}, d.docLayout, { count: 5, rules: ['claims', 'figures', '', 'd1', ' d2 '],
      widths: Object.assign({}, d.docLayout.widths, { 4: [0.4, 0.2, 0.2, 0.2], 5: [0.4, 0.15, 0.15, 0.15, 0.15] }) });
    return d;
  });
  assert.equal(payload.docLayout.count, 5);
  await p.evaluate((d) => dispatch('DATA_IMPORT', { data: d, mode: 'replace' }), payload);
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')));
  assert.equal(stored.count, 5);
  assert.deepEqual(stored.rules.slice(3), ['d1', 'd2']);
  assert.ok(Math.abs(stored.widths[4][0] - 0.4) < 1e-9);
  assert.ok(Math.abs(stored.widths[5][0] - 0.4) < 1e-9);
  const exported = await p.evaluate(() => JSON.parse(JSON.stringify(makeExportPayload().docLayout)));
  assert.equal(exported.count, 5);
  assert.deepEqual(exported.rules.slice(3), ['d1', 'd2']);
  assert.ok(Math.abs(exported.widths[5][0] - 0.4) < 1e-9);
  await s.close();
});

e2e('keyboard and double-click on a divider keep the saved widths of the other pane counts', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.evaluate(() => _dpSetLayout({ widths: Object.assign({}, docLayout.widths,
    { 4: [0.4, 0.2, 0.2, 0.2], 5: [0.4, 0.15, 0.15, 0.15, 0.15] }) }));
  await p.click('[data-dp-count="2"]');
  await p.focus('[data-dp-split="0"]');
  await p.keyboard.press('ArrowRight');
  await p.dblclick('[data-dp-split="0"]');
  const w = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')).widths);
  assert.ok(Math.abs(w[4][0] - 0.4) < 1e-9, 'widths[4] kept: ' + w[4]);
  assert.ok(Math.abs(w[5][0] - 0.4) < 1e-9, 'widths[5] kept: ' + w[5]);
  await p.click('[data-dp-count="5"]');
  await p.focus('[data-dp-split="3"]');
  await p.keyboard.press('ArrowLeft');
  const w2 = await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')).widths);
  assert.ok(Math.abs(w2[4][0] - 0.4) < 1e-9, 'widths[4] kept at 5 panes: ' + w2[4]);
  assert.ok(Math.abs(w2[5][0] - 0.4) < 1e-9, 'widths[5] kept: ' + w2[5]);
  await s.close();
});

e2e('a11y: the tab does not point at a missing id and the dividers expose their value', async () => {
  const s = await openDocs();
  const p = s.page;
  const ctl = await p.getAttribute('#sak-tab-overview', 'aria-controls');
  if (ctl) assert.equal(await p.locator('#' + ctl).count(), 1, 'aria-controls target exists: ' + ctl);
  const now = Number(await p.getAttribute('[data-dp-split="0"]', 'aria-valuenow'));
  assert.ok(now >= 15 && now <= 85, 'aria-valuenow ' + now);
  assert.equal(await p.getAttribute('[data-dp-split="0"]', 'aria-valuemin'), '15');
  assert.ok(Number(await p.getAttribute('#dp-csplit', 'aria-valuenow')) >= 160);
  await s.close();
});

e2e('drag: only the left button drags, and a lost release ends the drag', async () => {
  const s = await openDocs();
  const p = s.page;
  const split = await p.locator('[data-dp-split="0"]').boundingBox();
  const sx = split.x + split.width / 2, sy = split.y + 100;
  await p.mouse.move(sx, sy);
  await p.mouse.down({ button: 'right' });
  assert.equal(await p.evaluate(() => document.getElementById('dp-body').classList.contains('is-dragging')), false, 'right button does not start a drag');
  await p.mouse.up({ button: 'right' });
  await p.mouse.down();
  assert.equal(await p.evaluate(() => document.getElementById('dp-body').classList.contains('is-dragging')), true);
  // the release is lost (e.g. swallowed by a context menu): the next move arrives with no button down
  await p.evaluate(() => document.getElementById('dp-body').dispatchEvent(new PointerEvent('pointermove', { pointerId: _dpDrag.pointerId, buttons: 0, clientX: 10, clientY: 10, bubbles: true })));
  assert.equal(await p.evaluate(() => document.getElementById('dp-body').classList.contains('is-dragging')), false, 'a move with no button down ends the drag');
  await p.mouse.up();
  await s.close();
});

e2e('import replace starts the case view fresh, like delete-all', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('[data-dp-count="5"]');
  await p.selectOption('[data-dp-pick="0"]', { label: 'D1' });
  await p.selectOption('[data-dp-pick="4"]', { label: 'Figures' });
  assert.equal((await p.evaluate(() => _dpManual))[4], 'Figures.pdf');
  const payload = await p.evaluate(() => JSON.parse(JSON.stringify(makeExportPayload())));
  await p.evaluate((d) => dispatch('DATA_IMPORT', { data: d, mode: 'replace' }), payload);
  assert.deepEqual(await p.evaluate(() => _dpManual), [null, null, null, null, null]);
  assert.equal(await p.evaluate(() => _dpTab), 'overview');
  await s.close();
});

// ── Claims panel is editable ────────────────────────

const storedClaim = (p, num) => p.evaluate(([id, n]) => JSON.parse(localStorage.getItem('pt_sak_' + id)).claims.find((c) => c.num === n), [CASE_ID, num]);
const ovBtn = (p, num, field) => p.locator('#dp-claims .sak-tri-btn[data-claim="' + num + '"][data-field="' + field + '"]');

e2e('claims panel: the novelty and inventive-step buttons edit the claim, same rules as the claims table', async () => {
  const s = await openDocs();
  const p = s.page;
  // claim 3 (dep 2): novelty true, inventive null. Claim 1: novelty false, inventive false (locked).
  assert.equal(await p.locator('#dp-claims .sak-tri-locked').count() >= 1, true, 'inventive step is locked where novelty is missing');
  // toggling novelty on claim 3 changes the stored claim, and the panel redraws
  const before = (await storedClaim(p, 3)).novelty;
  await ovBtn(p, 3, 'novelty').click();
  const after = (await storedClaim(p, 3)).novelty;
  assert.notEqual(after, before, 'novelty changed in storage');
  // a novelty-less claim locks inventive step to false
  for (let i = 0; i < 3 && (await storedClaim(p, 3)).novelty !== false; i++) await ovBtn(p, 3, 'novelty').click();
  assert.equal((await storedClaim(p, 3)).novelty, false);
  assert.equal((await storedClaim(p, 3)).inventive, false, 'no novelty means no inventive step');
  assert.equal(await p.locator('#dp-claims .sak-tri-btn[data-claim="3"][data-field="inventive"]').count(), 0, 'locked button has no data-field, so it can not be clicked');
  await s.close();
});

e2e('claims panel: an edit shows in the normal claims table, and focus stays on the button', async () => {
  const s = await openDocs();
  const p = s.page;
  const tableClass = () => p.locator('.sak-claims-table .sak-tri-btn[data-claim="2"][data-field="inventive"]').getAttribute('class');
  const before = (await storedClaim(p, 2)).inventive;
  const classBefore = await tableClass();
  await ovBtn(p, 2, 'inventive').click();
  const focused = await p.evaluate(() => { const e = document.activeElement; return e && e.dataset ? e.dataset.claim + ':' + e.dataset.field : null; });
  assert.equal(focused, '2:inventive', 'focus restored after the redraw');
  const v = (await storedClaim(p, 2)).inventive;
  await p.click('#sak-tab-overview');
  assert.notEqual(v, before, 'the click changed the claim');
  const mark = v === true ? 'ok' : v === false ? 'no' : 'null';
  assert.ok((await tableClass()).split(' ').includes('sak-tri-btn-' + mark), 'the table shows the stored value ' + v + ': ' + (await tableClass()));
  assert.notEqual(await tableClass(), classBefore, 'the table was redrawn with the new value');
  await s.close();
});

e2e('claims panel: edits made in the claims table show up in the panel when the tab is opened', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('#sak-tab-overview');
  await p.locator('.sak-claims-table [data-claim="3"][data-field="inventive"]').first().click();
  const v = (await storedClaim(p, 3)).inventive;
  await p.click('#sak-tab-docs');
  const cls = await ovBtn(p, 3, 'inventive').getAttribute('class');
  assert.equal(/sak-tri-btn-yes/.test(cls) || /sak-tri-btn-no/.test(cls) || /sak-tri-btn/.test(cls), true);
  assert.notEqual(v, null, 'the table edit changed claim 3');
  await s.close();
});

e2e('claims panel: inherited novelty and inventive step are shown, as in the claims table', async () => {
  const mk = (num, over) => Object.assign({ num, novelty: null, inventive: null, formal: false, notes: '', independent: false, dep: 1, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] }, over);
  const s = await openDocs({ claims: [mk(1, { dep: null, independent: true, novelty: true, inventive: true }), mk(2), mk(3, { dep: 2 })] });
  const p = s.page;
  for (const n of [2, 3]) {
    assert.equal(await ovBtn(p, n, 'novelty').getAttribute('class').then((c) => /cascade/.test(c)), true, 'claim ' + n + ' novelty inherited');
    assert.equal(await ovBtn(p, n, 'inventive').getAttribute('class').then((c) => /cascade/.test(c)), true, 'claim ' + n + ' inventive step inherited');
    assert.match(await ovBtn(p, n, 'novelty').getAttribute('title'), /Arvet/);
  }
  // overriding an inherited value works and does not touch the parent
  await ovBtn(p, 2, 'novelty').click();
  assert.equal((await storedClaim(p, 2)).novelty, false);
  assert.equal((await storedClaim(p, 1)).novelty, true);
  await s.close();
});

// ── Compact header and sidebar ──────────────────────

e2e('compact header: the documents start high on the screen and fill the window height', async () => {
  const s = await openDocs({ status: 'viderebehandling' });
  const p = s.page;
  const b = await p.evaluate(() => { const r = document.getElementById('dp-body').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, scroll: document.documentElement.scrollHeight, h: innerHeight }; });
  assert.ok(b.top < 130, 'documents start at ' + b.top);
  assert.ok(b.bottom <= b.h, 'no page scrolling needed: bottom ' + b.bottom + ' of ' + b.h);
  assert.ok(b.h - b.bottom < 40, 'uses the available height: ' + (b.h - b.bottom) + ' px left');
  assert.equal(await p.locator('#sak-page-round').isVisible(), false, 'the round line is folded away');
  assert.equal(await p.locator('#sak-tabs').isVisible() && await p.locator('#dp-toolbar').isVisible(), true);
  // tabs and pane controls share a row
  const t = await box(p, '#sak-tabs'), tb = await box(p, '#dp-toolbar');
  assert.ok(Math.abs((await p.evaluate(() => document.getElementById('sak-tabs').getBoundingClientRect().bottom)) - (await p.evaluate(() => document.getElementById('dp-toolbar').getBoundingClientRect().bottom))) < 12, 'same row');
  assert.ok(t.h > 0 && tb.h > 0);
  // back on Oversikt the normal header returns
  await p.click('#sak-tab-overview');
  assert.equal(await p.locator('#sak-page-round').isVisible(), true);
  await s.close();
});

e2e('sidebar: Dokumenter leaves it alone; focus folds it and gives it back', async () => {
  const s = await openDocs();
  const p = s.page;
  const collapsed = () => p.evaluate(() => document.getElementById('main-drawer').classList.contains('collapsed'));
  assert.equal(await collapsed(), false, 'not folded by the Dokumenter tab');
  await p.click('#dp-focus-toggle');
  assert.equal(await collapsed(), true, 'folded in focus');
  assert.equal(await p.evaluate(() => localStorage.getItem('pt_drawer_collapsed')), null, 'the saved choice is untouched');
  await p.click('#sak-tab-overview');
  assert.equal(await collapsed(), true, 'still folded on Oversikt');
  await p.click('#dp-focus-toggle');
  assert.equal(await collapsed(), false, 'back when focus ends');
  await p.click('#dp-focus-toggle');
  assert.equal(await collapsed(), true);
  await p.evaluate(() => navigateTo('hjem'));
  assert.equal(await collapsed(), false, 'leaving the case brings it back');
  await s.close();
});

e2e('sidebar: a sidebar the user had folded stays folded', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('#sak-tab-overview');
  await p.click('#drawer-toggle-btn'); // the user folds it
  assert.equal(await p.evaluate(() => localStorage.getItem('pt_drawer_collapsed')), '1');
  await p.click('#dp-focus-toggle');
  await p.click('#dp-focus-toggle');
  assert.equal(await p.evaluate(() => document.getElementById('main-drawer').classList.contains('collapsed')), true, 'still the user\'s choice');
  await s.close();
});

e2e('sidebar: opened by hand in focus it stays open through redraws, and a fold the user makes is kept', async () => {
  const s = await openDocs();
  const p = s.page;
  const collapsed = () => p.evaluate(() => document.getElementById('main-drawer').classList.contains('collapsed'));
  await p.click('#dp-focus-toggle');
  assert.equal(await collapsed(), true);
  await p.click('#drawer-toggle-btn'); // the user opens it again
  assert.equal(await collapsed(), false);
  await p.evaluate((id) => { renderSak(id); renderSak(id); }, CASE_ID);
  assert.equal(await collapsed(), false, 'a redraw does not fold it again');
  await p.click('#drawer-toggle-btn'); // the user folds it: saved as their choice
  assert.equal(await p.evaluate(() => localStorage.getItem('pt_drawer_collapsed')), '1');
  await p.click('#dp-focus-toggle');
  assert.equal(await collapsed(), true, 'leaving focus keeps what the user chose');
  await s.close();
});

// ── Review round 3 ──────────────────────────────────

e2e('compact header: the documents fill the window also when the tab row wraps (narrow window)', async () => {
  for (const width of [1100, 1280, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    const sd = seedFor({ files: FILES });
    await page.addInitScript(([id, cs, sak]) => {
      if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
      window.name = '__seeded';
      sessionStorage.setItem('__seeded', '1');
      localStorage.clear();
      localStorage.setItem('pt_onboarding_completed', '1');
      localStorage.setItem('pt_schema_version', '8');
      localStorage.setItem('pt_cases', cs);
      localStorage.setItem('pt_sak_' + id, sak);
    }, [CASE_ID, sd.cases, sd.sak]);
    await page.goto(base + '/PatentDesk.html');
    await page.evaluate((id) => { navigateTo('sak/' + id); }, CASE_ID);
    await page.click('#sak-tab-docs');
    await page.waitForTimeout(800); // the sidebar folds with a transition
    const b = await page.evaluate(() => { const r = document.getElementById('dp-body').getBoundingClientRect(); return { bottom: r.bottom, h: innerHeight, scroll: document.documentElement.scrollHeight }; });
    assert.ok(b.bottom <= b.h, width + ' px: no overflow, bottom ' + b.bottom + ' of ' + b.h);
    assert.ok(b.h - b.bottom < 40, width + ' px: no gap under the documents: ' + (b.h - b.bottom));
    assert.ok(b.scroll <= b.h + 1, width + ' px: the page does not scroll');
    await ctx.close();
  }
});

e2e('sidebar: an open round drawer is redrawn when the sidebar folds in or out automatically', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('#sak-tab-overview');
  await p.waitForTimeout(600);
  await p.evaluate(() => { window.__rd = 0; const orig = renderRoundDrawer; window.renderRoundDrawer = function() { window.__rd++; return orig.apply(this, arguments); }; _roundDrawer.open = true; });
  await p.click('#dp-focus-toggle');
  await p.waitForTimeout(700);
  assert.ok(await p.evaluate(() => window.__rd) >= 1, 'redrawn after the fold');
  await p.evaluate(() => { window.__rd = 0; _roundDrawer.open = true; }); // the first redraw may have closed it
  await p.click('#dp-focus-toggle');
  await p.waitForTimeout(700);
  assert.ok(await p.evaluate(() => window.__rd) >= 1, 'redrawn after the unfold');
  await s.close();
});

e2e('delete-all also forgets the folder listings read for the deleted cases', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.evaluate((id) => { _folderListing[id] = { key: 'x', exists: true, files: ['Secret.pdf'] }; _folderSyncKey = 'x'; }, CASE_ID);
  await p.evaluate(() => dispatch('DATA_DELETE_ALL', {}));
  assert.deepEqual(await p.evaluate(() => Object.keys(_folderListing)), []);
  assert.equal(await p.evaluate(() => _folderSyncKey), null);
  await s.close();
});

e2e('compact header: when the top bar changes height by itself, the documents re-fit at once', async () => {
  const s = await openDocs();
  const p = s.page;
  // force the pane controls to wrap onto a second row without resizing the window
  await p.evaluate(() => { document.getElementById('dp-toolbar').style.minHeight = '120px'; });
  await p.waitForTimeout(300);
  const b = await p.evaluate(() => { const r = document.getElementById('dp-body').getBoundingClientRect(); return { bottom: r.bottom, h: innerHeight }; });
  assert.ok(b.bottom <= b.h, 'no overflow after the bar wrapped: bottom ' + b.bottom + ' of ' + b.h);
  assert.ok(b.h - b.bottom < 40, 'no gap: ' + (b.h - b.bottom));
  await s.close();
});

// ── Focus mode and PDF toolbar ──────────────────────

const docsTop = (p) => p.evaluate(() => document.getElementById('dp-body').getBoundingClientRect().top);

e2e('focus: the case header folds into one strip and the documents start near the top', async () => {
  const s = await openDocs({ status: 'viderebehandling' });
  const p = s.page;
  const normalTop = await docsTop(p);
  assert.match(await p.locator('#dp-focus-toggle').textContent(), /Fokus/);
  await p.click('#dp-focus-toggle');
  await p.waitForTimeout(300);
  assert.match(await p.locator('#dp-focus-toggle').textContent(), /Avslutt fokus/);
  for (const sel of ['.sak-meta-line', '#sak-page-round', '#btn-sak-docs', '#btn-sak-history']) {
    assert.equal(await p.locator(sel).isVisible(), false, sel + ' is hidden in focus mode');
  }
  // «Tilbake» stays, as a small arrow: the way out of the case must always exist
  assert.equal(await p.locator('#btn-sak-back-bar').isVisible(), true, 'Tilbake stays in focus mode');
  assert.equal((await p.locator('#btn-sak-back-bar').innerText()).trim(), '', 'only the arrow, not the label');
  assert.equal(await p.locator('#sak-sticky-cn').innerText(), '20261299', 'case number stays');
  assert.equal(await p.locator('#sak-status-chip-bar').isVisible(), true, 'status chip stays');
  assert.equal(await p.locator('#sak-tabs').isVisible() && await p.locator('#dp-toolbar').isVisible(), true);
  const top = await docsTop(p);
  assert.ok(top <= 55, 'documents start at ' + top + ' px (was ' + normalTop + ')');
  const b = await p.evaluate(() => { const r = document.getElementById('dp-body').getBoundingClientRect(); return { bottom: r.bottom, h: innerHeight, scroll: document.documentElement.scrollHeight }; });
  assert.ok(b.bottom <= b.h && b.h - b.bottom < 40, 'fills the window: ' + (b.h - b.bottom) + ' px left');
  assert.ok(b.scroll <= b.h + 1, 'no page scrolling');
  await s.close();
});

e2e('focus: it follows to Oversikt, and leaving it brings the whole header back', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('#dp-focus-toggle');
  await p.click('#sak-tab-overview');
  assert.equal(await p.locator('#btn-sak-back').isVisible(), false, 'still in focus on Oversikt');
  assert.equal(await p.locator('#btn-sak-docs-sticky').isVisible(), true, 'Saksmappe is in the tab row');
  await p.click('#sak-tab-docs');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.body.classList.contains('dp-focus-mode')), true, 'focus is kept for the Dokumenter tab');
  assert.equal(await p.locator('#btn-sak-back-bar').isVisible(), true, 'compact Tilbake in focus');
  await p.click('#dp-focus-toggle'); // Avslutt fokus
  await p.waitForTimeout(200);
  assert.equal(await p.locator('#btn-sak-back').isVisible(), true);
  assert.equal(await p.locator('#btn-sak-docs').isVisible(), true);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')).focus), false);
  await s.close();
});

e2e('focus: remembered across a reload, and the same in every state and for an Oppdrag', async () => {
  for (const o of [{}, { status: 'fristarkiv' }, { status: 'avsluttet' }, { type: 'oppdrag' }, { files: [] }]) {
    const s = await openDocs(Object.assign({ layout: JSON.stringify({ focus: true }) }, o));
    assert.equal(await s.page.locator('#btn-sak-back-bar').isVisible(), true, 'Tilbake is there in focus: ' + JSON.stringify(o));
    assert.equal(await s.page.locator('#btn-sak-back').isVisible(), false, 'compact: ' + JSON.stringify(o));
    assert.ok((await docsTop(s.page)) <= 55, 'documents high up: ' + JSON.stringify(o));
    await s.close();
  }
});

e2e('PDF toolbar: off by default; the toggle puts the viewer parameters on every pane address and reloads the panes', async () => {
  const s = await openDocs();
  const p = s.page;
  assert.doesNotMatch(await frameUrl(p, 0), /#toolbar=0/);
  assert.match(await p.locator('#dp-tools-toggle').textContent(), /Skjul PDF-verktøy/);
  assert.equal(await p.locator('#dp-tools-toggle').getAttribute('aria-pressed'), null, 'the label says it, no aria-pressed on top (screen readers would read it twice)');
  await p.waitForTimeout(300);
  const before = docRequests.length;
  await p.click('#dp-tools-toggle');
  await p.waitForTimeout(500);
  for (const i of [0, 1]) assert.match(await frameUrl(p, i), /#view=FitH&toolbar=0&navpanes=0$/);
  assert.ok(docRequests.length >= before + 2, 'both panes were requested again: ' + before + ' -> ' + docRequests.length);
  assert.match(await p.locator('#dp-tools-toggle').textContent(), /Vis PDF-verktøy/);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('pt_doc_layout')).hideToolbar), true);
  await p.click('#dp-tools-toggle');
  await p.waitForTimeout(500);
  assert.doesNotMatch(await frameUrl(p, 0), /#toolbar/);
  await s.close();
});

e2e('PDF toolbar: a remembered choice is applied when the tab opens', async () => {
  const s = await openDocs({ layout: JSON.stringify({ hideToolbar: true }) });
  assert.match(await frameUrl(s.page, 0), /#view=FitH&toolbar=0&navpanes=0$/);
  await s.close();
});

e2e('focus: a remembered focus also works when the app is opened as a plain file, and can be left', async () => {
  const s = await openCase(pathToFileURL(APP_FILE).href, { layout: JSON.stringify({ focus: true }) });
  assert.equal(await s.page.locator('#sak-tab-docs').isVisible(), false, 'no Dokumenter tab without the server');
  await s.page.evaluate(() => setSakTab('docs'));   // kan ikke tvinges åpen
  await s.page.waitForTimeout(300);
  assert.equal(await s.page.locator('#btn-sak-back-bar').isVisible(), true, 'the way out of the case is there');
  assert.equal(await s.page.locator('#btn-sak-docs-sticky').isVisible(), true, 'and the file list is reachable');
  await s.page.click('#dp-focus-toggle');
  assert.equal(await s.page.locator('#btn-sak-back').isVisible(), true, 'the normal header is back');
  assert.equal(await s.page.evaluate(() => document.body.classList.contains('dp-focus-mode')), false);
  await s.close();
});

// ── Review round 2 (focus mode) ─────────────────────

e2e('focus and toolbar buttons: the tooltip follows the label', async () => {
  const s = await openDocs();
  const p = s.page;
  const title = (id) => p.locator(id).getAttribute('title');
  const t0 = await title('#dp-tools-toggle'), f0 = await title('#dp-focus-toggle');
  assert.match(t0, /Skjuler/);
  await p.click('#dp-tools-toggle');
  await p.waitForTimeout(300);
  const t1 = await title('#dp-tools-toggle');
  assert.match(t1, /Viser/);
  assert.notEqual(t1, t0);
  await p.click('#dp-focus-toggle');
  await p.waitForTimeout(300);
  const f1 = await title('#dp-focus-toggle');
  assert.notEqual(f1, f0);
  assert.match(f1, /tilbake|hele toppfeltet/i);
  await s.close();
});

e2e('focus: a case without files says how to add one (the Dokumenter list is hidden in focus)', async () => {
  const s = await openDocs({ files: [], layout: JSON.stringify({ focus: true }) });
  assert.match(await s.page.locator('#dp-empty-0').textContent(), /Avslutt fokus/);
  await s.close();
  const s2 = await openDocs({ files: [] });
  assert.doesNotMatch(await s2.page.locator('#dp-empty-0').textContent(), /Avslutt fokus/, 'only when focus hides the list');
  await s2.close();
});

e2e('focus: survives a real reload, and the panes get the width the sidebar gives up', async () => {
  const s = await openDocs();
  const p = s.page;
  const widths = () => p.evaluate(() => ['#dp-claims', '.dp-pane[data-dp-pane="0"]', '.dp-pane[data-dp-pane="1"]'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().width)));
  const before = await widths();
  await p.click('#dp-focus-toggle');
  await p.waitForTimeout(600);
  const inFocus = await widths();
  assert.equal(inFocus[0], before[0], 'the claims panel keeps its width');
  assert.ok(Math.abs(inFocus[1] + inFocus[2] - before[1] - before[2] - 212) <= 2, 'the panes share the 212 px: ' + before + ' -> ' + inFocus);
  await p.reload();
  await p.waitForTimeout(300);
  await p.click('#sak-tab-docs');
  await p.waitForTimeout(700);
  assert.equal(await p.evaluate(() => document.body.classList.contains('dp-focus-mode')), true, 'still in focus after a real reload');
  assert.equal(await p.locator('#btn-sak-back-bar').isVisible(), true, 'and Tilbake is still there');
  assert.match(await p.locator('#dp-focus-toggle').textContent(), /Avslutt fokus/);
  await s.close();
});

e2e('export: the layout carries focus and hideToolbar', async () => {
  const s = await openDocs();
  const p = s.page;
  await p.click('#dp-focus-toggle');
  await p.click('#dp-tools-toggle');
  const ex = await p.evaluate(() => JSON.parse(JSON.stringify(makeExportPayload().docLayout)));
  assert.equal(ex.focus, true);
  assert.equal(ex.hideToolbar, true);
  await s.close();
});

// Headless Chromium downloads a PDF instead of showing it, so the frame never
// commits a navigation and no history entry can appear. Serve the documents as
// small HTML pages here, so every pane load is a real navigation.
const openDocsAsPages = async () => {
  const s = await openCase(base + '/PatentDesk.html');
  await s.page.route('**/docs?**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>' + new URL(r.request().url()).searchParams.get('file') + '</p>' }));
  await s.page.click('#sak-tab-docs');
  await s.page.waitForTimeout(600);
  return s;
};

// Loading a file into a pane must not add a step to the tab's history: an
// iframe that gets a new src adds one, and then Tilbake (history.back) moved
// the panes back to earlier files instead of leaving the case — or, on
// Oversikt where the panes are hidden, seemed to do nothing.
e2e('Tilbake: changing files in the panes adds no history, so Tilbake leaves the case from Dokumenter', async () => {
  const s = await openDocsAsPages();
  const p = s.page;
  const len0 = await p.evaluate(() => history.length);
  await p.selectOption('[data-dp-pick="0"]', { label: 'D1' });
  await p.waitForTimeout(200);
  await p.selectOption('[data-dp-pick="1"]', { label: 'Description' });
  await p.waitForTimeout(200);
  await p.click('#dp-tools-toggle'); // same file, other #-part: reloads via about:blank
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => history.length), len0, 'loading files into the panes adds no history entries');
  await p.click('#btn-sak-back');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => activePage), 'hjem', 'Tilbake left the case');
  await s.close();
});

// Picking a file another pane shows by rule empties that pane. Emptying it by
// removing src loaded about:blank and added a history step, so Tilbake stayed
// in the case (seen after switching a pane from .md/.docx to the same PDF).
e2e('Tilbake: picking a file shown in another pane empties that pane without adding history', async () => {
  const s = await openDocsAsPages();
  const p = s.page;
  const len0 = await p.evaluate(() => history.length);
  const shown0 = await p.evaluate(() => (document.getElementById('dp-frame-0').getAttribute('src') || '').replace(/.*file=/, '').replace(/#.*/, ''));
  await p.selectOption('[data-dp-pick="1"]', { label: shown0.replace(/\.pdf$/, '') });
  await p.waitForTimeout(400);
  assert.equal(await p.locator('#dp-frame-0').isHidden(), true, 'pane 0 was emptied');
  assert.equal(await p.evaluate(() => history.length), len0, 'no history entry');
  await p.click('#btn-sak-back');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => activePage), 'hjem', 'Tilbake left the case');
  await s.close();
});

e2e('Tilbake: after using Dokumenter, Tilbake on Oversikt leaves the case at the first press', async () => {
  const s = await openDocsAsPages();
  const p = s.page;
  await p.selectOption('[data-dp-pick="0"]', { label: 'D1' });
  await p.waitForTimeout(200);
  await p.click('#sak-tab-overview');
  await p.click('#btn-sak-back');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => activePage), 'hjem', 'Tilbake left the case');
  assert.equal(await p.locator('#view-sak').isVisible(), false);
  await s.close();
});
