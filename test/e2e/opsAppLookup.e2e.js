'use strict';
// Browser tests for «Slå opp som søknadsnummer» (4.131.0): the dialog that
// opens after OPS answers 404 for a mothold number that can be an application
// number. OPS is stubbed with page.route, so nothing leaves the machine.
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

const ROW = '#sak-docs-mothold .mh-row[data-idx="0"]';
const REF = ROW + ' .mh-ref-inp';
const DIALOG = '#mh-app-backdrop';
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const did = (d) => [{ '@document-id-type': 'epodoc', date: { $: d } }];
const exDoc = (cc, num, kind, pub, title) => ({
  '@country': cc, '@doc-number': num, '@kind': kind,
  'bibliographic-data': { 'publication-reference': { 'document-id': did(pub) }, 'invention-title': { '@lang': 'en', $: title } },
});
const searchBody = (docs) => ({ 'ops:world-patent-data': { 'ops:biblio-search': { 'ops:search-result': {
  'exchange-documents': docs.map((d) => ({ 'exchange-document': d })) } } } });
const biblioBody = (kind, pub, title) => ({ 'ops:world-patent-data': { 'exchange-documents': {
  'exchange-document': { '@kind': kind, 'bibliographic-data': {
    'publication-reference': { 'document-id': did(pub) }, 'invention-title': { '@lang': 'en', $: title } } } } } });

// Numbers OPS doesn't know as publications, in every format the app tries:
// epodoc/US14647780, epodoc/US14647780A and docdb/US.14647780.A (4.135.1).
const UNKNOWN = /\/(epodoc\/(US14647780|EP1000000)([A-Z]\d?)?|docdb\/(US\.14647780|EP\.1000000)\.[A-Z]\d?)\//;

// Stubs OPS. opts.search: array of exchange-documents (200) or null (404).
// opts.holdSearch / opts.holdBiblio / opts.holdOk: a promise the answer waits for.
async function openWithOps(opts) {
  opts = opts || {};
  const { page, close } = await h.openCase(browser, 1400);
  const ctx = page.context();
  const seen = { search: 0, biblio: [] };
  await ctx.route('https://ops.epo.org/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/auth/accesstoken')) return route.fulfill(json({ access_token: 't', expires_in: '1200' }));
    if (url.includes('/search/biblio')) {
      seen.search++;
      if (opts.holdSearch) await opts.holdSearch;
      return opts.search ? route.fulfill(json(searchBody(opts.search))) : route.fulfill({ status: 404, body: '' });
    }
    seen.biblio.push(decodeURIComponent(url));
    if (UNKNOWN.test(url)) {
      if (opts.holdBiblio && url.includes('/epodoc/US14647780/')) await opts.holdBiblio;
      return route.fulfill({ status: 404, body: '' });
    }
    if (opts.holdOk) await opts.holdOk;
    return route.fulfill(json(biblioBody('A1', '20150101', 'Widget for testing')));
  });
  await page.evaluate(() => { localStorage.setItem(OPS_KEY_KEY, 'k'); localStorage.setItem(OPS_SECRET_KEY, 's'); });
  return { page, close, seen };
}

const stored = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem('pt_sak_' + id)).docs[0], h.CASE_ID);
const dialogOpen = (page) => page.evaluate((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);

async function typeRef(page, value) {
  await page.fill(REF, value);
  await page.press(REF, 'Tab');
}
function deferred() {
  let resolve; const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

const TWO_HITS = [
  exDoc('US', '9123456', 'B2', '20150901', 'Widget granted'),
  exDoc('US', '2015012345', 'A1', '20150101', '<img src=x onerror="window.__x=1">'),
];

e2e('404 på et søknadsnummer åpner dialogen; ingenting er endret før «Bruk»', async () => {
  const { page, close, seen } = await openWithOps({ search: TWO_HITS });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG, { timeout: 5000 });
  await page.waitForTimeout(300);
  assert.equal(seen.search, 0, 'aldri et søknadsoppslag uten klikk');
  assert.deepEqual(seen.biblio.map((u) => u.match(/publication\/(.*)\/biblio/)[1]),
    ['epodoc/US14647780', 'epodoc/US14647780A', 'docdb/US.14647780.A'], 'alle formatene er prøvd før dialogen');
  assert.match(await page.textContent('#mh-app-text'), /US14647780A.*søknadsnummer/s);
  assert.equal(await page.isHidden('#mh-app-list'), true, 'ingen liste før du har bedt om oppslaget');
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  assert.equal(seen.search, 1, 'ett søknadsoppslag etter klikket');
  const radios = page.locator('#mh-app-list input[type="radio"]');
  assert.equal(await radios.count(), 2);
  assert.equal(await radios.nth(0).isChecked(), true, 'tidligste publisering er valgt');
  assert.match(await page.textContent('#mh-app-list label >> nth=0'), /US2015012345 A1 · 2015-01-01/);
  assert.equal(await page.textContent('#btn-mh-app-ok'), 'Bruk');
  // Avbryt: nummeret er som skrevet, og ingen opplysninger er fylt
  await page.click('#btn-mh-app-cancel');
  assert.equal(await dialogOpen(page), false);
  const d = await stored(page);
  assert.equal(d.ref, 'US14647780A');
  assert.equal(d.pubDate || '', '');
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('mh-ref-inp')), true, 'fokus tilbake til nummeret');
  await close();
});

e2e('«Bruk» setter nummeret til valgt publikasjon og fyller de tomme feltene', async () => {
  const { page, close, seen } = await openWithOps({ search: TWO_HITS });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  await page.click('#btn-mh-app-ok'); // standardvalget: US2015012345 A1
  await page.waitForFunction((id) => {
    const d = JSON.parse(localStorage.getItem('pt_sak_' + id)).docs[0];
    return d.ref === 'US2015012345 A1' && d.pubDate === '2015-01-01';
  }, h.CASE_ID, { timeout: 5000 });
  assert.equal((await stored(page)).title, 'Widget for testing');
  assert.equal(await dialogOpen(page), false);
  assert.ok(seen.biblio.some((u) => u.includes('/epodoc/US2015012345/')), 'oppslag på den valgte publikasjonen');
  await close();
});

e2e('mens oppslaget pågår vises et skjelett, og det forsvinner når svaret kommer', async () => {
  const gate = deferred();
  const { page, close } = await openWithOps({ search: TWO_HITS, holdSearch: gate.promise });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list .mh-app-skel');
  assert.equal(await page.getAttribute('#mh-app-list', 'aria-busy'), 'true');
  assert.equal(await page.isDisabled('#btn-mh-app-ok'), true, 'knappen kan ikke trykkes to ganger');
  // Tastaturfokus blir i dialogen mens oppslaget pågår, også etter Tab
  const inDialog = () => page.evaluate((sel) => document.querySelector(sel).contains(document.activeElement), DIALOG);
  assert.equal(await inDialog(), true, 'fokus i dialogen rett etter klikket');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    assert.equal(await inDialog(), true, 'fokus i dialogen etter Tab ' + (i + 1));
  }
  assert.equal(await page.locator('#mh-app-list input[type="radio"]').count(), 0);
  gate.resolve();
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  assert.equal(await page.locator('#mh-app-list .mh-app-skel').count(), 0);
  assert.notEqual(await page.getAttribute('#mh-app-list', 'aria-busy'), 'true');
  await close();
});

e2e('tekst fra OPS vises som tekst, aldri som HTML', async () => {
  const { page, close } = await openWithOps({ search: TWO_HITS });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  assert.equal(await page.locator('#mh-app-list img').count(), 0);
  assert.match(await page.textContent('#mh-app-list'), /<img src=x/);
  assert.equal(await page.evaluate(() => window.__x), undefined);
  await close();
});

e2e('Esc under oppslaget lukker dialogen, og svaret som kommer etterpå åpner ingenting', async () => {
  const gate = deferred();
  const { page, close } = await openWithOps({ search: null, holdSearch: gate.promise });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list .mh-app-skel');
  await page.keyboard.press('Escape');
  assert.equal(await dialogOpen(page), false);
  gate.resolve();
  await page.waitForTimeout(300);
  assert.equal(await dialogOpen(page), false);
  assert.equal(await page.locator('.save-toast', { hasText: 'Fant ingen publikasjon' }).count(), 0, 'ingen melding for en dialog du allerede lukket');
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('mh-ref-inp')), true);
  assert.equal((await stored(page)).ref, 'US14647780A');
  await close();
});

e2e('ingen treff: dialogen lukkes og du får beskjed', async () => {
  const { page, close } = await openWithOps({ search: null });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('.save-toast');
  assert.match(await page.textContent('.save-toast'), /Fant ingen publikasjon for dette søknadsnummeret/);
  assert.equal(await dialogOpen(page), false);
  await close();
});

e2e('et nummer som ikke kan være et søknadsnummer gir bare vanlig feilmelding', async () => {
  const { page, close, seen } = await openWithOps({ search: TWO_HITS });
  await typeRef(page, 'EP1000000B1');
  await page.waitForSelector('.save-toast');
  assert.match(await page.textContent('.save-toast'), /OPS fant ikke dokumentet/);
  assert.equal(await dialogOpen(page), false);
  assert.equal(seen.search, 0, 'ingen søknadsoppslag');
  await close();
});

e2e('nummeret endres mens oppslaget pågår: den gamle 404-en åpner ikke dialogen', async () => {
  const gate = deferred();
  const { page, close, seen } = await openWithOps({ search: TWO_HITS, holdBiblio: gate.promise });
  await typeRef(page, 'US14647780A');
  await page.waitForFunction(() => Object.keys(_mhOpsBusy).length > 0, null, { timeout: 5000 });
  await typeRef(page, 'EP1000000B1'); // venter bak det første oppslaget
  gate.resolve();
  await page.waitForSelector('.save-toast', { timeout: 5000 });
  assert.equal(await dialogOpen(page), false);
  assert.equal(seen.search, 0);
  await close();
});

// ── «Erstatt» tømmer relevante deler (4.151.0) ───────
// D1 får tittel og relevante deler; så byttes nummeret og du svarer på spørsmålet.
const PASSAGE = ROW + ' [data-field="passage"]';
async function openReplace(page, newRef) {
  if (await page.locator(PASSAGE).count() === 0) await page.click(ROW + ' [data-mh-edit]');
  await page.fill(ROW + ' .mh-title-inp', 'Gammel tittel');
  await page.press(ROW + ' .mh-title-inp', 'Tab');
  await page.fill(PASSAGE, 'gammel tekst');
  await page.press(PASSAGE, 'Tab');
  assert.equal((await stored(page)).passage, 'gammel tekst');
  await typeRef(page, newRef);
  await page.waitForSelector('#mh-replace-backdrop.open');
  assert.match(await page.textContent('#mh-replace-text'), /«Relevante deler» tømmes/);
  assert.equal((await stored(page)).passage, 'gammel tekst', 'urørt før du har svart');
}
const waitTitle = (page) => page.waitForFunction((id) =>
  JSON.parse(localStorage.getItem('pt_sak_' + id)).docs[0].title === 'Widget for testing', h.CASE_ID, { timeout: 5000 });

e2e('«Erstatt» tømmer relevante deler; «behold» gjør det ikke', async () => {
  const { page, close } = await openWithOps();
  await openReplace(page, 'EP 2000000 A1');
  await page.click('#btn-mh-replace-keep');
  assert.equal((await stored(page)).passage, 'gammel tekst');
  await openReplace(page, 'EP 3000000 A1');
  await page.click('#btn-mh-replace-ok');
  await waitTitle(page);
  assert.equal((await stored(page)).passage, '');
  await close();
});

e2e('«Erstatt» tømmer relevante deler også når OPS ikke finner nummeret', async () => {
  const { page, close } = await openWithOps({ search: TWO_HITS });
  await openReplace(page, 'US14647780A');
  await page.click('#btn-mh-replace-ok');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  assert.equal((await stored(page)).passage, '');
  assert.equal(await page.locator(PASSAGE).inputValue(), '', 'feltet på skjermen er også tomt');
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  await page.click('#btn-mh-app-ok');
  await page.waitForFunction((id) =>
    JSON.parse(localStorage.getItem('pt_sak_' + id)).docs[0].ref === 'US2015012345 A1', h.CASE_ID, { timeout: 5000 });
  assert.equal((await stored(page)).passage, '');
  await close();
});

e2e('«Erstatt» gjelder også når nummeret slås opp som søknadsnummer: alt fra det gamle dokumentet byttes ut', async () => {
  const { page, close } = await openWithOps({ search: TWO_HITS });
  if (await page.locator(PASSAGE).count() === 0) await page.click(ROW + ' [data-mh-edit]');
  for (const [f, v] of [['pubDate', '2001.02.03'], ['effDate', '2000.02.03'], ['applicants', 'Gammel søker'],
    ['inventors', 'Gammel oppfinner'], ['cpc', 'G01F25/15']]) {
    await page.fill(ROW + ' [data-field="' + f + '"]', v);
    await page.press(ROW + ' [data-field="' + f + '"]', 'Tab');
  }
  await openReplace(page, 'US14647780A');
  await page.click('#btn-mh-replace-ok');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  await page.click('#btn-mh-app-ok');
  await waitTitle(page);
  const d = await stored(page);
  assert.equal(d.ref, 'US2015012345 A1');
  assert.equal(d.pubDate, '2015-01-01');
  // OPS har ikke disse for det nye dokumentet, så de blir tomme
  assert.deepEqual([d.effDate, d.applicants, d.inventors, d.cpc], ['', '', '', '']);
  await close();
});

e2e('uten «Erstatt» fyller oppslaget som søknadsnummer bare tomme felt', async () => {
  const { page, close } = await openWithOps({ search: TWO_HITS });
  await page.fill(REF, '');
  await page.press(REF, 'Tab');
  if (await page.locator(PASSAGE).count() === 0) await page.click(ROW + ' [data-mh-edit]');
  await page.fill(ROW + ' .mh-title-inp', 'Min tittel');
  await page.press(ROW + ' .mh-title-inp', 'Tab');
  await typeRef(page, 'US14647780A');
  await page.waitForFunction((sel) => document.querySelector(sel).classList.contains('open'), DIALOG);
  await page.click('#btn-mh-app-ok');
  await page.waitForSelector('#mh-app-list input[type="radio"]');
  await page.click('#btn-mh-app-ok');
  await page.waitForFunction((id) =>
    JSON.parse(localStorage.getItem('pt_sak_' + id)).docs[0].pubDate === '2015-01-01', h.CASE_ID, { timeout: 5000 });
  assert.equal((await stored(page)).title, 'Min tittel');
  await close();
});

e2e('relevante deler skrevet mens OPS svarer, beholdes', async () => {
  const gate = deferred();
  const { page, close } = await openWithOps({ holdOk: gate.promise });
  await openReplace(page, 'EP 3000000 A1');
  await page.click('#btn-mh-replace-ok');
  await page.fill(PASSAGE, 'ny tekst');
  await page.press(PASSAGE, 'Tab');
  gate.resolve();
  await waitTitle(page);
  assert.equal((await stored(page)).passage, 'ny tekst');
  await close();
});
