'use strict';
// Arbeidsplan-feltet har en høydegrense: sporet ruller loddrett, og
// månedsnavnene løftes så de står nederst i utsnittet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extractFunctions');

const { tlAxisLift, tlRevealScrollTop } = loadFunctions(['tlAxisLift', 'tlRevealScrollTop']);

test('tlAxisLift: skjult høyde under utsnittet', () => {
  assert.equal(tlAxisLift(500, 200, 0), 300);
  assert.equal(tlAxisLift(500, 200, 120), 180);
  assert.equal(tlAxisLift(500, 200, 300), 0);
});

test('tlAxisLift: ingenting å rulle gir 0', () => {
  assert.equal(tlAxisLift(150, 150, 0), 0);
  assert.equal(tlAxisLift(150, 200, 0), 0);
});

test('tlRevealScrollTop: en synlig bjelke flytter ingenting', () => {
  assert.equal(tlRevealScrollTop(40, 150, 170, 100, 300, 25), 40);
});

test('tlRevealScrollTop: bjelke over eller under utsnittet rulles inn', () => {
  // over utsnittet (bjelkens topp 80, utsnittet starter på 100)
  assert.equal(tlRevealScrollTop(40, 80, 100, 100, 300, 25), 20);
  // under: bunnen må stå over månedsnavnene (25 px nederst)
  assert.equal(tlRevealScrollTop(40, 290, 310, 100, 300, 25), 40 + (310 - 275));
});
