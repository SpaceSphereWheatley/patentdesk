'use strict';
// Browser tests for the status block (status text over the chevrons) at the
// left of the case cards on the single-status pages and on Oversikt. NOT part
// of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/listStatusBlock.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');
const { CASE_ID } = h;

let chromium = null;
let browser = null;
let skipReason = null;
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

// Where the status block sits in a row, and how its two lines stack.
function blockInfo(p, rowSel) {
  return p.evaluate((sel) => {
    const row = document.querySelector(sel);
    if (!row) return null;
    const mini = row.querySelector('.trk-mini');
    const kids = Array.from(row.children);
    const days = row.querySelector('.days-badge');
    if (!mini) return { full: !!row.querySelector('.trk'), fullIdx: kids.indexOf(row.querySelector('.trk')), n: kids.length };
    const label = mini.querySelector('.trk-mini-label').getBoundingClientRect();
    const bar = mini.querySelector('.trk-mini-bar').getBoundingClientRect();
    const lbl = mini.querySelector('.trk-mini-label');
    return {
      idx: kids.indexOf(mini), daysIdx: kids.indexOf(days),
      labelAbove: label.bottom <= bar.top + 1,
      leftAligned: Math.abs(label.left - bar.left) < 1,
      labelCut: lbl.scrollWidth > lbl.clientWidth,
      rowH: row.getBoundingClientRect().height,
      daysH: days.getBoundingClientRect().height
    };
  }, rowSel);
}

async function setStatus(p, status, page) {
  await p.evaluate(([st, pg]) => {
    cases[0].status = st; cases[0].type = 'sak'; saveCases(); navigateTo(pg);
  }, [status, page]);
  await p.waitForTimeout(100);
}

e2e('status pages: status block first, text over the chevrons, label not cut', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  for (const [st, pg] of [['ny', 'ny'], ['viderebehandling', 'viderebehandling'], ['fristarkiv', 'fristarkiv']]) {
    await setStatus(p, st, pg);
    const b = await blockInfo(p, '.case-card[data-id="' + CASE_ID + '"]');
    assert.ok(b, pg + ': card shown');
    assert.equal(b.idx, 0, pg + ': status block is first');
    assert.equal(b.daysIdx, 1, pg + ': days badge right after it');
    assert.ok(b.labelAbove, pg + ': text over the chevrons');
    assert.ok(b.leftAligned, pg + ': text and chevrons share the left edge');
    assert.ok(!b.labelCut, pg + ': label not cut');
  }
  await s.close();
});

e2e('a Ny card is no taller than before (block fits the padding)', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await setStatus(p, 'ny', 'ny');
  const b = await blockInfo(p, '.case-card[data-id="' + CASE_ID + '"]');
  // Before this change a plain Ny card was 55.2px high at 1440px.
  assert.ok(b.rowH <= 55.5, 'card height ' + b.rowH);
  await s.close();
});

e2e('Viderebehandling round 3 shows its full label and round mark', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate(() => {
    const lbl = document.createElement('div');
    lbl.className = 'case-card';
    lbl.id = 'probe';
    const S = (f, t) => ({ type: 'status', from: f, to: t, date: '2026-01-01T10:00:00Z' });
    // Two letters sent and answered: round 3, warning icon and «R3»
    lbl.innerHTML = trackHtml({ type: 'sak', status: 'viderebehandling', history: [S(null, 'ny'), S('ny', 'fristarkiv'),
      S('fristarkiv', 'viderebehandling'), S('viderebehandling', 'fristarkiv'), S('fristarkiv', 'viderebehandling')] });
    document.getElementById('case-list').appendChild(lbl);
  });
  const cut = await p.evaluate(() => { const e = document.querySelector('#probe .trk-mini-label'); return [e.textContent, e.scrollWidth > e.clientWidth]; });
  assert.equal(cut[0], 'ViderebehandlingR3');
  assert.ok(!cut[1], cut[0] + ' cut');
  await s.close();
});

e2e('Oversikt: status block first, text over the chevrons', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await setStatus(p, 'ny', 'hjem');
  const b = await blockInfo(p, '.home-upcoming-row[data-id="' + CASE_ID + '"]');
  assert.ok(b, 'row shown on Oversikt');
  assert.equal(b.idx, 0);
  assert.equal(b.daysIdx, 1);
  assert.ok(b.labelAbove);
  assert.ok(!b.labelCut);
  await s.close();
});

// Since 4.105.0 Alle saker uses the same status block as every other list.
e2e('Alle saker: the same status block first, for active and closed cases', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await setStatus(p, 'fristarkiv', 'avsluttet');
  let b = await blockInfo(p, '.case-card[data-id="' + CASE_ID + '"]');
  assert.ok(b && !b.full, 'status block, not the old full track');
  assert.equal(b.idx, 0, 'status block is first');
  assert.equal(b.daysIdx, 1, 'days badge right after it');
  assert.ok(b.labelAbove && !b.labelCut);
  await p.evaluate(() => { cases[0].outcome = 'meddelt'; });
  await setStatus(p, 'avsluttet', 'avsluttet');
  const o = await p.evaluate((id) => {
    const row = document.querySelector('.case-card[data-id="' + id + '"]');
    const lbl = row.querySelector('.trk-outcome');
    return { first: row.firstElementChild.classList.contains('trk-mini'), text: lbl && lbl.textContent, cut: lbl && lbl.scrollWidth > lbl.clientWidth };
  }, CASE_ID);
  assert.ok(o.first, 'outcome block first');
  assert.equal(o.text, 'Meddelt');
  assert.ok(!o.cut, 'outcome label not cut');
  await s.close();
});

e2e('phone width: status text (no chevrons, as on Oversikt), days, number and menu on the first line, title below', async () => {
  const s = await h.openCase(browser, 390);
  const p = s.page;
  await setStatus(p, 'ny', 'ny');
  const r = await p.evaluate((id) => {
    const row = document.querySelector('.case-card[data-id="' + id + '"]');
    const top = (sel) => Math.round(row.querySelector(sel).getBoundingClientRect().top);
    const mid = (sel) => { const b = row.querySelector(sel).getBoundingClientRect(); return b.top + b.height / 2; };
    return { mini: mid('.trk-mini'), days: mid('.days-badge'), cn: mid('.case-card-cn'), menu: mid('.case-card-menu'), title: top('.case-card-main'), miniBottom: row.querySelector('.trk-mini').getBoundingClientRect().bottom };
  }, CASE_ID);
  assert.ok(Math.abs(r.mini - r.days) < 6, 'block and days on one line');
  assert.ok(Math.abs(r.cn - r.days) < 6, 'number on the first line');
  assert.ok(Math.abs(r.menu - r.days) < 6, 'menu on the first line');
  assert.ok(r.title >= r.miniBottom - 1, 'title below');
  await s.close();
});

e2e('medium width: the title stays on the first line next to the status block', async () => {
  const s = await h.openCase(browser, 1000);
  const p = s.page;
  await setStatus(p, 'ny', 'ny');
  const r = await p.evaluate((id) => {
    const row = document.querySelector('.case-card[data-id="' + id + '"]');
    const mid = (sel) => { const b = row.querySelector(sel).getBoundingClientRect(); return b.top + b.height / 2; };
    return { days: mid('.days-badge'), title: mid('.case-card-main') };
  }, CASE_ID);
  assert.ok(Math.abs(r.title - r.days) < 6, 'title on the first line');
  await s.close();
});

// 4.107.1: the text never runs past the track, every label starts at the same
// x, and a closed case's row is as tall as an active one.
e2e('status block: text inside the track, same left edge, same row height for every type', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  const r = await p.evaluate(() => {
    const S = (f, t) => ({ type: 'status', from: f, to: t, date: '2026-05-01T10:00:00Z' });
    const H = [S(null, 'ny'), S('ny', 'fristarkiv'), S('fristarkiv', 'viderebehandling'), S('viderebehandling', 'fristarkiv'), S('fristarkiv', 'viderebehandling')];
    const base = cases[0];
    const mk = (i, st, n, extra) => Object.assign({}, base, { id: 'm' + i, caseNumber: 'M' + i, title: 'Sak ' + i, status: st, history: H.slice(0, n), dueDate: '2027-01-1' + i }, extra || {});
    cases.length = 0;
    cases.push(mk(1, 'ny', 1), mk(2, 'fristarkiv', 4), mk(3, 'viderebehandling', 3), mk(4, 'viderebehandling', 5),
      mk(5, 'avsluttet', 3, { outcome: 'meddelt' }), mk(6, 'avsluttet', 3),
      Object.assign({}, base, { id: 'o1', caseNumber: 'O1', type: 'oppdrag', status: 'ny', duration: 12, title: 'Oppdrag', dueDate: '2027-01-19' }));
    saveCases(); navigateTo('avsluttet');
    return Array.from(document.querySelectorAll('#case-list .case-card')).map((row) => {
      const lbl = row.querySelector('.trk-mini-label, .trk-outcome').getBoundingClientRect();
      const bar = row.querySelector('.trk-mini-bar');
      return { cn: row.querySelector('.case-card-cn').textContent, left: lbl.left, right: lbl.right,
        barRight: bar ? bar.getBoundingClientRect().right : null, h: row.getBoundingClientRect().height };
    });
  });
  assert.equal(r.length, 7);
  r.forEach((x) => {
    assert.ok(Math.abs(x.left - r[0].left) < 1, x.cn + ': label starts with the others');
    if (x.barRight !== null) assert.ok(x.right <= x.barRight + 0.5, x.cn + ': text ends inside the track (' + x.right + ' > ' + x.barRight + ')');
    assert.ok(Math.abs(x.h - r[0].h) < 1, x.cn + ': row height ' + x.h + ' vs ' + r[0].h);
  });
  await s.close();
});
