'use strict';
// Browser tests for the shared flag design in the case lists (Pågår, Ikke
// fordelt, Utsatt, anslag, Hos X and the note). NOT part of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/caseFlags.e2e.js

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

e2e('all flag variants share size, padding, shape and lettering', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  const styles = await p.evaluate(() => {
    const box = document.createElement('div');
    box.style.display = 'flex';
    box.innerHTML = [
      '<span class="flag flag-active">Pågår</span>',
      '<span class="flag flag-unassigned">Ikke fordelt</span>',
      '<span class="flag flag-unassigned is-stale">Ikke fordelt · 20d</span>',
      '<span class="flag flag-postpone">Utsatt til 2026.12.20</span>',
      '<span class="flag flag-op-est">anslag</span>',
      '<span class="flag flag-medl"><span class="flag-text">Hos Ola</span></span>',
      caseNoteFlagHtml({ notes: 'Ring søker fredag' })
    ].join('');
    document.body.appendChild(box);
    return Array.from(box.children).map((e) => {
      const cs = getComputedStyle(e);
      return {
        cls: e.className, h: Math.round(e.getBoundingClientRect().height),
        same: [cs.fontSize, cs.paddingTop, cs.paddingLeft, cs.borderTopWidth, cs.borderRadius, cs.textTransform, cs.lineHeight].join('|')
      };
    });
  });
  const ref = styles[0];
  styles.forEach((x) => {
    assert.equal(x.same, ref.same, x.cls);
    assert.equal(x.h, ref.h, x.cls + ' height');
  });
  assert.ok(!/uppercase/.test(ref.same));
  await s.close();
});

e2e('the note is a flag in the case list and on Oversikt, not a line under the title', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate(() => { cases[0].notes = 'Ring søker fredag'; saveCases(); navigateTo('ny'); });
  await p.waitForTimeout(100);
  const card = p.locator('.case-card[data-id="' + CASE_ID + '"]');
  assert.equal(await card.locator('.flag-note .flag-text').textContent(), 'Ring søker fredag');
  assert.equal(await card.locator('.case-card-main .case-note').count(), 0);
  await p.evaluate(() => navigateTo('hjem'));
  await p.waitForTimeout(100);
  const row = p.locator('.home-upcoming-row[data-id="' + CASE_ID + '"]');
  if (await row.count()) assert.equal(await row.locator('.flag-note').count(), 1);
  await s.close();
});
