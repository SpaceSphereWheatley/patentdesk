'use strict';
// Browser test: choosing a stikkord suggestion with ArrowDown + Enter on the
// case page adds only the suggestion, not the half-typed text as well. NOT part
// of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/tagSuggest.e2e.js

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

async function setup() {
  const s = await h.openCase(browser, 1440);
  await s.page.evaluate((id) => {
    cases.push({ id: 'other-tag-case', caseNumber: '20269999', status: 'avsluttet', tags: 'privatsøker' });
    var c = cases.find(function(x) { return x.id === id; });
    c.tags = '';
    renderTagPills('');
  }, h.CASE_ID);
  return s;
}
const pills = (p) => p.evaluate(() => getTagPillTags());

e2e('ArrowDown + Enter on a suggestion adds only the suggestion', async () => {
  const s = await setup();
  const p = s.page;
  await p.focus('#sak-tags');
  await p.keyboard.type('privats');
  await p.waitForSelector('#sak-tags-wrap .tag-suggestion-item');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.deepEqual(await pills(p), ['privatsøker']);
  assert.equal(await p.inputValue('#sak-tags'), '');
  await s.close();
});

e2e('Enter without a chosen suggestion still adds the typed text', async () => {
  const s = await setup();
  const p = s.page;
  await p.focus('#sak-tags');
  await p.keyboard.type('privats');
  await p.waitForSelector('#sak-tags-wrap .tag-suggestion-item');
  await p.keyboard.press('Enter');
  assert.deepEqual(await pills(p), ['privats']);
  await s.close();
});
