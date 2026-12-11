'use strict';
// Saksflyt-kortene på Hjem: undertekstene. Se src/js/10-ui-import-export-belegg.js.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { homePipeVidereSub } = loadFunctions(['homePipeVidereSub']);

test('Viderebehandling sub-line without late cases is plain text', () => {
  assert.strictEqual(homePipeVidereSub(0), 'svar til behandling');
});

test('cases in round 3+ get a warning mark with the ⚠ icon, like «⚠ R3» in the lists', () => {
  const h = homePipeVidereSub(2);
  assert.match(h, /^svar til behandling <span class="home-pipe-flag"><svg class="ti" aria-hidden="true"><use href="#ti-alert-triangle"\/><\/svg>2 i 3\.\+ runde<\/span>$/);
});

test('a non-number count is treated as none', () => {
  assert.strictEqual(homePipeVidereSub(undefined), 'svar til behandling');
  assert.strictEqual(homePipeVidereSub('<b>'), 'svar til behandling');
});
