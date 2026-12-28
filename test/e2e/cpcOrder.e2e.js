'use strict';
// Browser test: sort CPC classes by hierarchy, move with Alt + ↑/↓ and by
// dragging, copy only the selected ones. NOT part of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/cpcOrder.e2e.js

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

const DB = {
  'G06F21/60': { t: 'Protecting data', l: 0 },
  'H04L9/00': { t: 'Arrangements for secret or secure communications', l: 0 },
  'H04L9/08': { t: 'Key distribution or management', l: 1 },
  'H04L9/32': { t: 'including means for verifying identity', l: 1 },
};
const rows = (p) => p.$$eval('#sak-classes-list .sak-class-row .sak-class-tag', (els) => els.map((e) => e.textContent));
const saved = (p) => p.evaluate((i) => (loadSakData(i).classes || []).map((c) => c.code), CASE_ID);

e2e('sort, indent, keyboard move, drag and copy only the selected', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate((db) => _cpcLoaded(db), DB);
  await p.evaluate(() => { window._copied = []; navigator.clipboard.writeText = (t) => { window._copied.push(t); return Promise.resolve(); }; });

  // One class: no grip, no sort button.
  for (const code of ['H04L9/32']) { await p.fill('#sak-class-assumed-input', code); await p.press('#sak-class-assumed-input', 'Enter'); }
  assert.equal(await p.$$eval('.sak-class-grip', (e) => e.length), 0);
  assert.equal(await p.isVisible('#btn-sort-classes'), false);

  for (const code of ['G06F21/60', 'H04L9/08', 'H04L9/00']) { await p.fill('#sak-class-assumed-input', code); await p.press('#sak-class-assumed-input', 'Enter'); }
  assert.ok(await p.isVisible('#btn-sort-classes'));
  assert.equal(await p.$$eval('.sak-class-grip', (e) => e.length), 4);

  await p.click('#btn-sort-classes');
  assert.deepEqual(await saved(p), ['G06F21/60', 'H04L9/00', 'H04L9/08', 'H04L9/32']);
  const depth = await p.$$eval('#sak-classes-list .sak-class-row', (els) => els.map((e) => (/sak-class-depth-(\d)/.exec(e.className) || [0, '0'])[1]));
  assert.deepEqual(depth, ['0', '0', '1', '1']);
  await p.screenshot({ path: process.env.CPC_SHOT || '/dev/null', clip: await (await p.$('[data-sak-section="cpc"]')).boundingBox() }).catch(() => {});

  // Undo restores the order as it was.
  await p.evaluate(() => dispatch('CASE_UNDO'));
  assert.deepEqual(await saved(p), ['H04L9/32', 'G06F21/60', 'H04L9/08', 'H04L9/00']);
  await p.click('#btn-sort-classes');

  // Alt + ↓ on the first grip moves it down, focus follows.
  await p.focus('.sak-class-grip[data-idx="0"]');
  await p.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await saved(p), ['H04L9/00', 'G06F21/60', 'H04L9/08', 'H04L9/32']);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.idx), '1');
  await p.keyboard.press('Alt+ArrowUp');
  assert.deepEqual(await saved(p), ['G06F21/60', 'H04L9/00', 'H04L9/08', 'H04L9/32']);

  // Drag the last row to the top.
  await p.dragAndDrop('.sak-class-grip[data-idx="3"]', '.sak-class-row[data-idx="0"]', { targetPosition: { x: 40, y: 2 } });
  assert.deepEqual(await saved(p), ['H04L9/32', 'G06F21/60', 'H04L9/00', 'H04L9/08']);
  assert.deepEqual(await rows(p), ['H04L 9/32', 'G06F 21/60', 'H04L 9/00', 'H04L 9/08']); // shown with a space

  // Copy: «Valgte» with none ticked copies nothing; «Alle» takes everything.
  await p.click('#btn-copy-main-sel');
  await p.waitForFunction(() => /Ingen valgte klasser/.test(document.body.textContent));
  await p.click('#btn-copy-main-all');
  await p.waitForFunction(() => /Hovedgrupper \(alle\) kopiert: G06F21\/low, H04L9\/low/.test(document.body.textContent));
  await p.check('.sak-class-inuse-cb[data-idx="2"]');
  await p.click('#btn-copy-main-sel');
  await p.click('#btn-copy-rough-sel');
  await p.click('.btn-sak-class-copy[data-idx="1"][data-kind="rough"]');
  await p.click('.btn-sak-class-copy[data-idx="1"][data-kind="low"]');
  assert.deepEqual(await p.evaluate(() => window._copied), ['G06F21/low, H04L9/low', 'H04L9/low', 'H04L', 'G06F', 'G06F21/low']);
  // The toast says that only the selected were copied.
  await p.waitForFunction(() => /Hovedgruppe kopiert: G06F21\/low/.test(document.body.textContent));
  await s.close();
});

e2e('clicking a class code copies the whole code without a space', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate(() => { window._copied = []; navigator.clipboard.writeText = (t) => { window._copied.push(t); return Promise.resolve(); }; });
  for (const code of ['H04L 9/32', 'G06F 21/60']) { await p.fill('#sak-class-assumed-input', code); await p.press('#sak-class-assumed-input', 'Enter'); }
  const before = await p.evaluate((i) => JSON.stringify(loadSakData(i).classes), CASE_ID);
  await p.click('.sak-class-tag[data-idx="0"]');
  await p.waitForFunction(() => /Klasse kopiert: H04L9\/32/.test(document.body.textContent));
  await p.focus('.sak-class-tag[data-idx="1"]');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => window._copied.length === 2);
  assert.deepEqual(await p.evaluate(() => window._copied), ['H04L9/32', 'G06F21/60']);
  assert.equal(await p.evaluate((i) => JSON.stringify(loadSakData(i).classes), CASE_ID), before); // only copies
  await p.check('.sak-class-inuse-cb[data-idx="0"]');
  await p.hover('.sak-class-tag[data-idx="1"]');
  if (process.env.CPC_SHOT) await p.locator('[data-sak-section="cpc"]').screenshot({ path: process.env.CPC_SHOT });
  await s.close();
});

e2e('an indented class shows the check mark, keeps its text in place and has a 24 px target', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate((db) => _cpcLoaded(db), DB);
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.resolve(); });
  for (const code of ['H04L9/00', 'H04L9/08']) { await p.fill('#sak-class-assumed-input', code); await p.press('#sak-class-assumed-input', 'Enter'); }
  const look = () => p.evaluate(() => {
    const b = document.querySelector('.sak-class-depth-1 .sak-class-tag');
    const n = [...b.childNodes].find((c) => c.nodeType === 3);
    const g = document.createRange(); g.selectNodeContents(n);
    return { x: g.getBoundingClientRect().x, mark: getComputedStyle(b, '::before').content };
  });
  const rest = await look();
  // 11 px above the middle of the text is still the button.
  const box = await p.locator('.sak-class-depth-1 .sak-class-tag').boundingBox();
  await p.mouse.click(box.x + 40, box.y + box.height / 2 - 11);
  await p.waitForSelector('.sak-class-depth-1 .sak-class-tag.pulse-ok');
  const pulsing = await look();
  assert.match(pulsing.mark, /✓/);
  assert.equal(pulsing.x, rest.x);
  await s.close();
});

e2e('copy buttons on a case with no classes say so', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.resolve(); });
  await p.click('#btn-copy-rough-all');
  await p.waitForFunction(() => /Ingen klasser å kopiere/.test(document.body.textContent));
  await s.close();
});

e2e('I/A on ticked classes, notes, and sorting I before A', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate((db) => _cpcLoaded(db), DB);
  for (const code of ['H04L9/32', 'G06F21/60', 'H04L9/00']) { await p.fill('#sak-class-assumed-input', code); await p.press('#sak-class-assumed-input', 'Enter'); }
  const cls = () => p.evaluate((i) => loadSakData(i).classes, CASE_ID);

  // No I/A button until ticked; ticking gives I.
  assert.equal(await p.$$eval('.sak-class-role', (e) => e.length), 0);
  await p.check('.sak-class-inuse-cb[data-idx="0"]');
  await p.check('.sak-class-inuse-cb[data-idx="1"]');
  assert.equal(await p.textContent('.sak-class-role[data-idx="0"]'), 'I');
  // Click switches to A; keyboard Enter switches back and keeps focus.
  await p.click('.sak-class-role[data-idx="1"]');
  assert.equal((await cls())[1].role, 'A');
  await p.focus('.sak-class-role[data-idx="1"]');
  await p.keyboard.press('Enter');
  assert.equal((await cls())[1].role, 'I');
  await p.keyboard.press('Space');
  assert.equal((await cls())[1].role, 'A');
  // Untick keeps A dormant, tick brings it back.
  await p.uncheck('.sak-class-inuse-cb[data-idx="1"]');
  assert.equal(await p.$$eval('.sak-class-role', (e) => e.length), 1);
  await p.check('.sak-class-inuse-cb[data-idx="1"]');
  assert.equal(await p.textContent('.sak-class-role[data-idx="1"]'), 'A');

  // Note field (4.119.0): in every row, one column; Enter saves, Esc restores, blur saves.
  const note = (i) => `.sak-class-note-input[data-idx="${i}"]`;
  const xs = await p.$$eval('.sak-class-note-input', (els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  assert.equal(xs.length, 3);
  assert.equal(new Set(xs).size, 1, 'note fields line up as one column: ' + xs);
  const descRight = await p.$eval('.sak-class-row[data-idx="0"] .sak-class-desc', (e) => e.getBoundingClientRect().right);
  assert.ok(xs[0] >= descRight, 'note field is to the right of the description');
  await p.click(note(0));
  await p.keyboard.type('signatur <b>krav 1</b>');
  await p.keyboard.press('Enter');
  assert.equal((await cls())[0].note, 'signatur <b>krav 1</b>');
  assert.equal(await p.inputValue(note(0)), 'signatur <b>krav 1</b>');
  assert.equal(await p.$$eval('.sak-classes-list-unified b', (e) => e.length), 0);
  await p.keyboard.type(' ekstra');
  await p.keyboard.press('Escape');
  assert.equal(await p.inputValue(note(0)), 'signatur <b>krav 1</b>');
  assert.equal((await cls())[0].note, 'signatur <b>krav 1</b>');
  await p.click(note(2));
  await p.keyboard.type('uvalgt notat');
  await p.click('h2.sak-section-title');
  assert.equal((await cls())[2].note, 'uvalgt notat');
  // No hierarchy tooltip while the note field has focus.
  await p.click(note(0));
  await p.waitForTimeout(700); // longer than the tooltip's hover delay (600 ms)
  assert.equal(await p.$eval('.sak-class-row[data-idx="0"] .sak-class-tooltip', (e) => getComputedStyle(e).display), 'none');
  await p.keyboard.press('Escape');
  // Search finds the note.
  assert.ok(await p.evaluate(() => searchCases('signatur').length > 0));

  // Sort: I first, then A, then unticked; notes and marks move along.
  await p.click('#btn-sort-classes');
  const after = await cls();
  assert.deepEqual(after.map((c) => [c.code, c.role || '', c.note || '']),
    [['H04L9/32', 'I', 'signatur <b>krav 1</b>'], ['G06F21/60', 'A', ''], ['H04L9/00', '', 'uvalgt notat']]);
  assert.equal(await p.inputValue(note(2)), 'uvalgt notat');

  // A click elsewhere in the list while typing a note is not lost.
  await p.click(note(2));
  await p.keyboard.press('End');
  await p.keyboard.type(' 2');
  await p.click('.sak-class-role[data-idx="0"]');
  let c2 = await cls();
  assert.equal(c2[2].note, 'uvalgt notat 2');
  assert.equal(c2[0].role, 'A');
  await p.click('.sak-class-role[data-idx="0"]'); // back to I
  await p.click(note(2));
  await p.click(note(0));
  assert.equal(await p.evaluate(() => document.activeElement.dataset.idx), '0');

  // Alt + ↓ from the note field saves what is typed, moves the row, keeps focus in its note.
  await p.keyboard.press('End');
  await p.keyboard.type('!');
  await p.keyboard.press('Alt+ArrowDown');
  c2 = await cls();
  assert.deepEqual([c2[1].code, c2[1].role, c2[1].note], ['H04L9/32', 'I', 'signatur <b>krav 1</b>!']);
  assert.equal(await p.evaluate(() => document.activeElement.className + ':' + document.activeElement.dataset.idx), 'sak-class-note-input:1');
  assert.equal(await p.textContent('.sak-class-row[data-idx="1"] .sak-class-role'), 'I');
  await p.dragAndDrop('.sak-class-grip[data-idx="1"]', '.sak-class-row[data-idx="0"]', { targetPosition: { x: 40, y: 2 } });
  c2 = await cls();
  assert.deepEqual([c2[0].code, c2[0].role, c2[0].note], ['H04L9/32', 'I', 'signatur <b>krav 1</b>!']);
  assert.equal(await p.inputValue(note(0)), 'signatur <b>krav 1</b>!');

  // Read-only tab: I/A changes nothing and the note field is locked.
  await p.evaluate(() => { window._realRO = window.isReadOnlyTab; window.isReadOnlyTab = () => true; renderSakClasses(loadSakData(activeSakId)); });
  await p.click('.sak-class-role[data-idx="0"]');
  assert.equal(await p.$eval(note(0), (e) => e.readOnly), true);
  await p.click(note(0));
  await p.keyboard.type('x');
  await p.keyboard.press('Enter');
  c2 = await cls();
  assert.deepEqual([c2[0].role, c2[0].note], ['I', 'signatur <b>krav 1</b>!']);
  await p.evaluate(() => { window.isReadOnlyTab = window._realRO; renderSakClasses(loadSakData(activeSakId)); });
  assert.equal(await p.evaluate(() => isReadOnlyTab()), false);
  assert.equal(await p.$eval(note(0), (e) => e.readOnly), false);

  // Tab goes from note to note down the column; Shift+Tab goes back up.
  await p.click(note(0));
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.className + ':' + document.activeElement.dataset.idx), 'sak-class-note-input:1');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.idx), '2');
  await p.keyboard.press('Shift+Tab');
  assert.equal(await p.evaluate(() => document.activeElement.className + ':' + document.activeElement.dataset.idx), 'sak-class-note-input:1');
  // From the last note, Tab leaves the column as normal (through the row's two copy buttons, then ✕).
  await p.click(note(2));
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.classList.contains('btn-sak-class-del')), true);

  // Description and note share the free space equally; in a narrow window the note keeps ≥ 8rem.
  const widths = () => p.$eval('.sak-class-row[data-idx="0"]', (r) => ({
    desc: r.querySelector('.sak-class-desc').getBoundingClientRect().width,
    note: r.querySelector('.sak-class-note-input').getBoundingClientRect().width,
    rem: parseFloat(getComputedStyle(document.documentElement).fontSize) }));
  let w = await widths();
  assert.ok(Math.abs(w.desc - w.note) <= 2, 'equal split: ' + JSON.stringify(w));
  await p.setViewportSize({ width: 700, height: 900 });
  w = await widths();
  assert.ok(w.note >= 8 * w.rem - 1, 'note keeps at least 8rem: ' + JSON.stringify(w));
  assert.ok(w.desc < w.note, 'the description shrinks first: ' + JSON.stringify(w));
  assert.equal(await p.$eval('.sak-class-row[data-idx="0"] .sak-class-desc', (e) => getComputedStyle(e).textOverflow), 'ellipsis');
  await p.setViewportSize({ width: 1440, height: 900 });

  // A tab that becomes read-only while the list is drawn: focusing the note locks it.
  await p.evaluate(() => { window._realRO = window.isReadOnlyTab; window.isReadOnlyTab = () => true; });
  await p.click(note(1));
  assert.equal(await p.$eval(note(1), (e) => e.readOnly), true);
  await p.evaluate(() => { window.isReadOnlyTab = window._realRO; renderSakClasses(loadSakData(activeSakId)); });

  // Deleting a class takes its note with it.
  await p.click('.btn-sak-class-del[data-idx="0"]');
  assert.ok((await cls()).every((c) => !/^signatur/.test(c.note || '')));
  await p.click(note(0));
  await p.keyboard.type('bakgrunn');
  await p.keyboard.press('Enter');
  await p.screenshot({ path: process.env.CPC_SHOT2 || '/dev/null', clip: await (await p.$('[data-sak-section="cpc"]')).boundingBox() }).catch(() => {});
  await s.close();
});
