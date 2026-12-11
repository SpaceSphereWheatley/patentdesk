'use strict';
// Browser tests for reading .docx files: in a document pane and in a new tab
// from the case file list. NOT part of `npm test`; run with:
// node --test test/e2e/docx.e2e.js
// The local node server acts like Start-Apper.ps1: .docx files are sent
// as downloads (Content-Disposition: attachment), with a Content-Length.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const { pathToFileURL } = require('node:url');

let chromium = null;
let browser = null;
let skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }

const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');
const SHOT_DIR = process.env.E2E_SHOT_DIR || '';

function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  Object.keys(files).forEach((name) => {
    const raw = Buffer.from(files[name]);
    const data = zlib.deflateRawSync(raw);
    const nb = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nb, data); centrals.push(ch, nb);
    offset += 30 + nb.length + data.length;
  });
  const cd = Buffer.concat(centrals);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(centrals.length / 2, 8); e.writeUInt16LE(centrals.length / 2, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(offset, 16);
  return Buffer.concat(locals.concat([cd, e]));
}
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const R = (t, pr) => '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + t + '</w:t></w:r>';
const P = (inner, pr) => '<w:p>' + (pr ? '<w:pPr>' + pr + '</w:pPr>' : '') + inner + '</w:p>';
const claim = (t) => P(R(t), '<w:pStyle w:val="Krav"/>');
function docx(body) {
  return zip({
    '[Content_Types].xml': '<Types/>',
    '_rels/.rels': '<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': '<Relationships>' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://www.epo.org" TargetMode="External"/>' +
      '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:parent.__pwned=1" TargetMode="External"/></Relationships>',
    'word/styles.xml': '<w:styles ' + NS + '><w:style w:styleId="Overskrift1"><w:name w:val="heading 1"/></w:style>' +
      '<w:style w:styleId="Krav"><w:name w:val="Krav"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style></w:styles>',
    'word/numbering.xml': '<w:numbering ' + NS + '><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>' +
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>',
    'word/document.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + body + '</w:body></w:document>'
  });
}
const CLAIMS_DOCX = docx(
  P(R('Patentkrav'), '<w:pStyle w:val="Overskrift1"/>') +
  claim('Anordning omfattende en beholder (1) for H') + '' +
  P(R('Anordning ifølge krav 1, der vann (H') + R('2', '<w:vertAlign w:val="subscript"/>') + R('O) har 10') +
    R('-3', '<w:vertAlign w:val="superscript"/>') + R(' mol/l og ') + R('fet', '<w:b/>') + R(' tekst.'), '<w:pStyle w:val="Krav"/>') +
  P(R('Formel: ') + '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>' + '<w:hyperlink r:id="rId3">' + R('EPO') + '</w:hyperlink>', '<w:jc w:val="center"/>') +
  '<w:tbl><w:tr><w:tc>' + P(R('Krav')) + '</w:tc><w:tc>' + P(R('D1')) + '</w:tc></w:tr>' +
  '<w:tr><w:tc>' + P(R('1')) + '</w:tc><w:tc>' + P(R('X')) + '</w:tc></w:tr></w:tbl>');
const EVIL_DOCX = docx(P(R('Farlig')) + P(R('&lt;script&gt;parent.__pwned=1&lt;/script&gt;&lt;img src=x onerror="parent.__pwned=1"&gt;')) +
  P('<w:hyperlink r:id="rId4">' + R('klikk') + '</w:hyperlink>') + '<script>parent.__pwned=1</script>');
const WIDE_DOCX = docx('<w:tbl><w:tr>' + Array.from({ length: 30 }, (_, i) => '<w:tc>' + P(R('Kolonne_med_langt_navn_' + i)) + '</w:tc>').join('') + '</w:tr></w:tbl>');

let server = null;
let base = '';
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; return; }
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/PatentDesk.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(APP_FILE));
      return;
    }
    if (url.pathname !== '/docs') { res.writeHead(404); res.end(); return; }
    const file = url.searchParams.get('file');
    const body = { 'Krav.docx': CLAIMS_DOCX, 'farlig.docx': EVIL_DOCX, 'bred.docx': WIDE_DOCX,
      'skadet.docx': CLAIMS_DOCX.subarray(0, 300), 'Notes.docx': Buffer.from('dette er ingen zip') }[file];
    if (file === 'Claims.pdf') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<p>Claims</p>'); return; }
    if (!body) { res.writeHead(404); res.end('Fant ikke filen'); return; }
    res.writeHead(200, { 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff',
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': "attachment; filename*=UTF-8''" + file });
    res.end(body);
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

const CASE_ID = 'e2edocx';
const FILES = [{ name: 'Claims.pdf' }, { name: 'Krav.docx' }, { name: 'farlig.docx' }, { name: 'bred.docx' },
  { name: 'skadet.docx' }, { name: 'Notes.docx' }, { name: 'borte.docx' }, { name: 'Gammel.doc' }];

async function openCase(opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: opts.scale || 1 });
  const page = await ctx.newPage();
  const kase = {
    id: CASE_ID, caseNumber: '20261300', status: opts.status || 'ny', dueDate: '2026-12-15', title: 'Wordsak', notes: '', tags: '',
    createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
    type: opts.type || 'sak', duration: opts.type === 'oppdrag' ? 3 : null, caseBuffer: null
  };
  const sak = { numClaims: 1, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [],
    claims: [{ num: 1, novelty: null, inventive: null, formal: false, notes: '', independent: true, dep: null, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] }],
    files: FILES };
  await page.addInitScript(([id, cs, s]) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '8');
    localStorage.setItem('pt_cases', cs);
    localStorage.setItem('pt_sak_' + id, s);
  }, [CASE_ID, JSON.stringify([kase]), JSON.stringify(sak)]);
  await page.goto(opts.fileApp ? pathToFileURL(APP_FILE).href : base + '/PatentDesk.html');
  await page.evaluate((id) => { navigateTo('sak/' + id); }, CASE_ID);
  await page.waitForTimeout(100);
  return { ctx, page, close: () => ctx.close() };
}
async function openDocs(opts) {
  const s = await openCase(opts);
  await s.page.click('#sak-tab-docs');
  await s.page.waitForTimeout(600);
  return s;
}
async function pick(p, slot, label) {
  await p.selectOption('[data-dp-pick="' + slot + '"]', { label });
  await p.waitForFunction((k) => document.getElementById('dp-frame-' + k).hasAttribute('srcdoc'), slot);
  await p.waitForTimeout(150);
}
const paneFrame = (p, slot) => p.frameLocator('#dp-frame-' + slot);

e2e('AC1/4: .docx is offered in the pane picker (.doc is not) and renders formatted', async () => {
  const s = await openDocs({ scale: SHOT_DIR ? 2 : 1 });
  const p = s.page;
  const opts = await p.locator('[data-dp-pick="1"] option').allTextContents();
  assert.ok(opts.includes('Krav.docx'), opts.join('|'));
  assert.ok(!opts.some((t) => /Gammel/.test(t)), '.doc not offered');
  assert.ok(!opts.some((t) => /^Automatisk: .*docx/.test(t)), 'no rule placed a .docx');
  await pick(p, 1, 'Krav.docx');
  const f = paneFrame(p, 1);
  assert.equal(await f.locator('h1').textContent(), 'Patentkrav');
  assert.deepEqual(await f.locator('.dx-num').allTextContents(), ['1.', '2.']);
  assert.equal(await f.locator('sub').textContent(), '2');
  assert.equal(await f.locator('sup').textContent(), '-3');
  assert.equal(await f.locator('strong').textContent(), 'fet');
  assert.equal(await f.locator('.dx-ph').textContent(), '[formel]');
  assert.equal(await f.locator('a').getAttribute('href'), 'https://www.epo.org');
  assert.equal(await f.locator('table td').count(), 4);
  const attrs = await p.evaluate(() => { const fr = document.getElementById('dp-frame-1'); return { src: fr.getAttribute('src'), sandbox: fr.getAttribute('sandbox') }; });
  assert.equal(attrs.src, null, 'shown from srcdoc, not loaded as a download');
  assert.equal(attrs.sandbox, 'allow-popups allow-popups-to-escape-sandbox');
  if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, 'docx-pane.png') });
  await s.close();
});

e2e('AC5: script, HTML and javascript: links in a .docx never run', async () => {
  const s = await openDocs();
  const p = s.page;
  await pick(p, 1, 'farlig.docx');
  const f = paneFrame(p, 1);
  assert.equal(await f.locator('script').count(), 0);
  assert.equal(await f.locator('img').count(), 0);
  assert.equal(await f.locator('a').count(), 0, 'javascript: link is plain text');
  assert.match(await f.locator('body').textContent(), /<script>parent\.__pwned=1<\/script>/);
  assert.equal(await p.evaluate(() => window.__pwned), undefined);
  await s.close();
});

e2e('AC11: damaged, wrong-type and missing files show a message in the pane', async () => {
  const s = await openDocs();
  const p = s.page;
  for (const [name, msg] of [['skadet.docx', /ikke en gyldig/], ['Notes.docx', /ikke en gyldig/], ['borte.docx', /\(404\)/]]) {
    await pick(p, 1, name);
    assert.match(await paneFrame(p, 1).locator('.md-problem').textContent(), msg, name);
  }
  await s.close();
});

e2e('AC13: switching from .docx to a PDF drops the sandbox', async () => {
  const s = await openDocs();
  const p = s.page;
  await pick(p, 1, 'Krav.docx');
  await p.selectOption('[data-dp-pick="1"]', { label: 'Claims' });
  await p.waitForTimeout(300);
  const attrs = await p.evaluate(() => { const fr = document.getElementById('dp-frame-1'); return { src: fr.getAttribute('src'), sandbox: fr.hasAttribute('sandbox'), srcdoc: fr.hasAttribute('srcdoc') }; });
  assert.match(attrs.src, /file=Claims\.pdf/);
  assert.deepEqual([attrs.sandbox, attrs.srcdoc], [false, false]);
  await s.close();
});

e2e('AC13: loading .docx files into a pane adds no history; Tilbake leaves the case', async () => {
  const s = await openDocs();
  const p = s.page;
  const len0 = await p.evaluate(() => history.length);
  await pick(p, 1, 'Krav.docx');
  await pick(p, 1, 'farlig.docx');
  assert.equal(await p.evaluate(() => history.length), len0);
  await p.click('#btn-sak-back');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => activePage), 'hjem');
  await s.close();
});

e2e('Tilbake: after switching a pane from .docx to a PDF, Tilbake still leaves the case', async () => {
  const s = await openDocs();
  const p = s.page;
  const len0 = await p.evaluate(() => history.length);
  await pick(p, 1, 'Krav.docx');
  await p.selectOption('[data-dp-pick="1"]', { label: 'Claims' });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => history.length), len0, 'no history entry');
  await p.click('#btn-sak-back');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => activePage), 'hjem');
  await s.close();
});

e2e('AC3: clicking a .docx in the file list opens a new tab with the formatted text', async () => {
  const s = await openCase({ scale: SHOT_DIR ? 2 : 1 });
  const p = s.page;
  await p.click('#btn-sak-docs');
  const [tab] = await Promise.all([
    s.ctx.waitForEvent('page'),
    p.locator('.sak-docs-open', { hasText: 'Krav.docx' }).click()
  ]);
  await tab.waitForSelector('iframe[srcdoc]');
  await tab.waitForTimeout(200);
  assert.equal(await tab.title(), 'Krav.docx');
  assert.equal(await tab.frameLocator('iframe').locator('h1').textContent(), 'Patentkrav');
  assert.equal(await tab.locator('iframe').getAttribute('sandbox'), 'allow-popups allow-popups-to-escape-sandbox');
  assert.equal(await tab.evaluate(() => window.opener), null);
  if (SHOT_DIR) await tab.screenshot({ path: path.join(SHOT_DIR, 'docx-tab.png') });
  await s.close();
});

e2e('AC2: without the local server a .docx link is left to the browser', async () => {
  const s = await openCase({ fileApp: true });
  const p = s.page;
  await p.evaluate(() => {
    window.__opened = 0;
    window.open = function() { window.__opened++; return null; };
    window.addEventListener('click', (e) => {
      if (e.target.closest('.sak-docs-open')) { window.__prevented = e.defaultPrevented; e.preventDefault(); }
    });
  });
  await p.click('#btn-sak-docs');
  await p.locator('.sak-docs-open', { hasText: 'Krav.docx' }).click();
  assert.equal(await p.evaluate(() => window.__prevented), false);
  assert.equal(await p.evaluate(() => window.__opened), 0);
  await s.close();
});

e2e('Wide tables scroll inside the pane, not the whole document', async () => {
  const s = await openDocs();
  const p = s.page;
  await pick(p, 1, 'bred.docx');
  const f = await (await p.$('#dp-frame-1')).contentFrame();
  const m = await f.evaluate(() => {
    const doc = document.scrollingElement, t = document.querySelector('.dx-table');
    return { page: doc.scrollWidth - doc.clientWidth, tScroll: t.scrollWidth > t.clientWidth };
  });
  assert.ok(m.page <= 0, 'document does not scroll sideways: ' + m.page);
  assert.equal(m.tScroll, true);
  await s.close();
});

e2e('Works the same for Fristarkiv, Oppdrag and Avsluttet cases', async () => {
  for (const o of [{ status: 'fristarkiv' }, { type: 'oppdrag', status: 'ny' }, { status: 'avsluttet' }]) {
    const s = await openDocs(o);
    await pick(s.page, 1, 'Krav.docx');
    assert.equal(await paneFrame(s.page, 1).locator('h1').textContent(), 'Patentkrav', JSON.stringify(o));
    await s.close();
  }
});
