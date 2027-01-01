'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// «Installer»: appen sender den verifiserte PatentDesk.html til den lokale
// serveren (Start-Apper.ps1), som overskriver filen. Bare ved klikk.

function makeEl() {
  return { children: [], className: '', _text: '',
    set textContent(v) { this._text = v; this.children = []; }, get textContent() { return this._text; },
    appendChild(c) { this.children.push(c); return c; } };
}
const APP_HTML = (v) => "<!DOCTYPE html>\n<html lang=\"no\">\n<head><title>PatentDesk</title></head><script>\nvar APP_VERSION    = '" + v + "';\n</script></html>";
// Objekter fra sandkassen har en annen prototype; sammenlign som JSON.
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);
const LOCAL = { protocol: 'http:', hostname: 'localhost', port: '8080' };

const res = (body, status) => ({ ok: status === undefined || status < 400, status: status || 200, text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)), json: () => Promise.resolve(body) });

function load(extraGlobals) {
  const g = Object.assign({
    APP_VERSION: 'v4.86.0',
    setTimeout, clearTimeout, AbortController, Promise,
    document: { createTextNode: (t) => ({ text: t }), createElement: () => makeEl() },
  }, extraGlobals || {});
  return loadFunctions(
    ['compareVersions', 'parseRemoteVersion', 'fetchTextWithTimeout', 'runUpdateCheck', 'isPatentDeskFile',
     'runUpdateDownload', 'checkInstallSupport', 'postUpdateFile', 'runUpdateInstall', 'startUpdateInstall',
     'renderUpdateStatus', 'findUpdate', 'startUpdateCheck', 'githubLink'],
    { vars: ['_updBusy', '_updMenuUsed', 'UPDATE_CHECK_URL', 'UPDATE_DOWNLOAD_URL', 'CHANGELOG_URL', 'UPDATE_FILE_URL', 'UPDATE_PING_URL',
             'UPDATE_APPLY_URL', 'UPDATE_RELOAD_DELAY_MS', 'UPDATE_TIMEOUT_MS', 'UPDATE_DOWNLOAD_TIMEOUT_MS'], globals: g });
}

// Fetch-stub som svarer per adresse og logger hver forespørsel.
function router(handlers) {
  const log = [];
  const fn = (url, opts) => {
    log.push({ url, opts });
    for (const key of Object.keys(handlers)) {
      if (url.includes(key)) return Promise.resolve().then(() => handlers[key](url, opts));
    }
    return Promise.resolve(res('not found', 404));
  };
  fn.log = log;
  return fn;
}

// ── 1. Støtte oppdages ─────────────────────────────

test('checkInstallSupport: true når serveren på localhost svarer canApply', async () => {
  const f = load();
  const fetchFn = router({ '/update/ping': () => res({ canApply: true }) });
  assert.strictEqual(await f.checkInstallSupport(fetchFn, LOCAL), true);
  assert.match(fetchFn.log[0].url, /^\/update\/ping\?t=\d+$/);
  assert.strictEqual(fetchFn.log[0].opts.method, 'GET');
});

test('checkInstallSupport: også 127.0.0.1', async () => {
  const f = load();
  const fetchFn = router({ '/update/ping': () => res({ canApply: true }) });
  assert.strictEqual(await f.checkInstallSupport(fetchFn, { protocol: 'http:', hostname: '127.0.0.1' }), true);
});

test('checkInstallSupport: gammel server (404), feil svar, nettverksfeil og timeout gir false', async () => {
  const f = load();
  assert.strictEqual(await f.checkInstallSupport(router({}), LOCAL), false, '404');
  assert.strictEqual(await f.checkInstallSupport(router({ '/update/ping': () => res({ canApply: false }) }), LOCAL), false);
  assert.strictEqual(await f.checkInstallSupport(router({ '/update/ping': () => res('<html>') }), LOCAL), false, 'ikke JSON');
  assert.strictEqual(await f.checkInstallSupport(() => Promise.reject(new Error('offline')), LOCAL), false);
  assert.strictEqual(await f.checkInstallSupport(() => new Promise(() => {}), LOCAL, 20), false);
});

test('checkInstallSupport: utenfor localhost (fil eller annen vert) spørres ingenting', async () => {
  const f = load();
  const fetchFn = router({ '/update/ping': () => res({ canApply: true }) });
  assert.strictEqual(await f.checkInstallSupport(fetchFn, { protocol: 'file:', hostname: '' }), false);
  assert.strictEqual(await f.checkInstallSupport(fetchFn, { protocol: 'https:', hostname: 'example.com' }), false);
  assert.strictEqual(await f.checkInstallSupport(fetchFn, null), false);
  assert.strictEqual(fetchFn.log.length, 0);
});

// ── 2. Installasjon ────────────────────────────────

test('runUpdateInstall: laster ned, verifiserer og sender nøyaktig den filen med POST', async () => {
  const f = load();
  const fetchFn = router({
    'PatentDesk.html': () => res(APP_HTML('v4.87.0')),
    '/update/apply': () => res({ ok: true, version: 'v4.87.0' }),
  });
  const r = await f.runUpdateInstall(fetchFn, 'v4.87.0');
  same(r, { ok: true, version: 'v4.87.0' });
  const post = fetchFn.log.find((x) => x.url.includes('/update/apply'));
  assert.strictEqual(post.url, '/update/apply');
  assert.strictEqual(post.opts.method, 'POST');
  assert.strictEqual(post.opts.body, APP_HTML('v4.87.0'));
  assert.strictEqual(post.opts.credentials, 'same-origin');
  assert.strictEqual(post.opts.referrerPolicy, 'no-referrer');
  assert.strictEqual(post.opts.cache, 'no-store');
});

test('runUpdateInstall: feil fil fra GitHub sendes aldri til serveren', async () => {
  const f = load();
  for (const body of ['garbage', APP_HTML('v4.80.0'), "var APP_VERSION = 'v4.87.0';"]) {
    const fetchFn = router({ 'PatentDesk.html': () => res(body), '/update/apply': () => res({ ok: true, version: 'v4.87.0' }) });
    const r = await f.runUpdateInstall(fetchFn, 'v4.87.0');
    same(r, { ok: false, stage: 'download' });
    assert.ok(!fetchFn.log.some((x) => x.url.includes('/update/apply')), 'ingen POST');
  }
});

test('runUpdateInstall: serverfeil gir ok: false, stage apply', async () => {
  const f = load();
  const dl = () => res(APP_HTML('v4.87.0'));
  const cases = {
    http500: () => res({ ok: false }, 500),
    http403: () => res('no', 403),
    notOk: () => res({ ok: false, error: 'locked' }),
    wrongVersion: () => res({ ok: true, version: 'v4.80.0' }),
    notJson: () => res('<html>'),
  };
  for (const name of Object.keys(cases)) {
    const r = await f.runUpdateInstall(router({ 'PatentDesk.html': dl, '/update/apply': cases[name] }), 'v4.87.0');
    same(r, { ok: false, stage: 'apply' }, name);
  }
  const net = router({ 'PatentDesk.html': dl, '/update/apply': () => Promise.reject(new Error('reset')) });
  same(await f.runUpdateInstall(net, 'v4.87.0'), { ok: false, stage: 'apply' });
});

test('postUpdateFile: en server som aldri svarer gir ok: false og avbryter forespørselen', async () => {
  const f = load();
  let signal;
  const r = await f.postUpdateFile((u, o) => { signal = o.signal; return new Promise(() => {}); }, APP_HTML('v4.87.0'), 20);
  assert.strictEqual(r, null);
  assert.strictEqual(signal.aborted, true);
});

// ── 3. UI ──────────────────────────────────────

test('startUpdateInstall: viser fremdrift, låser knappen, og laster inn på nytt etter suksess', async () => {
  const f = load();
  const out = makeEl(), btn = { disabled: false };
  let reloads = 0;
  const fetchFn = router({
    'PatentDesk.html': () => res(APP_HTML('v4.87.0')),
    '/update/apply': () => res({ ok: true, version: 'v4.87.0' }),
  });
  const p = f.startUpdateInstall(out, fetchFn, 'v4.87.0', btn, () => { reloads++; }, 0);
  assert.strictEqual(out.textContent, 'Installerer …');
  assert.strictEqual(btn.disabled, true);
  assert.strictEqual(await p, true);
  assert.strictEqual(out.textContent, 'Installert v4.87.0 — laster inn på nytt …');
  assert.strictEqual(out.className, 'upd-status upd-new');
  assert.strictEqual(reloads, 0, 'ikke før pausen er over');
  await new Promise((r) => setTimeout(r, 15));
  assert.strictEqual(reloads, 1);
});

test('startUpdateInstall: feil laster ikke inn på nytt, låser opp knappen og viser GitHub-lenke', async () => {
  const f = load();
  const out = makeEl(), btn = { disabled: false };
  let reloads = 0;
  const fetchFn = router({ 'PatentDesk.html': () => res(APP_HTML('v4.87.0')), '/update/apply': () => res({ ok: false }, 500) });
  assert.strictEqual(await f.startUpdateInstall(out, fetchFn, 'v4.87.0', btn, () => { reloads++; }, 0), false);
  await new Promise((r) => setTimeout(r, 15));
  assert.strictEqual(reloads, 0);
  assert.strictEqual(btn.disabled, false);
  assert.strictEqual(out.className, 'upd-status upd-error');
  assert.strictEqual(out.children[0].text, 'Installasjon feilet. ');
  assert.strictEqual(out.children[1].href, 'https://github.com/SpaceSphereWheatley/patentdesk/blob/main/PatentDesk.html');
  assert.strictEqual(out.children[1].textContent, 'Åpne på GitHub');
});

test('renderUpdateStatus: «Installer» vises først, bare når serveren støtter det', () => {
  const f = load();
  let el = makeEl();
  f.renderUpdateStatus(el, { kind: 'new', remote: 'v4.87.0', canInstall: true }, () => { throw new Error('no fetch'); });
  assert.strictEqual(el.children[0].text, 'v4.87.0 er tilgjengelig ');
  assert.strictEqual(el.children[1].textContent, 'Installer');
  assert.strictEqual(el.children[3].textContent, 'Last ned');
  assert.strictEqual(el.children[el.children.length - 1].textContent, 'Hva er nytt');

  el = makeEl();
  f.renderUpdateStatus(el, { kind: 'new', remote: 'v4.87.0', canInstall: false }, () => {});
  same(el.children.map((c) => c.textContent || c.text), ['v4.87.0 er tilgjengelig ', 'Last ned', ' · ', 'Hva er nytt']);
});

test('renderUpdateStatus: ingenting installeres før «Installer» klikkes', async () => {
  let reloads = 0;
  const f = load({ location: { reload: () => { reloads++; } } });
  const el = makeEl();
  const fetchFn = router({ 'PatentDesk.html': () => res(APP_HTML('v4.87.0')), '/update/apply': () => res({ ok: true, version: 'v4.87.0' }) });
  f.renderUpdateStatus(el, { kind: 'new', remote: 'v4.87.0', canInstall: true }, fetchFn);
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(fetchFn.log.length, 0);
  let prevented = false;
  el.children[1].onclick({ preventDefault: () => { prevented = true; } });
  assert.strictEqual(prevented, true);
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(fetchFn.log.some((x) => x.url.includes('/update/apply')));
  await new Promise((r) => setTimeout(r, 1600));
  assert.strictEqual(reloads, 1, 'standard pause, deretter innlasting på nytt');
});

test('startUpdateCheck: sjekken alene laster ikke ned eller installerer noe, men spør om støtte når det finnes en ny versjon', async () => {
  const f = load({ location: LOCAL });
  const out = makeEl(), btn = { disabled: false };
  const fetchFn = router({
    '01-config-templates.js': () => res("var APP_VERSION = 'v4.87.0';"),
    '/update/ping': () => res({ canApply: true }),
  });
  const r = await f.startUpdateCheck(btn, out, fetchFn);
  assert.strictEqual(r.kind, 'new');
  assert.strictEqual(r.canInstall, true);
  assert.strictEqual(out.children[1].textContent, 'Installer');
  assert.ok(!fetchFn.log.some((x) => x.url.includes('PatentDesk.html') || x.url.includes('/update/apply')));
});

test('startUpdateCheck: gammel server → ingen «Installer», dagens «Last ned» er uendret', async () => {
  const f = load({ location: LOCAL });
  const out = makeEl(), btn = { disabled: false };
  const fetchFn = router({ '01-config-templates.js': () => res("var APP_VERSION = 'v4.87.0';") });
  const r = await f.startUpdateCheck(btn, out, fetchFn);
  assert.strictEqual(r.canInstall, false);
  assert.strictEqual(out.children[1].textContent, 'Last ned');
  assert.strictEqual(btn.disabled, false);
});

test('startUpdateCheck: ingen støttespørring når versjonen er oppdatert eller sjekken feiler', async () => {
  const f = load({ location: LOCAL });
  const fetchFn = router({ '01-config-templates.js': () => res("var APP_VERSION = 'v4.86.0';"), '/update/ping': () => res({ canApply: true }) });
  await f.startUpdateCheck({ disabled: false }, makeEl(), fetchFn);
  assert.ok(!fetchFn.log.some((x) => x.url.includes('/update/ping')));
});

// ── Funn fra gjennomgangen ─────────────────────────

test('startUpdateInstall: knappen forblir låst etter vellykket installasjon (ingen ny sjekk før innlasting)', async () => {
  const f = load();
  const out = makeEl(), btn = { disabled: false };
  const fetchFn = router({ 'PatentDesk.html': () => res(APP_HTML('v4.87.0')), '/update/apply': () => res({ ok: true, version: 'v4.87.0' }) });
  assert.strictEqual(await f.startUpdateInstall(out, fetchFn, 'v4.87.0', btn, () => {}, 0), true);
  assert.strictEqual(btn.disabled, true, 'låst til siden lastes på nytt');
});

test('installasjonen rører verken localStorage eller indexedDB', async () => {
  const boom = new Proxy({}, { get() { throw new Error('storage touched'); } });
  const f = load({ localStorage: boom, indexedDB: boom });
  const out = makeEl(), btn = { disabled: false };
  const fetchFn = router({ 'PatentDesk.html': () => res(APP_HTML('v4.87.0')), '/update/apply': () => res({ ok: true, version: 'v4.87.0' }) });
  // en lagringstilgang ville blitt slukt til «Installasjon feilet»
  assert.strictEqual(await f.startUpdateInstall(out, fetchFn, 'v4.87.0', btn, () => {}, 0), true);
  assert.strictEqual(out.textContent, 'Installert v4.87.0 — laster inn på nytt …');
});
