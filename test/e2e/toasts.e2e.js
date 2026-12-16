'use strict';
// Browser tests for the toast DOM wiring (showToast): repeated identical
// errors are counted, a different error gets its own toast, Esc returns focus.
// NOT part of `npm test`; run with: node --test test/e2e/toasts.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { APP_URL, serveApp } = require('./appOrigin');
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

async function openApp() {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.goto(APP_URL);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pt_onboarding_completed', '1'); });
  await page.reload();
  await page.waitForFunction(() => typeof showToast === 'function' && !!document.body);
  return { page, close: () => ctx.close() };
}

e2e('three identical error toasts give one toast with a hidden (×3) counter', async () => {
  const { page, close } = await openApp();
  await page.evaluate(() => { showToast('X', true); showToast('X', true); showToast('X', true); });
  await page.waitForFunction(() => document.querySelector('.toast-count') && document.querySelector('.toast-count').textContent === '(×3)');
  const r = await page.evaluate(() => {
    const t = document.querySelectorAll('.save-toast.toast-error');
    return {
      n: t.length,
      role: t[0].getAttribute('role'),
      msg: t[0].querySelector('span:not(.toast-count)').textContent,
      count: t[0].querySelector('.toast-count[aria-hidden="true"]').textContent
    };
  });
  assert.equal(r.n, 1);
  assert.equal(r.role, 'alert');
  assert.equal(r.msg, 'X');
  assert.equal(r.count, '(×3)');
  await close();
});

e2e('a different error still gets its own toast', async () => {
  const { page, close } = await openApp();
  await page.evaluate(() => { showToast('X', true); showToast('X', true); showToast('Y', true); });
  await page.waitForFunction(() => document.querySelectorAll('.save-toast.toast-error').length === 2);
  const msgs = await page.evaluate(() => [...document.querySelectorAll('.save-toast.toast-error')].map((t) => t.dataset.msg));
  assert.deepEqual(msgs, ['X', 'Y']);
  await close();
});

e2e('Esc on a focused error toast returns focus to the button the user came from', async () => {
  const { page, close } = await openApp();
  await page.evaluate(() => {
    const b = document.createElement('button'); b.id = 'origin-btn'; b.textContent = 'origin';
    document.body.appendChild(b); b.focus();
    showToast('X', true);
  });
  await page.waitForSelector('.save-toast.toast-error .toast-close');
  // Tab/click-style focus move from the button into the toast's ×, so relatedTarget is recorded
  await page.focus('.toast-close');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'origin-btn');
  await page.waitForFunction(() => !document.querySelector('.save-toast.toast-error'));
  await close();
});
