'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { timelineLeftInset, TL_PIN_PX, TL_ROWLBL_W } = loadFunctions(['timelineLeftInset'], { vars: ['TL_PIN_PX', 'TL_ROWLBL_W'] });

test('Pakket: bare pinnen (når den står der) dekker venstre kant', () => {
  assert.strictEqual(timelineLeftInset(false, true), TL_PIN_PX);
  assert.strictEqual(timelineLeftInset(false, false), 0);
});

test('Én per linje: etikettkolonnen dekker alltid venstre kant, pinnen kommer til høyre for den', () => {
  assert.strictEqual(timelineLeftInset(true, true), TL_ROWLBL_W + TL_PIN_PX);
  assert.strictEqual(timelineLeftInset(true, false), TL_ROWLBL_W);
});
