'use strict';
// «Søk i IPRrally» → «Søk i IPRally». Ticks are stored by item id, so the id
// stays; a saved template keeps its own labels, so the old default label is
// fixed when the template is read. A label the owner wrote is left alone.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));
const { fixChecklistLabels, CHECKLIST_DEFAULT } = loadFunctions(['fixChecklistLabels'], { vars: ['CHECKLIST_DEFAULT', 'CHECKLIST_LABEL_FIXES'] });

function tpl(label, id) {
  return [{ phase: 'Gransking', items: [{ id: id || 'iprrally', label: label, type: 'check' }, { id: 'abs', label: 'AbS', type: 'check' }] }];
}

test('the default checklist spells IPRally right and keeps the id', () => {
  const item = [].concat(...plain(CHECKLIST_DEFAULT).map((p) => p.items)).find((i) => i.id === 'iprrally');
  assert.strictEqual(item.label, 'Søk i IPRally');
});

test('a saved template with the old default label is fixed; the id is kept', () => {
  const out = plain(fixChecklistLabels(tpl('Søk i IPRrally')));
  assert.strictEqual(out[0].items[0].label, 'Søk i IPRally');
  assert.strictEqual(out[0].items[0].id, 'iprrally');
  assert.strictEqual(out[0].items[1].label, 'AbS');
});

test('an edited label, another id, or a fixed template is returned unchanged (same object)', () => {
  [tpl('Søk i IPRrally og AbS'), tpl('Søk i IPRrally', 'egen'), tpl('Søk i IPRally')].forEach((t) => {
    assert.strictEqual(fixChecklistLabels(t), t);
  });
});

test('the fix does not change its input, and odd input passes through', () => {
  const t = tpl('Søk i IPRrally');
  fixChecklistLabels(t);
  assert.strictEqual(t[0].items[0].label, 'Søk i IPRrally');
  [null, undefined, 'x', [], [{ phase: 'A' }], [{ items: [null] }]].forEach((v) => assert.strictEqual(fixChecklistLabels(v), v));
});

// «Send brev» og «Send utvalgsoppgave»: statusbyttet og medlesingen registrerer det.
test('retired default items are dropped from a saved template; an edited text or another id stays', () => {
  const t = [{ phase: 'Rapport', items: [
    { id: 'uttalelse-oh', label: 'OH' }, { id: 'utvalg', label: 'Send utvalgsoppgave' }, { id: 'send-brev', label: 'Send brev' }] }];
  assert.deepStrictEqual(plain(fixChecklistLabels(t))[0].items.map((i) => i.id), ['uttalelse-oh']);
  assert.strictEqual(t[0].items.length, 3, 'input unchanged');
  const own = [{ phase: 'Rapport', items: [{ id: 'send-brev', label: 'Send brev i SANT' }, { id: 'ci123', label: 'Send brev' }] }];
  assert.strictEqual(fixChecklistLabels(own), own);
});
