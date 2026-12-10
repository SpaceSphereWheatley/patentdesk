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

// ── Dialogen (openChangelog / openChangelogNew) med en enkel DOM-stub ──
function makeDom() {
  const els = {};
  const mk = (id) => ({ id, innerHTML: '', _t: '', children: [], dataset: {}, scrollTop: 5,
    set textContent(v) { this._t = v; this.children = []; },
    get textContent() { return this._t + this.children.map((c) => c.textContent).join(''); },
    appendChild(c) { this.children.push(c); return c; }, focus() {} });
  ['changelog-title', 'changelog-sub', 'changelog-list', 'changelog-foot', 'changelog-scroll', 'btn-changelog-close']
    .forEach((id) => { els[id] = mk(id); });
  return { els, document: { getElementById: (id) => els[id], createElement: () => mk('') } };
}
function loadDialog(embedded) {
  const dom = makeDom();
  const opened = [];
  const fns = loadFunctions(['parseChangelog', 'changelogNewerThan', 'changelogBodyHtml', 'changelogHtml',
    'compareVersions', 'fetchTextWithTimeout', '_changelogFoot', '_changelogShow', 'openChangelog', 'openChangelogNew'].concat(MD_FNS),
  { vars: ['MD_MAX_DEPTH', 'CHANGELOG_GROUPS', 'CHANGELOG_URL', 'CHANGELOG_RAW_URL', '_changelogSeq'],
    globals: { document: dom.document, APP_VERSION: 'v4.97.0', UPDATE_TIMEOUT_MS: 50, CHANGELOG_EMBEDDED: embedded,
      openBackdrop: (id) => opened.push(id), setTimeout, clearTimeout, AbortController, Promise } });
  return { fns, els: dom.els, opened };
}
const okText = (t) => () => Promise.resolve({ ok: true, text: () => Promise.resolve(t) });

test('openChangelog: embedded log, installed version at the top, GitHub link for older versions', () => {
  const { fns, els, opened } = loadDialog(LOG);
  fns.openChangelog();
  assert.deepStrictEqual(opened, ['changelog-backdrop']);
  assert.strictEqual(els['changelog-title'].textContent, 'Endringslogg');
  assert.strictEqual(els['changelog-sub'].textContent, 'Du har v4.97.0');
  assert.strictEqual((els['changelog-list'].innerHTML.match(/<details/g) || []).length, 3);
  assert.strictEqual(els['changelog-foot'].textContent, 'Eldre versjoner: Åpne på GitHub ↗');
  assert.strictEqual(els['changelog-foot'].children[0].href, 'https://github.com/SpaceSphereWheatley/patentdesk/blob/main/CHANGELOG.md');
  assert.strictEqual(els['changelog-scroll'].scrollTop, 0);
});

test('openChangelogNew: only newer versions, from the raw file on main', async () => {
  const { fns, els } = loadDialog('');
  let url;
  const p = fns.openChangelogNew((u) => { url = u; return okText(LOG)(); }, 'v4.98.0');
  assert.strictEqual(els['changelog-title'].textContent, 'Hva er nytt');
  assert.strictEqual(els['changelog-sub'].textContent, 'v4.97.0 → v4.98.0');
  assert.ok(/Henter/.test(els['changelog-list'].innerHTML));
  await p;
  assert.ok(url.startsWith('https://raw.githubusercontent.com/SpaceSphereWheatley/patentdesk/main/CHANGELOG.md?t='));
  const sums = els['changelog-list'].innerHTML.match(/class="cl-v">[^<]*/g);
  assert.deepStrictEqual(plain(sums), ['class="cl-v">4.98.0', 'class="cl-v">4.97.1']);
  assert.strictEqual(els['changelog-foot'].textContent, 'Åpne på GitHub ↗');
});

test('openChangelogNew: rejected, HTTP error and timeout show a message and the GitHub link, never «Henter»', async () => {
  const cases = [
    () => Promise.reject(new Error('offline')),
    () => Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve('') }),
    () => new Promise(() => {}),
  ];
  for (const f of cases) {
    const { fns, els } = loadDialog('');
    await fns.openChangelogNew(f, 'v4.98.0');
    assert.ok(/Kunne ikke hente endringsloggen/.test(els['changelog-list'].innerHTML));
    assert.ok(!/Henter/.test(els['changelog-list'].innerHTML));
    assert.strictEqual(els['changelog-foot'].textContent, 'Åpne på GitHub ↗');
  }
});

test('openChangelogNew: a log without newer versions says so', async () => {
  const { fns, els } = loadDialog('');
  await fns.openChangelogNew(okText('## [4.96.0]\n- a\n'), 'v4.98.0');
  assert.ok(/Fant ingen nyere versjoner/.test(els['changelog-list'].innerHTML));
});

test('openChangelogNew: a late reply after the dialog was reopened is ignored', async () => {
  const { fns, els } = loadDialog(LOG);
  let release;
  const slow = () => new Promise((r) => { release = () => r({ ok: true, text: () => Promise.resolve('## [9.0.0]\n- sent\n') }); });
  const p = fns.openChangelogNew(slow, 'v9.0.0');
  fns.openChangelog();
  const before = els['changelog-list'].innerHTML;
  await new Promise((r) => setImmediate(r));
  release();
  await p;
  assert.strictEqual(els['changelog-list'].innerHTML, before);
  assert.ok(!before.includes('9.0.0'));
});
