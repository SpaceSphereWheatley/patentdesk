'use strict';
// Browser tests for v4.92.0 «Expand instead of swap»: a case grows out of its
// card in 100 ms and shrinks back into it on «Tilbake», then the card gets a
// 0.6 s outline; phases and checklist folds open and close in 150 ms.
// NOT part of `npm test`; run with:
//   node --test --test-reporter=dot test/e2e/caseMorph.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const APP = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;
const HIST = [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }];
function kase(id, cn, status, due, over) {
  return Object.assign({ id, caseNumber: cn, status, dueDate: due, title: 'Sak ' + id, notes: '', tags: '',
    createdAt: '2026-10-01T08:00:00.000Z', history: HIST, type: 'sak', duration: null, caseBuffer: null }, over || {});
}
// 25 Ny cases so the list scrolls, plus one of every other kind.
const NY = Array.from({ length: 25 }, (_, i) => kase('ny' + i, '2026' + (1100 + i), 'ny', '2027-02-' + String(1 + i).padStart(2, '0')));
const CASES = NY.concat([
  kase('late', '20260999', 'ny', '2026-01-05'),                         // overdue
  kase('unas', '20260998', 'ny', '2027-03-20', { unassigned: true }),    // unassigned
  kase('fa', '20261200', 'fristarkiv', '2027-01-15'),
  kase('vb', '20261201', 'viderebehandling', '2027-01-20'),
  kase('opp', 'OPPDRAG-1', 'ny', '2027-01-25', { type: 'oppdrag', duration: 3 }),
  kase('opc', 'OP 2026/00001', 'op_formalia', '2027-01-28', { type: 'op', op: { number: 'OP 2026/00001', received: '2026-12-01' } })
]);
async function newPage(opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(([cs, noVt, claims]) => {
    if (noVt) { delete Document.prototype.startViewTransition; }
    // Record every view transition the app starts: which element carried the
    // morph name before and after, and the morph's own animation timing.
    window.__vt = [];
    if (Document.prototype.startViewTransition) {
      const orig = Document.prototype.startViewTransition;
      Document.prototype.startViewTransition = function(arg) {
        const named = () => { const el = Array.from(document.querySelectorAll('*')).find((e) => e.style.viewTransitionName === 'pd-case'); return el ? (el.dataset.id || el.id) : null; };
        const rec = { from: named(), to: null, dur: null, skipped: false };
        window.__vt.push(rec);
        const vt = orig.call(this, arg);
        vt.updateCallbackDone.then(() => { rec.to = named(); });
        vt.ready.then(() => {
          const a = document.getAnimations().find((x) => x.effect && x.effect.pseudoElement === '::view-transition-group(pd-case)');
          rec.dur = a ? a.effect.getTiming().duration : null;
        }).catch(() => { rec.skipped = true; });
        return vt;
      };
    }
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify(cs));
    localStorage.setItem('pt_sak_ny3', JSON.stringify({ numClaims: claims, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [],
      claims: Array.from({ length: claims }, (_, i) => ({ num: i + 1, independent: i === 0, dependsOn: i === 0 ? [] : [1], label: '', notes: '', novelty: null, inventive: null })) }));
  }, [CASES, !!opts.noVt, opts.claims || 3]);
  await page.goto(APP + '#' + (opts.hash || 'ny'));
  await page.waitForTimeout(150);
  return { page, errors, close: () => ctx.close() };
}
const vts = (p) => p.evaluate(() => window.__vt.map((r) => Object.assign({}, r)));
const settle = (p) => p.waitForTimeout(300);
// Ro på siden: ingen animasjon går og ingen overgangsnavn står igjen. En fast
// pause kunne ende midt i animasjonen på en travel maskin.
const quiet = (p) => p.waitForFunction(() => document.getAnimations().length === 0 &&
  !Array.from(document.querySelectorAll('*')).some((e) => e.style.viewTransitionName), null, { timeout: 5000 }).catch(() => {});
const onCase = (p) => p.evaluate(() => ({ page: activePage, id: activeSakId, visible: document.getElementById('view-sak').style.display !== 'none' }));
const card = (p, id) => p.locator('#case-list .case-card[data-id="' + id + '"]');

// ── AC 1, 7: every list page, overdue and unassigned cards ─────────────────
const LISTS = [['ny', 'ny2'], ['ny', 'late'], ['ny', 'unas'], ['fristarkiv', 'fa'], ['viderebehandling', 'vb'],
  ['alle-saker', 'vb'], ['oppdrag', 'opp'], ['op', 'opc']];
for (const [hash, id] of LISTS) {
  e2e('AC1/7 ' + hash + ': the case grows out of card ' + id + ' in 100 ms', async () => {
    const s = await newPage({ hash });
    await card(s.page, id).scrollIntoViewIfNeeded();
    await card(s.page, id).click({ position: { x: 300, y: 10 } });
    await settle(s.page);
    assert.deepEqual(await onCase(s.page), { page: 'sak', id, visible: true });
    const v = await vts(s.page);
    assert.equal(v.length, 1, 'one transition');
    assert.equal(v[0].from, id, 'starts from the card');
    assert.equal(v[0].to, 'view-sak', 'ends as the case page');
    assert.equal(v[0].dur, 100);
    assert.deepEqual(s.errors, []);
    await s.close();
  });
}

e2e('AC1: the case page is visible from the first frame (the group is never empty)', async () => {
  const s = await newPage();
  const snap = await s.page.evaluate(() => new Promise((res) => {
    const c = document.querySelector('#case-list .case-card[data-id="ny2"]');
    c.click();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const st = getComputedStyle(document.documentElement, '::view-transition-new(pd-case)');
      res({ opacity: st.opacity, active: !!document.querySelector('#view-sak') && window.__vt.length });
    }));
  }));
  assert.equal(snap.active, 1, 'a transition is running');
  assert.equal(snap.opacity, '1', 'the new case page is not faded in from nothing');
  await settle(s.page);
  await s.close();
});

// v4.92.2: the morph grows to the window, not to the full page height, so
// its bottom edge stays on screen and the card visibly grows both ways.
async function groupFrames(p, act) {
  return p.evaluate((act) => new Promise((res) => {
    const orig = document.startViewTransition.bind(document);
    document.startViewTransition = (f) => {
      const vt = orig(f);
      vt.ready.then(() => {
        const a = document.getAnimations().find((x) => x.effect && x.effect.pseudoElement === '::view-transition-group(pd-case)');
        res(a.effect.getKeyframes().map((k) => ({ h: parseFloat(k.height), y: new DOMMatrix(k.transform).f })));
      });
      return vt;
    };
    if (act === 'back') document.getElementById('btn-sak-back').click();
    else document.querySelector(act).click();
  }), act);
}
for (const [hash, sel] of [['hjem', '#home-upcoming-list .home-upcoming-row[data-id="late"]'], ['ny', '#case-list .case-card[data-id="ny2"]']]) {
  e2e('v4.92.2 ' + hash + ': the case grows from the card to the window bottom, both edges move', async () => {
    const s = await newPage({ hash });
    const vh = await s.page.evaluate(() => window.innerHeight);
    const [from, to] = await groupFrames(s.page, sel);
    assert.ok(Math.abs(to.y + to.h - vh) <= 1, 'ends at the window bottom: ' + JSON.stringify(to));
    assert.ok(to.y < from.y, 'top edge moves up');
    assert.ok(to.y + to.h > from.y + from.h, 'bottom edge moves down');
    await settle(s.page);
    assert.equal(await s.page.evaluate(() => document.getElementById('view-sak').style.maxHeight), '', 'clip removed afterwards');
    assert.ok(await s.page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 200), 'the full case page is back');
    assert.deepEqual(s.errors, []);
    await s.close();
  });
}
e2e('v4.92.2 back from a scrolled case: shrinks from the window', async () => {
  const s = await newPage({ claims: 30 });
  await card(s.page, 'ny3').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  await s.page.evaluate(() => window.scrollTo(0, 400));
  await s.page.waitForTimeout(50);
  const vh = await s.page.evaluate(() => window.innerHeight);
  const [from] = await groupFrames(s.page, 'back');
  assert.ok(Math.abs(from.y + from.h - vh) <= 1, 'starts at the window bottom: ' + JSON.stringify(from));
  await settle(s.page);
  assert.equal(await s.page.evaluate(() => document.getElementById('view-sak').style.maxHeight), '');
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 2: Hjem ─────────────────────────────────────────────────────────────
e2e('AC2: a Hjem upcoming row grows into the case', async () => {
  const s = await newPage({ hash: 'hjem' });
  const row = s.page.locator('#home-upcoming-list .home-upcoming-row[data-id="late"]');
  await row.click({ position: { x: 200, y: 10 } });
  await settle(s.page);
  assert.equal((await onCase(s.page)).id, 'late');
  const v = await vts(s.page);
  assert.equal(v.length, 1);
  assert.equal(v[0].from, 'late');
  assert.equal(v[0].dur, 100);
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  const back = (await vts(s.page))[1];
  assert.equal(back.to, 'late', 'shrinks back into the Hjem row');
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 3, 4: back shrinks into the card, keeps scroll, outlines ────────────
async function openFromScrolled(s) {
  await s.page.evaluate(() => window.scrollTo(0, 600));
  await s.page.waitForTimeout(50);
  const c = card(s.page, 'ny12');
  // Hovering first lets Playwright scroll the card out from under the fixed
  // dock (or a banner) before the position is read, so y is where the click happens
  await c.hover({ position: { x: 300, y: 10 } });
  const y = await s.page.evaluate(() => window.scrollY);
  await c.click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  return y;
}
for (const how of ['Tilbake', 'browser back']) {
  e2e('AC3/4 ' + how + ': shrinks into the same card, same scroll, 0.6 s outline', async () => {
    const s = await newPage();
    const y = await openFromScrolled(s);
    assert.ok(y > 0);
    if (how === 'Tilbake') await s.page.click('#btn-sak-back'); else await s.page.goBack();
    // Wait until the shrink has finished (the outline starts then)
    await s.page.waitForFunction(() => !document.documentElement.classList.contains('pd-vt-back'), null, { timeout: 1000 });
    const v = await vts(s.page);
    assert.equal(v.length, 2);
    assert.equal(v[1].from, 'view-sak');
    assert.equal(v[1].to, 'ny12');
    assert.equal(v[1].dur, 100);
    assert.equal(await s.page.evaluate(() => window.scrollY), y, 'same scroll position');
    const mark = await card(s.page, 'ny12').evaluate((e) => ({ cls: e.classList.contains('case-came-back'),
      dur: e.getAnimations().map((a) => a.effect.getTiming().duration) }));
    assert.equal(mark.cls, true, 'the card is outlined');
    assert.ok(mark.dur.includes(600), 'outline lasts 0.6 s: ' + mark.dur);
    await s.page.waitForTimeout(800);
    assert.equal(await card(s.page, 'ny12').evaluate((e) => e.classList.contains('case-came-back')), false, 'outline removed');
    assert.equal(await s.page.locator('#case-list .case-came-back').count(), 0);
    assert.deepEqual(s.errors, []);
    await s.close();
  });
}

// ── AC 5: the card is gone ─────────────────────────────────────────────────
e2e('AC5: card gone from the list after going back → no shrink, no outline, no error', async () => {
  const s = await newPage();
  await card(s.page, 'ny2').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  await s.page.evaluate(() => { cases.find((c) => c.id === 'ny2').status = 'fristarkiv'; });
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal((await onCase(s.page)).page, 'ny');
  const v = await vts(s.page);
  assert.ok(v.length < 2 || v[1].skipped || v[1].dur === null, 'no shrink animation');
  assert.equal(await s.page.locator('.case-came-back').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('AC5: empty list after going back works', async () => {
  const s = await newPage({ hash: 'fristarkiv' });
  await card(s.page, 'fa').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  await s.page.evaluate(() => { cases.find((c) => c.id === 'fa').status = 'ny'; });
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal(await s.page.locator('#case-list .case-card').count(), 0);
  assert.equal(await s.page.locator('.case-came-back').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 6, 15: out-of-scope entry points ────────────────────────────────────
e2e('AC6: opening another way (drawer, search, timeline …) does not animate or outline', async () => {
  const s = await newPage();
  await s.page.evaluate(() => navigateTo('sak/ny2'));
  await settle(s.page);
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal((await vts(s.page)).length, 0);
  assert.equal(await s.page.locator('.case-came-back').count(), 0);
  await s.close();
});

e2e('AC6: an earlier card origin does not leak to a later, other way in', async () => {
  const s = await newPage();
  await card(s.page, 'ny2').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  await s.page.evaluate(() => navigateTo('sak/ny2'));
  await settle(s.page);
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal((await vts(s.page)).length, 2, 'only the first open and back animate');
  await s.close();
});

e2e('AC15: a case opened from the address shows no animation or outline', async () => {
  const s = await newPage({ hash: 'sak/20261102' });
  assert.equal((await onCase(s.page)).id, 'ny2');
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal((await vts(s.page)).length, 0);
  assert.equal(await s.page.locator('.case-came-back').count(), 0);
  await s.close();
});

// ── AC 8: reduced motion ───────────────────────────────────────────────────
e2e('AC8: with reduced motion nothing animates, opening and back still work', async () => {
  const s = await newPage({ reduced: true });
  await card(s.page, 'ny3').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  assert.equal((await onCase(s.page)).id, 'ny3');
  const head = s.page.locator('#sak-phase-saken .sak-phase-head');
  await head.click();
  assert.equal(await s.page.evaluate(() => document.querySelector('#sak-phase-saken .sak-phase-body').getAnimations().length), 0, 'no section animation');
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal((await vts(s.page)).length, 0);
  assert.equal(await s.page.locator('.case-came-back').count(), 0);
  assert.equal((await onCase(s.page)).page, 'ny');
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 9: no View Transitions ──────────────────────────────────────────────
e2e('AC9: a browser without View Transitions opens and goes back as today', async () => {
  const s = await newPage({ noVt: true });
  assert.equal(await s.page.evaluate(() => typeof document.startViewTransition), 'undefined');
  await s.page.evaluate(() => window.scrollTo(0, 600));
  await card(s.page, 'ny12').hover({ position: { x: 300, y: 10 } }); // as openFromScrolled
  const y = await s.page.evaluate(() => window.scrollY);
  await card(s.page, 'ny12').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  assert.equal((await onCase(s.page)).id, 'ny12');
  await s.page.click('#btn-sak-back');
  await settle(s.page);
  assert.equal((await onCase(s.page)).page, 'ny');
  assert.equal(await s.page.evaluate(() => window.scrollY), y);
  assert.equal(await s.page.locator('.case-came-back').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 10: buttons in a card ───────────────────────────────────────────────
e2e('AC10: a button inside a card neither opens nor animates', async () => {
  const s = await newPage();
  await card(s.page, 'ny2').hover();
  await card(s.page, 'ny2').locator('button').first().click();
  await settle(s.page);
  assert.equal((await onCase(s.page)).page, 'ny');
  assert.equal((await vts(s.page)).length, 0);
  await s.close();
});

// ── AC 11: interrupting ────────────────────────────────────────────────────
e2e('AC11: back during the opening animation ends on the list, no error', async () => {
  const s = await newPage();
  await s.page.evaluate(() => {
    // Back as soon as the case is in the history, while the animation runs. A
    // fixed pause could go back before that on a busy machine, and leave the app.
    const timer = setInterval(() => {
      if (!location.hash.startsWith('#sak/')) return;
      clearInterval(timer);
      window.__morphRunning = !!_caseMorphVt;
      history.back();
    }, 5);
    document.querySelector('#case-list .case-card[data-id="ny2"]').click();
  });
  await s.page.waitForFunction(() => window.__morphRunning !== undefined && location.hash === '#ny');
  assert.equal(await s.page.evaluate(() => window.__morphRunning), true, 'went back during the animation');
  await s.page.waitForTimeout(500);
  await quiet(s.page);
  const st = await onCase(s.page);
  assert.equal(st.page, 'ny');
  assert.equal(st.visible, false);
  assert.equal(await s.page.locator('#view-cases').isVisible(), true);
  assert.equal(await s.page.evaluate(() => Array.from(document.querySelectorAll('*')).filter((e) => e.style.viewTransitionName).length), 0, 'no name left behind');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('AC11: two quick clicks on cards open the last one, no error', async () => {
  const s = await newPage();
  await s.page.evaluate(() => {
    document.querySelector('#case-list .case-card[data-id="ny2"]').click();
    document.querySelector('#case-list .case-card[data-id="ny4"]').click();
  });
  await s.page.waitForTimeout(500);
  await quiet(s.page);
  const st = await onCase(s.page);
  assert.equal(st.page, 'sak');
  assert.equal(st.id, 'ny4', 'the last card is the one open');
  assert.equal(st.visible, true);
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 12–14: sections ─────────────────────────────────────────────────────
// Samples the body's height every frame for 250 ms after a click.
async function sampleHeights(page, headSel, bodySel) {
  return page.evaluate(([headSel, bodySel]) => new Promise((res) => {
    const body = document.querySelector(bodySel);
    const out = []; const gaps = [];
    document.querySelector(headSel).click();
    const t0 = performance.now(); let last = t0;
    (function tick() {
      const now = performance.now();
      gaps.push(now - last); last = now;
      out.push(Math.round(body.getBoundingClientRect().height));
      if (now - t0 < 250) requestAnimationFrame(tick); else res({ heights: out, maxGap: Math.max(...gaps.slice(1)) });
    })();
  }), [headSel, bodySel]);
}
function assertAnimated(heights, label) {
  const lo = Math.min(...heights), hi = Math.max(...heights);
  assert.ok(hi > 0, label + ': has a height');
  assert.ok(heights.some((h) => h > lo && h < hi), label + ': passes through heights in between ' + heights.join(','));
}

e2e('AC12: a phase opens and closes over 150 ms; saved state and aria unchanged', async () => {
  const s = await newPage();
  await card(s.page, 'ny3').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  const HEAD = '#sak-phase-saken .sak-phase-head', BODY = '#sak-phase-saken .sak-phase-body';
  const wasCollapsed = await s.page.evaluate(() => document.getElementById('sak-phase-saken').classList.contains('sak-phase-collapsed'));
  const a = await sampleHeights(s.page, HEAD, BODY);
  assertAnimated(a.heights, 'first toggle');
  const b = await sampleHeights(s.page, HEAD, BODY);
  assertAnimated(b.heights, 'second toggle');
  const st = await s.page.evaluate(() => ({ collapsed: document.getElementById('sak-phase-saken').classList.contains('sak-phase-collapsed'),
    aria: document.querySelector('#sak-phase-saken .sak-phase-head').getAttribute('aria-expanded'),
    saved: localStorage.getItem('pt_phases_collapsed') }));
  assert.equal(st.collapsed, wasCollapsed, 'back where it started');
  assert.equal(st.aria, wasCollapsed ? 'false' : 'true');
  assert.ok(st.saved, 'the choice is still saved');
  // After the animation the body is plain again (no leftover inline size)
  const left = await s.page.evaluate(() => { const b = document.querySelector('#sak-phase-saken .sak-phase-body'); return { style: b.getAttribute('style') || '', anims: b.getAnimations().length }; });
  assert.equal(left.anims, 0);
  assert.equal(left.style.replace(/\s/g, ''), '');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('AC13: a checklist fold opens and closes over 150 ms; hidden and keyboard unchanged', async () => {
  const s = await newPage();
  await card(s.page, 'ny3').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  const sec = s.page.locator('.sak-fold').first();
  const key = await sec.getAttribute('data-fold');
  const HEAD = '.sak-fold[data-fold="' + key + '"] .sak-fold-head', BODY = '.sak-fold[data-fold="' + key + '"] .sak-fold-body';
  const wasOpen = await sec.evaluate((e) => e.classList.contains('is-open'));
  const a = await sampleHeights(s.page, HEAD, BODY);
  assertAnimated(a.heights, 'first toggle');
  assert.equal(await s.page.locator(BODY).evaluate((b) => b.hidden), wasOpen, 'hidden follows the state');
  // Keyboard: Enter on the head toggles back
  await s.page.focus(HEAD);
  await s.page.keyboard.press('Enter');
  await settle(s.page);
  assert.equal(await sec.evaluate((e) => e.classList.contains('is-open')), wasOpen);
  assert.equal(await s.page.locator(BODY).evaluate((b) => b.hidden), !wasOpen);
  assert.equal(await s.page.locator(HEAD).getAttribute('aria-expanded'), wasOpen ? 'true' : 'false');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('AC14: a phase with 30 claims opens and closes without stutter', async () => {
  const s = await newPage({ claims: 30 });
  await card(s.page, 'ny3').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  const HEAD = '#sak-phase-vurdering .sak-phase-head', BODY = '#sak-phase-vurdering .sak-phase-body';
  assert.ok(await s.page.locator('.sak-claims-table tbody tr').count() >= 30, '30 claims shown');
  // Lukk + åpne er ett forsøk. En ekte hakking i appen er lik hver gang; en
  // travel maskin (mange nettlesere i parallell) gir enkeltvise lange bilder.
  // Derfor opptil tre forsøk, og ett der begge bevegelsene holder seg under
  // 50 ms må finnes. Alene måles ~17–28 ms (60 Hz).
  const tries = [];
  for (let t = 0; t < 3; t++) {
    const gaps = [];
    for (let i = 0; i < 2; i++) {
      gaps.push(Math.round((await sampleHeights(s.page, HEAD, BODY)).maxGap));
      await settle(s.page);
    }
    tries.push(gaps.join('/'));
    if (Math.max(...gaps) < 50) break;
  }
  assert.ok(tries.some((g) => g.split('/').every((x) => +x < 50)), 'longest frames per try (close/open): ' + tries.join(', ') + ' ms');
  assert.deepEqual(s.errors, []);
  await s.close();
});

// ── AC 16 ──────────────────────────────────────────────────────────────────
e2e('AC16: nothing is stored by opening, going back or the outline', async () => {
  const s = await newPage();
  const before = await s.page.evaluate(() => Object.keys(localStorage).sort());
  await card(s.page, 'ny2').click({ position: { x: 300, y: 10 } });
  await settle(s.page);
  await s.page.click('#btn-sak-back');
  await s.page.waitForTimeout(900);
  const after = await s.page.evaluate(() => Object.keys(localStorage).sort());
  assert.deepEqual(after.filter((k) => !before.includes(k) && !/^pt_sak_|usage|pt_last/.test(k)), []);
  await s.close();
});
