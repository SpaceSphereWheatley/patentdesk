'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const fns = loadFunctions(
  ['normalizeModalSizes', 'clampModalSize', 'dragModalSize', 'keyModalSize', 'modalSizeLimits',
    'mergeModalSize', '_mrValidAxis'],
  { vars: ['MODAL_SIZE_MIN', 'MODAL_SIZE_KEYS', 'MODAL_SIZE_NARROW'] });
const { normalizeModalSizes, clampModalSize, dragModalSize, keyModalSize, modalSizeLimits, mergeModalSize } = fns;
const plain = (v) => JSON.parse(JSON.stringify(v));

const VP = { w: 1600, h: 1000 }; // maks 1536 × 920

// AC 9: ødelagte lagrede data gir standardstørrelse, uten krasj
test('normalizeModalSizes falls back to no saved sizes for bad input', () => {
  [null, undefined, 'x', 42, [], [1, 2], true].forEach((raw) => {
    assert.deepStrictEqual(plain(normalizeModalSizes(raw)), {}, String(raw));
  });
});

test('normalizeModalSizes keeps only known modals with valid sizes', () => {
  const out = normalizeModalSizes({
    add: { w: 800.4, h: 600.6 },
    cle: { w: 'wide', h: 500 },          // feil type: bare høyden er gyldig
    other: { w: 800, h: 600 },           // ukjent modal
  });
  assert.deepStrictEqual(plain(out), { add: { w: 800, h: 601 }, cle: { h: 500 } });
});

test('normalizeModalSizes keeps a single valid axis (the other follows the content)', () => {
  assert.deepStrictEqual(plain(normalizeModalSizes({ add: { w: 800 } })), { add: { w: 800 } });
  assert.deepStrictEqual(plain(normalizeModalSizes({ add: { h: 700 } })), { add: { h: 700 } });
});

test('normalizeModalSizes drops negative, zero, NaN and infinite sizes', () => {
  [{ w: -5, h: 0 }, { w: 0 }, { w: NaN, h: -1 }, { w: Infinity, h: 'x' },
    {}, null, [800, 600]].forEach((s) => {
    assert.deepStrictEqual(plain(normalizeModalSizes({ cle: s })), {}, JSON.stringify(s));
  });
  assert.deepStrictEqual(plain(normalizeModalSizes({ cle: { w: -5, h: 500 } })), { cle: { h: 500 } });
});

test('normalizeModalSizes raises tiny sizes to the minimum', () => {
  assert.deepStrictEqual(plain(normalizeModalSizes({ cle: { w: 10, h: 10 } })),
    { cle: { w: 420, h: 320 } });
});

// AC 4: grensene
test('modalSizeLimits: 420×320 minimum, 96vw × 92vh maximum', () => {
  assert.deepStrictEqual(plain(modalSizeLimits(VP)), { minW: 420, minH: 320, maxW: 1536, maxH: 920 });
});

test('modalSizeLimits: on a tiny window the maximum wins over the minimum', () => {
  const l = modalSizeLimits({ w: 400, h: 300 });
  assert.strictEqual(l.maxW, 384);
  assert.strictEqual(l.minW, 384);
  assert.strictEqual(l.maxH, 276);
  assert.strictEqual(l.minH, 276);
});

// Funn 1 i review: «Legg til sak» trenger mer enn 320 px til topp, faner og bunnlinje
test('modalSizeLimits: the content minimum raises the minimum height, never above the maximum', () => {
  assert.strictEqual(modalSizeLimits(VP, 470).minH, 470);
  assert.strictEqual(modalSizeLimits(VP, 200).minH, 320);
  assert.strictEqual(modalSizeLimits({ w: 1600, h: 400 }, 470).minH, 368);
});

test('clampModalSize respects the content minimum height', () => {
  assert.deepStrictEqual(plain(clampModalSize({ w: 420, h: 320 }, VP, 470)), { w: 420, h: 470 });
});

test('clampModalSize clamps only the axes that are present', () => {
  assert.deepStrictEqual(plain(clampModalSize({ w: 3000 }, VP)), { w: 1536 });
  assert.deepStrictEqual(plain(clampModalSize({ h: 10 }, VP)), { h: 320 });
});

// Funn 3 i review: å dra en sidekant skal ikke låse høyden
test('mergeModalSize stores only the axes the edge changes', () => {
  assert.deepStrictEqual(plain(mergeModalSize(undefined, { w: 900, h: 400 }, 'e')), { w: 900 });
  assert.deepStrictEqual(plain(mergeModalSize(undefined, { w: 900, h: 400 }, 'w')), { w: 900 });
  assert.deepStrictEqual(plain(mergeModalSize(undefined, { w: 900, h: 400 }, 's')), { h: 400 });
  assert.deepStrictEqual(plain(mergeModalSize(undefined, { w: 900, h: 400 }, 'se')), { w: 900, h: 400 });
});

test('mergeModalSize keeps the saved axis the edge does not change', () => {
  assert.deepStrictEqual(plain(mergeModalSize({ h: 700 }, { w: 900, h: 400 }, 'e')), { w: 900, h: 700 });
  assert.deepStrictEqual(plain(mergeModalSize({ w: 1000, h: 700 }, { w: 900, h: 500 }, 's')), { w: 1000, h: 500 });
});

test('clampModalSize keeps sizes within the limits', () => {
  assert.deepStrictEqual(plain(clampModalSize({ w: 800, h: 600 }, VP)), { w: 800, h: 600 });
  assert.deepStrictEqual(plain(clampModalSize({ w: 3000, h: 3000 }, VP)), { w: 1536, h: 920 });
  assert.deepStrictEqual(plain(clampModalSize({ w: 100, h: 100 }, VP)), { w: 420, h: 320 });
});

test('clampModalSize shrinks a saved size that no longer fits, without changing the saved one', () => {
  const saved = { w: 1400, h: 900 };
  assert.deepStrictEqual(plain(clampModalSize(saved, { w: 1000, h: 700 })), { w: 960, h: 644 });
  assert.deepStrictEqual(saved, { w: 1400, h: 900 });
});

// AC 2–3: symmetrisk endring — kanten følger musepekeren, vinduet står i midten
test('dragModalSize: right edge grows the width by twice the mouse movement', () => {
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'e', 50, 30)), { w: 700, h: 500 });
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'e', -50, 0)), { w: 500, h: 500 });
});

test('dragModalSize: left edge is mirrored', () => {
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'w', -50, 30)), { w: 700, h: 500 });
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'w', 50, 0)), { w: 500, h: 500 });
});

test('dragModalSize: bottom edge changes only the height', () => {
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 's', 80, 40)), { w: 600, h: 580 });
});

test('dragModalSize: corners combine width and height', () => {
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'se', 10, 20)), { w: 620, h: 540 });
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'sw', -10, 20)), { w: 620, h: 540 });
});

test('dragModalSize ignores unknown edges', () => {
  assert.deepStrictEqual(plain(dragModalSize({ w: 600, h: 500 }, 'n', 10, 20)), { w: 600, h: 500 });
});

// AC 7: tastatur — piltasten flytter kanten, 10 px (20 px totalt), Shift 50 px (100 px)
test('keyModalSize: arrows move the focused edge', () => {
  const s = { w: 600, h: 500 };
  assert.deepStrictEqual(plain(keyModalSize(s, 'e', 'ArrowRight', false)), { w: 620, h: 500 });
  assert.deepStrictEqual(plain(keyModalSize(s, 'e', 'ArrowLeft', false)), { w: 580, h: 500 });
  assert.deepStrictEqual(plain(keyModalSize(s, 'w', 'ArrowLeft', false)), { w: 620, h: 500 });
  assert.deepStrictEqual(plain(keyModalSize(s, 's', 'ArrowDown', false)), { w: 600, h: 520 });
  assert.deepStrictEqual(plain(keyModalSize(s, 's', 'ArrowUp', true)), { w: 600, h: 400 });
  assert.deepStrictEqual(plain(keyModalSize(s, 'se', 'ArrowRight', true)), { w: 700, h: 500 });
});

test('keyModalSize returns null for keys that do not resize', () => {
  assert.strictEqual(keyModalSize({ w: 600, h: 500 }, 'e', 'Enter', false), null);
  // en sidekant reagerer ikke på opp/ned, bunnkanten ikke på venstre/høyre
  assert.strictEqual(keyModalSize({ w: 600, h: 500 }, 'e', 'ArrowDown', false), null);
  assert.strictEqual(keyModalSize({ w: 600, h: 500 }, 's', 'ArrowLeft', false), null);
});

// Markup: begge store modaler er merket, og de dupliserte reglene er ryddet
test('both large modals are marked resizable, and nothing else is', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const marked = html.match(/data-modal-size="[a-z]+"/g) || [];
  assert.deepStrictEqual(marked.sort(), ['data-modal-size="add"', 'data-modal-size="cle"']);
  assert.ok(!/class="modal modal-lg[^"]*" style=/.test(html), 'no inline style on .modal-lg');
});

test('.modal-lg and .modal-body-scroll are each defined once', () => {
  const dir = path.join(__dirname, '..', 'src', 'css');
  const css = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.strictEqual((css.match(/^\.modal-lg\s*\{/gm) || []).length, 1);
  assert.strictEqual((css.match(/^\.modal-body-scroll\s*\{/gm) || []).length, 1);
});
