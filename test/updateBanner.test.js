'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Oppdateringssjekken ved oppstart og varsellinjen den gir. Bare et klikk
// laster ned eller installerer noe.

const { pdBanners, pdBannersDefer, pdBannersNow } = loadFunctions(['pdBanners', 'pdUpdateBanner', 'pdBannersDefer', 'pdBannersNow', 'fmtMB', 'storageLevel'], { vars: ['LS_LIMIT_BYTES'] });
const upd = (o) => Object.assign({ remote: 'v9.1.0', current: 'v9.0.0', canInstall: true, phase: 'new' }, o || {});
const banners = (u, o) => pdBanners(Object.assign({ readOnly: false, usage: null, folder: null, update: u }, o || {}));
const labels = (b) => b.buttons.map((x) => x.label).join('|');

test('pdBanners: ny versjon gir Installer, Hva er nytt og Ikke nå', () => {
  const l = banners(upd());
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].kind, 'update');
  assert.strictEqual(l[0].text, 'v9.1.0 er tilgjengelig. Du har v9.0.0.');
  assert.ok(l[0].text.startsWith(l[0].lead));
  assert.strictEqual(labels(l[0]), 'Installer|Hva er nytt|Ikke nå');
});

test('pdBanners: uten serverstøtte står det Last ned i stedet for Installer', () => {
  assert.strictEqual(labels(banners(upd({ canInstall: false }))[0]), 'Last ned|Hva er nytt|Ikke nå');
});

test('pdBanners: ingen oppdatering, eller en fane som bare leser, gir ingen oppdateringslinje', () => {
  assert.strictEqual(banners(null).length, 0);
  assert.ok(banners(upd(), { readOnly: true, roReason: 'other' }).every((b) => b.kind !== 'update'));
});

test('pdBanners: underveis er det ingen knapper å trykke på', () => {
  const i = banners(upd({ phase: 'installing' }))[0], d = banners(upd({ phase: 'downloading' }))[0], ok = banners(upd({ phase: 'installed' }))[0];
  assert.match(i.text, /^Installerer v9\.1\.0 …/); assert.strictEqual(i.buttons.length, 0);
  assert.match(d.text, /^Laster ned v9\.1\.0 …/); assert.strictEqual(d.buttons.length, 0);
  assert.match(ok.text, /^Installert v9\.1\.0/); assert.strictEqual(ok.buttons.length, 0);
});

test('pdBanners: feil gir lenke til GitHub og kan lukkes', () => {
  const i = banners(upd({ phase: 'install-failed', url: 'https://github.com/x' }))[0];
  assert.match(i.text, /^Installasjon feilet/);
  assert.strictEqual(i.buttons[0].href, 'https://github.com/x');
  assert.strictEqual(labels(i), 'Åpne på GitHub|Lukk');
  const d = banners(upd({ phase: 'download-failed', url: 'https://github.com/x' }))[0];
  assert.match(d.text, /^Nedlasting feilet/);
  assert.strictEqual(labels(banners(upd({ phase: 'downloaded' }))[0]), 'Lukk');
});

test('pdBannersDefer: oppdateringslinjen venter når siden er rullet', () => {
  const l = banners(upd());
  assert.strictEqual(pdBannersDefer([], l, true), true);
  assert.strictEqual(pdBannersDefer([], l, false), false);
  assert.strictEqual(pdBannersDefer(['update:update'], l, true), false, 'den vises alt');
});

test('pdBannersNow: en ventende oppdatering holder ikke igjen andre endringer', () => {
  const u = banners(upd())[0], folder = { kind: 'folder', level: 'warn' };
  const kinds = (l) => Array.from(l, (b) => b.kind).join('|');
  assert.strictEqual(kinds(pdBannersNow(['folder:warn'], [folder, u], true)), 'folder');
  assert.strictEqual(kinds(pdBannersNow(['folder:warn'], [u], true)), '', '«Ikke nå» på datamappen virker');
  assert.strictEqual(kinds(pdBannersNow(['folder:warn'], [folder, u], false)), 'folder|update');
});

// ── Sjekken ved oppstart ───────────────────────────
function start(opts) {
  const o = Object.assign({ remote: 'v9.1.0', ping: false, readOnly: false, nav: {}, host: 'localhost' }, opts || {});
  const calls = [], shown = [];
  const f = loadFunctions(
    ['compareVersions', 'parseRemoteVersion', 'fetchTextWithTimeout', 'runUpdateCheck', 'checkInstallSupport', 'findUpdate', 'checkUpdateOnStart'],
    { vars: ['_updBusy', '_updMenuUsed', 'UPDATE_CHECK_URL', 'UPDATE_PING_URL', 'UPDATE_TIMEOUT_MS'],
      globals: { APP_VERSION: 'v9.0.0', setTimeout, clearTimeout, AbortController, Promise,
        whenTabModeKnown: (fn) => fn(), isReadOnlyTab: () => o.readOnly, pdSetUpdate: (u) => shown.push(u) } });
  const fetchFn = (url, op) => {
    calls.push(op.method + ' ' + url.replace(/\?.*/, ''));
    if (url.startsWith('/update/ping')) return Promise.resolve({ ok: o.ping, text: () => Promise.resolve('{"canApply":true}') });
    if (o.remote === null) return Promise.reject(new Error('offline'));
    return Promise.resolve({ ok: true, text: () => Promise.resolve("var APP_VERSION = '" + o.remote + "';") });
  };
  return Promise.resolve(f.checkUpdateOnStart(fetchFn, { protocol: 'http:', hostname: o.host }, o.nav)).then(() => ({ calls, shown }));
}

test('checkUpdateOnStart: ny versjon varsles, og bare versjonen og serverstøtten er hentet', async () => {
  const r = await start({ ping: true });
  assert.strictEqual(r.shown.length, 1);
  assert.strictEqual(r.shown[0].remote, 'v9.1.0');
  assert.strictEqual(r.shown[0].current, 'v9.0.0');
  assert.strictEqual(r.shown[0].canInstall, true);
  assert.strictEqual(r.shown[0].phase, 'new');
  assert.strictEqual(r.calls.length, 2);
  assert.ok(r.calls.every((c) => c.startsWith('GET ') && !c.includes('PatentDesk.html') && !c.includes('/update/apply')));
});

test('checkUpdateOnStart: gammel server gir varsel uten Installer', async () => {
  assert.strictEqual((await start({ ping: false })).shown[0].canInstall, false);
});

test('checkUpdateOnStart: samme versjon, eldre versjon og frakoblet er stille', async () => {
  for (const remote of ['v9.0.0', 'v8.9.9', null]) assert.strictEqual((await start({ remote })).shown.length, 0, String(remote));
});

test('checkUpdateOnStart: en fane som bare leser, og en automatisert nettleser, sender ingenting', async () => {
  assert.strictEqual((await start({ readOnly: true })).calls.length, 0);
  assert.strictEqual((await start({ nav: { webdriver: true } })).calls.length, 0);
});
