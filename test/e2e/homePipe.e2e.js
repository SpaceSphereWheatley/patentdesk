'use strict';
// Browser tests for the Saksflyt cards on Hjem. NOT part of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/homePipe.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');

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

// Cards with different amounts of content: a long Fristarkiv line, a round-3
// flag, and the outcome bar on Avgjort.
function fill(p) {
  return p.evaluate(() => {
    const S = (f, t, d) => ({ type: 'status', from: f, to: t, date: d || '2026-05-01T10:00:00Z' });
    const H = [S(null, 'ny'), S('ny', 'fristarkiv'), S('fristarkiv', 'viderebehandling'), S('viderebehandling', 'fristarkiv'), S('fristarkiv', 'viderebehandling')];
    const base = cases[0]; let i = 0;
    const mk = (st, n, extra) => Object.assign({}, base, { id: 'p' + (++i), caseNumber: 'P' + i, title: 'Sak ' + i, status: st, history: H.slice(0, n), dueDate: todayStr() }, extra || {});
    cases.length = 0;
    cases.push(mk('ny', 1), mk('fristarkiv', 2), mk('viderebehandling', 5));
    const year = new Date().getFullYear();
    cases.push(mk('avsluttet', 3, { outcome: 'meddelt', history: H.slice(0, 3).concat([S('viderebehandling', 'avsluttet', year + '-01-15T10:00:00Z')]) }));
    saveCases(); navigateTo('hjem');
  });
}

function cards(p) {
  return p.evaluate(() => Array.from(document.querySelectorAll('.home-pipe-card')).map((c) => {
    const r = c.getBoundingClientRect();
    return { id: c.id, label: c.querySelector('.home-pipe-label').getBoundingClientRect().top - r.top,
      value: c.querySelector('.home-pipe-value').getBoundingClientRect().top - r.top,
      icon: !!c.querySelector('.home-pipe-label svg') };
  }));
}

for (const w of [1440, 1000, 800]) {
  e2e('Saksflyt at ' + w + 'px: label and number on the same line in every card, no label icon', async () => {
    const s = await h.openCase(browser, w);
    await fill(s.page);
    const c = await cards(s.page);
    assert.equal(c.length, 4);
    c.forEach((x) => {
      assert.ok(Math.abs(x.label - c[0].label) < 1, x.id + ' label at ' + x.label + ' vs ' + c[0].label);
      assert.ok(Math.abs(x.value - c[0].value) < 1, x.id + ' number at ' + x.value + ' vs ' + c[0].value);
      assert.ok(!x.icon, x.id + ' has no label icon');
    });
    await s.close();
  });
}

e2e('Saksflyt: round 3+ flag carries the warning icon', async () => {
  const s = await h.openCase(browser, 1440);
  await fill(s.page);
  const flag = await s.page.evaluate(() => { const f = document.querySelector('.home-pipe-flag'); return f && [f.textContent, !!f.querySelector('use[href="#ti-alert-triangle"]')]; });
  assert.ok(flag, 'flag shown');
  assert.equal(flag[0], '1 i 3.+ runde');
  assert.ok(flag[1], 'warning icon');
  await s.close();
});
