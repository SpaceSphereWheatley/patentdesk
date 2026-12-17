'use strict';
// Browser tests: detaljpanelet i stor visning (⤢) følger den ekte pekeren —
// musen kan gå fra en bjelke over på panelet (som da kan rulles), og det
// musen hviler på (utført-bjelke, forfalt-bånd, ferie, rød dag) vises også når
// tastaturfokus forlater bjelkene. Begge oppsettene: Pakket og Én per linje.
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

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

const mk = (id, n, status, due, extra) => Object.assign({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z',
  history: [{ type: 'status', date: '2026-09-01T08:00:00.000Z', from: null, to: 'ny' }],
  type: 'sak', duration: null, caseBuffer: null
}, extra || {});
const LAYOUTS = ['pakket', 'rows'];

async function openBigApp(cases, layout, vp, extraStore) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(TODAY);
  await page.goto(APP_URL);
  await page.evaluate((a) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', a.cs);
    Object.keys(a.extra || {}).forEach((k) => localStorage.setItem(k, a.extra[k]));
  }, { cs: JSON.stringify(cases), extra: extraStore });
  await page.reload();
  await page.waitForFunction(() => typeof navigateTo === 'function' && !!document.querySelector('#home-timeline .tl-track'));
  await page.evaluate(() => { _tlConfig['home-timeline'].typeFilter = ['ny', 'fristarkiv', 'viderebehandling', 'oppdrag', 'op']; renderTimeline({ target: 'home-timeline' }); });
  await page.click('#home-tl-host .tl-expand-btn');
  await page.waitForFunction(() => document.getElementById('big-tl-backdrop').classList.contains('open') && !!document.querySelector('#big-timeline .tl-bar'));
  if (layout === 'rows') {
    await page.click('#big-tl-host .tl-layout-toggle');
    await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  }
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.modal-tl-big')).transform === 'none' && getComputedStyle(document.getElementById('big-tl-backdrop')).opacity === '1');
  return { page, errors, close: () => ctx.close() };
}
const detail = (p) => p.locator('#big-tl-detail').innerText();

// Et punkt (vinduskoordinat) der selector er øverste element, i synlig del av sporet
function pointOn(page, selector) {
  return page.evaluate((sel) => {
    const sc = document.getElementById('big-tl-scroll').getBoundingClientRect();
    const lbl = document.querySelector('#big-timeline .tl-rowlbls') ? 160 + 28 : 0;
    for (let y = sc.top + 2; y < sc.bottom - 2; y += 3) {
      for (let x = sc.left + lbl + 4; x < sc.right - 4; x += 3) {
        const t = document.elementFromPoint(x, y);
        if (t && t.closest && t.closest(sel)) return { x, y };
      }
    }
    return null;
  }, selector);
}

// Mange hint og et langt notat: panelet er for lavt til alt på 1024×600
const WORST = mk('w', '20260300', 'ny', '2027-01-20', {
  hasPriority: true, unassigned: true, caseBuffer: 3, notes: 'Linje 1\nLinje 2\nLinje 3\nLinje 4\nLinje 5\nLinje 6'
});

for (const layout of LAYOUTS) {
  e2e('Panel (' + layout + '): musen kan gå fra bjelken over på panelet, som beholder saken og kan rulles; ut av panelet kommer oppsummeringen', async () => {
    const { page, errors, close } = await openBigApp([WORST], layout, { width: 1024, height: 600 });
    const bar = await pointOn(page, '#big-timeline .tl-bar[data-id="w"]');
    assert.ok(bar, 'fant bjelken');
    await page.mouse.move(bar.x, bar.y);
    await page.waitForFunction(() => /20260300/.test(document.getElementById('big-tl-detail').innerText));
    const box = await page.locator('#big-tl-detail').boundingBox();
    const metrics = await page.evaluate(() => { const h = document.getElementById('big-tl-detail'); return { sh: h.scrollHeight, ch: h.clientHeight }; });
    assert.ok(metrics.sh > metrics.ch, 'panelet må kunne rulles på et lavt vindu: ' + JSON.stringify(metrics));
    // Fra bjelken ned på panelet i små steg, over tomt spor og forklaringen
    // som en ekte peker (ekte pekerbevegelse, ikke scrollTop fra skript)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
    assert.match(await detail(page), /20260300/, 'saken står igjen på panelet');
    await page.mouse.wheel(0, 400);
    await page.waitForFunction(() => document.getElementById('big-tl-detail').scrollTop > 0);
    assert.match(await detail(page), /20260300/, 'saken står igjen etter rulling');
    const reach = await page.evaluate(() => {
      const h = document.getElementById('big-tl-detail');
      const last = Array.from(h.querySelectorAll('.bt-hint')).pop();
      return last.getBoundingClientRect().bottom <= h.getBoundingClientRect().bottom + 1;
    });
    assert.ok(reach, 'siste hint nås med musen');
    // Ut av panelet (utenfor sporet): panelet slipper saken
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => /Oppsummering/.test(document.getElementById('big-tl-detail').innerText));
    assert.doesNotMatch(await detail(page), /20260300/);
    assert.deepEqual(errors, []);
    await close();
  });

  e2e('Panel (' + layout + '): fra panelet rett tilbake til bjelken viser bjelken, og fra bjelken til tomt spor oppsummeringen som før', async () => {
    const { page, close } = await openBigApp([WORST], layout, { width: 1024, height: 600 });
    const bar = await pointOn(page, '#big-timeline .tl-bar[data-id="w"]');
    await page.mouse.move(bar.x, bar.y);
    await page.waitForFunction(() => /20260300/.test(document.getElementById('big-tl-detail').innerText));
    const box = await page.locator('#big-tl-detail').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.move(bar.x, bar.y);
    await page.waitForFunction(() => /20260300/.test(document.getElementById('big-tl-detail').innerText));
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => /Oppsummering/.test(document.getElementById('big-tl-detail').innerText));
    await close();
  });
}

for (const layout of LAYOUTS) {
  e2e('Panel (' + layout + '): musen blir liggende på tomt spor — oppsummeringen kommer etter et øyeblikk, ikke med en gang', async () => {
    const { page, close } = await openBigApp([WORST], layout, { width: 1024, height: 600 });
    const bar = await pointOn(page, '#big-timeline .tl-bar[data-id="w"]');
    await page.mouse.move(bar.x, bar.y);
    await page.waitForFunction(() => /20260300/.test(document.getElementById('big-tl-detail').innerText));
    const empty = await page.evaluate(() => {
      const sc = document.getElementById('big-tl-scroll').getBoundingClientRect();
      for (let y = sc.bottom - 4; y > sc.top; y -= 3) {
        const x = sc.right - 40, t = document.elementFromPoint(x, y);
        if (t && t.closest('#big-timeline') && !t.closest('.tl-bar, .tl-overdue-band, .tl-bar-vacation, .tl-holiday')) return { x, y };
      }
      return null;
    });
    assert.ok(empty, 'fant tomt spor');
    await page.mouse.move(empty.x, empty.y);
    assert.match(await detail(page), /20260300/, 'saken står like etter at musen forlot bjelken');
    await page.waitForFunction(() => /Oppsummering/.test(document.getElementById('big-tl-detail').innerText));
    await close();
  });

  e2e('Panel (' + layout + '): fokus forlater bjelken mens musen er på panelet — panelet beholder saken til musen forlater det', async () => {
    const { page, close } = await openBigApp([WORST], layout, { width: 1024, height: 600 });
    await page.focus('#big-timeline .tl-bar[data-id="w"]');
    await page.waitForFunction(() => /20260300/.test(document.getElementById('big-tl-detail').innerText));
    const box = await page.locator('#big-tl-detail').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
    await page.evaluate(() => document.activeElement.blur());
    assert.match(await detail(page), /20260300/, 'panelet som leses, byttes ikke ut');
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => /Oppsummering/.test(document.getElementById('big-tl-detail').innerText));
    await close();
  });
}

// En rolig musebane: n steg med ms millisekunder mellom (tiden er selve inndata her)
async function slowMove(page, from, to, n, ms) {
  for (let i = 1; i <= n; i++) {
    await page.mouse.move(from.x + (to.x - from.x) * i / n, from.y + (to.y - from.y) * i / n);
    await new Promise((r) => setTimeout(r, ms));
  }
}

for (const layout of LAYOUTS) {
  e2e('Panel (' + layout + '): rolig bevegelse fra bjelken til panelet (over 0,6 s) beholder saken', async () => {
    const { page, close } = await openBigApp([WORST], layout, { width: 1024, height: 600 });
    const bar = await pointOn(page, '#big-timeline .tl-bar[data-id="w"]');
    await page.mouse.move(bar.x, bar.y);
    await page.waitForFunction(() => /20260300/.test(document.getElementById('big-tl-detail').innerText));
    const box = await page.locator('#big-tl-detail').boundingBox();
    const t0 = Date.now();
    await slowMove(page, bar, { x: bar.x, y: box.y + box.height / 2 }, 20, 40);
    assert.ok(Date.now() - t0 > 700, 'banen tok lenger enn ventetiden');
    assert.match(await detail(page), /20260300/, 'saken står igjen på panelet');
    await close();
  });
}

e2e('Panel (rows): musen farer over andre saker på vei til panelet — panelet beholder saken den startet på', async () => {
  const many = [mk('top', '20261000', 'ny', '2027-01-08')];
  for (let i = 1; i <= 11; i++) many.push(mk('c' + i, String(20261000 + i), 'ny', '2027-01-' + String(8 + i).padStart(2, '0')));
  const { page, close } = await openBigApp(many, 'rows', { width: 1024, height: 600 });
  const bar = await pointOn(page, '#big-timeline .tl-bar[data-id="top"]');
  await page.mouse.move(bar.x, bar.y);
  await page.waitForFunction(() => /20261000/.test(document.getElementById('big-tl-detail').innerText));
  const box = await page.locator('#big-tl-detail').boundingBox();
  // Rett ned: krysser bjelkene i radene under (de ligger senere i tid, men samme x)
  const crosses = await page.evaluate((x) => {
    const sc = document.getElementById('big-tl-scroll').getBoundingClientRect();
    const ids = new Set();
    for (let y = sc.top; y < sc.bottom; y += 4) {
      const t = document.elementFromPoint(x, y);
      const b = t && t.closest && t.closest('.tl-bar');
      if (b) ids.add(b.dataset.id);
    }
    return ids.size;
  }, bar.x);
  // Tiden styres av testen (falsk klokke), så maskinens fart ikke avgjør hvor
  // lenge musen ligger på hver bjelke: 15 ms mellom hvert steg
  await page.clock.install({ time: TODAY });
  await page.clock.pauseAt(new Date(TODAY.getTime() + 1000));
  const to = { x: bar.x, y: box.y + box.height / 2 };
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(bar.x + (to.x - bar.x) * i / 20, bar.y + (to.y - bar.y) * i / 20);
    await page.clock.runFor(15);
  }
  assert.ok(crosses >= 2, 'banen krysser andre bjelker: ' + crosses);
  assert.match(await detail(page), /20261000/, 'saken den startet på står igjen (krysset ' + crosses + ' bjelker)');
  // Blir musen liggende på en bjelke, tar den over som før
  const other = await pointOn(page, '#big-timeline .tl-bar[data-id="c3"]');
  await page.mouse.move(other.x, other.y);
  await page.clock.runFor(200);
  await page.waitForFunction(() => /20261003/.test(document.getElementById('big-tl-detail').innerText));
  await close();
});

// Det panelet kan beskrive under pekeren — også når tastaturfokus forlater bjelkene
const HOVER_CASES = [
  mk('a', '20261235', 'ny', '2027-01-20'),
  mk('b', '20250871', 'ny', '2026-11-25'),                       // forfalt: bånd
  mk('h', '26/02210', 'fristarkiv', '2027-02-25', {               // utført arbeid
    history: [{ type: 'status', date: '2026-09-01T08:00:00.000Z', from: null, to: 'ny' },
      { type: 'status', date: '2026-11-25T10:00:00.000Z', from: 'ny', to: 'fristarkiv' }]
  })
];
const VAC = JSON.stringify([{ from: '2027-01-04', to: '2027-01-08', label: 'Skiferie' }]);
const TARGETS = [
  { name: 'utført-bjelke', sel: '#big-timeline .tl-bar-done', expect: /26\/02210/ },
  { name: 'forfalt-bånd', sel: '#big-timeline .tl-overdue-band', expect: /20250871/ },
  { name: 'ferie', sel: '#big-timeline .tl-bar-vacation', expect: /Skiferie/ },
  { name: 'rød dag', sel: '#big-timeline .tl-holiday', expect: null }
];
for (const layout of LAYOUTS) {
  for (const tg of TARGETS) {
    e2e('Panel (' + layout + '): ' + tg.name + ' under pekeren vises også etter at tastaturfokus forlater bjelkene', async () => {
      const { page, errors, close } = await openBigApp(HOVER_CASES, layout, { width: 1280, height: 900 }, { pt_vacations: VAC });
      // Litt tilbake i tid: i «Én per linje» skjuler etikettkolonnen starten av sporet
      await page.evaluate(() => { const sc = document.getElementById('big-tl-scroll'); sc.scrollLeft = Math.max(0, sc.scrollLeft - 250); });
      const pt = await pointOn(page, tg.sel);
      assert.ok(pt, 'fant ' + tg.name + ' i synlig del av sporet');
      await page.mouse.move(pt.x, pt.y);
      await page.waitForFunction(() => !/Oppsummering/.test(document.getElementById('big-tl-detail').innerText));
      const shown = await detail(page);
      if (tg.expect) assert.match(shown, tg.expect);
      // Tastaturfokus på en annen bjelke, så ut av bjelkene mens musen hviler
      await page.evaluate(() => document.querySelector('#big-timeline .tl-bar[data-id="a"]').focus());
      await page.waitForFunction(() => /20261235/.test(document.getElementById('big-tl-detail').innerText));
      await page.evaluate(() => document.activeElement.blur());
      await page.waitForFunction((s) => document.getElementById('big-tl-detail').innerText === s, shown);
      assert.doesNotMatch(await detail(page), /Oppsummering/);
      assert.deepEqual(errors, []);
      await close();
    });
  }
}
