'use strict';
// Stor visning (⤢) åpnes uten uskarphet og uten animasjon: en helskjerms
// backdrop-filter og en skalerende, nesten helskjerms dialog ga 5–7 trege bilder
// ved åpning (4.131.3). Se docs/timeline.md.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'css', '07-timeline-rounds.css'), 'utf8');

// Erklæringene i regelen med akkurat denne velgeren
function declsFor(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('(?:^|\\})\\s*' + esc + '\\s*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : null;
}

test('the big view backdrop has no blur and no animation', () => {
  const d = declsFor('#big-tl-backdrop');
  assert.ok(d, 'rule for #big-tl-backdrop exists');
  assert.match(d, /backdrop-filter:\s*none/);
  assert.match(d, /animation:\s*none/);
});

test('the big view dialog does not scale in', () => {
  const d = declsFor('#big-tl-backdrop .modal');
  assert.ok(d, 'rule for #big-tl-backdrop .modal exists');
  assert.match(d, /animation:\s*none/);
});
