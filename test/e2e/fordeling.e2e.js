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
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 } });
  await serveApp(ctx);
  await fakeSharePoint(ctx, opts.rows || ROWS);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(TODAY);
  await page.addInitScript(([src, extra]) => {
    if (window.name === '__seeded') return;
    window.name = '__seeded';
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '11');
    localStorage.setItem('pt_cases', JSON.stringify([{ id: 'c1', caseNumber: '2024 1090', title: 'Girkasse', status: 'ny',
      dueDate: '2027-02-28', createdAt: '2026-12-01T10:00:00.000Z', history: [] }].concat(extra)));
    if (src) localStorage.setItem('pt_case_source', src);
  }, [opts.noSource ? '' : JSON.stringify({ url: PAGE, label: 'Oppgavefordeling' }), opts.cases || []]);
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

// ── Avkrysning, tidslinje og «Legg til N saker» ─────

const checkRow = (page, n) => page.click(`.fd-table tbody tr:nth-child(${n}) .fd-check`);
const NODUE = [ROWS[0], ROWS[1], ROWS[2], row('20241300', 'Uten frist', ['Skip'], '05.01.2027', '')];

e2e('checked cases are drafts in their own lanes below the cases; nothing is stored', async () => {
  const { ctx, page, close } = await openApp();
  await fetchViaBookmarklet(ctx, page);
  const before = await page.evaluate(() => localStorage.getItem('pt_cases'));
  assert.equal(await page.isVisible('#fd-tl-host'), false);
  assert.equal(await page.isDisabled('#btn-fd-add'), true);
  await checkRow(page, 1);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'fd-check'); // fokus beholdes
  await page.click('.fd-table tbody tr:nth-child(2) .fd-desc'); // hele raden kan klikkes
  assert.equal(await page.isChecked('.fd-table tbody tr:nth-child(2) .fd-check'), true);
  assert.equal(await page.locator('#fd-timeline .tl-bar-draft.is-lane').count(), 2);
  const g = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const track = r('#fd-timeline .tl-track');
    return { bar: r('#fd-timeline .tl-bar[data-cn="2024 1090"]').bottom, track: track.bottom,
      drafts: [...document.querySelectorAll('#fd-timeline .tl-bar-draft')].map((e) => [e.getBoundingClientRect().top, e.getBoundingClientRect().bottom, e.textContent]) };
  });
  g.drafts.forEach((d) => { assert.ok(d[0] >= g.bar && d[1] <= g.track, JSON.stringify(g)); });
  assert.deepEqual(g.drafts.map((d) => d[2]), ['2024 1187', '2024 1203']);
  await page.hover('.fd-table tbody tr:nth-child(1)');
  assert.equal(await page.getAttribute('#fd-timeline .is-linked', 'data-cn'), '2024 1187');
  assert.equal(await page.textContent('#btn-fd-add'), 'Legg til 2 saker');
  // Et filter skjuler raden, men fjerner ikke valget; lukking heller ikke
  await page.fill('#fd-search', 'haster');
  assert.equal(await page.textContent('#fd-sel-count'), '2 valgte (1 skjult av filteret)');
  await page.click('#btn-fd-close');
  await page.click('#fd-open-home');
  assert.equal(await page.textContent('#btn-fd-add'), 'Legg til 2 saker');
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_cases')), before);
  await page.click('#btn-fd-clear');
  assert.equal(await page.isVisible('#fd-tl-host'), false);
  await close();
});

e2e('«Legg til N saker» creates the cases directly as Ny and unassigned, and the popup stays open', async () => {
  const { ctx, page, close } = await openApp({ rows: ROWS.concat([row('20241301', 'Ny rad', ['Skip'], '05.01.2027', '10.03.2027')]) });
  await fetchViaBookmarklet(ctx, page);
  await checkRow(page, 1); await checkRow(page, 2);
  await page.click('#btn-fd-add');
  const saved = await page.evaluate(() => cases.slice(1)
    .map((c) => [c.caseNumber, c.dueDate, c.status, c.type, isUnassigned(c)]));
  assert.deepEqual(saved, [['2024 1187', '2027-03-15', 'ny', 'sak', true], ['2024 1203', '2027-04-02', 'ny', 'sak', true]]);
  assert.equal(await page.isVisible('#fd-backdrop.open'), true);
  assert.equal(await page.locator('.fd-exists-pill').count(), 3);
  assert.equal(await page.isDisabled('#btn-fd-add'), true);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  // De er nå vanlige saker i tidslinjen
  await checkRow(page, 4);
  assert.equal(await page.locator('#fd-timeline .tl-bar[data-cn="2024 1187"]').count(), 1);
  assert.equal(await page.locator('#fd-timeline .tl-bar-draft').count(), 1);
  await page.waitForSelector('.save-toast:has-text("2 saker lagt til som ikke fordelt")');
  await close();
});

e2e('a case without a deadline goes to «Flere saker» with a date field; the others are created', async () => {
  const { ctx, page, close } = await openApp({ rows: NODUE });
  await fetchViaBookmarklet(ctx, page);
  assert.match(await page.textContent('.fd-table tbody tr:nth-child(4)'), /Mangler frist/);
  await checkRow(page, 1); await checkRow(page, 4);
  assert.equal(await page.locator('#fd-timeline .tl-bar-draft').count(), 1);
  await page.click('#btn-fd-add');
  await page.waitForSelector('#modal-backdrop.open .bulk-date');
  assert.equal(await page.isVisible('#fd-backdrop.open'), false);
  assert.equal(await page.isChecked('#f-bulk-unassigned'), true);
  assert.equal(await page.locator('.bulk-preview-row').count(), 1);
  assert.equal(await page.evaluate(() => cases.length), 2);
  // Avbryt: saken er fortsatt krysset av
  await page.click('#btn-cancel');
  await page.click('#fd-open-home');
  assert.equal(await page.textContent('#btn-fd-add'), 'Legg til 1 sak');
  await page.click('#btn-fd-add');
  await page.fill('.bulk-date', '20270420');
  assert.equal(await page.inputValue('.bulk-date'), '2027.04.20');
  assert.equal(await page.locator('#modal-timeline .tl-bar-draft').count(), 1);
  await page.click('#btn-save');
  assert.deepEqual(await page.evaluate(() => { const c = cases[2]; return [c.caseNumber, c.dueDate, isUnassigned(c)]; }), ['2024 1300', '2027-04-20', true]);
  await close();
});

e2e('a pasted row without a date gets a date field, also from the calendar', async () => {
  const { page, close } = await openApp();
  await page.click('#btn-home-add');
  await page.fill('#modal-bulk-paste', '20261450\tMed dato\t20.04.2027\n20261451\tUten dato\t');
  assert.equal(await page.locator('.bulk-date').count(), 1);
  assert.equal(await page.isVisible('#modal-bulk-dups'), false); // ingen duplikater, ingen boks
  await page.click('.bulk-preview .dp-trigger, #modal-bulk-preview .dp-trigger');
  await page.click('.dp-popup [data-day="21"]');
  assert.equal(await page.inputValue('.bulk-date'), '2026.12.21');
  await page.click('#btn-save');
  assert.deepEqual(await page.evaluate(() => cases.slice(1).map((c) => c.dueDate)), ['2027-04-20', '2026-12-21']);
  await close();
});

e2e('read-only tab: checking works, adding does not', async () => {
  const { ctx, page, close } = await openApp();
  await fetchViaBookmarklet(ctx, page);
  await page.evaluate(() => { window.isReadOnlyTab = () => true; fdRender(); });
  await checkRow(page, 1);
  assert.equal(await page.locator('#fd-timeline .tl-bar-draft').count(), 1);
  assert.equal(await page.isDisabled('#btn-fd-add'), true);
  await page.evaluate(() => fdAddSelected());
  assert.equal(await page.evaluate(() => cases.length), 1);
  await close();
});

// Ligger bjelken innenfor det synlige feltet når alt står stille (uendret i 500 ms:
// lenger enn animasjonene og ventetiden før et utkast rulles fram)?
async function draftInView(page, cn) {
  const r = await page.evaluate((n) => new Promise((done) => {
    let last = '', since = 0;
    const t0 = performance.now();
    const step = () => {
      const el = document.querySelector('#fd-timeline .tl-bar-draft[data-cn="' + n + '"]');
      const sc = document.getElementById('fd-tl-scroll');
      const d = el && el.getBoundingClientRect(), b = sc.getBoundingClientRect();
      const now = JSON.stringify([d, b, sc.scrollTop, sc.scrollLeft]);
      if (performance.now() - t0 > 6000) { done({ ok: false, moving: true }); return; }
      if (now !== last) { last = now; since = performance.timeOrigin + performance.now(); }
      if (performance.timeOrigin + performance.now() - since < 500) { requestAnimationFrame(step); return; }
      const t = sc.querySelector('.tl-track').getBoundingClientRect();
      done({ ok: !!d && d.top >= b.top && d.bottom <= b.bottom && d.left >= b.left && d.right <= b.right,
        empty: b.bottom - t.bottom > 40 && sc.scrollTop > 0, d, b });
    };
    step();
  }), cn);
  assert.ok(r.ok, cn + ' er utenfor: ' + JSON.stringify(r));
  assert.ok(!r.empty, 'rullet til tomt område: ' + JSON.stringify(r));
}
const iso = (d) => '2027-01-' + String(d).padStart(2, '0');
const MANY = Array.from({ length: 13 }, (_, i) => ({ id: 'm' + i, caseNumber: '2025 ' + (1000 + i), title: 'Egen', status: 'ny',
  dueDate: iso(11 + i), createdAt: '2026-12-01T10:00:00.000Z', history: [] }));
const LONG = Array.from({ length: 30 }, (_, i) => row(String(20250100 + i), 'Sak ' + i, ['Skip'], '05.01.2027',
  i === 0 ? '15.01.2027' : i === 1 ? '15.09.2027' : String(12 + (i % 14)).padStart(2, '0') + '.01.2027'));

e2e('many cases and a low window: a checked draft and a hovered one are always in view; the timeline stays put', async () => {
  const { ctx, page, close } = await openApp({ rows: LONG, cases: MANY, viewport: { width: 1366, height: 650 } });
  await fetchViaBookmarklet(ctx, page);
  await checkRow(page, 1);
  await draftInView(page, '2025 0100');
  await checkRow(page, 2); // september: langt utenfor 3 mnd
  await draftInView(page, '2025 0101');
  // Tabellen ruller, tidslinjen står
  const y = () => page.evaluate(() => document.getElementById('fd-tl-host').getBoundingClientRect().top);
  const y0 = await y();
  await page.evaluate(() => { document.querySelector('.fd-body').scrollTop = 400; });
  assert.ok(await page.evaluate(() => document.querySelector('.fd-body').scrollTop) > 0);
  assert.equal(await y(), y0);
  await page.hover('.fd-table tbody tr:nth-child(1)');
  await draftInView(page, '2025 0100');
  // Samme saker som i «Legg til saker»
  const same = await page.evaluate(() => {
    renderTimeline({ target: 'modal-timeline' });
    const ids = (s) => [...document.querySelectorAll(s + ' .tl-bar')].map((e) => e.dataset.id).sort().join();
    return ids('#fd-timeline') === ids('#modal-timeline');
  });
  assert.equal(same, true);
  await close();
});

e2e('unchecking keeps the horizontal position; a new horizon resets it', async () => {
  const { ctx, page, close } = await openApp({ rows: LONG, cases: MANY });
  await fetchViaBookmarklet(ctx, page);
  await checkRow(page, 1); await checkRow(page, 2);
  await draftInView(page, '2025 0101');
  const left = () => page.evaluate(() => document.getElementById('fd-tl-scroll').scrollLeft);
  const x = await left();
  await page.evaluate(() => { const b = document.querySelector('.fd-check'); b.checked = false; fdToggleRow(b); });
  assert.equal(await left(), x);
  await page.click('#fd-tl-host [data-tl-horizon="180"]');
  assert.notEqual(await left(), x);
  await close();
});

e2e('a new fetch keeps checked cases that are still in the list', async () => {
  const { ctx, page, close } = await openApp();
  await fetchViaBookmarklet(ctx, page);
  await checkRow(page, 1); await checkRow(page, 2);
  await ctx.unroute(SP + '/**');
  await fakeSharePoint(ctx, [ROWS[1], ROWS[2]]);
  await page.click('#btn-fd-close');
  await fetchViaBookmarklet(ctx, page);
  await page.waitForFunction(() => document.querySelectorAll('.fd-table tbody tr').length === 2);
  assert.deepEqual(await page.evaluate(() => Object.keys(_fd.sel)), ['20241203#1']);
  assert.equal(await page.isChecked('.fd-table tbody tr:nth-child(1) .fd-check'), true);
  await close();
});

const cluster = (month) => Array.from({ length: 14 }, (_, i) => ({ id: 'k' + i, caseNumber: '2025 ' + (2000 + i), title: 'Egen',
  status: 'ny', dueDate: '2027-' + month + '-' + String(8 + (i % 4)).padStart(2, '0'), createdAt: '2026-12-01T10:00:00.000Z', history: [] }));
const FAR = [row('20250201', 'Februar', ['Skip'], '05.01.2027', '10.02.2027'), row('20250202', 'September', ['Skip'], '05.01.2027', '15.09.2027'),
  row('20250203', 'Februar 2', ['Skip'], '05.01.2027', '12.02.2027')];
for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 650 }]) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    e2e(`drafts settle in view when the lanes change: ${viewport.width}x${viewport.height}, motion ${reducedMotion}`, async () => {
      const { ctx, page, close } = await openApp({ rows: FAR, cases: cluster('02'), viewport });
      await page.emulateMedia({ reducedMotion });
      await fetchViaBookmarklet(ctx, page);
      const over = async (n) => { await page.hover(`.fd-table tbody tr:nth-child(${n})`); };
      await checkRow(page, 1); await draftInView(page, '2025 0201');
      await checkRow(page, 2); await draftInView(page, '2025 0202');
      await checkRow(page, 3); await draftInView(page, '2025 0203');
      const h0 = await page.evaluate(() => document.getElementById('fd-tl-host').offsetHeight);
      await over(2); await draftInView(page, '2025 0202');
      // Høyden står fast mens du peker, så tabellen ikke flytter seg under musen
      assert.equal(await page.evaluate(() => document.getElementById('fd-tl-host').offsetHeight), h0);
      await over(1); await draftInView(page, '2025 0201');
      await over(2); await draftInView(page, '2025 0202');
      await close();
    });
    e2e(`reopening with a checked case shows it: ${viewport.width}x${viewport.height}, motion ${reducedMotion}`, async () => {
      const { ctx, page, close } = await openApp({ rows: FAR, cases: cluster('06'), viewport });
      await page.emulateMedia({ reducedMotion });
      await fetchViaBookmarklet(ctx, page);
      await checkRow(page, 1); await draftInView(page, '2025 0201');
      await page.click('#btn-fd-close');
      await page.click('#fd-open-home');
      await draftInView(page, '2025 0201');
      await close();
    });
  }
}

e2e('only cases without a draft checked (no deadline, or over a year ahead): the timeline is not scrolled to empty space', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 650 }]) {
    const { ctx, page, close } = await openApp({ cases: cluster('06'), viewport,
      rows: [row('20250301', 'Uten frist', ['Skip'], '05.01.2027', ''), row('20250302', 'Langt fram', ['Skip'], '05.01.2027', '15.06.2028')] });
    await fetchViaBookmarklet(ctx, page);
    for (const n of [1, 2]) {
      await checkRow(page, n);
      const g = await page.evaluate(() => {
        const sc = document.getElementById('fd-tl-scroll');
        const b = sc.getBoundingClientRect(), t = sc.querySelector('.tl-track').getBoundingClientRect();
        return { drafts: sc.querySelectorAll('.tl-bar-draft').length, empty: b.bottom - t.bottom > 40 && sc.scrollTop > 0, shown: t.bottom > b.top };
      });
      assert.equal(g.drafts, 0);
      assert.ok(g.shown && !g.empty, JSON.stringify(g));
      await page.click('#btn-fd-clear');
    }
    await close();
  }
});

for (const [n, viewport] of [[4, { width: 1440, height: 900 }], [4, { width: 1920, height: 1080 }], [8, { width: 1920, height: 1080 }], [30, { width: 1366, height: 650 }]]) {
  e2e(`checking never moves the row under the mouse: ${n} rows, ${viewport.width}x${viewport.height}`, async () => {
    const rows = [FAR[0], FAR[1]].concat(LONG.slice(2, n));
    const { ctx, page, close } = await openApp({ rows, cases: cluster('02'), viewport });
    await fetchViaBookmarklet(ctx, page);
    await page.waitForFunction(() => document.querySelector('.fd-modal').getAnimations().length === 0);
    const y = (i) => page.evaluate((k) => document.querySelector(`.fd-table tbody tr:nth-child(${k})`).getBoundingClientRect().top, i);
    await page.locator('.fd-table tbody tr:nth-child(2) .fd-check').scrollIntoViewIfNeeded();
    const y1 = await y(1);
    await checkRow(page, 1); await draftInView(page, '2025 0201');
    assert.equal(await y(1), y1);
    await page.locator('.fd-table tbody tr:nth-child(2) .fd-check').scrollIntoViewIfNeeded();
    const y2 = await y(2);
    await checkRow(page, 2); await draftInView(page, '2025 0202');
    assert.equal(await y(2), y2);
    // Et klikk til uten å flytte musen treffer samme sak
    await page.mouse.down(); await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => Object.keys(_fd.sel)), ['20250201#1']);
    // Siste valg fjernes mens tabellen er rullet helt ned
    await page.click('#btn-fd-clear');
    await checkRow(page, n);
    await page.evaluate(() => { const b = document.querySelector('.fd-body'); b.scrollTop = b.scrollHeight; });
    const yn = await y(n);
    await checkRow(page, n);
    assert.equal(await page.isVisible('#fd-tl-host'), false);
    assert.ok(Math.abs(await y(n) - yn) <= 1);
    await close();
  });
}
