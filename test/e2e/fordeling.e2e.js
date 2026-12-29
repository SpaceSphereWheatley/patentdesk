'use strict';
// Browser test for «Til fordeling»: appen åpner SharePoint-siden (her en falsk
// side på det ekte opphavet, besvart av Playwright), bokmerket kjøres der,
// tabellen kommer tilbake, vinduet lukkes og «Opprett sak» fyller ut skjemaet.
// NOT part of `npm test`; run with: node --test test/e2e/fordeling.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { APP_URL, serveApp } = require('./appOrigin');

let chromium = null, browser = null, skipReason = null;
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

const TODAY = new Date('2026-12-14T09:00:00'); // mandag
const SP = 'https://patentstyret.sharepoint.com';
const PAGE = SP + '/sites/PatentAVD/drift/SitePages/Oppgavefordeling%20maskin%20bygg%20skip.aspx';
const LIST = 'f56be842-45e4-428f-8bb2-48443f780f38';
const VIEW = 'a301f425-f553-42de-a78c-8408d6704d21';
const FIELDS = [
  ['LinkTitle', 'Saksnr.', 'Computed'], ['Oppgave', 'Oppgave', 'Lookup'], ['Diverseinformasjon', 'Saksbeskrivelse', 'Text'],
  ['Faggruppe', 'Faggruppe', 'MultiChoice'], ['Interesseliste', 'Interesseliste', 'UserMulti'],
  ['Fristfortilbakemelding', 'Frist for tilbakemelding', 'DateTime'], ['Leveringsfrist', 'Leveringsfrist', 'DateTime'],
  ['Grovklasse', 'Grovklasse', 'Lookup'], ['Kommentar', 'Kommentarer', 'Text']];
const row = (n, desc, grp, fb, due, extra) => Object.assign({ LinkTitle: n,
  Oppgave: [{ lookupId: 3, lookupValue: 'Nas. søkn 1gr' }], Diverseinformasjon: desc, Faggruppe: grp,
  Interesseliste: '', Fristfortilbakemelding: fb, Leveringsfrist: due,
  Grovklasse: [{ lookupId: 1, lookupValue: 'B63B' }], Kommentar: '' }, extra || {});
const ROWS = [
  row('20241187', 'Hydraulisk løfteanordning <img src=x onerror="window.__xss=1">', ['Skip'], '16.12.2026', '15.03.2027',
    { Interesseliste: [{ id: 7, title: 'Kari Nordmann' }] }),
  row('20241203', 'Festeelement for fasadeplater', ['Bygg'], '05.01.2027', '02.04.2027', { Kommentar: 'Haster' }),
  row('20241090', 'Girkasse med magnetisk kobling', ['Maskin'], '20.12.2026', '28.02.2027')
];

// Svarene fra «SharePoint»
async function fakeSharePoint(ctx, rows) {
  await ctx.route(SP + '/**', (route) => {
    const u = route.request().url();
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.indexOf('/_api/') === -1) return route.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><title>SP</title><p>Oppgavefordeling</p>' });
    if (u.indexOf('/_api/sitepages/pages') !== -1) return json({ value: [{ CanvasContent1: JSON.stringify([
      { webPartData: { properties: { selectedListId: LIST, selectedViewId: VIEW } } }]) }] });
    if (u.indexOf('/ViewFields') !== -1) return json({ Items: FIELDS.map((f) => f[0]) });
    if (u.indexOf('/fields?') !== -1) return json({ value: FIELDS.map((f) => ({ InternalName: f[0], Title: f[1], TypeAsString: f[2] })) });
    if (u.indexOf("/views(guid'") !== -1) return json({ Title: 'Oppgaver maskin bygg skip', Id: VIEW });
    if (u.indexOf('/_api/contextinfo') !== -1) return json({ FormDigestValue: 'd' });
    if (u.indexOf('/RenderListDataAsStream') !== -1) return json({ Row: rows });
    if (u.indexOf('?$select=Title') !== -1) return json({ Title: 'Saksfordeling' });
    return route.fulfill({ status: 404, body: '' });
  });
}

async function openApp(opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await serveApp(ctx);
  await fakeSharePoint(ctx, opts.rows || ROWS);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(TODAY);
  await page.addInitScript(([src]) => {
    if (window.name === '__seeded') return;
    window.name = '__seeded';
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '11');
    localStorage.setItem('pt_cases', JSON.stringify([{ id: 'c1', caseNumber: '2024 1090', title: 'Girkasse', status: 'ny',
      dueDate: '2027-02-28', createdAt: '2026-12-01T10:00:00.000Z', history: [] }]));
    if (src) localStorage.setItem('pt_case_source', src);
  }, [opts.noSource ? '' : JSON.stringify({ url: PAGE, label: 'Oppgavefordeling' })]);
  await page.goto(APP_URL);
  await page.waitForFunction(() => typeof openFordeling === 'function');
  return { ctx, page, close: () => ctx.close() };
}

// Hent: appen åpner SharePoint, bokmerket kjøres der, vinduet lukkes.
async function fetchViaBookmarklet(ctx, page) {
  await page.click('#fd-open-home');
  const code = await page.evaluate(() => decodeURIComponent(document.getElementById('fd-bm').href.slice('javascript:'.length)));
  const [sp] = await Promise.all([ctx.waitForEvent('page'), page.click('#btn-fd-fetch')]);
  await sp.waitForLoadState('domcontentloaded');
  assert.equal(sp.url(), PAGE);
  await page.waitForSelector('#fd-result .fd-empty:has-text("SharePoint-siden er åpnet")');
  const closed = sp.waitForEvent('close');
  await sp.evaluate(code);
  await closed;
}

e2e('fetch through the bookmarklet: table, «Finnes», window closes, no list data stored', async () => {
  const { ctx, page, close } = await openApp();
  const before = await page.evaluate(() => Object.assign({}, localStorage));
  await fetchViaBookmarklet(ctx, page);
  await page.waitForSelector('.fd-table');
  assert.equal(await page.locator('.fd-table tbody tr').count(), 3);
  assert.match(await page.textContent('#fd-sub'), /Saksfordeling · «Oppgaver maskin bygg skip» · hentet 14\.12\. kl\. \d\d:\d\d · 3 saker/);
  // Escaping: teksten vises, ingenting kjøres
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.match(await page.textContent('.fd-table tbody tr:nth-child(1)'), /<img src=x/);
  // Datoer i appens format, tilbakemeldingsfristen 16.12 er gul (2 arbeidsdager)
  assert.equal(await page.textContent('.fd-table tbody tr:nth-child(1) .fd-soon'), '2026.12.16');
  assert.equal(await page.locator('.fd-table tbody tr:nth-child(2) .fd-soon').count(), 0);
  // Saken som finnes har ingen knapp
  assert.equal(await page.locator('.fd-table tbody tr:nth-child(3) .fd-create').count(), 0);
  assert.match(await page.textContent('.fd-table tbody tr:nth-child(3)'), /Finnes/);
  // Bare flagget «bokmerket virker» lagres, aldri noe fra listen
  const after = await page.evaluate(() => Object.assign({}, localStorage));
  const version = await page.evaluate(() => String(FD_VERSION));
  assert.deepEqual(after, Object.assign({}, before, { pt_fd_bm_ok: version }));
  await close();
});

e2e('the bookmarklet box: open until a fetch works, then closed also after a reload; outdated opens it', async () => {
  const { ctx, page, close } = await openApp();
  const isOpen = () => page.evaluate(() => document.getElementById('fd-setup').open);
  await page.click('#fd-open-home');
  assert.equal(await isOpen(), true);
  await page.click('#btn-fd-close');
  await fetchViaBookmarklet(ctx, page);
  await page.waitForSelector('.fd-table');
  assert.equal(await isOpen(), false);
  await page.reload();
  await page.waitForFunction(() => typeof openFordeling === 'function');
  await page.click('#fd-open-home');
  assert.equal(await isOpen(), false);
  assert.equal(await page.isVisible('#fd-setup summary'), true);
  await page.click('#btn-fd-close');
  // Appen venter en nyere melding enn bokmerket sender
  await page.click('#fd-open-home');
  const code = await page.evaluate(() => decodeURIComponent(document.getElementById('fd-bm').href.slice('javascript:'.length)));
  await page.evaluate(() => { FD_VERSION += 1; });
  const [sp] = await Promise.all([ctx.waitForEvent('page'), page.click('#btn-fd-fetch')]);
  await sp.waitForLoadState('domcontentloaded');
  const closed = sp.waitForEvent('close');
  await sp.evaluate(code);
  await closed;
  await page.waitForSelector('#fd-result .fd-empty:has-text("utdatert")');
  assert.equal(await isOpen(), true);
  await close();
});

e2e('filter: search, Faggruppe and hide existing', async () => {
  const { ctx, page, close } = await openApp();
  await fetchViaBookmarklet(ctx, page);
  await page.fill('#fd-search', 'haster');
  assert.equal(await page.locator('.fd-table tbody tr').count(), 1);
  await page.fill('#fd-search', '');
  await page.selectOption('#fd-group', 'Maskin');
  assert.equal(await page.locator('.fd-table tbody tr').count(), 1);
  await page.check('#fd-hide-existing');
  assert.match(await page.textContent('#fd-result'), /Ingen saker passer filteret/);
  await close();
});

e2e('«Opprett sak» fills in «Legg til sak»: number split, title, Leveringsfrist, Ny, Ikke tildelt', async () => {
  const { ctx, page, close } = await openApp();
  await fetchViaBookmarklet(ctx, page);
  await page.click('.fd-table tbody tr:nth-child(2) .fd-create');
  await page.waitForSelector('#modal-backdrop.open');
  assert.equal(await page.inputValue('#f-case-number'), '2024 1203');
  assert.equal(await page.inputValue('#f-title'), 'Festeelement for fasadeplater');
  assert.equal(await page.inputValue('#f-due-date'), '2027.04.02');
  assert.equal(await page.isChecked('input[name="status"][value="ny"]'), true);
  assert.equal(await page.isChecked('#f-unassigned'), true);
  assert.equal(await page.isVisible('#modal-pane-sak'), true);
  assert.equal(await page.isVisible('#fd-backdrop.open'), false);
  await close();
});

e2e('messages from another origin or another window are ignored', async () => {
  const { page, close } = await openApp();
  await page.click('#fd-open-home');
  await page.evaluate(() => window.postMessage({ pdFordeling: FD_VERSION, list: 'Falsk', view: '', fields: [{ name: 'a' }], rows: [{ a: 'x' }] }, '*'));
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.fd-table').count(), 0);
  assert.match(await page.textContent('#fd-result'), /Klikk «Hent fra SharePoint»/);
  await close();
});

e2e('empty list and no link configured', async () => {
  const a = await openApp({ rows: [] });
  await fetchViaBookmarklet(a.ctx, a.page);
  await a.page.waitForSelector('#fd-result .fd-empty:has-text("Ingen saker til fordeling")');
  await a.close();
  const b = await openApp({ noSource: true });
  assert.equal(await b.page.isVisible('#fd-open-home'), false);
  assert.equal(await b.page.evaluate(() => document.getElementById('fd-open-cases').hidden), true);
  await b.close();
});

e2e('both buttons (Oversikt and Nye saker) are shown when the link is set', async () => {
  const { page, close } = await openApp();
  assert.equal(await page.evaluate(() => document.getElementById('fd-open-home').hidden), false);
  assert.equal(await page.evaluate(() => document.getElementById('fd-open-cases').hidden), false);
  await page.evaluate(() => navigateTo('ny'));
  await page.click('#fd-open-cases');
  await page.waitForSelector('#fd-backdrop.open');
  await close();
});

e2e('no answer: «Fikk ikke svar», and a late answer still fills the table', async () => {
  const { ctx, page, close } = await openApp();
  await page.evaluate(() => { FD_WAIT_MS = 50; });
  await page.click('#fd-open-home');
  const code = await page.evaluate(() => decodeURIComponent(document.getElementById('fd-bm').href.slice('javascript:'.length)));
  const [sp] = await Promise.all([ctx.waitForEvent('page'), page.click('#btn-fd-fetch')]);
  await sp.waitForLoadState('domcontentloaded');
  await page.waitForSelector('#fd-result .fd-empty:has-text("Fikk ikke svar")');
  const closed = sp.waitForEvent('close');
  await sp.evaluate(code);
  await closed;
  await page.waitForSelector('.fd-table');
  assert.equal(await page.locator('.fd-table tbody tr').count(), 3);
  await close();
});

e2e('an answer while another dialog is open does not cover it; the table waits in the popup', async () => {
  const { ctx, page, close } = await openApp();
  await page.click('#fd-open-home');
  const code = await page.evaluate(() => decodeURIComponent(document.getElementById('fd-bm').href.slice('javascript:'.length)));
  const [sp] = await Promise.all([ctx.waitForEvent('page'), page.click('#btn-fd-fetch')]);
  await sp.waitForLoadState('domcontentloaded');
  await page.click('#btn-fd-close');
  await page.click('#btn-home-add');
  await page.waitForSelector('#modal-backdrop.open');
  const closed = sp.waitForEvent('close');
  await sp.evaluate(code);
  await closed;
  await page.waitForSelector('.save-toast:has-text("Til fordeling")');
  assert.equal(await page.isVisible('#fd-backdrop.open'), false);
  assert.equal(await page.isVisible('#modal-backdrop.open'), true);
  await page.keyboard.press('Escape');
  await page.click('#fd-open-home');
  await page.waitForSelector('.fd-table');
  await close();
});

e2e('served over http: the popup has no separate SharePoint link', async () => {
  const { page, close } = await openApp();
  assert.equal(await page.isVisible('#fd-link-home'), false);
  await page.click('#fd-open-home');
  assert.equal(await page.locator('#fd-open-sp').count(), 0);
  await close();
});

e2e('opened as a file: both buttons are a direct link to the page, no popup', async () => {
  const ctx = await browser.newContext();
  await fakeSharePoint(ctx, ROWS);
  const page = await ctx.newPage();
  await page.addInitScript((src) => {
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_case_source', src);
  }, JSON.stringify({ url: PAGE, label: 'Oppgavefordeling' }));
  await page.goto(pathToFileURL(path.join(__dirname, '../../PatentDesk.html')).href);
  await page.waitForFunction(() => typeof openFordeling === 'function');
  for (const [nav, id] of [['home', '#fd-link-home'], ['ny', '#fd-link-cases']]) {
    await page.evaluate((p) => navigateTo(p), nav);
    assert.equal((await page.textContent(id)).trim(), 'Åpne Oppgavefordeling ↗');
    assert.equal(await page.getAttribute(id, 'href'), PAGE);
    assert.equal(await page.isVisible(id.replace('link', 'open')), false);
    const [sp] = await Promise.all([ctx.waitForEvent('page'), page.click(id)]);
    await sp.waitForLoadState('domcontentloaded');
    assert.equal(sp.url(), PAGE);
    assert.equal(await sp.evaluate(() => window.opener), null);
    assert.equal(await page.isVisible('#fd-backdrop.open'), false);
    await sp.close();
  }
  await ctx.close();
});
