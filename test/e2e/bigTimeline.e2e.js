'use strict';
// Browser tests: stor visning av Arbeidsplan (⤢).
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { APP_URL, serveApp } = require('./appOrigin'); // http, ikke file:// (se appOrigin.js)
let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
const TODAY = new Date('2026-12-04T09:00:00');
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due, type) => ({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: type || 'sak', duration: type === 'oppdrag' ? 3 : null, caseBuffer: null
});
const FEW = [
  mk('a', '20261235', 'ny', '2027-01-20'),
  mk('b', '20250871', 'ny', '2026-11-25'),            // forfalt
  mk('c', '20240412', 'viderebehandling', '2027-01-10'),
  mk('d', '20231120', 'fristarkiv', '2027-01-30'),
  mk('e', 'OPP-1', 'ny', '2026-12-18', 'oppdrag')
];
// Mange saker med samme frist: mange rader i utsnittet
const MANY = [];
for (let i = 0; i < 30; i++) MANY.push(mk('m' + i, '2025' + String(2000 + i), 'ny', '2027-01-15'));

async function openApp(cases, opts) {
  const ctx = await browser.newContext({ viewport: { width: (opts && opts.width) || 1440, height: (opts && opts.height) || 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // Fast «i dag», så fiksturens datoer ikke driver med kalenderen
  await page.clock.setFixedTime(TODAY);
  await page.goto(APP_URL);
  await page.evaluate((cs) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', cs);
  }, JSON.stringify(cases));
  await page.reload();
  await page.waitForTimeout(200);
  return { page, errors, close: () => ctx.close() };
}
const go = (p, name) => p.evaluate((n) => navigateTo(n), name).then(() => p.waitForTimeout(150));
const isOpen = (p) => p.locator('#big-tl-backdrop').evaluate((el) => el.classList.contains('open'));
async function openBig(page, host) {
  await page.click(host + ' .tl-expand-btn');
  await page.waitForTimeout(200);
}

e2e('AC6: ⤢ står sist i høyregruppen på Hjem og lista, ikke i dialogen', async () => {
  const { page, close } = await openApp(FEW);
  for (const [name, host] of [['hjem', '#home-tl-host'], ['ny', '#cases-tl-host']]) {
    await go(page, name);
    const last = await page.evaluate((h) => {
      const kids = document.querySelectorAll(h + ' .tl-header-right > *');
      return kids[kids.length - 1].className;
    }, host);
    assert.match(last, /tl-expand-btn/, name);
    assert.ok(await page.locator(host + ' .tl-expand-btn').getAttribute('aria-label'), 'har aria-label');
  }
  await page.evaluate(() => openModal());
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#modal-tl-host .tl-expand-btn').count(), 0);
  await close();
});

e2e('AC6: ⤢ åpner stor visning med samme horisont, akse og sakstyper; endringer der rører ikke Hjem', async () => {
  const { page, errors, close } = await openApp(FEW);
  await go(page, 'hjem');
  await page.click('#home-tl-host [data-tl-horizon="180"]');
  await page.click('#home-tl-host .tl-toggle-track');           // uke
  await page.click('#home-tl-host .tl-type-chip[data-type="fristarkiv"]');
  const home = await page.evaluate(() => JSON.parse(JSON.stringify(_tlConfig['home-timeline'])));
  await openBig(page, '#home-tl-host');
  assert.equal(await isOpen(page), true);
  const big = await page.evaluate(() => JSON.parse(JSON.stringify(_tlConfig['big-timeline'])));
  assert.equal(big.horizon, 180);
  assert.equal(big.axisMode, 'week');
  assert.deepEqual([...big.typeFilter].sort(), [...home.typeFilter].sort());
  assert.match(await page.locator('#big-tl-host [data-tl-horizon="180"]').getAttribute('class'), /\bactive\b/);
  assert.equal(await page.locator('#big-timeline .tl-track').count(), 1);
  // valg i stor visning endrer ikke Hjem
  await page.click('#big-tl-host [data-tl-horizon="365"]');
  await page.click('#big-tl-host .tl-type-chip[data-type="oppdrag"]');
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(_tlConfig['home-timeline'])));
  assert.deepEqual(after, home);
  assert.equal(await page.locator('#big-tl-host .tl-plan-ctl').count(), 0, 'ingen «Planlegg» i stor visning');
  assert.deepEqual(errors, []);
  await close();
});

e2e('AC6: fra lista følger stor visning listens sakstyper', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'viderebehandling');
  await openBig(page, '#cases-tl-host');
  const tf = await page.evaluate(() => _tlConfig['big-timeline'].typeFilter.slice().sort());
  assert.deepEqual(tf, ['viderebehandling']);
  await close();
});

e2e('AC6: få saker → radene strekkes til 48 px og hele saksnummeret står i bjelken', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  const h = await page.locator('#big-timeline .tl-bar[data-id="a"]').evaluate((el) => el.getBoundingClientRect().height);
  assert.equal(Math.round(h), 48);
  assert.equal(await page.locator('#big-timeline .tl-bar[data-id="a"] .tl-bar-label').innerText(), '20261235');
  // vanlig tidslinje er uendret
  const hh = await page.locator('#home-timeline .tl-bar[data-id="a"]').evaluate((el) => el.getBoundingClientRect().height);
  assert.ok(hh <= 40, 'Hjem: ' + hh);
  await close();
});

e2e('AC6: mange rader → minst 28 px per rad, og visningen scroller loddrett', async () => {
  const { page, close } = await openApp(MANY);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  const h = await page.locator('#big-timeline .tl-bar').first().evaluate((el) => el.getBoundingClientRect().height);
  assert.equal(Math.round(h), 28);
  const sc = await page.locator('#big-tl-scroll').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, oy: getComputedStyle(el).overflowY }));
  assert.ok(sc.sh > sc.ch, 'høyere enn plassen: ' + sc.sh + ' > ' + sc.ch);
  assert.equal(sc.oy, 'auto');
  await close();
});

e2e('AC6: forfalt, ferie/fridag og milepæler tegnes som i vanlig visning', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await page.click('#home-tl-host .tl-type-chip[data-type="fristarkiv"]');
  const count = (host, sel) => page.locator(host + ' ' + sel).count();
  const sels = ['.tl-bar', '.tl-bar-milestone', '.tl-bar-overdue', '.tl-overdue-band'];
  const before = [];
  for (const s of sels) before.push(await count('#home-timeline', s));
  await openBig(page, '#home-tl-host');
  for (let i = 0; i < sels.length; i++) {
    assert.equal(await count('#big-timeline', sels[i]), before[i], sels[i]);
  }
  assert.ok(before[2] >= 1 && before[3] >= 1, 'testdata har forfalt sak og bånd');
  await close();
});

e2e('AC8: Alt + ← i stor visning lagrer bufferen, og Hjem oppdateres', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.locator('#big-timeline .tl-bar[data-id="a"]').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => cases.find((c) => c.id === 'a').caseBuffer), 1);
  assert.equal(await isOpen(page), true, 'blir stående åpen');
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.closest('#big-timeline') && document.activeElement.dataset.id);
  assert.equal(focused, 'a', 'fokus blir på bjelken i stor visning');
  // Hjem bak følger med
  const homeBar = await page.evaluate(() => {
    const el = document.querySelector('#home-timeline .tl-bar[data-id="a"]');
    return el && el.style.left;
  });
  const bigBar = await page.evaluate(() => document.querySelector('#big-timeline .tl-bar[data-id="a"]').style.left);
  assert.equal(homeBar, bigBar, 'samme plassering på Hjem');
  // Flytting har ingen «Angre» i appen; Alt + → flytter tilbake, som ellers
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(100);
  const buf = await page.evaluate(() => cases.find((c) => c.id === 'a').caseBuffer);
  assert.ok(buf === null || buf === 0, 'tilbake: ' + buf);
  await close();
});

e2e('AC6: lukkes med ✕, Esc og klikk utenfor; klikk på en bjelke åpner saken', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.click('#big-tl-close');
  assert.equal(await isOpen(page), false, '✕');
  await openBig(page, '#home-tl-host');
  await page.keyboard.press('Escape');
  assert.equal(await isOpen(page), false, 'Esc');
  await openBig(page, '#home-tl-host');
  await page.mouse.click(5, 5);
  assert.equal(await isOpen(page), false, 'klikk utenfor');
  await page.click('#home-tl-host .tl-type-chip[data-type="fristarkiv"]');
  await openBig(page, '#home-tl-host');
  await page.click('#big-timeline .tl-bar[data-id="d"]');
  await page.waitForTimeout(150);
  assert.equal(await isOpen(page), false);
  assert.equal(await page.evaluate(() => activePage), 'sak');
  await close();
});

e2e('AC10: ⤢ er sperret mens et «Planlegg»-forslag vises', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await page.evaluate(() => planStart());
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => !!_planPreview), true, 'forslaget vises');
  assert.equal(await page.locator('#home-tl-host .tl-expand-btn').isDisabled(), true);
  await page.evaluate(() => planEnd());
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#home-tl-host .tl-expand-btn').isDisabled(), false);
  await close();
});

e2e('AC9: uten saker åpner stor visning et tomt spor uten feil', async () => {
  const { page, errors, close } = await openApp([]);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  assert.equal(await isOpen(page), true);
  assert.equal(await page.locator('#big-timeline .tl-track').count(), 1);
  assert.equal(await page.locator('#big-timeline .tl-bar').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

e2e('AC11: smalt vindu — stor visning holder seg innenfor vinduet', async () => {
  const { page, close } = await openApp(FEW, { width: 820 });
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  const r = await page.locator('#big-tl-backdrop .modal').evaluate((el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; });
  assert.ok(r.l >= 0 && r.r <= 820 && r.t >= 0 && r.b <= 900, JSON.stringify(r));
  await close();
});

e2e('AC6: forklaringen «Utsatt etter fristen» vises i stor visning som på Hjem', async () => {
  const cs = FEW.map((c) => c.id === 'c' ? Object.assign({}, c, { caseBuffer: -5 }) : c);
  const { page, close } = await openApp(cs);
  await go(page, 'hjem');
  assert.equal(await page.locator('#home-legend-buffer-late').isVisible(), true, 'Hjem viser den');
  await openBig(page, '#home-tl-host');
  assert.equal(await page.locator('#big-legend-buffer-late').isVisible(), true, 'stor visning viser den');
  await close();
});

// «Historikk» (utført arbeid) hører til Hjem: stor visning åpnet fra Hjem viser
// den når den er på der, ellers ikke.
e2e('AC6: Historikk følger med fra Hjem, ikke fra lista', async () => {
  const st = (date, from, to) => ({ type: 'status', date, from, to });
  const cs = FEW.concat([
    Object.assign(mk('h', '26/02210', 'fristarkiv', '2027-02-25'), {
      history: [{ type: 'status', date: '2026-09-01T08:00:00.000Z', from: null, to: 'ny' }, st('2026-11-25T10:00:00.000Z', 'ny', 'fristarkiv')]
    })
  ]);
  const { page, close } = await openApp(cs);
  await go(page, 'hjem');
  const home = await page.locator('#home-timeline .tl-bar-done').count();
  assert.ok(home >= 1, 'Hjem viser utført arbeid');
  await openBig(page, '#home-tl-host');
  assert.equal(await page.locator('#big-timeline .tl-bar-done').count(), home, 'stor visning fra Hjem');
  await page.keyboard.press('Escape');
  // slått av på Hjem → av i stor visning
  await page.click('#home-tl-host .tl-hist-chip');
  await openBig(page, '#home-tl-host');
  assert.equal(await page.locator('#big-timeline .tl-bar-done').count(), 0, 'av på Hjem');
  await page.keyboard.press('Escape');
  await page.click('#home-tl-host .tl-hist-chip');
  await go(page, 'ny');
  await openBig(page, '#cases-tl-host');
  assert.equal(await page.locator('#big-timeline .tl-bar-done').count(), 0, 'fra lista');
  await close();
});

// ── Detaljpanelet ──────────────────────────────────────────────────────────
const detail = (p) => p.locator('#big-tl-detail').innerText();
const popupShown = (p) => p.evaluate(() => getComputedStyle(document.querySelector('.tl-popup')).display !== 'none');

e2e('Panel: oppsummering først, og popupen brukes ikke i stor visning', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  assert.match(await detail(page), /Oppsummering/);
  assert.match(await detail(page), /saker i utsnittet/);
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(600);
  assert.match(await detail(page), /20261235/);
  assert.match(await detail(page), /Sak 20261235/);
  assert.match(await detail(page), /frist/i);
  assert.equal(await popupShown(page), false, 'ingen popup i stor visning');
  await close();
});

e2e('Panel: oppsummeringen kommer tilbake når musen forlater bjelken, og klikk på bjelken åpner saken', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  assert.match(await detail(page), /20261235/);
  assert.equal(await page.locator('#big-tl-detail button:not(.bt-toggle)').count(), 0, 'ingen egen «Åpne sak»-knapp');
  await page.mouse.move(5, 5);
  // Oppsummeringen kommer når musen har stått stille utenfor bjelkene (BIG_TL_LEAVE_GRACE_MS)
  await page.waitForFunction(() => /Oppsummering/.test(document.getElementById('big-tl-detail').innerText));
  await page.click('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(150);
  assert.equal(await isOpen(page), false);
  assert.equal(await page.evaluate(() => activePage), 'sak');
  await close();
});

e2e('Panel: ligger over en annen bjelke på veien, vises den bjelken (ingen feil sak)', async () => {
  const { page, close } = await openApp(MANY.slice(0, 3));
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="m0"]');
  await page.waitForTimeout(250);
  assert.match(await detail(page), /20252000/);
  await page.hover('#big-timeline .tl-bar[data-id="m2"]');
  await page.waitForTimeout(250);
  assert.match(await detail(page), /20252002/);
  await close();
});

e2e('Panel: tegnes ikke på nytt mens musen beveger seg over samme bjelke', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__renders = 0;
    new MutationObserver((m) => { window.__renders += m.length; })
      .observe(document.getElementById('big-tl-detail'), { childList: true });
  });
  const box = await page.locator('#big-timeline .tl-bar[data-id="a"]').boundingBox();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 10 + i * 4, box.y + box.height / 2);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.__renders), 0);
  await close();
});

e2e('Panel: tastaturfokus på en bjelke viser den i panelet', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.focus('#big-timeline .tl-bar[data-id="a"]');
  assert.match(await detail(page), /20261235/);
  assert.equal(await popupShown(page), false);
  await close();
});

e2e('Panel: Fristarkiv viser søkerens frist, Ny viser din frist og saksflyten', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await page.click('#home-tl-host .tl-type-chip[data-type="fristarkiv"]');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="d"]');
  await page.waitForTimeout(300);
  assert.match(await detail(page), /Søkerens frist/);
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  assert.match(await detail(page), /Din frist/);
  assert.equal(await page.locator('#big-tl-detail .trk-mini').count(), 1, 'forløpssporet fra sakslistene');
  await close();
});

e2e('Panel: tittel og notat fra saken vises som tekst, aldri som HTML', async () => {
  const evil = mk('x', '20269999', 'ny', '2027-01-20');
  evil.title = '<img src=x onerror="window.__pwn=1">';
  evil.notes = '<b id="pwn-note">fet</b>';
  const { page, close } = await openApp([evil]);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="x"]');
  await page.waitForTimeout(300);
  assert.match(await detail(page), /<img src=x/);
  assert.match(await detail(page), /<b id="pwn-note">fet<\/b>/);
  assert.equal(await page.locator('#big-tl-detail img, #big-tl-detail b').count(), 0);
  assert.equal(await page.evaluate(() => window.__pwn), undefined);
  await close();
});

e2e('Panel: uten saker står «Ingen saker i utsnittet»', async () => {
  const { page, close } = await openApp([]);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  assert.match(await detail(page), /Ingen saker i utsnittet/);
  await close();
});

e2e('Panel: etter en buffer-endring viser panelet de nye tallene', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  const before = await detail(page);
  await page.focus('#big-timeline .tl-bar[data-id="a"]');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(300);
  assert.notEqual(await detail(page), before);
  assert.match(await detail(page), /planlagt ferdig/i);
  await close();
});

// ── Detaljpanelet: stabilitet (andre gjennomgang) ──────────────────────────
const sizes = (p) => p.evaluate(() => ({
  panel: Math.round(document.getElementById('big-tl-detail').getBoundingClientRect().height),
  scroll: Math.round(document.querySelector('#big-tl-host .tl-scroll-wrap').getBoundingClientRect().height)
}));
// Registrerer hver gang panelet tegnes, og om det viste oppsummeringen
const watchPanel = (p) => p.evaluate(() => {
  window.__seen = [];
  new MutationObserver(() => { window.__seen.push(document.getElementById('big-tl-detail').textContent.includes('Oppsummering')); })
    .observe(document.getElementById('big-tl-detail'), { childList: true });
});
const seen = (p) => p.evaluate(() => window.__seen);
const LONG = Array.from({ length: 40 }, (_, i) => 'Notatlinje ' + (i + 1)).join('\n');

e2e('Panel: fast høyde — langt notat endrer verken panelet eller sporet, og kuttes ved 4 linjer', async () => {
  const long = mk('a', '20261235', 'ny', '2027-01-20'); long.notes = LONG;
  const short = mk('b', '20260001', 'ny', '2027-01-21');
  const { page, close } = await openApp([long, short]);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.waitForTimeout(500); // dialogens åpningsbevegelse må være ferdig før vi måler
  const none = await sizes(page);
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  const withLong = await sizes(page);
  await page.hover('#big-timeline .tl-bar[data-id="b"]');
  await page.waitForTimeout(300);
  const withShort = await sizes(page);
  assert.deepEqual(withLong, none, 'langt notat: samme mål som oppsummeringen');
  assert.deepEqual(withShort, none, 'kort notat: samme mål');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  const noteH = await page.locator('#big-tl-detail .bt-note').evaluate((n) => ({ h: n.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(n).lineHeight) || 20 }));
  assert.ok(noteH.h <= noteH.lh * 4 + 2, 'notatet er høyst 4 linjer: ' + JSON.stringify(noteH));
  await close();
});

e2e('Panel: langt notat gir ikke flimmer når musen flyttes nederst på bjelken', async () => {
  const list = MANY.slice(0, 8).map((c, i) => Object.assign({}, c, { notes: i === 7 ? LONG : '' }));
  const { page, close } = await openApp(list);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="m7"]');
  await page.waitForTimeout(300);
  await watchPanel(page);
  const box = await page.locator('#big-timeline .tl-bar[data-id="m7"]').boundingBox();
  for (let i = 0; i < 14; i++) await page.mouse.move(box.x + 30 + i, box.y + box.height - 3);
  await page.waitForTimeout(150);
  assert.ok(!(await seen(page)).includes(true), 'oppsummeringen blinket inn: ' + JSON.stringify(await seen(page)));
  assert.match(await detail(page), /20252007/);
  await close();
});

e2e('Panel: Tab mellom bjelker viser aldri oppsummeringen imellom', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.focus('#big-timeline .tl-bar[data-id="a"]');
  await watchPanel(page);
  const shown = [];
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Tab');
    shown.push(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest('.tl-bar'))));
  }
  assert.ok(shown.every(Boolean), 'Tab landet på bjelker: ' + shown);
  assert.ok(!(await seen(page)).includes(true), 'oppsummeringen blinket inn: ' + JSON.stringify(await seen(page)));
  await close();
});

e2e('Panel: under drag og etterpå viser panelet saken som flyttes', async () => {
  const { page, close } = await openApp([mk('a', '20261235', 'ny', '2027-01-20')]);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  const box = await page.locator('#big-timeline .tl-bar[data-id="a"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2 - i * 12, box.y + box.height / 2);
  assert.equal(await page.locator('#big-timeline .tl-bar.dragging').count(), 1, 'dra har startet');
  assert.match(await detail(page), /20261235/, 'under dra');
  await page.mouse.up();
  await page.waitForTimeout(300);
  assert.match(await detail(page), /20261235/, 'etter slipp');
  assert.match(await detail(page), /planlagt ferdig/i, 'med den nye bufferen');
  await close();
});

e2e('Panel: bjelken med tastaturfokus blir stående når musen beveger seg over tomt spor', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.focus('#big-timeline .tl-bar[data-id="a"]');
  const view = await page.locator('#big-tl-host .tl-scroll-wrap').boundingBox();
  const box = await page.locator('#big-timeline .tl-track').boundingBox();
  await page.mouse.move(view.x + view.width - 30, box.y + box.height - 6);
  await page.mouse.move(view.x + view.width - 25, box.y + box.height - 6);
  await page.waitForTimeout(100);
  assert.match(await detail(page), /20261235/);
  await close();
});

// ── Detaljpanelet: tredje gjennomgang ──────────────────────────────────────
const overflow = (p) => p.evaluate(() => {
  const h = document.getElementById('big-tl-detail');
  return { scroll: h.scrollHeight, client: h.clientHeight,
    cols: Array.from(h.querySelectorAll('.bt-col, .bt-fields')).map((c) => c.getBoundingClientRect().bottom - h.getBoundingClientRect().bottom) };
});

for (const vp of [{ width: 1024, height: 800 }, { width: 820, height: 900 }, { width: 1440, height: 900 }]) {
  e2e('Panel: ingenting skjules i panelet for saker med buffer og utsettelse (' + vp.width + '×' + vp.height + ')', async () => {
    const buffered = mk('n', '20260100', 'ny', '2027-01-20'); buffered.caseBuffer = 3;
    buffered.notes = 'Linje 1\nLinje 2\nLinje 3\nLinje 4\nLinje 5\nLinje 6';
    const late = mk('v', '20260200', 'viderebehandling', '2027-01-10'); late.caseBuffer = -5;
    const { page, close } = await openApp([buffered, late], vp);
    await go(page, 'hjem');
    await page.click('#home-tl-host .tl-type-chip[data-type="viderebehandling"]');
    await openBig(page, '#home-tl-host');
    await page.waitForTimeout(500);
    for (const id of ['n', 'v']) {
      await page.hover('#big-timeline .tl-bar[data-id="' + id + '"]');
      await page.waitForTimeout(300);
      const o = await overflow(page);
      assert.ok(o.scroll <= o.client, id + ': innholdet er høyere enn panelet ' + JSON.stringify(o));
      assert.ok(o.cols.every((d) => d <= 1), id + ': en kolonne går utenfor panelet ' + JSON.stringify(o));
      const txt = await detail(page);
      assert.match(txt, /belegget/, id + ': Belegg-linjen er med');
    }
    await close();
  });
}


// ── Detaljpanelet uten ▾: ingen knapp, og Tab ut av bjelkene gir oppsummeringen ──
e2e('Panel: ingen knapper i panelet (ingen ▾), og Tab ut av bjelkene gir oppsummeringen', async () => {
  const { page, close } = await openApp([mk('a', '20261235', 'ny', '2027-01-20')]);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  assert.equal(await page.locator('#big-tl-detail button').count(), 0);
  await page.focus('#big-timeline .tl-bar[data-id="a"]');
  assert.match(await detail(page), /20261235/);
  assert.equal(await page.locator('#big-tl-detail button').count(), 0);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.tl-bar')), false);
  assert.match(await detail(page), /Oppsummering/);
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_big_tl_detail_collapsed')), null, 'ingen lagret innstilling lenger');
  await close();
});

e2e('Panel: klikk og hover etter hverandre gir ingen feil og viser bjelken', async () => {
  const { page, errors, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.focus('#big-timeline .tl-bar[data-id="a"]');
  await page.mouse.click(5, 5); // klikk utenfor lukker; åpne igjen
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  await page.hover('#big-timeline .tl-bar[data-id="e"]');
  await page.waitForTimeout(300);
  assert.match(await detail(page), /OPP-1/);
  assert.deepEqual(errors, []);
  await close();
});

for (const vp of [{ width: 820, height: 900 }, { width: 1024, height: 800 }, { width: 1440, height: 900 }]) {
  e2e('Panel: verste tilfelle (prioritet, ikke fordelt, buffer, langt notat og tittel) skjuler ingenting (' + vp.width + '×' + vp.height + ')', async () => {
    const worst = mk('w', '20260300', 'ny', '2027-01-20');
    worst.hasPriority = true; worst.unassigned = true; worst.caseBuffer = 3;
    worst.title = 'En veldig lang tittel som går over flere ord og som aldri passer på én linje i panelet '.repeat(2);
    worst.notes = 'Linje 1\nLinje 2\nLinje 3\nLinje 4\nLinje 5\nLinje 6';
    const { page, close } = await openApp([worst], vp);
    await go(page, 'hjem');
    await openBig(page, '#home-tl-host');
    await page.waitForTimeout(500);
    await page.hover('#big-timeline .tl-bar[data-id="w"]');
    await page.waitForTimeout(300);
    const o = await page.evaluate(() => {
      const h = document.getElementById('big-tl-detail'), hb = h.getBoundingClientRect().bottom;
      const kids = Array.from(h.querySelectorAll('.bt-hint, .bt-field, .bt-note, .bt-owner, .bt-cn'));
      return { scroll: h.scrollHeight, client: h.clientHeight, hints: h.querySelectorAll('.bt-hint').length,
        over: kids.map((k) => Math.round(k.getBoundingClientRect().bottom - hb)).filter((d) => d > 0) };
    });
    // «Ikke fordelt ennå» står som grunn i Belegg-feltet, ikke også som hint
    assert.ok(o.hints >= 2, 'flere hint: ' + JSON.stringify(o));
    assert.match(await detail(page), /ikke fordelt ennå/i, 'grunnen står i Belegg');
    assert.ok(o.scroll <= o.client, 'innholdet er høyere enn panelet ' + JSON.stringify(o));
    assert.deepEqual(o.over, [], 'noe går utenfor panelet ' + JSON.stringify(o));
    await close();
  });
}

// ── Runde 5: lave skjermer, og panelet skrives ikke på nytt uten endring ───
for (const vp of [{ width: 1024, height: 600 }, { width: 1366, height: 650 }]) {
  e2e('Panel: på lav skjerm blir sporet brukbart, panelet ruller, og høyden er den samme (' + vp.width + '×' + vp.height + ')', async () => {
    const worst = mk('w', '20260300', 'ny', '2027-01-20');
    worst.hasPriority = true; worst.unassigned = true; worst.caseBuffer = 3;
    worst.notes = 'Linje 1\nLinje 2\nLinje 3\nLinje 4\nLinje 5\nLinje 6';
    const { page, close } = await openApp([worst], vp);
    await go(page, 'hjem');
    await openBig(page, '#home-tl-host');
    await page.waitForTimeout(500);
    const track = () => page.evaluate(() => document.querySelector('#big-tl-host .tl-scroll-wrap').getBoundingClientRect().height);
    const panelH = () => page.evaluate(() => document.getElementById('big-tl-detail').getBoundingClientRect().height);
    const h0 = await panelH(), t0 = await track();
    assert.ok(t0 >= 150, 'sporet er for lavt: ' + t0);
    await page.hover('#big-timeline .tl-bar[data-id="w"]');
    await page.waitForTimeout(300);
    assert.equal(await panelH(), h0, 'panelet endrer høyde');
    assert.equal(await track(), t0, 'sporet flytter seg');
    // siste hint kan nås ved å rulle i panelet
    const reach = await page.evaluate(() => {
      const h = document.getElementById('big-tl-detail'); h.scrollTop = h.scrollHeight;
      const last = Array.from(h.querySelectorAll('.bt-hint')).pop();
      return last.getBoundingClientRect().bottom <= h.getBoundingClientRect().bottom + 1;
    });
    assert.ok(reach, 'siste hint nås ikke');
    await close();
  });
}

e2e('Panel: en ny tegning av sporet skriver ikke panelet på nytt når innholdet er likt', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  const n = await page.evaluate(() => new Promise((res) => {
    let k = 0;
    const mo = new MutationObserver((m) => { k += m.length; });
    mo.observe(document.getElementById('big-tl-detail'), { childList: true, subtree: true, characterData: true });
    renderTimeline({ target: 'big-timeline' });
    setTimeout(() => { mo.disconnect(); res(k); }, 100);
  }));
  assert.equal(n, 0, 'panelet ble skrevet på nytt');
  await close();
});

e2e('Panel: Tab bort fra bjelkene mens musen står på en bjelke viser den bjelken, ikke oppsummeringen', async () => {
  const { page, close } = await openApp(FEW);
  await go(page, 'hjem');
  await openBig(page, '#home-tl-host');
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForTimeout(300);
  await page.focus('#big-timeline .tl-bar[data-id="b"]');
  await page.evaluate(() => document.activeElement.blur()); // fokus forlater bjelkene
  await page.waitForTimeout(150);
  assert.match(await detail(page), /20261235/, 'musen står fortsatt på bjelke a');
  await close();
});
