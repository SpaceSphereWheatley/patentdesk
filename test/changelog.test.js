'use strict';
// Endringslogg-popupen (src/js/17a-changelog.js): lesing, filtrering og HTML.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const MD_FNS = ['mdToHtml', 'mdInline', 'mdSafeUrl', '_mdBlocks', '_mdSplitRow', '_mdListItem', 'esc'];
const F = loadFunctions(['parseChangelog', 'changelogNewerThan', 'changelogBodyHtml', 'changelogHtml',
  'compareVersions'].concat(MD_FNS), { vars: ['MD_MAX_DEPTH', 'CHANGELOG_GROUPS'] });

// Verdier fra sandkassen sammenlignes som vanlige JS-verdier.
const plain = (v) => JSON.parse(JSON.stringify(v));

const LOG = '# Endringslogg\n\nIntro.\n\n## [Unreleased]\n\n' +
  '## [4.98.0] - 2026-12-12\n### Added\n- **Ny ting.** Tekst.\n\n' +
  '## [4.97.1] - 2026-12-11\n### Fixed\n- Feil.\n### Security\n- Sikker.\n\n' +
  '## [4.97.0]\n### Changed\n- Endret.\n';

test('parseChangelog: versions newest first, dates, bodies; skips intro and Unreleased', () => {
  const e = plain(F.parseChangelog(LOG));
  assert.deepStrictEqual(e.map((x) => [x.version, x.date]),
    [['v4.98.0', '2026-12-12'], ['v4.97.1', '2026-12-11'], ['v4.97.0', '']]);
  assert.strictEqual(e[0].body, '### Added\n- **Ny ting.** Tekst.');
  assert.strictEqual(e[2].body, '### Changed\n- Endret.');
});

test('parseChangelog: CRLF, empty and non-string input', () => {
  assert.strictEqual(F.parseChangelog(LOG.replace(/\n/g, '\r\n')).length, 3);
  assert.deepStrictEqual(plain(F.parseChangelog('')), []);
  assert.deepStrictEqual(plain(F.parseChangelog(null)), []);
  assert.deepStrictEqual(plain(F.parseChangelog('<html>404</html>')), []);
});

test('changelogNewerThan: only versions after the installed one', () => {
  const e = F.parseChangelog(LOG);
  assert.deepStrictEqual(plain(F.changelogNewerThan(e, 'v4.97.0').map((x) => x.version)), ['v4.98.0', 'v4.97.1']);
  assert.deepStrictEqual(plain(F.changelogNewerThan(e, 'v4.98.0')), []);
  assert.strictEqual(F.changelogNewerThan(e, 'v4.10.0').length, 3);
});

test('changelogBodyHtml: group headings in Norwegian, markdown formatting', () => {
  const html = F.changelogBodyHtml('### Added\n- **Fet** og `kode`.\n### Fixed\n- a\n### Changed\n- b\n' +
    '### Removed\n- c\n### Deprecated\n- d\n### Security\n- e');
  ['Lagt til', 'Rettet', 'Endret', 'Fjernet', 'Utfaset', 'Sikkerhet'].forEach((g) => assert.ok(html.includes('>' + g + '<'), g));
  assert.ok(html.includes('<strong>Fet</strong>'));
  assert.ok(html.includes('<code>kode</code>'));
  assert.ok(!/Added|Fixed/.test(html));
});

test('changelogBodyHtml: HTML in the text is shown as text, never run', () => {
  const html = F.changelogBodyHtml('- <img src=x onerror=alert(1)> <script>x</script> [l](javascript:alert(1))');
  assert.ok(!/<img|<script|href="javascript/i.test(html));
  assert.ok(html.includes('&lt;img'));
});

test('changelogHtml: one <details> per version, only the first open, escaped summary', () => {
  const e = F.parseChangelog(LOG);
  const html = F.changelogHtml(e);
  assert.strictEqual((html.match(/<details/g) || []).length, 3);
  assert.strictEqual((html.match(/<details[^>]* open/g) || []).length, 1);
  assert.ok(/^<details[^>]* open/.test(html));
  assert.ok(html.includes('4.98.0') && html.includes('2026-12-12'));
  assert.ok(!html.includes('v4.98.0'), 'version shown without the v');
  const evil = F.changelogHtml([{ version: 'v1.0.0', date: '<b>', body: '' }]);
  assert.ok(evil.includes('&lt;b&gt;') && !evil.includes('<b>'));
});

test('changelogHtml: no versions gives a short message', () => {
  assert.ok(/Ingen versjoner/.test(F.changelogHtml([])));
});
