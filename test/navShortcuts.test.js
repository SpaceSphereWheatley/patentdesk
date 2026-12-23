'use strict';
// The number keys 1–8 follow the order of the left nav (owner's decision), and
// the shortcut sheet («?») says the same as the key handler.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const INDEX = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

function navOrder() {
  const nav = INDEX.slice(INDEX.indexOf('<div class="drawer-nav">'), INDEX.indexOf('<div class="nav-divider">'));
  return [...nav.matchAll(/<a class="nav-tab" data-page="([^"]+)" data-tooltip="([^"]+)"/g)].map((m) => ({ page: m[1], label: m[2] }));
}

test('NAV_SHORTCUTS: keys 1–8 follow the nav order', () => {
  const { NAV_SHORTCUTS } = loadFunctions([], { vars: ['NAV_SHORTCUTS'] });
  const nav = navOrder();
  assert.deepStrictEqual(nav.map((n) => n.page),
    ['hjem', 'ny', 'viderebehandling', 'oppdrag', 'op', 'fristarkiv', 'medlesing', 'avsluttet']);
  assert.deepStrictEqual(plain(NAV_SHORTCUTS), nav.map((n) => n.page));
});

test('the shortcut sheet lists 1–8 with the nav labels, in nav order', () => {
  // Bare den første tabellen: i kravtabellen betyr tallene noe annet
  const from = INDEX.indexOf('id="shortcuts-backdrop"');
  const sheet = INDEX.slice(from, INDEX.indexOf('</table>', from));
  const rows = [...sheet.matchAll(/<tr><td><kbd>([1-8])<\/kbd><\/td><td>([^<]+)<\/td><\/tr>/g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(rows, navOrder().map((n, i) => [String(i + 1), n.label]));
});

test('navShortcutPage maps a key to its page and ignores others', () => {
  const { navShortcutPage } = loadFunctions(['navShortcutPage'], { vars: ['NAV_SHORTCUTS'] });
  assert.strictEqual(navShortcutPage('1'), 'hjem');
  assert.strictEqual(navShortcutPage('4'), 'oppdrag');
  assert.strictEqual(navShortcutPage('5'), 'op');
  assert.strictEqual(navShortcutPage('7'), 'medlesing');
  assert.strictEqual(navShortcutPage('8'), 'avsluttet');
  ['0', '9', 'a', '', undefined].forEach((k) => assert.strictEqual(navShortcutPage(k), null, String(k)));
});
