'use strict';
// Browser tests for "Case page, work first": folded checklists, one Notater
// block, header meta line, claims empty state, and claims table on the first
// screen. NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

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
const open = (w, opts) => h.openCase(browser, w, opts);

e2e('AC1: Vurdering, Klasser, Notater og stikkord, Sjekkliste in that order on screen', async () => {
  const s = await open(1440);
  const order = await s.page.evaluate(() => Array.from(document.querySelectorAll('.sak-phase')).map((p) => p.dataset.phase));
  assert.deepEqual(order, ['vurdering', 'gransking', 'saken', 'sjekkliste']);
  await s.close();
});

e2e('claims table is on the first screen at 1440x900', async () => {
  const s = await open(1440);
  await s.page.evaluate(() => window.scrollTo(0, 0));
  const top = await s.page.evaluate(() => document.querySelector('.sak-claims-table tbody tr').getBoundingClientRect().top);
  assert.ok(top < 900, 'first claim row top = ' + top);
  await s.close();
});

e2e('AC4: folds start closed, open on click, ticking updates the count', async () => {
  const s = await open(1440);
  const p = s.page;
  const fold = p.locator('.sak-fold[data-fold="forberedelse"]');
  const head = fold.locator('.sak-fold-head');
  assert.equal(await head.getAttribute('aria-expanded'), 'false');
  assert.equal(await fold.locator('.sak-fold-body').isHidden(), true);
  const controls = await head.getAttribute('aria-controls');
  assert.equal(await p.locator('#' + controls).count(), 1);
  const total = await fold.locator('.sak-checkbox').count();
  assert.match(await fold.locator('.sak-fold-count').textContent(), new RegExp('^0 / ' + total + '$'));
  await head.click();
  assert.equal(await head.getAttribute('aria-expanded'), 'true');
  await fold.locator('.sak-checkbox').first().check();
  assert.match(await fold.locator('.sak-fold-count').textContent(), new RegExp('^1 / ' + total + '$'));
  // the summary card follows the tick (33 items in the default template)
  assert.match(await p.locator('#sak-prog-checklist-pct').textContent(), /^1 \/ \d+$/);
  // open state survives a re-render
  await p.evaluate((id) => navigateTo('hjem') || navigateTo('sak/' + id), CASE_ID);
  await p.evaluate((id) => navigateTo('sak/' + id), CASE_ID);
  assert.equal(await p.locator('.sak-fold[data-fold="forberedelse"] .sak-fold-head').getAttribute('aria-expanded'), 'true');
  await s.close();
});

e2e('checklist group titles are still headings', async () => {
  const s = await open(1440);
  const n = await s.page.locator('h2.sak-fold-h .sak-fold-head').count();
  assert.ok(n >= 3, 'headings: ' + n);
  await s.close();
});

e2e('AC7: both notes fields are visible and keep their storage', async () => {
  const s = await open(1440);
  const p = s.page;
  assert.equal(await p.locator('#sak-case-notes').isVisible(), true);
  assert.equal(await p.locator('#sak-notes').isVisible(), true);
  await p.fill('#sak-case-notes', 'synlig tekst');
  await p.fill('#sak-notes', 'intern tekst');
  const stored = await p.evaluate((id) => ({
    vis: JSON.parse(localStorage.getItem('pt_cases'))[0].notes,
    int: JSON.parse(localStorage.getItem('pt_sak_' + id)).sakNotes
  }), CASE_ID);
  assert.deepEqual(stored, { vis: 'synlig tekst', int: 'intern tekst' });
  assert.equal(await p.locator('#sak-case-notes-count').textContent(), '12 / 40');
  await s.close();
});

e2e('visible note: max 40 characters, one line', async () => {
  const s = await open(1440);
  const p = s.page;
  await p.click('#sak-case-notes');
  await p.keyboard.type('Ring');
  await p.keyboard.press('Enter');
  await p.keyboard.type(' søker ' + 'x'.repeat(60));
  const v = await p.inputValue('#sak-case-notes');
  assert.equal(v.length, 40);
  assert.ok(!/\n/.test(v), JSON.stringify(v));
  // Innlimte linjeskift blir mellomrom
  await p.fill('#sak-case-notes', '');
  await p.evaluate(() => {
    const el = document.getElementById('sak-case-notes');
    el.focus(); el.value = 'linje en\nlinje to';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await p.inputValue('#sak-case-notes'), 'linje en linje to');
  assert.equal(await p.locator('#sak-case-notes-warn').isVisible(), false);
  await s.close();
});

e2e('an old note over the limit is kept, warned about and can be moved to Intern', async () => {
  const s = await open(1440);
  const p = s.page;
  const long = 'Gammelt notat\nmed flere linjer og ' + 'mye tekst '.repeat(5);
  await p.evaluate(({ id, long }) => {
    cases[0].notes = long; saveCases();
    navigateTo('hjem'); navigateTo('sak/' + id);
  }, { id: CASE_ID, long });
  assert.equal(await p.inputValue('#sak-case-notes'), long);
  assert.equal(await p.locator('#sak-case-notes-warn').isVisible(), true);
  await p.fill('#sak-notes', 'Intern fra før');
  await p.click('#btn-note-to-int');
  const stored = await p.evaluate((id) => ({
    vis: JSON.parse(localStorage.getItem('pt_cases'))[0].notes,
    int: JSON.parse(localStorage.getItem('pt_sak_' + id)).sakNotes
  }), CASE_ID);
  assert.equal(stored.vis, '');
  assert.equal(stored.int, 'Intern fra før\n\n' + long.trim());
  assert.equal(await p.inputValue('#sak-notes'), stored.int);
  assert.equal(await p.locator('#sak-case-notes-warn').isVisible(), false);
  await s.close();
});

e2e('AC9: new controls are keyboard reachable with a visible focus ring', async () => {
  const s = await open(1440);
  const p = s.page;
  for (const sel of ['.sak-fold-head', '.sak-seg-btn']) {
    await p.focus(sel);
    const ring = await p.evaluate((q) => {
      const cs = getComputedStyle(document.querySelector(q));
      return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
    }, sel);
    assert.equal(ring, true, sel + ' needs a focus ring');
  }
  await s.close();
});

e2e('AC10: hostile title is rendered as text in the header meta line', async () => {
  const s = await open(1440);
  const p = s.page;
  await p.evaluate(() => {
    const c = cases[0];
    c.title = '<img src=x onerror="window.__pwned=1">';
    renderSakMeta(c);
  });
  assert.equal(await p.locator('#sak-meta-line img').count(), 0);
  assert.match(await p.locator('#sak-meta-line').textContent(), /<img src=x/);
  assert.equal(await p.evaluate(() => window.__pwned), undefined);
  await s.close();
});

e2e('AC5: zero claims shows an empty state, not an empty table', async () => {
  const s = await open(1440, { numClaims: 0 });
  const p = s.page;
  assert.equal(await p.locator('#sak-claims-empty').isVisible(), true);
  assert.equal(await p.locator('.sak-claims-table').isVisible(), false);
  await p.click('#btn-claims-empty-set');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'sak-num-claims');
  await s.close();
});

e2e('AC3: oppdrag shows no claim sections and no phase of only hidden sections', async () => {
  const s = await open(1440, { type: 'oppdrag' });
  const p = s.page;
  assert.equal(await p.locator('.sak-claims-table').isVisible(), false);
  assert.equal(await p.locator('#sak-phase-vurdering').isVisible(), false);
  assert.match(await p.locator('#sak-meta-line').textContent(), /Varighet 3 arb\.dager/);
  assert.equal(await p.locator('#sak-phase-gransking').isVisible(), false);
  assert.equal(await p.locator('#sak-phase-sjekkliste').isVisible(), false);
  assert.equal(await p.locator('.sak-fold').count(), 0);
  assert.equal(await p.locator('#sak-case-notes').isVisible(), true);
  await s.close();
});

e2e('meta line: only the title is styled as a title; empty fields are hidden', async () => {
  const s = await open(1440);
  const p = s.page;
  const sizes = await p.evaluate(() => {
    const c = cases[0];
    const out = {};
    c.type = 'oppdrag';
    c.duration = 3;
    c.title = '';
    renderSakMeta(c);
    const spans = Array.from(document.querySelectorAll('#sak-meta-line > span'));
    out.noTitle = spans.map((x) => ({ t: x.textContent, fs: getComputedStyle(x).fontSize }));
    c.title = 'En tittel';
    renderSakMeta(c);
    const sp2 = Array.from(document.querySelectorAll('#sak-meta-line > span'));
    out.withTitle = sp2.map((x) => ({ t: x.textContent, fs: getComputedStyle(x).fontSize }));
    return out;
  });
  assert.ok(sizes.noTitle.length >= 1, 'need a field: ' + JSON.stringify(sizes.noTitle));
  const small = sizes.noTitle[0].fs;
  assert.ok(sizes.noTitle.every((x) => x.fs === small), 'no span is title-sized without a title: ' + JSON.stringify(sizes.noTitle));
  assert.equal(small, sizes.withTitle[1].fs, 'the first field without a title has the size of a field, not of a title');
  assert.ok(sizes.noTitle.every((x) => !x.t.includes('—')), 'no placeholders: ' + JSON.stringify(sizes.noTitle));
  assert.notEqual(sizes.withTitle[0].fs, sizes.withTitle[1].fs, 'title is larger than the other fields');
  await s.close();
});

e2e('the checklist groups stand together in work order; notes come before tags', async () => {
  const s = await open(1440);
  const r = await s.page.evaluate(() => ({
    folds: Array.from(document.querySelectorAll('#sak-phase-sjekkliste .sak-fold')).map((f) => f.dataset.fold),
    all: document.querySelectorAll('#view-sak .sak-fold').length,
    desc: document.getElementById('sak-phase-desc-sjekkliste').textContent,
    secs: Array.from(document.querySelectorAll('#sak-phase-saken .sak-section')).map((x) => x.dataset.sakSection)
  }));
  assert.deepEqual(r.folds, ['forberedelse', 'gransking', 'rapport']);
  assert.equal(r.all, 3);
  assert.equal(r.desc, 'Forberedelse, Gransking og Rapport');
  assert.deepEqual(r.secs, ['notes', 'info']);
  await s.close();
});

e2e('Viderebehandling: notes are open, Klasser and Sjekkliste are closed; an empty template hides Sjekkliste', async () => {
  const s = await open(1440, { status: 'viderebehandling' });
  const p = s.page;
  assert.equal(await p.locator('#sak-notes').isVisible(), true);
  assert.equal(await p.locator('#sak-phase-body-gransking').isVisible(), false);
  assert.equal(await p.locator('#sak-phase-body-sjekkliste').isVisible(), false);
  assert.equal(await p.locator('#sak-phase-sjekkliste').isVisible(), true);
  await p.evaluate((id) => { saveChecklistTemplate([]); renderSak(id); }, CASE_ID);
  assert.equal(await p.locator('#sak-phase-sjekkliste').isVisible(), false);
  await s.close();
});

e2e('AC1: the sections stand in the same order in every status, also overdue', async () => {
  const s = await open(1440);
  for (const st of ['ny', 'fristarkiv', 'viderebehandling', 'avsluttet']) {
    const shown = await s.page.evaluate(([id, status]) => {
      cases[0].status = status; cases[0].dueDate = '2020-01-10'; renderSak(id);
      return Array.from(document.querySelectorAll('.sak-phase')).filter((p) => p.offsetHeight)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((p) => p.querySelector('.sak-phase-name').textContent);
    }, [CASE_ID, st]);
    assert.deepEqual(shown, ['Vurdering', 'Klasser', 'Notater og stikkord', 'Sjekkliste'], st);
  }
  await s.close();
});
