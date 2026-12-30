'use strict';
// Browser tests for bevegelse når krav arver, mothold flyttes og en sak får ny
// frist (v4.155.0). NOT part of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/listMotion.e2e.js
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');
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

const TRI = (n, f) => '#sak-claims-tbody .sak-tri-btn[data-claim="' + n + '"][data-field="' + f + '"]';
// Logger hvert element som får lyset, så en rask animasjon ikke kan glippe
const watchLight = (page) => page.evaluate(() => {
  window._lit = [];
  new MutationObserver((ms) => ms.forEach((m) => {
    if (!m.target.classList.contains('cascade-lit') || /cascade-lit/.test(m.oldValue || '')) return;
    const b = m.target.querySelector('.sak-tri-btn');
    window._lit.push(b ? b.dataset.claim + b.dataset.field : 'tre' + m.target.dataset.ktNum);
  })).observe(document.getElementById('view-sak'), { attributes: true, attributeOldValue: true, subtree: true, attributeFilter: ['class'] });
});
const lit = (page) => page.evaluate(() => window._lit.splice(0));

e2e('krav som arver, lyser; kravet selv og andre står stille, og fokus blir', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await watchLight(page);
  // Krav 6 er selvstendig; 7–11 avhenger av 6, og 12 av 11
  await page.focus(TRI(6, 'novelty'));
  await page.click(TRI(6, 'novelty'));
  assert.deepEqual((await lit(page)).sort(), [7, 8, 9, 10, 11, 12].map((n) => n + 'novelty').sort());
  assert.ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), TRI(6, 'novelty')));
  await page.click(TRI(6, 'inventive'));
  const second = await lit(page);
  assert.ok(second.includes('7inventive') && second.includes('tre12') && !second.includes('tre6'), second.join());
  assert.equal(second.filter((x) => /novelty/.test(x)).length, 0, 'gamle lys er borte');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.cascade-lit')).animationDuration), '0.6s');
  await page.waitForFunction(() => !document.querySelector('.cascade-lit'));
  await close();
});

e2e('redusert bevegelse: ingen lys', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchLight(page);
  await page.click(TRI(6, 'novelty'));
  assert.equal((await page.locator(TRI(7, 'novelty')).textContent()).trim(), '✓');
  assert.deepEqual(await lit(page), []);
  await close();
});

const MH = '#sak-docs-mothold';
const watchSlides = (page) => page.evaluate(() => {
  window._slides = [];
  const real = Element.prototype.animate;
  Element.prototype.animate = function(frames, opts) {
    if (frames[0].transform) window._slides.push({ k: this.dataset.id || this.dataset.idx, d: parseFloat(frames[0].transform.slice(11)) });
    return real.call(this, frames, opts);
  };
});
const slides = (page) => page.evaluate(() => window._slides.splice(0));

e2e('mothold: Alt + pil lar begge radene gli, dra bare den andre', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await watchSlides(page);
  await page.focus(MH + ' .mh-grip[data-idx="0"]');
  await page.keyboard.press('Alt+ArrowDown');
  const a = await slides(page);
  assert.deepEqual(a.map((x) => x.k), ['0', '1']);
  assert.ok(a[0].d > 0 && a[1].d < 0, JSON.stringify(a));
  // Playwright ruller siden selv når målet beveger seg: vent til radene har glidd ferdig
  await page.waitForFunction((sel) => !Array.from(document.querySelectorAll(sel)).some((r) => r.getAnimations().length), MH + ' .mh-row');
  await page.dragAndDrop(MH + ' .mh-grip[data-idx="1"]', MH + ' .mh-row[data-idx="0"]', { targetPosition: { x: 40, y: 2 } });
  assert.deepEqual((await slides(page)).map((x) => x.k), ['1']);
  await close();
});

e2e('raden som flyttes med tastaturet, ender i synsfeltet, og kan dras mens den glir', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(MH + ' .mh-grip[data-idx="0"]');
  await page.evaluate((s) => window.scrollBy(0, document.querySelector(s).getBoundingClientRect().bottom - innerHeight + 5), MH + ' .mh-row');
  await page.keyboard.press('Alt+ArrowDown');
  // Hold glidet nær slutten, så testen ikke avhenger av farten på maskinen
  const p = await page.evaluate((sel) => {
    const rows = Array.from(document.querySelectorAll(sel + ' .mh-row'));
    const anims = rows.flatMap((r) => r.getAnimations());
    anims.forEach((a) => { a.pause(); a.currentTime = 160; });
    const g = document.activeElement.getBoundingClientRect(), t = rows[0].getBoundingClientRect();
    return { n: anims.length, idx: document.activeElement.dataset.idx, x: g.left + g.width / 2, y: g.top + g.height / 2, top: t.top, h: innerHeight };
  }, MH);
  assert.equal(p.n, 2);
  assert.equal(p.idx, '1');
  assert.ok(p.y > 0 && p.y < p.h, 'håndtaket er i synsfeltet: ' + JSON.stringify(p));
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 20, p.y - 30, { steps: 4 });
  await page.mouse.move(p.x + 20, p.top + 5, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => /D2 er nå D1/.test(document.querySelector('#undo-toast').textContent));
  await close();
});

// 40 Ny-saker med stigende frist, lista «Ny» åpen
async function openList(media) {
  const s = await h.openCase(browser, 1280);
  if (media) await s.page.emulateMedia({ reducedMotion: media });
  await s.page.evaluate(() => {
    const base = cases[0];
    for (let i = 0; i < 40; i++) {
      const c = JSON.parse(JSON.stringify(base));
      c.id = 'x' + i; c.caseNumber = '2026' + (1000 + i); c.title = 'Sak ' + i;
      c.dueDate = '2090-' + String(1 + Math.floor(i / 4)).padStart(2, '0') + '-' + (10 + (i % 4) * 4);
      cases.push(c);
    }
    saveCases();
    navigateTo('ny');
  });
  await s.page.waitForFunction(() => document.querySelectorAll('#case-list .case-card').length === 41);
  await watchSlides(s.page);
  return s;
}
// Den ekte veien: dialogen «Rediger sak» og «Lagre»
async function saveDue(page, id, due, field) {
  await page.evaluate((x) => openModal(cases.find((c) => c.id === x)), id);
  await page.waitForSelector('#modal-backdrop.open');
  await page.evaluate(([d, f]) => {
    document.getElementById(f).value = d;
    document.querySelector('#modal-backdrop.open button.btn-primary').click();
  }, [due, field || 'f-due-date']);
  await page.waitForFunction(() => !document.querySelector('.modal-backdrop.open'));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
const state = (page, id) => page.evaluate((x) => {
  const n = document.querySelector('.move-notice:not(.toast-leaving) span');
  return { y: window.scrollY, notice: n && n.textContent, glow: document.querySelector('.case-card[data-id="' + x + '"]').classList.contains('case-due-changed') };
}, id);

e2e('ny synlig plass: raden glir og lyser etter «Lagre» i Rediger sak', async () => {
  const { page, close } = await openList();
  await saveDue(page, 'x0', '2090.01.19');
  assert.deepEqual(await state(page, 'x0'), { y: 0, notice: null, glow: true });
  const s = await slides(page);
  assert.deepEqual(s.map((x) => x.k).sort(), ['x0', 'x1', 'x2']);
  assert.ok(s.find((x) => x.k === 'x0').d < 0 && s.find((x) => x.k === 'x1').d > 0);
  await close();
});

e2e('ny plass utenfor synsfeltet: varsel uten rulling, og «Vis» viser og fokuserer raden', async () => {
  const { page, close } = await openList();
  await saveDue(page, 'x0', '2090.12.30');
  const st = await state(page, 'x0');
  assert.equal(st.y, 0);
  assert.equal(st.notice, '20261000 er flyttet ned i lista');
  assert.ok(!(await slides(page)).some((x) => x.k === 'x0'));
  await page.click('.move-notice button');
  const r = await page.evaluate(() => {
    const el = document.activeElement, b = el.getBoundingClientRect(), v = caseListBounds();
    return { id: el.dataset.id, visible: rowFullyInView(b.top, b.height, v.top, v.bottom), glow: el.classList.contains('case-due-changed'), tab0: document.querySelectorAll('#case-list .case-card[tabindex="0"]').length };
  });
  assert.deepEqual(r, { id: 'x0', visible: true, glow: true, tab0: 1 });
  await page.waitForFunction(() => !document.querySelector('.move-notice') && !document.querySelector('.case-ghost'));
  // Opp igjen, mens du står nederst
  const y = await page.evaluate(() => window.scrollY);
  await saveDue(page, 'x0', '2090.01.02');
  const up = await state(page, 'x0');
  assert.equal(up.notice, '20261000 er flyttet opp i lista');
  assert.equal(up.y, y, 'siden ruller ikke av seg selv');
  await page.evaluate(() => navigateTo('hjem'));
  await page.waitForFunction(() => !document.querySelector('.move-notice'));
  await close();
});

e2e('en plass bak Arbeidsplan regnes som skjult', async () => {
  const { page, close } = await openList();
  const due = await page.evaluate(() => {
    const dock = document.getElementById('cases-tl-dock').getBoundingClientRect().top;
    const el = Array.from(document.querySelectorAll('#case-list .case-card')).find((k) => k.getBoundingClientRect().top > dock + 4);
    if (el.getBoundingClientRect().bottom > innerHeight) throw new Error('raden må ligge bak feltet, ikke under vinduet');
    return cases.find((c) => c.id === el.dataset.id).dueDate;
  });
  await saveDue(page, 'x0', due.replace(/-/g, '.'));
  assert.match((await state(page, 'x0')).notice, /ned i lista/);
  await close();
});

e2e('redusert bevegelse: ingen glid eller lys, men varselet kommer', async () => {
  const { page, close } = await openList('reduce');
  await saveDue(page, 'x0', '2090.12.30');
  assert.deepEqual(await state(page, 'x0'), { y: 0, notice: '20261000 er flyttet ned i lista', glow: false });
  assert.deepEqual(await slides(page), []);
  assert.equal(await page.locator('.case-ghost').count(), 0);
  await close();
});

e2e('samme plass, filtrering og endring utenfra gir ingen glid eller varsel', async () => {
  const { page, close } = await openList();
  await saveDue(page, 'x1', '2090.01.13');
  assert.deepEqual(await slides(page), []);
  await page.evaluate(() => { cases.find((c) => c.id === 'x0').dueDate = '2090-12-30'; render(); });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.deepEqual(await slides(page), []);
  assert.equal((await state(page, 'x0')).notice, null);
  await saveDue(page, 'x2', '2090.12.30');
  assert.ok((await state(page, 'x2')).notice);
  await page.fill('#tag-filter-input', 'Sak 2');
  await page.waitForFunction(() => !document.querySelector('.move-notice'));
  await close();
});

e2e('varselet står i 10 s og pauser under musen', async () => {
  const { page, close } = await openList();
  await page.evaluate(() => {
    const real = window.toastTimer; window._ms = [];
    window.toastTimer = (ms, done) => { const t = real(ms, done); window._ms.push(ms); window._timer = t; ['pause', 'resume'].forEach((k) => { const f = t[k]; t[k] = () => { window._last = k; f(); }; }); return t; };
  });
  await saveDue(page, 'x0', '2090.12.30');
  assert.deepEqual(await page.evaluate(() => window._ms), [10000]);
  await page.hover('.move-notice');
  assert.equal(await page.evaluate(() => window._last), 'pause');
  await page.mouse.move(400, 300);
  assert.equal(await page.evaluate(() => window._last), 'resume');
  await close();
});

e2e('ny frist og et statusbytte som avbrytes: varselet kommer når dialogen lukkes', async () => {
  const { page, close } = await openList();
  await page.evaluate(() => openModal(cases.find((c) => c.id === 'x0')));
  await page.waitForSelector('#modal-backdrop.open');
  await page.evaluate(() => {
    document.getElementById('f-due-date').value = '2090.12.30';
    document.querySelector('input[name="status"][value="fristarkiv"]').click();
    document.getElementById('btn-save').click();
  });
  await page.waitForFunction(() => { const b = document.querySelector('.modal-backdrop.open'); return b && b.id !== 'modal-backdrop'; });
  await page.waitForTimeout(250);
  assert.equal((await state(page, 'x0')).notice, null, 'ikke bak dialogen');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !!document.querySelector('.move-notice'));
  assert.equal(await page.evaluate(() => cases.find((c) => c.id === 'x0').status), 'ny');
  assert.equal((await state(page, 'x0')).notice, '20261000 er flyttet ned i lista');
  await close();
});

const KINDS = [
  ['fristarkiv', 'f-due-date', { status: 'fristarkiv' }],
  ['viderebehandling', 'f-due-date', { status: 'viderebehandling' }],
  ['oppdrag', 'f-due-date-op', { type: 'oppdrag', duration: 3 }],
  ['op', 'f-op-due', { type: 'op', status: 'op_formalia' }],
  ['ny', 'f-due-date', {}, 'forfalt']
];
KINDS.forEach(([list, field, over, overdue]) => {
  e2e('samme bevegelse for ' + list + (overdue ? ' (forfalt)' : ''), async () => {
    const { page, close } = await openList();
    await page.evaluate(([p, o, late]) => {
      cases = cases.filter((c) => c.id !== 'e2enotes');
      cases.forEach((c, i) => {
        Object.assign(c, o);
        if (o.type === 'op') { c.caseNumber = 'OP 2026/' + String(10000 + i); c.op = { number: c.caseNumber, received: '2026-01-01' }; }
        if (late) c.dueDate = c.dueDate.replace('2090', '2020');
      });
      saveCases();
      navigateTo(p);
    }, [list, over, !!overdue]);
    await page.waitForFunction(() => document.querySelectorAll('#case-list .case-card').length === 40);
    const y = overdue ? '2020' : '2090';
    await saveDue(page, 'x0', y + '.01.19', field);
    assert.ok((await slides(page)).some((x) => x.k === 'x0'), 'glir');
    assert.equal((await state(page, 'x0')).glow, true);
    await saveDue(page, 'x0', y + '.12.30', field);
    assert.match((await state(page, 'x0')).notice || '', /ned i lista/);
    await close();
  });
});
