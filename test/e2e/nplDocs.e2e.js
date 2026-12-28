'use strict';
// Browser tests for NPL-mothold: the Patent | NPL switch, the NPL fields,
// the ↗ link and the Hentet warning.
//
// NOT part of `npm test`. Run with:  node --test test/e2e/*.e2e.js
// If Playwright or Chromium is unavailable, every test is skipped, not failed.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');

let chromium = null;
let browser = null;
let skipReason = null;

try { ({ chromium } = require('playwright')); }
catch (e) { skipReason = 'playwright not installed'; }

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

const ROW = (i) => '#sak-docs-mothold .mh-row[data-idx="' + i + '"]';
const stored = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem('pt_sak_' + id)).docs, h.CASE_ID);

async function toNpl(page, i) {
  await page.click(ROW(i) + ' [data-mh-kind="npl"]');
  await page.waitForFunction((sel) => {
    const r = document.querySelector(sel); return r && r.dataset.npl === '1';
  }, ROW(i), { timeout: 5000 });
}

e2e('migrering: gamle mothold er patent med tomme NPL-felt', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  const docs = await stored(page);
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_schema_version')), '15');
  docs.forEach((d) => { assert.equal(d.npl, false); assert.equal(d.url, ''); assert.equal(d.retrieved, ''); });
  assert.equal(await page.getAttribute(ROW(0) + ' [data-mh-kind="patent"]', 'aria-pressed'), 'true');
  await close();
});

e2e('Patent → NPL: patentfeltene skjules, E fjernes, NPL-feltene lagres', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.click(ROW(0) + ' [data-flag="e"]');
  assert.equal((await stored(page))[0].e, true);
  await toNpl(page, 0);
  assert.equal(await page.locator(ROW(0) + ' .mh-ops').count(), 0, 'ingen OPS-knapp');
  assert.equal(await page.locator(ROW(0) + ' [data-flag="e"]').count(), 0, 'ingen E');
  assert.equal(await page.locator(ROW(0) + ' [data-flag="p"]').count(), 1);
  assert.equal((await stored(page))[0].e, false, 'E fjernet');
  assert.equal(await page.getAttribute(ROW(0) + ' .mh-ref-inp', 'placeholder'), 'Forfatter eller organisasjon');
  // ↗ er grå til URL-en er gyldig
  assert.equal(await page.getAttribute(ROW(0) + ' .mh-ref .mh-ext', 'aria-disabled'), 'true');
  // Feltene står i redigering (eller etter «Rediger»)
  if (await page.locator(ROW(0) + ' .mh-url-inp').count() === 0) await page.click(ROW(0) + ' [data-mh-edit]');
  assert.equal(await page.locator(ROW(0) + ' [data-field="effDate"]').count(), 0, 'ingen prioritet/inng.');
  assert.equal(await page.locator(ROW(0) + ' .mh-party-inp').count(), 0, 'ingen søker/oppfinner/CPC');
  await page.fill(ROW(0) + ' .mh-url-inp', 'https://example.com/a');
  assert.equal(await page.getAttribute(ROW(0) + ' .mh-ref .mh-ext', 'href'), 'https://example.com/a', 'lenken følger feltet mens du skriver');
  await page.press(ROW(0) + ' .mh-url-inp', 'Tab');
  await page.fill(ROW(0) + ' [data-field="pubDate"]', '2021.03.02');
  await page.press(ROW(0) + ' [data-field="pubDate"]', 'Tab');
  await page.fill(ROW(0) + ' [data-field="retrieved"]', '2020.01.15');
  await page.press(ROW(0) + ' [data-field="retrieved"]', 'Tab');
  await page.waitForFunction((sel) => { const w = document.querySelector(sel); return w && !w.hidden; },
    ROW(0) + ' .mh-npl-warn', { timeout: 5000 });
  assert.match(await page.textContent(ROW(0) + ' .mh-npl-warn'), /Hentet er før publisert/);
  const d = (await stored(page))[0];
  assert.equal(d.npl, true);
  assert.equal(d.url, 'https://example.com/a');
  assert.equal(d.pubDate, '2021-03-02');
  assert.equal(d.retrieved, '2020-01-15', 'lagres tross advarselen');
  assert.equal(d.ref, 'WO 2020/123456 A1', 'kilden er uendret');
  await close();
});

e2e('NPL-sitering: delt dato, utgiver og relevante deler lagres, og Rapport viser hele linjen', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await toNpl(page, 0);
  if (await page.locator(ROW(0) + ' .mh-url-inp').count() === 0) await page.click(ROW(0) + ' [data-mh-edit]');
  const set = async (sel, v) => { await page.fill(ROW(0) + ' ' + sel, v); await page.press(ROW(0) + ' ' + sel, 'Tab'); };
  await page.fill(ROW(0) + ' .mh-ref-inp', 'Hansen, K.');
  await page.press(ROW(0) + ' .mh-ref-inp', 'Tab');
  await set('[data-field="publisher"]', 'Hook and Net Magazine');
  await set('[data-field="pubDate"]', '2022.09');
  await set('[data-field="retrieved"]', '2026.12.18');
  await set('.mh-title-inp', 'Trawler-crabber combo');
  await set('.mh-url-inp', 'https://mag.hookandnet.com/x');
  await set('[data-field="passage"]', 'avsnittet «The crabbing side»');
  const d = (await stored(page))[0];
  assert.equal(d.pubDate, '2022-09', 'delvis dato lagres');
  assert.equal(d.publisher, 'Hook and Net Magazine');
  assert.equal(d.passage, 'avsnittet «The crabbing side»');
  // ugyldig delvis dato lagres ikke
  await page.fill(ROW(0) + ' [data-field="pubDate"]', '2022.13');
  await page.press(ROW(0) + ' [data-field="pubDate"]', 'Tab');
  assert.equal((await stored(page))[0].pubDate, '2022-09');
  assert.equal(await page.getAttribute(ROW(0) + ' [data-field="pubDate"]', 'aria-invalid'), 'true');
  await set('[data-field="pubDate"]', '2022.09');
  const expected = 'HANSEN, K. Trawler-crabber combo. Hook and Net Magazine, september 2022 [Hentet 2026.12.18 fra internett]. (https://mag.hookandnet.com/x) Relevante deler: avsnittet «The crabbing side»';
  await page.click('.sak-seg-btn[data-mh-view="report"]');
  await page.waitForSelector('.mr-row-npl .mr-cite');
  assert.equal((await page.textContent('.mr-row-npl .mr-cite')).trim(), expected);
  await close();
});

e2e('Relevante deler på patent: lagres, vises i Rapport og kommer på ny linje i xft', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  if (await page.locator(ROW(0) + ' .mh-cite-inp').count() === 0) await page.click(ROW(0) + ' [data-mh-edit]');
  const inp = ROW(0) + ' [data-field="passage"]';
  const text = 'avsnitt [0012]–[0018], fig. 3';
  const width = (sel) => page.locator(ROW(0) + ' ' + sel).evaluate((e) => e.getBoundingClientRect().width);
  assert.ok(await width('[data-field="passage"]') > 0.8 * await width('.mh-title-inp'), 'feltet er like bredt som Tittel');
  await page.fill(inp, text);
  // Rett til xft-knappen: det som nettopp er skrevet, skal være med
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-mh-abs-export')]);
  const xml = require('node:fs').readFileSync(await dl.path(), 'utf8');
  assert.match(xml, /<yellow-sticker-content>[XYA][^<\n]*\navsnitt \[0012\]–\[0018\], fig\. 3<\/yellow-sticker-content>/);
  assert.equal((await stored(page))[0].passage, text);
  await page.click('.sak-seg-btn[data-mh-view="report"]');
  await page.waitForSelector('.mr-passage');
  assert.equal(await page.locator('.mr-passage').count(), 1);
  assert.equal(await page.textContent('.mr-passage .mh-v'), text);
  for (const w of [1400, 1024, 700]) {
    await page.setViewportSize({ width: w, height: 900 });
    assert.ok(await page.evaluate(() => {
      const l = document.getElementById('sak-docs-mothold'); return l.scrollWidth <= l.clientWidth;
    }), 'ingen overflyt ved ' + w);
  }
  if (process.env.SHOT) {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.evaluate(() => { document.documentElement.dataset.palette = 'skog'; });
    await page.locator('[data-sak-section="mothold"]').screenshot({ path: process.env.SHOT + '-rapport.png' });
    await page.click('.sak-seg-btn[data-mh-view="full"]');
    await page.locator('[data-sak-section="mothold"]').screenshot({ path: process.env.SHOT + '-detaljer.png' });
  }
  await close();
});

e2e('NPL → Patent: patentfeltene og OPS-knappen er tilbake', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await toNpl(page, 1);
  await page.click(ROW(1) + ' [data-mh-kind="patent"]');
  await page.waitForFunction((sel) => { const r = document.querySelector(sel); return r && !r.dataset.npl; }, ROW(1), { timeout: 5000 });
  assert.equal(await page.locator(ROW(1) + ' .mh-ops').count(), 1);
  assert.equal(await page.locator(ROW(1) + ' [data-flag="e"]').count(), 1);
  assert.match(await page.getAttribute(ROW(1) + ' .mh-ref .mh-ext', 'href'), /espacenet/);
  assert.equal((await stored(page))[1].npl, false);
  await close();
});

e2e('en farlig URL blir aldri en lenke', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await toNpl(page, 0);
  if (await page.locator(ROW(0) + ' .mh-url-inp').count() === 0) await page.click(ROW(0) + ' [data-mh-edit]');
  await page.fill(ROW(0) + ' .mh-url-inp', 'javascript:alert(1)');
  await page.press(ROW(0) + ' .mh-url-inp', 'Tab');
  assert.equal(await page.getAttribute(ROW(0) + ' .mh-ref .mh-ext', 'href'), null);
  // Også etter ny tegning (lagret verdi)
  await page.evaluate(() => rerenderMhDocs());
  assert.equal(await page.getAttribute(ROW(0) + ' .mh-ref .mh-ext', 'href'), null);
  await close();
});

e2e('referansefeltet har plass ved siden av bryteren (1400, 1024 og 960 px)', async () => {
  for (const w of [1400, 1024, 960]) {
    const { page, close } = await h.openCase(browser, w);
    await toNpl(page, 0);
    const box = await page.locator(ROW(0) + ' .mh-ref-inp').boundingBox();
    assert.ok(box && box.width >= 100, w + ' px: feltet er ' + (box && box.width) + ' px');
    const overflow = await page.evaluate((sel) => { const r = document.querySelector(sel); return r.scrollWidth - r.clientWidth; }, ROW(0));
    assert.ok(overflow <= 1, w + ' px: raden flyter over med ' + overflow + ' px');
    // «×» står på første linje, ved referansen, også når raden brytes i smale vinduer
    const ref = await page.locator(ROW(0) + ' .mh-ref').boundingBox();
    const del = await page.locator(ROW(0) + ' > .btn-sak-class-del').boundingBox();
    assert.ok(Math.abs((del.y + del.height / 2) - (ref.y + ref.height / 2)) < 12, w + ' px: «×» er ikke på linje med referansen');
    await close();
  }
});

e2e('patentnummeret vises helt ved siden av bryteren (1400, 1024 og 960 px)', async () => {
  for (const w of [1400, 1024, 960]) {
    const { page, close } = await h.openCase(browser, w);
    const cut = await page.evaluate((sel) => { const i = document.querySelector(sel); return i.scrollWidth - i.clientWidth; }, ROW(0) + ' .mh-ref-inp');
    assert.ok(cut <= 0, w + ' px: «WO 2020/123456 A1» er kuttet med ' + cut + ' px');
    await close();
  }
});
