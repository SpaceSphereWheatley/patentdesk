'use strict';
// «Hva er nytt» etter en oppdatering: ved oppstart i en nyere versjon vises
// versjonene mellom den forrige og den som kjører nå, én gang.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { whatsNewOnStart, parseChangelog, changelogNewerThan } = loadFunctions(
  ['whatsNewOnStart', 'compareVersions', 'parseChangelog', 'changelogNewerThan']
);
const J = (x) => JSON.parse(JSON.stringify(x));

test('AC1: nyere versjon enn sist sett → vis fra den forrige, lagre den nye', () => {
  assert.deepStrictEqual(J(whatsNewOnStart('v4.112.0', 'v4.115.0', true)), { show: true, from: 'v4.112.0', store: 'v4.115.0' });
});
test('AC2: samme versjon → ingen dialog og ingen skriving', () => {
  assert.deepStrictEqual(J(whatsNewOnStart('v4.115.0', 'v4.115.0', true)), { show: false, from: null, store: null });
});
test('AC3: ingen lagret versjon (første gang) → ingen dialog, lagre versjonen', () => {
  [null, undefined, '', 'tull', 'v4'].forEach((s) =>
    assert.deepStrictEqual(J(whatsNewOnStart(s, 'v4.115.0', true)), { show: false, from: null, store: 'v4.115.0' }, String(s)));
});
test('AC4: eldre versjon enn sist sett → ingen dialog, lagret versjon settes ned', () => {
  assert.deepStrictEqual(J(whatsNewOnStart('v4.115.0', 'v4.114.0', true)), { show: false, from: null, store: 'v4.114.0' });
});
test('AC7: oppstartsveiviseren er ikke fullført → ingen dialog, men versjonen lagres', () => {
  assert.deepStrictEqual(J(whatsNewOnStart('v4.112.0', 'v4.115.0', false)), { show: false, from: null, store: 'v4.115.0' });
});

test('AC1: versjonene mellom den forrige og den nye, nyeste først, også over flere hopp', () => {
  const md = ['## [Unreleased]', '', '## [4.115.0] - 2026-12-14', '### Added', '- c', '',
    '## [4.114.0] - 2026-12-14', '### Added', '- b', '', '## [4.113.0] - 2026-12-14', '### Added', '- a', '',
    '## [4.112.0] - 2026-12-14', '### Added', '- gammel', ''].join('\n');
  const got = changelogNewerThan(parseChangelog(md), 'v4.112.0').map((e) => e.version);
  assert.deepStrictEqual(J(got), ['v4.115.0', 'v4.114.0', 'v4.113.0']);
});
