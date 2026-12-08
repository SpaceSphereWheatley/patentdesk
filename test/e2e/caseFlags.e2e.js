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
        same: [cs.fontSize, cs.fontWeight, cs.paddingTop, cs.paddingLeft, cs.borderTopWidth, cs.borderRadius, cs.textTransform, cs.lineHeight].join('|')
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
  assert.equal(await row.count(), 1, 'the case must be in the Oversikt deadline list');
  assert.equal(await row.locator('.flag-note .flag-text').textContent(), 'Ring søker fredag');
  await s.close();
});

e2e('paste joins line breaks first, then cuts at 40', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  const v = await p.evaluate(() => {
    const el = document.getElementById('sak-case-notes');
    el.focus(); el.value = ''; el.setSelectionRange(0, 0);
    const dt = new DataTransfer();
    dt.setData('text/plain', 'Ring\n\n\n\n\n\nsøker\n\n\n\nfredag om fullmakt og prioritet');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return { val: el.value, stored: JSON.parse(localStorage.getItem('pt_cases'))[0].notes,
      count: document.getElementById('sak-case-notes-count').textContent };
  });
  assert.equal(v.val, 'Ring søker fredag om fullmakt og priorit');
  assert.equal(v.stored, v.val);
  assert.equal(v.count, v.val.length + ' / 40');
  await s.close();
});

e2e('«Ny sak» / «Rediger sak»: the note follows the same 40-character, one-line rule', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  assert.equal(await p.getAttribute('#f-notes', 'maxlength'), '40');
  await p.evaluate((id) => openModal(cases.find((c) => c.id === id)), CASE_ID);
  if (!(await p.locator('#f-notes').isVisible())) await p.click('#modal-adv-toggle');
  await p.fill('#f-notes', '');
  await p.click('#f-notes');
  await p.keyboard.type('Ring');
  await p.keyboard.press('Enter');
  await p.keyboard.type(' søker ' + 'x'.repeat(60));
  const v = await p.inputValue('#f-notes');
  assert.equal(v.length, 40);
  assert.ok(!/\n/.test(v));
  assert.equal(await p.locator('#f-notes-count').textContent(), '40 / 40');
  await s.close();
});

e2e('moving an old note to Intern can be undone', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  const long = 'Gammelt notat\npå flere linjer';
  await p.evaluate(({ id, long }) => {
    cases[0].notes = long; saveCases();
    const d = loadSakData(id); d.sakNotes = 'Intern fra før'; saveSakData(id, d);
    navigateTo('hjem'); navigateTo('sak/' + id);
  }, { id: CASE_ID, long });
  await p.click('#btn-note-to-int');
  await p.evaluate(() => dispatch('CASE_UNDO', {}));
  await p.waitForTimeout(100);
  const stored = await p.evaluate((id) => ({
    vis: JSON.parse(localStorage.getItem('pt_cases'))[0].notes,
    int: JSON.parse(localStorage.getItem('pt_sak_' + id)).sakNotes
  }), CASE_ID);
  assert.deepEqual(stored, { vis: long, int: 'Intern fra før' });
  assert.equal(await p.inputValue('#sak-case-notes'), long);
  assert.equal(await p.inputValue('#sak-notes'), 'Intern fra før');
  await s.close();
});
