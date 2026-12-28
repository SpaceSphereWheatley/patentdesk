'use strict';
// Browser tests for v4.91.0 «Bigger click targets, calmer and clearer dialogs,
// pulse on rare saves». NOT part of `npm test`; run with:
//   node --test --test-reporter=dot test/e2e/uxPolish.e2e.js
// Sizes «at rest» below were measured on v4.90.0 at 1440 px before the change.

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
const open = (opts) => h.openCase(browser, 1440, opts);

// ── Helpers run in the page ───────────────────────────────────────────────
// For each visible element matching sel: its rect, and whether a 24×24 box
// centred on it (or its own box, if bigger) hits the element at the centre,
// the four edge midpoints and the four corners (1 px inside).
async function hitReport(page, sel) {
  return page.evaluate((sel) => {
    return Array.from(document.querySelectorAll(sel)).filter((e) => e.offsetParent && e.getClientRects().length).map((e) => {
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = e.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hw = Math.max(r.width, 24) / 2 - 1, hh = Math.max(r.height, 24) / 2 - 1;
      // Corners 3 px in: the browser leaves rounded corners out of clicks
      const cw = hw - 2, ch = hh - 2;
      const pts = [[0, 0], [-hw, 0], [hw, 0], [0, -hh], [0, hh], [-cw, -ch], [cw, -ch], [-cw, ch], [cw, ch]];
      const misses = pts.filter(([dx, dy]) => {
        const hit = document.elementFromPoint(cx + dx, cy + dy);
        return !(hit && (hit === e || e.contains(hit)));
      }).map(([dx, dy]) => dx.toFixed(0) + ',' + dy.toFixed(0) + '→' + ((document.elementFromPoint(cx + dx, cy + dy) || {}).className || 'null'));
      return { w: r.width, h: r.height, misses: misses, label: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20) };
    });
  }, sel);
}
// Every point of an element's own box hits that element (no neighbour's
// extended click area lies on top of it).
async function ownBoxClear(page, sel) {
  return page.evaluate((sel) => {
    const bad = [];
    document.querySelectorAll(sel).forEach((e) => {
      if (!e.offsetParent) return;
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = e.getBoundingClientRect();
      [[0.5, 0.5], [0.08, 0.5], [0.92, 0.5], [0.5, 0.1], [0.5, 0.9]].forEach(([fx, fy]) => {
        const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        if (!(hit && (hit === e || e.contains(hit)))) bad.push(sel + ' ' + fx + ',' + fy + ' → ' + (hit ? hit.className : 'null'));
      });
    });
    return bad;
  }, sel);
}
function assertTargets(list, sel) {
  assert.ok(list.length > 0, 'no visible ' + sel);
  list.forEach((t) => assert.deepEqual(t.misses, [], sel + ' «' + t.label + '» misses: ' + t.misses.join(' ')));
}
async function sizeOf(page, sel) {
  return page.evaluate((sel) => {
    const e = Array.from(document.querySelectorAll(sel)).find((x) => x.offsetParent);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10];
  }, sel);
}
function near(actual, expected, sel) {
  assert.ok(actual, sel + ' not found');
  assert.ok(Math.abs(actual[0] - expected[0]) <= 0.6 && Math.abs(actual[1] - expected[1]) <= 0.6,
    sel + ' size changed: ' + actual + ' vs ' + expected);
}
async function openVacationPicker(page) {
  await page.evaluate(() => navigateTo('innstillinger'));
  await page.evaluate(() => document.getElementById('settings-tab-arbeidsmengde').click());
  await page.click('#btn-vac-add-open');
  await page.locator('#vac-from').locator('xpath=..').locator('.dp-trigger').click();
  await page.waitForSelector('.dp-popup .dp-day:not(.dp-day-empty)');
}
async function focusId(page) {
  return page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.tagName.toLowerCase() + ':' + (a.name || '') + ':' + (a.value || '')) : null; });
}
async function anim(page, sel) {
  return page.evaluate((sel) => {
    const e = document.querySelector(sel); const cs = getComputedStyle(e);
    const s = (v) => parseFloat(v) * (v.trim().endsWith('ms') ? 0.001 : 1);
    return { name: cs.animationName, dur: s(cs.animationDuration), delay: s(cs.animationDelay) };
  }, sel);
}

// ── A. Click targets ──────────────────────────────────────────────────────
e2e('AC1/AC3: case page targets reach 24×24 and keep their size at rest', async () => {
  const s = await open();
  const p = s.page;
  const AT_REST = {
    '.mh-ext': [20, 20], '.mh-ops': [20, 20], '.mh-flag': [25.6, 20], '.claim-doc-chip:not(.claim-doc-chip-placeholder)': [51.2, 20],
    '.sak-num-tog': [24, 22.5], '.btn-icon-sm': [39.9, 22], '.upd-btn': [219, 17.4]
  };
  for (const sel of Object.keys(AT_REST)) {
    near(await sizeOf(p, sel), AT_REST[sel], sel);
    assertTargets(await hitReport(p, sel), sel);
  }
  await s.close();
});

e2e('AC1: the claim label is at least 24 px tall', async () => {
  const s = await open();
  const sz = await sizeOf(s.page, '.sak-tag-display');
  assert.ok(sz[1] >= 24, 'label height ' + sz[1]);
  assertTargets(await hitReport(s.page, '.sak-tag-display'), '.sak-tag-display');
  await s.close();
});

e2e('AC4: claim row heights are unchanged (independent and dependent)', async () => {
  const s = await open();
  const hs = await s.page.evaluate(() => {
    const rows = document.querySelectorAll('.sak-claims-table tbody tr[data-claim]');
    return [rows[0].getBoundingClientRect().height, rows[1].getBoundingClientRect().height];
  });
  assert.ok(Math.abs(hs[0] - 47.5) <= 0.6, 'independent row ' + hs[0]);
  assert.ok(Math.abs(hs[1] - 47) <= 0.6, 'dependent row ' + hs[1]);
  await s.close();
});

e2e('AC1/AC3: Hjem and list targets reach 24×24 and keep their size at rest', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('hjem'));
  await p.waitForTimeout(150);
  const HJEM = { '.tl-horizon-btn': [35.3, 18.8], '.home-row-more-btn': [31.6, 23.1] };
  for (const sel of Object.keys(HJEM)) near(await sizeOf(p, sel), HJEM[sel], sel);
  // «⇄ Planlegg» and ▾ sit in a clipping frame, so they get more size instead
  const caret = await sizeOf(p, '.tl-plan-caret'), plan = await sizeOf(p, '.tl-plan-btn');
  assert.ok(caret[0] >= 24 && caret[1] >= 24, 'caret ' + caret);
  assert.ok(plan[1] >= 24 && Math.abs(plan[0] - 78.5) <= 0.6, 'plan button ' + plan);
  for (const sel of ['.tl-plan-caret', '.tl-plan-btn', '.tl-horizon-btn', '.home-row-more-btn']) assertTargets(await hitReport(p, sel), sel);
  await p.evaluate(() => navigateTo('ny'));
  await p.waitForTimeout(150);
  await p.hover('.case-card');   // the card's buttons respond only while it is hovered
  near(await sizeOf(p, '.btn-card-hist'), [27.4, 22], '.btn-card-hist');
  near(await sizeOf(p, '.btn-card-more'), [31.6, 23.1], '.btn-card-more');
  for (const sel of ['.btn-card-hist', '.btn-card-more']) assertTargets(await hitReport(p, sel), sel);
  await s.close();
});

e2e('AC1: date picker icon, month arrows and days reach 24×24', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.evaluate(() => document.getElementById('settings-tab-arbeidsmengde').click());
  await p.click('#btn-vac-add-open');
  near(await sizeOf(p, '#vac-add-form .dp-trigger'), [14, 14], '.dp-trigger');
  assertTargets(await hitReport(p, '#vac-add-form .dp-trigger'), '.dp-trigger');
  await p.locator('#vac-from').locator('xpath=..').locator('.dp-trigger').click();
  await p.waitForSelector('.dp-popup .dp-day:not(.dp-day-empty)');
  for (const sel of ['.dp-popup .dp-nav', '.dp-popup .dp-day:not(.dp-day-empty)']) {
    const sz = await sizeOf(p, sel);
    assert.ok(sz[0] >= 24 && sz[1] >= 24, sel + ' ' + sz);
    assertTargets(await hitReport(p, sel), sel);
  }
  await s.close();
});

e2e('AC2: no extended click area lies on top of a neighbour', async () => {
  const s = await open();
  const p = s.page;
  const CASE = ['.mh-ext', '.mh-ops', '.mh-flag', '.mh-edit', '.claim-doc-chip:not(.claim-doc-chip-placeholder)', '.sak-num-tog', '.sak-tag-display',
    '.sak-dep-inp', '.sak-tri-btn', '.btn-icon-sm', '.upd-btn', '.sak-claim-note'];
  let bad = [];
  for (const sel of CASE) bad = bad.concat(await ownBoxClear(p, sel));
  await p.evaluate(() => navigateTo('hjem'));
  await p.waitForTimeout(150);
  for (const sel of ['.tl-plan-btn', '.tl-plan-caret', '.tl-horizon-btn', '.home-row-more-btn']) bad = bad.concat(await ownBoxClear(p, sel));
  await p.evaluate(() => navigateTo('ny'));
  await p.waitForTimeout(150);
  await p.hover('.case-card');
  for (const sel of ['.btn-card-hist', '.btn-card-more']) bad = bad.concat(await ownBoxClear(p, sel));
  await openVacationPicker(p);
  for (const sel of ['.dp-popup .dp-nav', '.dp-popup .dp-day:not(.dp-day-empty)']) bad = bad.concat(await ownBoxClear(p, sel));
  // The icon has always sat inside the date field's right edge; its larger
  // click area must still leave the text part of the field to the field.
  const fieldHits = await p.evaluate(() => {
    const e = document.getElementById('vac-from'); const r = e.getBoundingClientRect();
    return [0.08, 0.5, 0.7].map((fx) => document.elementFromPoint(r.left + r.width * fx, r.top + r.height / 2) === e);
  });
  assert.deepEqual(fieldHits, [true, true, true], 'date field text area');
  assert.deepEqual(bad, []);
  await s.close();
});

// ── B. Dialogs ────────────────────────────────────────────────────────────
// Where focus lands when openBackdrop opens each dialog on its own. The
// openers of Rediger sak, stikkord and Brev sendt move focus themselves —
// those are checked through the real flow below.
const FOCUS_ON_OPEN = {
  'big-tl-backdrop': 'big-tl-close', 'history-backdrop': 'btn-history-close',
  'confirm-backdrop': 'btn-confirm-cancel', 'claims-reduce-backdrop': 'btn-claims-reduce-keep',
  'mh-replace-backdrop': 'btn-mh-replace-keep', 'complete-backdrop': 'btn-complete-cancel',
  'fristarkiv-choice-backdrop': 'f-svar-received', 'videre-choice-backdrop': 'btn-videre-fristarkiv',
  'frist-backdrop': 'f-frist', 'medl-send-backdrop': 'medl-send-reader',
  'backup-restore-backdrop': 'btn-backup-restore-close', 'workfile-conflict-backdrop': 'btn-wf-keep-local',
  'cle-backdrop': 'btn-cle-close', 'concl-backdrop': 'btn-concl-tpl-close', 'delete-all-backdrop-1': 'btn-delete-all-cancel1',
  'delete-all-backdrop-2': 'btn-delete-all-cancel2', 'reset-backdrop': 'btn-reset-cancel',
  'about-backdrop': 'btn-about-close', 'import-backdrop': 'import-mode:replace', 'cle-reset-backdrop': 'btn-cle-reset-cancel',
  'search-backdrop': 'global-search-input', 'shortcuts-backdrop': 'btn-shortcuts-close',
  'onboarding-backdrop': 'input-onb-name'
};

async function checkFocusOnOpen(p) {
  const wrong = [];
  for (const id of Object.keys(FOCUS_ON_OPEN)) {
    const got = await p.evaluate((id) => {
      openBackdrop(id);
      const a = document.activeElement; const r = a.id || (a.name + ':' + a.value); closeBackdrop(id); return r;
    }, id);
    if (got !== FOCUS_ON_OPEN[id]) wrong.push(id + ': ' + got + ' (want ' + FOCUS_ON_OPEN[id] + ')');
  }
  return wrong;
}

e2e('AC5: focus lands on the right element when each dialog opens', async () => {
  const s = await open();
  assert.deepEqual(await checkFocusOnOpen(s.page), []);
  await s.close();
});

// Dialogs whose opener moves focus itself: checked through the real opener.
e2e('AC5: Rediger sak opens with focus in its first field', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate((id) => openModal(cases.find((c) => c.id === id)), CASE_ID);
  await p.waitForTimeout(120);
  assert.equal(await focusId(p), 'f-case-number', 'Rediger sak');
  await s.close();
});

// The dev to-do list moved from the left nav into Innstillinger › Utviklingsliste.
e2e('Utviklingsliste is a settings tab under Eierverktøy, not a nav button', async () => {
  const s = await open();
  const p = s.page;
  assert.equal(await p.$('#nav-devtodo'), null, 'no nav button');
  assert.equal(await p.$('#devtodo-backdrop'), null, 'no dialog');
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.click('#settings-tab-utvikling');
  await p.waitForTimeout(80);
  assert.equal(await p.isVisible('#dt-input'), true);
  await p.fill('#dt-input', 'Testpunkt');
  await p.press('#dt-input', 'Enter');
  await p.waitForTimeout(80);
  assert.match(await p.textContent('#dt-list'), /Testpunkt/);
  assert.equal(await p.textContent('#nav-devtodo-count'), '1');
  // Arrow keys reach the new tab from Bruk
  await p.focus('#settings-tab-bruk');
  await p.keyboard.press('ArrowDown');
  assert.equal(await focusId(p), 'settings-tab-utvikling');
  await s.close();
});

e2e('AC6: stikkord dialog focuses the first outcome when closing Ny and Viderebehandling', async () => {
  for (const status of ['ny', 'viderebehandling']) {
    const s = await open({ status: status });
    await s.page.evaluate((id) => runStatusTransition(id, 'avsluttet'), CASE_ID);
    await s.page.waitForTimeout(150);
    assert.equal(await focusId(s.page), 'input:outcome:meddelt', status);
    await s.close();
  }
});

e2e('AC6: stikkord dialog focuses the first OP outcome when closing an OP case', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate((id) => {
    const c = cases.find((x) => x.id === id);
    c.type = 'op'; c.status = 'op_avgjorelse'; c.op = { number: 'OP 2026/00012', received: '2026-06-01' };
    runStatusTransition(id, 'avsluttet');
  }, CASE_ID);
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.getElementById('tag-backdrop').classList.contains('open')), true);
  assert.equal(await focusId(p), 'input:op-outcome:opprettholdt');
  await s.close();
});

e2e('AC6: closing an Oppdrag does not open the stikkord dialog', async () => {
  const s = await open({ type: 'oppdrag', numClaims: 0 });
  await s.page.evaluate((id) => runStatusTransition(id, 'avsluttet'), CASE_ID);
  await s.page.waitForTimeout(150);
  assert.equal(await s.page.evaluate(() => document.getElementById('tag-backdrop').classList.contains('open')), false);
  await s.close();
});

e2e('AC7: Brev sendt (Ny) reaches the date field; Svar mottatt (Fristarkiv) opens in it', async () => {
  let s = await open();
  await s.page.evaluate((id) => runStatusTransition(id, 'fristarkiv', { skipConfirm: true }), CASE_ID);
  await s.page.waitForTimeout(100);
  await s.page.click('#btn-tag-confirm');
  await s.page.waitForTimeout(100);
  assert.equal(await focusId(s.page), 'f-frist');
  await s.close();
  s = await open({ status: 'fristarkiv' });
  await s.page.evaluate((id) => runStatusTransition(id, 'viderebehandling', { skipConfirm: true }), CASE_ID);
  await s.page.waitForTimeout(100);
  assert.equal(await focusId(s.page), 'f-svar-received');
  await s.close();
});

e2e('AC8: a frequent dialog fades in within 100 ms, with no scale or slide', async () => {
  const s = await open();
  const p = s.page;
  for (const id of ['complete-backdrop', 'frist-backdrop', 'tag-backdrop']) {
    await p.evaluate((id) => openBackdrop(id), id);
    const bd = await anim(p, '#' + id);
    const m = await anim(p, '#' + id + ' .modal');
    assert.ok(bd.delay + bd.dur <= 0.1, id + ' backdrop ' + JSON.stringify(bd));
    assert.ok(m.delay + m.dur <= 0.1, id + ' dialog ' + JSON.stringify(m));
    assert.notEqual(m.name, 'modalIn', id + ' dialog still scales');
    await p.evaluate((id) => closeBackdrop(id), id);
  }
  await s.close();
});

e2e('AC9: a rare dialog is staged: backdrop, then dialog, all within 300 ms', async () => {
  const s = await open();
  const p = s.page;
  for (const id of ['about-backdrop', 'shortcuts-backdrop', 'import-backdrop']) {
    await p.evaluate((id) => openBackdrop(id), id);
    const bd = await anim(p, '#' + id);
    const m = await anim(p, '#' + id + ' .modal');
    assert.ok(bd.dur > 0 && bd.delay === 0, id + ' backdrop ' + JSON.stringify(bd));
    assert.equal(m.name, 'modalIn', id);
    assert.ok(m.delay > 0, id + ' dialog should start after the backdrop ' + JSON.stringify(m));
    assert.ok(m.delay + m.dur <= 0.3, id + ' total ' + JSON.stringify(m));
    await p.evaluate((id) => closeBackdrop(id), id);
  }
  await s.close();
});

e2e('AC10: case lists show at once, with no fade (also «Alle saker» and an empty list)', async () => {
  const s = await open();
  const p = s.page;
  // 'avsluttet' is the «Alle saker» page; the test case is a Ny application,
  // so the Oppdrag list is empty.
  const PAGES = { ny: 1, viderebehandling: null, oppdrag: 0, fristarkiv: null, avsluttet: 1 };
  for (const page of Object.keys(PAGES)) {
    await p.evaluate((pg) => navigateTo(pg), page);
    const lists = await p.evaluate(() => Array.from(document.querySelectorAll('.case-list, .table-section'))
      .filter((e) => e.offsetParent).map((e) => ({ anim: getComputedStyle(e).animationName, cards: e.querySelectorAll('.case-card').length })));
    assert.ok(lists.length > 0, page + ': no list shown');
    lists.forEach((l) => assert.equal(l.anim, 'none', page + ' list animates: ' + l.anim));
    if (PAGES[page] !== null) assert.equal(lists[0].cards, PAGES[page], page + ' cards');
  }
  await s.close();
});

e2e('AC11: with «reduce motion», nothing moves and focus still lands right', async () => {
  const s = await open();
  const p = s.page;
  await p.emulateMedia({ reducedMotion: 'reduce' });
  for (const id of ['complete-backdrop', 'about-backdrop']) {
    await p.evaluate((id) => openBackdrop(id), id);
    assert.equal((await anim(p, '#' + id)).name, 'none', id + ' backdrop');
    assert.equal((await anim(p, '#' + id + ' .modal')).name, 'none', id + ' dialog');
    await p.evaluate((id) => closeBackdrop(id), id);
  }
  await p.evaluate(() => showToast('test'));
  assert.equal((await anim(p, '.save-toast')).name, 'none', 'toast');
  await p.evaluate(() => { const b = document.getElementById('btn-copy-main-sel'); pulseConfirm(b); });
  assert.equal((await anim(p, '#btn-copy-main-sel')).name, 'none', 'pulse');
  assert.equal(await p.evaluate(() => document.getElementById('btn-copy-main-sel').classList.contains('pulse-ok')), true, 'ring still shows');
  assert.deepEqual(await checkFocusOnOpen(p), []);
  await s.close();
});

// ── C. Pulse ──────────────────────────────────────────────────────────────
async function withClasses(p) {
  await p.evaluate((id) => {
    const d = JSON.parse(localStorage.getItem('pt_sak_' + id));
    d.classes = [{ code: 'F28D 7/10', inUse: true }, { code: 'A01K 61/80', inUse: true }];
    localStorage.setItem('pt_sak_' + id, JSON.stringify(d));
    navigator.clipboard.writeText = () => Promise.resolve();
  }, CASE_ID);
}
const pulsing = (p, sel) => p.evaluate((sel) => document.querySelector(sel).classList.contains('pulse-ok'), sel);

// withClasses ticks both classes «I bruk», so the toast says «(valgte)»
e2e('AC12: both copy-classes buttons pulse, and the toast still shows', async () => {
  const s = await open();
  const p = s.page;
  await withClasses(p);
  for (const [id, toast] of [['btn-copy-main-sel', 'Hovedgrupper \\(valgte\\) kopiert'], ['btn-copy-rough-sel', 'Grovklasser \\(valgte\\) kopiert']]) {
    await p.evaluate((id) => document.getElementById(id).click(), id);
    await p.waitForTimeout(80);
    assert.equal(await pulsing(p, '#' + id), true, id);
    assert.match(await p.locator('.save-toast').last().textContent(), new RegExp(toast));
  }
  await s.close();
});

e2e('AC12: adding a vacation pulses the new row in the list', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.evaluate(() => document.getElementById('settings-tab-arbeidsmengde').click());
  await p.click('#btn-vac-add-open');
  await p.fill('#vac-from', '2027.07.05');
  await p.fill('#vac-to', '2027.07.23');
  await p.click('#btn-vac-add');
  await p.waitForTimeout(80);
  const rows = await p.evaluate(() => Array.from(document.querySelectorAll('#vacation-list .pulse-ok')).map((e) => e.textContent));
  assert.equal(rows.length, 1, 'pulsing rows: ' + rows.length);
  assert.match(rows[0], /2027/);
  await s.close();
});

e2e('AC12: a setting saved on change gives its field the ring', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  await p.evaluate(() => document.getElementById('settings-tab-arbeidsmengde').click());
  const id = await p.evaluate(() => {
    const el = document.querySelector('#settings-pane-arbeidsmengde input[type="number"]');
    el.value = String((parseInt(el.value, 10) || 10) + 1);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.id;
  });
  await p.waitForTimeout(80);
  assert.equal(await pulsing(p, '#' + id), true, id);
  await s.close();
});

e2e('AC12: every setting that saves on change gives its field the ring', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  // [selector, new value] — one change each, on the field's own pane
  const FIELDS = [
    ['#input-production-goal', '7'], ['#input-unassigned-reminder', '3'], ['#input-belegg-horizon', null],
    ['[data-dl-key]', '4'], ['[data-op-plan-key]', '9'], ['[data-ww-key]', '8'], ['[data-tb-key]', '2'],
    ['[data-soft-key]', null], ['#input-plan-max-postpone', '10'], ['#input-ops-key', 'k'], ['#input-ops-secret', 's'],
    ['#input-doc-root', 'C:\\Saker'], ['#input-case-source-url', 'https://example.com/saker'], ['#input-case-source-label', 'Saker']
  ];
  const missing = [];
  for (const [sel, val] of FIELDS) {
    const r = await p.evaluate(([sel, val]) => {
      const el = document.querySelector(sel);
      if (!el) return 'no field';
      const pane = el.closest('[id^="settings-pane-"]');
      if (pane) document.getElementById('settings-tab-' + pane.id.replace('settings-pane-', '')).click();
      if (el.tagName === 'SELECT') {
        const other = Array.from(el.options).find((o) => o.value !== el.value);
        el.value = other.value;
      } else el.value = val;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return el.classList.contains('pulse-ok') ? 'ok' : 'no ring';
    }, [sel, val]);
    if (r !== 'ok') missing.push(sel + ': ' + r);
  }
  assert.deepEqual(missing, []);
  await s.close();
});

e2e('AC12: saving the checklist template pulses the button that opened it (the dialog closes)', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  for (const opener of ['btn-cle-open', 'btn-cle-open-op']) {
    await p.evaluate((id) => {
      const b = document.getElementById(id);
      const pane = b.closest('[id^="settings-pane-"]');
      if (pane) document.getElementById('settings-tab-' + pane.id.replace('settings-pane-', '')).click();
      b.click();
    }, opener);
    await p.waitForTimeout(60);
    await p.click('#btn-cle-save');
    await p.waitForTimeout(60);
    assert.equal(await p.evaluate(() => document.getElementById('cle-backdrop').classList.contains('open')), false, 'dialog closed');
    assert.equal(await pulsing(p, '#' + opener), true, opener);
  }
  await s.close();
});

e2e('AC12: export to file (JSON, CSV, usage data) pulses its button, and the toast still shows', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => navigateTo('innstillinger'));
  for (const [id, toast] of [['btn-export', 'Lagret til'], ['btn-export-csv', 'Eksportert til'], ['usage-export', 'Lagret til']]) {
    await p.evaluate((id) => {
      const b = document.getElementById(id);
      const pane = b.closest('[id^="settings-pane-"]');
      if (pane) document.getElementById('settings-tab-' + pane.id.replace('settings-pane-', '')).click();
      b.click();
    }, id);
    await p.waitForTimeout(150);
    assert.equal(await pulsing(p, '#' + id), true, id);
    assert.match(await p.locator('.save-toast').last().textContent(), new RegExp(toast), id + ' toast');
  }
  await s.close();
});

e2e('AC12: the ✓ does not change the button size, so its neighbour stays put', async () => {
  const s = await open();
  const p = s.page;
  await withClasses(p);
  const rects = () => p.evaluate(() => ['btn-copy-main-sel', 'btn-copy-rough-sel'].map((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return [Math.round(r.left * 10) / 10, Math.round(r.width * 10) / 10];
  }));
  await p.evaluate(() => document.getElementById('btn-copy-main-sel').scrollIntoView({ block: 'center' }));
  const before = await rects();
  await p.evaluate(() => document.getElementById('btn-copy-main-sel').click());
  await p.waitForTimeout(500);   // after the squeeze, while the ring and ✓ show
  assert.equal(await pulsing(p, '#btn-copy-main-sel'), true);
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('btn-copy-main-sel'), '::before').content), '"✓"', '✓ shows');
  assert.deepEqual(await rects(), before, 'buttons moved or resized while pulsing');
  await s.close();
});

e2e('AC9: a rare dialog keeps no transform once it has opened', async () => {
  const s = await open();
  const p = s.page;
  await p.evaluate(() => openBackdrop('about-backdrop'));
  await p.waitForTimeout(400);   // well past the 60 ms delay + 200 ms rise
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#about-backdrop .modal')).transform), 'none');
  await s.close();
});

e2e('AC9: focus moves into a rare dialog at once, so keys never reach the page behind', async () => {
  const s = await open();
  const p = s.page;
  const r = await p.evaluate(() => {
    openBackdrop('onboarding-backdrop');
    const id = document.activeElement.id;
    closeBackdrop('onboarding-backdrop');
    return id;
  });
  assert.equal(r, 'input-onb-name');
  await s.close();
});

e2e('AC13: a second click restarts the pulse; back to normal 1.2 s after the last click', async () => {
  const s = await open();
  const p = s.page;
  await withClasses(p);
  const before = await p.evaluate(() => document.getElementById('btn-copy-main-sel').innerHTML);
  await p.evaluate(() => document.getElementById('btn-copy-main-sel').click());
  await p.waitForTimeout(700);
  await p.evaluate(() => document.getElementById('btn-copy-main-sel').click());
  await p.waitForTimeout(800);   // 1.5 s after the first click, 0.8 s after the second
  assert.equal(await pulsing(p, '#btn-copy-main-sel'), true, 'restarted');
  await p.waitForTimeout(600);   // 1.4 s after the second click
  assert.equal(await pulsing(p, '#btn-copy-main-sel'), false, 'ended');
  assert.equal(await p.evaluate(() => document.getElementById('btn-copy-main-sel').innerHTML), before, 'button restored');
  await s.close();
});

e2e('AC14: no pulse on checklist ticks, nyhet, status change or tab switch', async () => {
  const s = await open();
  const p = s.page;
  await p.locator('.sak-tri-btn[data-field="novelty"]').nth(2).click();
  await p.locator('.sak-fold[data-fold="forberedelse"] .sak-fold-head').click();
  await p.locator('.sak-fold[data-fold="forberedelse"] .sak-checkbox').first().check();
  await p.evaluate(() => { const t = document.querySelector('[data-feature="sak-tab-docs"]'); if (t) t.click(); });
  await p.evaluate(() => { const t = document.querySelector('[data-feature="sak-tab-overview"]'); if (t) t.click(); });
  await p.evaluate((id) => runStatusTransition(id, 'avsluttet'), CASE_ID);
  await p.click('#tag-outcome-group input[value="meddelt"]', { force: true });
  await p.click('#btn-tag-confirm');
  await p.waitForTimeout(80);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.pulse-ok').length), 0);
  await s.close();
});
