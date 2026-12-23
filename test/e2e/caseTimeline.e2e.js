'use strict';
// Browser test: the case timeline in the deadline block, and «Historikk».
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_URL = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;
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

async function open(width, over) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const cs = Object.assign({
    id: 'tl', caseNumber: '20261298', type: 'sak', status: 'viderebehandling', dueDate: '2099-12-15', title: 'Tidslinje',
    history: [
      { type: 'status', date: '2026-01-05T09:00:00.000Z', from: null, to: 'ny' },
      { type: 'status', date: '2026-02-05T09:00:00.000Z', from: 'ny', to: 'fristarkiv' },
      { type: 'status', date: '2026-05-05T09:00:00.000Z', from: 'fristarkiv', to: 'viderebehandling', received: '2026-05-01' }
    ]
  }, over || {});
  await page.addInitScript((json) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '14');
    localStorage.setItem('pt_cases', json);
  }, JSON.stringify([cs]));
  await page.goto(APP_URL);
  await page.evaluate(() => navigateTo('sak/tl'));
  await page.waitForSelector('#sak-page-title');
  return { page, close: () => ctx.close() };
}
const histButton = (page) => page.locator('#btn-sak-history').isVisible();

e2e('an application shows the timeline instead of the Historikk button', async () => {
  const { page, close } = await open(1440);
  assert.equal(await page.locator('#sak-tl li').count(), 3);
  assert.equal(await histButton(page), false);
  await close();
});

e2e('an oppdrag keeps the Historikk button and has no timeline', async () => {
  const { page, close } = await open(1440, { type: 'oppdrag', status: 'ny', duration: 3 });
  assert.equal(await page.locator('#sak-tl').isVisible(), false);
  assert.equal(await histButton(page), true);
  await close();
});

e2e('an application without a deadline still shows the timeline', async () => {
  const { page, close } = await open(1440, { dueDate: '' });
  assert.equal(await page.locator('#sak-tl li').count(), 2);
  assert.equal(await page.locator('#sak-frist-date').isVisible(), false);
  await close();
});

e2e('narrow screen: the timeline is below the deadline', async () => {
  const { page, close } = await open(600);
  const note = await page.locator('.sak-frist-info').boundingBox();
  const tl = await page.locator('#sak-tl').boundingBox();
  assert.ok(tl.y >= note.y + note.height);
  await close();
});

e2e('re-dating «Mottatt svar» in the dialog moves that row, its received date, and keeps focus', async () => {
  const { page, close } = await open(1440);
  await page.click('.sak-tl-more');
  const row = page.locator('.hist-modal-item', { hasText: 'Mottatt svar' });
  await row.locator('.hist-date-edit-btn').click();
  await row.locator('.hist-date-input').fill('2026.04.20');
  await row.locator('.hist-date-save-btn').click();
  const h = await page.evaluate(() => cases[0].history);
  assert.equal(h[2].received, '2026-04-20');
  assert.equal(h[1].date, '2026-02-05T09:00:00.000Z');
  assert.match(await page.locator('#sak-tl li', { hasText: 'Mottatt svar' }).textContent(), /2026\.04\.20/);
  await page.click('#btn-history-close');
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('sak-tl-more'));
  await close();
});

e2e('«Vis alle endringer» adds the other rows and is off again next time', async () => {
  const { page, close } = await open(1440);
  await page.click('.sak-tl-more');
  assert.equal(await page.locator('.hist-modal-item').count(), 3);
  await page.check('#history-all');
  assert.equal(await page.locator('.hist-modal-item').count(), 4);
  await page.click('#btn-history-close');
  await page.click('.sak-tl-more');
  assert.equal(await page.locator('#history-all').isChecked(), false);
  await close();
});

e2e('a date in the Historikk dialog is copied with one click', async () => {
  const { page, close } = await open(1440);
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  await page.click('.sak-tl-more');
  await page.locator('.hist-modal-item', { hasText: '1. uttalelse sendt til søker' }).locator('[data-hist-copy]').click();
  assert.deepEqual(await page.evaluate(() => window.__copied), ['2026.02.05']);
  await close();
});

e2e('pencils: shown on row hover, open the right field, hidden in a read-only tab', async () => {
  const { page, close } = await open(1440);
  await page.evaluate(() => {
    const d = defaultSakData(0); d.priorityDate = '2025-01-05'; d.filingDate = '2026-01-02'; saveSakData('tl', d);
    medlLog = [{ id: 'm', caseId: 'tl', caseNumber: '20261298', reader: 'Kari', sent: '2026-02-01', returned: '2026-02-02' }];
    renderSak('tl');
  });
  for (const [label, key, field] of [['Prioritet', 'priority', 'f-priority-date'], ['Sendt til medlesing', 'medl', 'f-medl-reader']]) {
    const row = page.locator('#sak-tl li', { hasText: label });
    const pen = row.locator('[data-sak-edit="' + key + '"]');
    await page.mouse.move(0, 0);
    await page.waitForFunction((k) => getComputedStyle(document.querySelector('#sak-tl [data-sak-edit="' + k + '"]')).opacity === '0', key);
    await row.locator('time').hover();
    await page.waitForFunction((k) => getComputedStyle(document.querySelector('#sak-tl [data-sak-edit="' + k + '"]')).opacity === '1', key);
    await pen.click();
    await page.waitForFunction((want) => document.activeElement && document.activeElement.id === want, field);
    await page.evaluate(() => closeModal());
  }
  await page.evaluate(() => document.body.classList.add('pd-readonly'));
  assert.equal(await page.locator('#sak-tl [data-sak-edit]').first().isVisible(), false);
  await close();
});

e2e('selecting part of a date in the dialog does not copy it', async () => {
  const { page, close } = await open(1440);
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  await page.click('.sak-tl-more');
  const box = await page.locator('[data-hist-copy]').first().boundingBox();
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => window.__copied), []);
  await close();
});

for (const width of [1280, 1200, 1024, 960, 900, 820, 700, 600]) {
  e2e('deadline block at ' + width + ' px: the columns do not overlap or leave a stray divider', async () => {
    const { page, close } = await open(width);
    await page.evaluate(() => {
      const d = defaultSakData(0); d.filingDate = '2026-01-02'; saveSakData('tl', d); renderSak('tl');
    });
    const r = await page.evaluate(() => {
      const get = (s) => {
        const el = document.querySelector('#sak-frist ' + s), b = el.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, border: parseFloat(getComputedStyle(el).borderLeftWidth) };
      };
      return { info: get('.sak-frist-info'), keys: get('.sak-keys'), tl: get('.sak-tl') };
    });
    // En del står enten til høyre for fristen (med skillestrek) eller i venstre kant (uten).
    for (const part of ['keys', 'tl']) {
      const p = r[part];
      if (p.left >= r.info.right - 1) assert.equal(p.border, 1, part + ' beside the deadline');
      else {
        assert.ok(Math.abs(p.left - r.info.left) <= 1, part + ' should be flush left, not indented');
        assert.equal(p.border, 0, part + ' stacked: no divider');
      }
    }
    if (width >= 1024) assert.ok(r.tl.left >= r.info.right - 1, 'timeline beside the deadline');
    // Bred nok til at «1. uttalelse sendt til søker» ikke brytes
    assert.ok(r.tl.right - r.tl.left >= 280, 'timeline is squeezed: ' + (r.tl.right - r.tl.left));
    if (width >= 1280) assert.ok(r.keys.left >= r.info.right - 1 && r.tl.left >= r.keys.right - 1, 'three columns');
    await close();
  });
}

e2e('the ⓘ carries the explanation, and is hidden for a closed case', async () => {
  const open1 = await open(1440, { status: 'ny' });
  const tip = open1.page.locator('#sak-frist-note');
  const text = 'Din frist til å behandle søknaden. Teller i belegget.';
  assert.equal(await tip.getAttribute('title'), text);
  assert.equal(await tip.getAttribute('aria-label'), text);
  await open1.close();
  const closed = await open(1440, { status: 'avsluttet' });
  assert.equal(await closed.page.locator('#sak-frist-note').isVisible(), false);
  await closed.close();
});

e2e('a long Historikk stays inside the window and scrolls', async () => {
  const history = [];
  for (let i = 1; i <= 28; i++) history.push({ type: 'frist', date: '2026-03-' + String(i).padStart(2, '0') + 'T10:00:00.000Z', from: '2027-01-01', to: '2027-01-29' });
  const { page, close } = await open(1440, { history });
  await page.click('.sak-tl-more');
  await page.check('#history-all');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const m = document.querySelector('#history-backdrop .modal').getBoundingClientRect();
    const b = document.getElementById('history-modal-body');
    return { top: m.top, bottom: m.bottom, h: innerHeight, scrolls: b.scrollHeight > b.clientHeight };
  });
  assert.ok(r.top >= 0 && r.bottom <= r.h, JSON.stringify(r));
  assert.ok(r.scrolls);
  await close();
});

// Høyden på en del skal være høyden på innholdet, ikke en kolonnebredde brukt som høyde.
for (const [width, status] of [[600, 'viderebehandling'], [820, 'ny'], [900, 'avsluttet'], [900, 'viderebehandling']]) {
  e2e('stacked deadline block at ' + width + ' px (' + status + '): no blank space under a part', async () => {
    const { page, close } = await open(width, { status });
    await page.evaluate(() => {
      const d = defaultSakData(0); d.filingDate = '2026-01-02'; saveSakData('tl', d); renderSak('tl');
    });
    const blanks = await page.evaluate(() => ['.sak-frist-info', '.sak-keys', '.sak-tl'].map((s) => {
      const el = document.querySelector('#sak-frist ' + s);
      if (!el.offsetParent) return 0;
      const bottoms = [...el.children].filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect().bottom);
      return el.getBoundingClientRect().bottom - Math.max(...bottoms);
    }));
    assert.ok(Math.max(...blanks) <= 4, 'blank px under info/keys/timeline: ' + blanks);
    await close();
  });
}

for (const width of [700, 1024, 1150, 1440]) {
  e2e('no deadline and no key dates at ' + width + ' px: the timeline starts at the left edge', async () => {
    const { page, close } = await open(width, { dueDate: '' });
    const r = await page.evaluate(() => {
      const box = document.getElementById('sak-frist'), tl = document.getElementById('sak-tl');
      return { indent: tl.getBoundingClientRect().left - box.getBoundingClientRect().left - parseFloat(getComputedStyle(box).paddingLeft),
               border: parseFloat(getComputedStyle(tl).borderLeftWidth) };
    });
    assert.ok(r.indent <= 4, 'indent ' + r.indent);
    assert.equal(r.border, 0);
    await close();
  });
}

for (const width of [1440, 1560, 1920]) {
  e2e('key dates at ' + width + ' px stay on one line', async () => {
    const { page, close } = await open(width);
    await page.evaluate(() => {
      const d = defaultSakData(0); d.filingDate = '2026-01-02'; saveSakData('tl', d); renderSak('tl');
    });
    const lines = await page.evaluate(() => {
      const from = document.getElementById('sak-key-public-from');
      return { rects: from.getClientRects().length,
               same: Math.abs(from.getBoundingClientRect().bottom - document.getElementById('sak-key-public').getBoundingClientRect().bottom) < 8 };
    });
    assert.deepEqual(lines, { rects: 1, same: true });
    await close();
  });
}
