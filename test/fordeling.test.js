'use strict';
// «Til fordeling»: tabellen fra SharePoint-siden for nye saker
// (src/js/04e-fordeling.js). Bokmerket kjøres på SharePoint-siden og sender
// radene til PatentDesk-vinduet som åpnet den; appen viser dem og kan fylle
// ut «Legg til sak».
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions(
  ['fdAppOrigin', 'fdOpenButton', 'caseSourceTitle', 'fdSourceOrigin', 'fdAcceptMessage', 'fdCellText', 'fdParsePayload',
   'fdDateIso', 'fdCaseKey', 'fdCaseNumberForApp', 'fdColumnIndex', 'fdRowPrefill',
   '_fdGroupValues', '_fdSearchText', 'fdGroups', 'fdFilterRows', 'fdExistingKeys', 'fdDueSoon', 'fdBookmarklet', 'fdBookmarkletHref', 'fdSetupOpen'],
  { vars: ['FD_VERSION', 'FD_MAX_ROWS', 'FD_MAX_FIELDS', 'FD_TEXT_MAX', 'FD_COLS'] }
);

const SP = 'https://patentstyret.sharepoint.com';
const APP = 'http://localhost:8080';

// Feltene slik SharePoint-visningen «Oppgaver maskin bygg skip» har dem (PD-test5)
const FIELDS = [
  { name: 'LinkTitle', title: 'Saksnr.', type: 'Computed' },
  { name: 'Oppgave', title: 'Oppgave', type: 'Lookup' },
  { name: 'Diverseinformasjon', title: 'Saksbeskrivelse', type: 'Text' },
  { name: 'Faggruppe', title: 'Faggruppe', type: 'MultiChoice' },
  { name: 'Interesseliste', title: 'Interesseliste', type: 'UserMulti' },
  { name: 'Fristfortilbakemelding', title: 'Frist for tilbakemelding', type: 'DateTime' },
  { name: 'Leveringsfrist', title: 'Leveringsfrist', type: 'DateTime' },
  { name: 'Grovklasse', title: 'Grovklasse', type: 'Lookup' },
  { name: 'Kommentar', title: 'Kommentarer', type: 'Text' }
];
function row(o) {
  return Object.assign({
    LinkTitle: '20241187',
    Oppgave: [{ lookupId: 3, lookupValue: 'Nas. søkn 1gr', isSecretFieldValue: false }],
    Diverseinformasjon: 'Hydraulisk løfteanordning',
    Faggruppe: ['Skip'],
    Interesseliste: '',
    Fristfortilbakemelding: '16.12.2026',
    Leveringsfrist: '15.03.2027',
    Grovklasse: [{ lookupId: 12, lookupValue: 'B63B', isSecretFieldValue: false }],
    Kommentar: ''
  }, o || {});
}
function payload(rows, extra) {
  return Object.assign({ pdFordeling: F.FD_VERSION, list: 'Saksfordeling', view: 'Oppgaver maskin bygg skip',
    fields: FIELDS, rows: rows }, extra || {});
}

// ── Opphav ──────────────────────────────────────────

test('fdAppOrigin: http(s) origins only; file:// has no usable origin', () => {
  assert.strictEqual(F.fdAppOrigin({ protocol: 'http:', origin: APP }), APP);
  assert.strictEqual(F.fdAppOrigin({ protocol: 'https:', origin: 'https://x.no' }), 'https://x.no');
  assert.strictEqual(F.fdAppOrigin({ protocol: 'file:', origin: 'null' }), null);
  assert.strictEqual(F.fdAppOrigin(null), null);
});

test('fdOpenButton: opened as a file, the button is a direct link to the page', () => {
  const src = { url: SP + '/x.aspx', label: 'Oppgavefordeling' };
  const b = F.fdOpenButton(src, null);
  assert.strictEqual(b.hidden, false);
  assert.strictEqual(b.direct, true);
  assert.strictEqual(b.text, 'Åpne Oppgavefordeling ↗');
  assert.strictEqual(F.fdOpenButton({ url: src.url, label: '' }, null).text, 'Åpne siden med nye saker ↗');
});

test('fdOpenButton: with an app origin, «Til fordeling» opens the popup', () => {
  const b = F.fdOpenButton({ url: SP + '/x.aspx', label: 'Oppgavefordeling' }, APP);
  assert.strictEqual(b.hidden, false);
  assert.strictEqual(b.direct, false);
  assert.strictEqual(b.text, 'Til fordeling');
});

test('fdOpenButton: no link configured, no button', () => {
  assert.strictEqual(F.fdOpenButton({ url: '', label: '' }, null).hidden, true);
  assert.strictEqual(F.fdOpenButton({ url: '', label: '' }, APP).hidden, true);
});

test('fdSourceOrigin: the https origin of the configured page, lower-cased', () => {
  assert.strictEqual(F.fdSourceOrigin(SP + '/sites/PatentAVD/drift/SitePages/Oppgavefordeling%20maskin%20bygg%20skip.aspx'), SP);
  assert.strictEqual(F.fdSourceOrigin('https://PatentStyret.SharePoint.com/x'), SP);
  assert.strictEqual(F.fdSourceOrigin('https://a.no:8443/x?y#z'), 'https://a.no:8443');
  assert.strictEqual(F.fdSourceOrigin('http://a.no/x'), null);
  assert.strictEqual(F.fdSourceOrigin('javascript:alert(1)'), null);
  assert.strictEqual(F.fdSourceOrigin(''), null);
});

test('fdAcceptMessage: only from the expected origin AND the window the app opened', () => {
  const win = {};
  const ok = { origin: SP, source: win, data: { pdFordeling: 1 } };
  assert.strictEqual(F.fdAcceptMessage(ok, SP, win), true);
  assert.strictEqual(F.fdAcceptMessage(Object.assign({}, ok, { origin: 'https://evil.example' }), SP, win), false);
  assert.strictEqual(F.fdAcceptMessage(Object.assign({}, ok, { source: {} }), SP, win), false);
  assert.strictEqual(F.fdAcceptMessage(ok, SP, null), false);
  assert.strictEqual(F.fdAcceptMessage(ok, null, win), false);
  assert.strictEqual(F.fdAcceptMessage(Object.assign({}, ok, { data: 'pdFordeling' }), SP, win), false);
  assert.strictEqual(F.fdAcceptMessage(Object.assign({}, ok, { data: { other: 1 } }), SP, win), false);
  assert.strictEqual(F.fdAcceptMessage(Object.assign({}, ok, { data: null }), SP, win), false);
});

// ── Celler ──────────────────────────────────────────

test('fdCellText: lookups, people, choices, plain values', () => {
  assert.strictEqual(F.fdCellText([{ lookupId: 1, lookupValue: 'B63B' }]), 'B63B');
  assert.strictEqual(F.fdCellText([{ id: '7', title: 'Kari Nordmann', email: 'k@x' }, { id: '8', title: 'Ola Hansen' }]), 'Kari Nordmann, Ola Hansen');
  assert.strictEqual(F.fdCellText(['Maskin', 'Skip']), 'Maskin, Skip');
  assert.strictEqual(F.fdCellText(''), '');
  assert.strictEqual(F.fdCellText(null), '');
  assert.strictEqual(F.fdCellText(undefined), '');
  assert.strictEqual(F.fdCellText(12), '12');
  assert.strictEqual(F.fdCellText(true), 'true');
  assert.strictEqual(F.fdCellText({ lookupValue: 'X' }), 'X');
  assert.strictEqual(F.fdCellText({ nothing: 1 }), '');
});

test('fdCellText: strips control characters, trims and caps the length', () => {
  assert.strictEqual(F.fdCellText('  a\u0000b\u0007c  '), 'abc');
  assert.strictEqual(F.fdCellText('x'.repeat(F.FD_TEXT_MAX + 50)).length, F.FD_TEXT_MAX);
});

// ── Payload ─────────────────────────────────────────

test('fdParsePayload: a normal message gives fields and text rows', () => {
  const p = F.fdParsePayload(payload([row(), row({ LinkTitle: '20241203', Faggruppe: ['Bygg'] })]));
  assert.strictEqual(p.error, undefined);
  assert.strictEqual(p.list, 'Saksfordeling');
  assert.strictEqual(p.view, 'Oppgaver maskin bygg skip');
  assert.strictEqual(p.fields.length, 9);
  assert.deepEqual(p.fields[0], { name: 'LinkTitle', title: 'Saksnr.', type: 'Computed' });
  assert.strictEqual(p.rows.length, 2);
  assert.deepEqual(p.rows[0], ['20241187', 'Nas. søkn 1gr', 'Hydraulisk løfteanordning', 'Skip', '',
    '16.12.2026', '15.03.2027', 'B63B', '']);
  assert.strictEqual(p.rows[1][3], 'Bygg');
});

test('fdParsePayload: an empty list is valid', () => {
  const p = F.fdParsePayload(payload([]));
  assert.strictEqual(p.error, undefined);
  assert.strictEqual(p.rows.length, 0);
});

test('fdParsePayload: an error from the bookmarklet is passed on as text', () => {
  const p = F.fdParsePayload({ pdFordeling: F.FD_VERSION, error: 'SharePoint svarte 403' });
  assert.match(p.error, /SharePoint svarte 403/);
});

test('fdParsePayload: an old bookmarklet version is refused with a hint', () => {
  const p = F.fdParsePayload(payload([row()], { pdFordeling: F.FD_VERSION - 1 }));
  assert.strictEqual(p.outdated, true);
  assert.match(p.error, /utdatert/);
  assert.strictEqual(F.fdParsePayload(payload([row()], { pdFordeling: 'x' })).outdated, true);
});

test('fdParsePayload: malformed messages give an error, never throw', () => {
  [null, 'x', 5, [], { pdFordeling: F.FD_VERSION }, payload('rader'), payload([], { fields: 'x' }),
   payload([], { fields: [] })].forEach((d) => {
    const p = F.fdParsePayload(d);
    assert.ok(p.error, JSON.stringify(d));
  });
});

test('fdParsePayload: bad fields are dropped, rows that are not objects are skipped', () => {
  const p = F.fdParsePayload(payload([row(), 'x', null, [1]], {
    fields: [{ name: 'LinkTitle', title: 'Saksnr.', type: 'Computed' }, { title: 'uten navn' }, 7, { name: '' }]
  }));
  assert.strictEqual(p.fields.length, 1);
  assert.strictEqual(p.rows.length, 1);
  assert.deepEqual(p.rows[0], ['20241187']);
});

test('fdParsePayload: field title falls back to the name; text is cleaned', () => {
  const p = F.fdParsePayload(payload([row()], { fields: [{ name: 'Kommentar' }], list: 7, view: '<b>' }));
  assert.strictEqual(p.fields[0].title, 'Kommentar');
  assert.strictEqual(p.fields[0].type, '');
  assert.strictEqual(p.list, '');
  assert.strictEqual(p.view, '<b>'); // escapes ved visning, ikke her
});

test('fdParsePayload: caps the number of rows and fields', () => {
  const many = Array.from({ length: F.FD_MAX_ROWS + 20 }, (_, i) => row({ LinkTitle: String(i) }));
  assert.strictEqual(F.fdParsePayload(payload(many)).rows.length, F.FD_MAX_ROWS);
  const fields = Array.from({ length: F.FD_MAX_FIELDS + 5 }, (_, i) => ({ name: 'f' + i }));
  assert.strictEqual(F.fdParsePayload(payload([], { fields })).fields.length, F.FD_MAX_FIELDS);
});

test('fdParsePayload: HTML in values stays as plain text (escaped when rendered)', () => {
  const p = F.fdParsePayload(payload([row({ Diverseinformasjon: '<img src=x onerror=alert(1)>"' })]));
  assert.strictEqual(p.rows[0][2], '<img src=x onerror=alert(1)>"');
});

// ── Datoer og saksnummer ────────────────────────────

test('fdDateIso: SharePoint shows dd.mm.yyyy in local time', () => {
  assert.strictEqual(F.fdDateIso('16.12.2026'), '2026-12-16');
  assert.strictEqual(F.fdDateIso('1.3.2027'), '2027-03-01');
  assert.strictEqual(F.fdDateIso(' 31.12.2026 '), '2026-12-31');
});

test('fdDateIso: invalid or empty dates give an empty string', () => {
  ['', null, undefined, '31.02.2027', '2027-03-01', '15/03/2027', 'i morgen', '00.01.2027', '15.13.2027']
    .forEach((s) => assert.strictEqual(F.fdDateIso(s), '', String(s)));
});

test('fdCaseKey: ignores spaces, case and a NO prefix', () => {
  const k = F.fdCaseKey('20241187');
  assert.strictEqual(k, '20241187');
  assert.strictEqual(F.fdCaseKey('2024 1187'), k);
  assert.strictEqual(F.fdCaseKey('NO20241187'), k);
  assert.strictEqual(F.fdCaseKey(' no 2024 1187 '), k);
  assert.strictEqual(F.fdCaseKey('Oppdrag A'), 'OPPDRAGA');
  assert.strictEqual(F.fdCaseKey(''), '');
  assert.strictEqual(F.fdCaseKey(null), '');
});

test('fdCaseNumberForApp: 8 digits become «yyyy nnnn»; anything else is kept', () => {
  assert.strictEqual(F.fdCaseNumberForApp('20241187'), '2024 1187');
  assert.strictEqual(F.fdCaseNumberForApp(' 2024 1187 '), '2024 1187');
  assert.strictEqual(F.fdCaseNumberForApp('NO20241187'), '2024 1187');
  assert.strictEqual(F.fdCaseNumberForApp('PCT/NO2024/050001'), 'PCT/NO2024/050001');
  assert.strictEqual(F.fdCaseNumberForApp(''), '');
  assert.strictEqual(F.fdCaseNumberForApp('x'.repeat(40)).length, 30);
});

test('fdExistingKeys: keys of every case in cases[]', () => {
  const keys = F.fdExistingKeys([{ caseNumber: '2024 1187' }, { caseNumber: 'NO20241090' }, { caseNumber: '' }, {}]);
  assert.strictEqual(keys['20241187'], true);
  assert.strictEqual(keys['20241090'], true);
  assert.strictEqual(Object.keys(keys).length, 2);
  assert.deepEqual(F.fdExistingKeys(null), {});
});

// ── Kolonner og utfylling ───────────────────────────

test('fdColumnIndex: by display title first, then internal name', () => {
  const p = F.fdParsePayload(payload([row()]));
  assert.strictEqual(F.fdColumnIndex(p.fields, F.FD_COLS.caseNumber), 0);
  assert.strictEqual(F.fdColumnIndex(p.fields, F.FD_COLS.title), 2);
  assert.strictEqual(F.fdColumnIndex(p.fields, F.FD_COLS.due), 6);
  assert.strictEqual(F.fdColumnIndex(p.fields, F.FD_COLS.feedback), 5);
  assert.strictEqual(F.fdColumnIndex(p.fields, F.FD_COLS.group), 3);
  // Omdøpt kolonne: internt navn redder den
  const renamed = p.fields.map((f) => f.name === 'Leveringsfrist' ? Object.assign({}, f, { title: 'Frist' }) : f);
  assert.strictEqual(F.fdColumnIndex(renamed, F.FD_COLS.due), 6);
  assert.strictEqual(F.fdColumnIndex([], F.FD_COLS.due), -1);
});

test('fdRowPrefill: case number, title, Leveringsfrist as due date', () => {
  const p = F.fdParsePayload(payload([row()]));
  assert.deepEqual(F.fdRowPrefill(p, 0), { caseNumber: '2024 1187', title: 'Hydraulisk løfteanordning', dueDate: '2027-03-15' });
});

test('fdRowPrefill: missing or invalid values give empty fields, never an error', () => {
  const p = F.fdParsePayload(payload([row({ Leveringsfrist: '', Diverseinformasjon: '' })]));
  assert.deepEqual(F.fdRowPrefill(p, 0), { caseNumber: '2024 1187', title: '', dueDate: '' });
  const noCols = F.fdParsePayload(payload([row()], { fields: [{ name: 'Kommentar', title: 'Kommentarer' }] }));
  assert.deepEqual(F.fdRowPrefill(noCols, 0), { caseNumber: '', title: '', dueDate: '' });
  assert.strictEqual(F.fdRowPrefill(p, 5), null);
  assert.strictEqual(F.fdRowPrefill(null, 0), null);
});

test('fdRowPrefill: a long title is cut to the form limit (200)', () => {
  const p = F.fdParsePayload(payload([row({ Diverseinformasjon: 'y'.repeat(400) })]));
  assert.strictEqual(F.fdRowPrefill(p, 0).title.length, 200);
});

// ── Filter ──────────────────────────────────────────

const P3 = F.fdParsePayload(payload([
  row({ LinkTitle: '20241187', Faggruppe: ['Skip'], Diverseinformasjon: 'Hydraulisk løft' }),
  row({ LinkTitle: '20241203', Faggruppe: ['Bygg', 'Maskin'], Diverseinformasjon: 'Festeelement fasade', Kommentar: 'Haster' }),
  row({ LinkTitle: '20241090', Faggruppe: ['Maskin'], Diverseinformasjon: 'Girkasse' })
]));

test('fdGroups: unique, sorted values from the Faggruppe column', () => {
  assert.deepEqual(F.fdGroups(P3), ['Bygg', 'Maskin', 'Skip']);
  assert.deepEqual(F.fdGroups(F.fdParsePayload(payload([]))), []);
  assert.deepEqual(F.fdGroups(null), []);
});

test('fdFilterRows: search in every column, case-insensitive', () => {
  assert.deepEqual(F.fdFilterRows(P3, { query: 'haster' }, {}), [1]);
  assert.deepEqual(F.fdFilterRows(P3, { query: 'GIRKASSE' }, {}), [2]);
  assert.deepEqual(F.fdFilterRows(P3, { query: '2024' }, {}), [0, 1, 2]);
  assert.deepEqual(F.fdFilterRows(P3, { query: '  ' }, {}), [0, 1, 2]);
  assert.deepEqual(F.fdFilterRows(P3, {}, {}), [0, 1, 2]);
});

test('fdFilterRows: Faggruppe matches one of several values', () => {
  assert.deepEqual(F.fdFilterRows(P3, { group: 'Maskin' }, {}), [1, 2]);
  assert.deepEqual(F.fdFilterRows(P3, { group: 'Skip' }, {}), [0]);
  assert.deepEqual(F.fdFilterRows(P3, { group: 'Elektro' }, {}), []);
});

test('fdFilterRows: hide cases that already exist', () => {
  const existing = F.fdExistingKeys([{ caseNumber: '2024 1090' }]);
  assert.deepEqual(F.fdFilterRows(P3, { hideExisting: true }, existing), [0, 1]);
  assert.deepEqual(F.fdFilterRows(P3, { hideExisting: false }, existing), [0, 1, 2]);
  assert.deepEqual(F.fdFilterRows(P3, { query: 'gir', group: 'Maskin', hideExisting: true }, existing), []);
  assert.deepEqual(F.fdFilterRows(null, {}, {}), []);
});

// ── Frist for tilbakemelding ────────────────────────

test('fdDueSoon: 3 workdays or fewer left (also past), using the workday counter', () => {
  const wd = { '2026-12-16': 2, '2026-12-17': 3, '2026-12-18': 4, '2026-12-01': 0 };
  const until = (d) => wd[d];
  assert.strictEqual(F.fdDueSoon('2026-12-16', until, 3), true);
  assert.strictEqual(F.fdDueSoon('2026-12-17', until, 3), true);
  assert.strictEqual(F.fdDueSoon('2026-12-18', until, 3), false);
  assert.strictEqual(F.fdDueSoon('2026-12-01', until, 3), true);
  assert.strictEqual(F.fdDueSoon('', until, 3), false);
});

// ── Bokmerket ───────────────────────────────────────

test('fdBookmarkletHref: a javascript: URL that carries the app origin and version', () => {
  const href = F.fdBookmarkletHref(APP, 1);
  assert.match(href, /^javascript:/);
  const code = decodeURIComponent(href.slice('javascript:'.length));
  assert.ok(code.indexOf(JSON.stringify(APP)) !== -1);
  assert.doesNotThrow(() => new vm.Script(code));
  // Ingen //-kommentarer: en innlimt URL mister linjeskiftene
  const src = F.fdBookmarklet.toString();
  assert.strictEqual(/^\s*\/\//m.test(src) || /\s\/\/\s/.test(src), false);
});

// Kjører bokmerket i en sandkasse med en falsk SharePoint og et falskt PatentDesk-vindu.
function runBookmarklet(opts) {
  opts = opts || {};
  const sent = [];
  const calls = [];
  const alerts = [];
  const listeners = [];
  let closed = false;
  const opener = opts.noOpener ? null : {
    postMessage(msg, target) { sent.push({ msg: JSON.parse(JSON.stringify(msg)), target }); }
  };
  const routes = opts.routes || {};
  function fakeFetch(url, init) {
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => url.indexOf(k) !== -1);
    if (!key) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    const r = typeof routes[key] === 'function' ? routes[key](url, init) : routes[key];
    if (r && r.status) return Promise.resolve({ ok: false, status: r.status, json: () => Promise.resolve({}) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(r))) });
  }
  const win = {
    opener,
    addEventListener(type, fn) { if (type === 'message') listeners.push(fn); },
    close() { closed = true; }
  };
  const timers = [];
  const sandbox = {
    window: win,
    location: { pathname: opts.pathname || '/sites/PatentAVD/drift/SitePages/Oppgavefordeling%20maskin%20bygg%20skip.aspx' },
    fetch: fakeFetch,
    alert: (m) => alerts.push(m),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    JSON, Promise, String, Error, decodeURIComponent
  };
  vm.createContext(sandbox);
  const code = decodeURIComponent(F.fdBookmarkletHref(APP, F.FD_VERSION).slice('javascript:'.length));
  const p = vm.runInContext(code, sandbox);
  return Promise.resolve(p).then(() => ({ sent, calls, alerts, listeners, timers, opener, isClosed: () => closed }));
}

const LIST = "f56be842-45e4-428f-8bb2-48443f780f38";
const VIEW = "a301f425-f553-42de-a78c-8408d6704d21";
function spRoutes(pages) {
  pages = pages || [{ Row: [row()] }];
  let n = 0;
  return {
    '/_api/sitepages/pages': { value: [{ CanvasContent1: JSON.stringify([
      { controlType: 4, innerHTML: '<p>tekst</p>' },
      { webPartData: { properties: { selectedListId: LIST, selectedViewId: VIEW, hideCommandBar: false } } }
    ]) }] },
    '/ViewFields': { Items: FIELDS.map((f) => f.name) },
    '/fields?': { value: FIELDS.map((f) => ({ InternalName: f.name, Title: f.title, TypeAsString: f.type })).concat(
      [{ InternalName: 'Title', Title: 'Saksnr.', TypeAsString: 'Text' }]) },
    "/views(guid'": { Title: 'Oppgaver maskin bygg skip', Id: VIEW },
    '/_api/contextinfo': { FormDigestValue: 'digest-1' },
    '/RenderListDataAsStream': () => pages[n++] || { Row: [] },
    "?$select=Title": { Title: 'Saksfordeling' }
  };
}

test('bookmarklet: reads the page\'s own list view and sends the rows to the app origin', async () => {
  const r = await runBookmarklet({ routes: spRoutes() });
  assert.strictEqual(r.sent.length, 1);
  assert.strictEqual(r.sent[0].target, APP);
  const m = r.sent[0].msg;
  assert.strictEqual(m.pdFordeling, F.FD_VERSION);
  assert.strictEqual(m.error, undefined);
  assert.strictEqual(m.list, 'Saksfordeling');
  assert.strictEqual(m.view, 'Oppgaver maskin bygg skip');
  assert.deepEqual(m.fields, FIELDS);
  assert.strictEqual(m.rows.length, 1);
  assert.strictEqual(m.rows[0].LinkTitle, '20241187');
  // Bare visningens kolonner sendes
  assert.deepEqual(Object.keys(m.rows[0]).sort(), FIELDS.map((f) => f.name).sort());
  // Selve henting: visningen fra siden, med digest, bare lesing
  const render = r.calls.filter((c) => c.url.indexOf('RenderListDataAsStream') !== -1);
  assert.strictEqual(render.length, 1);
  assert.ok(render[0].url.indexOf("/sites/PatentAVD/drift/_api/web/lists(guid'" + LIST + "')/RenderListDataAsStream?View=" + VIEW) === 0);
  assert.strictEqual(render[0].init.headers['X-RequestDigest'], 'digest-1');
  assert.deepEqual(JSON.parse(render[0].init.body), { parameters: { RenderOptions: 2 } });
  // Ingen kall som endrer noe: POST bare til contextinfo og RenderListDataAsStream
  r.calls.filter((c) => c.init && c.init.method === 'POST').forEach((c) => {
    assert.ok(/\/_api\/contextinfo$|RenderListDataAsStream/.test(c.url), c.url);
  });
});

test('bookmarklet: closes the window when PatentDesk acknowledges, ignores other senders', async () => {
  const r = await runBookmarklet({ routes: spRoutes() });
  assert.strictEqual(r.listeners.length, 1);
  r.listeners[0]({ source: {}, origin: APP, data: { pdFordelingAck: true } });
  r.listeners[0]({ source: r.opener, origin: 'https://evil.example', data: { pdFordelingAck: true } });
  assert.strictEqual(r.isClosed(), false);
  r.listeners[0]({ source: r.opener, origin: APP, data: { pdFordelingAck: true } });
  assert.strictEqual(r.isClosed(), true);
  // Tidsavbruddet sier ingenting når svaret kom
  r.timers.forEach((t) => t.fn());
  assert.strictEqual(r.alerts.length, 0);
});

test('bookmarklet: says so when PatentDesk does not answer', async () => {
  const r = await runBookmarklet({ routes: spRoutes() });
  r.timers.forEach((t) => t.fn());
  assert.strictEqual(r.alerts.length, 1);
  assert.match(r.alerts[0], /PatentDesk svarte ikke/);
  assert.strictEqual(r.isClosed(), false);
});

test('bookmarklet: follows NextHref past the view row limit', async () => {
  const pages = [{ Row: [row({ LinkTitle: 'a' })], NextHref: '?Paged=TRUE&p_ID=5&PageFirstRow=31&View=' + VIEW },
    { Row: [row({ LinkTitle: 'b' })], NextHref: '?Paged=TRUE&p_ID=9&PageFirstRow=61' }, { Row: [row({ LinkTitle: 'c' })] }];
  const r = await runBookmarklet({ routes: spRoutes(pages) });
  assert.deepEqual(r.sent[0].msg.rows.map((x) => x.LinkTitle), ['a', 'b', 'c']);
  const urls = r.calls.filter((c) => c.url.indexOf('RenderListDataAsStream') !== -1).map((c) => c.url.split('RenderListDataAsStream')[1]);
  assert.deepEqual(urls, ['?View=' + VIEW, '?Paged=TRUE&p_ID=5&PageFirstRow=31&View=' + VIEW,
    '?Paged=TRUE&p_ID=9&PageFirstRow=61&View=' + VIEW]);
});

test('bookmarklet: the title column falls back to Title when LinkTitle is missing in the row', async () => {
  const r0 = row(); delete r0.LinkTitle; r0.Title = '20249999';
  const r = await runBookmarklet({ routes: spRoutes([{ Row: [r0] }]) });
  assert.strictEqual(r.sent[0].msg.rows[0].LinkTitle, '20249999');
});

test('bookmarklet: a page without a list, or an HTTP error, is sent as an error', async () => {
  const routes = spRoutes();
  routes['/_api/sitepages/pages'] = { value: [{ CanvasContent1: '[]' }] };
  const r1 = await runBookmarklet({ routes });
  assert.match(r1.sent[0].msg.error, /Fant ingen liste/);
  const r2 = await runBookmarklet({ routes: Object.assign(spRoutes(), { '/_api/contextinfo': { status: 403 } }) });
  assert.match(r2.sent[0].msg.error, /403/);
  assert.strictEqual(r2.sent[0].target, APP);
});

test('bookmarklet: not a SharePoint site page → error', async () => {
  const r = await runBookmarklet({ routes: spRoutes(), pathname: '/sites/x/Lists/y/AllItems.aspx' });
  assert.match(r.sent[0].msg.error, /SharePoint-side/);
});

test('bookmarklet: without an opener it only explains, and sends nothing', async () => {
  const r = await runBookmarklet({ routes: spRoutes(), noOpener: true });
  assert.strictEqual(r.sent.length, 0);
  assert.strictEqual(r.calls.length, 0);
  assert.match(r.alerts[0], /Hent fra SharePoint/);
});

// ── Visningen (20c-fordeling.js) ────────────────────

const V = loadFunctions(['fdTableHtml', 'fdRowKeys', 'fdStatusHtml', 'esc', 'toDisplay', 'fdColumnIndex', 'fdDateIso', 'fdCaseKey',
  'fdCellText', 'fdParsePayload', 'fdCaseNumberForApp', 'fdExistingKeys'],
  { vars: ['FD_VERSION', 'FD_MAX_ROWS', 'FD_MAX_FIELDS', 'FD_TEXT_MAX', 'FD_COLS'] });

test('fdTableHtml: every value from SharePoint is escaped, also in attributes', () => {
  const evil = '<img src=x onerror=alert(1)>"\'';
  const long = evil + 'x'.repeat(60);
  const p = V.fdParsePayload(payload([row({ LinkTitle: evil, Diverseinformasjon: evil, Kommentar: long })],
    { fields: FIELDS.map((f) => f.name === 'Kommentar' ? Object.assign({}, f, { title: '<b>Kom</b>' }) : f) }));
  const html = V.fdTableHtml(p, [0], {}, {});
  assert.strictEqual(html.indexOf('<img'), -1);
  assert.strictEqual(html.indexOf('<b>'), -1);
  assert.ok(html.indexOf('&lt;img src=x onerror=alert(1)&gt;&quot;') !== -1);
  assert.ok(html.indexOf('title="&lt;img') !== -1);
});

test('fdTableHtml: dates in app format, «Finnes» instead of the button, soon badge', () => {
  const p = V.fdParsePayload(payload([row(), row({ LinkTitle: '20241090' })]));
  const existing = V.fdExistingKeys([{ caseNumber: '2024 1090' }]);
  const html = V.fdTableHtml(p, [0, 1], existing, { dueSoon: (iso) => iso === '2026-12-16' });
  assert.ok(html.indexOf('2027.03.15') !== -1);
  assert.ok(html.indexOf('<span class="fd-soon" title="Snart frist for tilbakemelding">2026.12.16</span>') !== -1);
  assert.strictEqual((html.match(/data-fd-row="0"/g) || []).length, 1);
  assert.strictEqual(html.indexOf('data-fd-row="1"'), -1);
  assert.ok(/class="fd-exists"[\s\S]*Finnes/.test(html));
  // Leveringsfrist er ikke fristen for tilbakemelding: aldri gul
  assert.strictEqual((html.match(/fd-soon/g) || []).length, 2); // én per rad, begge 16.12
});

test('fdTableHtml: a read-only tab gets disabled «Opprett sak» buttons', () => {
  const p = V.fdParsePayload(payload([row()]));
  assert.ok(/<button[^>]*data-fd-row="0" disabled/.test(V.fdTableHtml(p, [0], {}, { readOnly: true })));
  assert.ok(!/disabled/.test(V.fdTableHtml(p, [0], {}, { readOnly: false })));
});

test('fdStatusHtml: one message per state, in priority order', () => {
  const base = { sourceOk: true, appOk: true, hasData: true, total: 2, shown: 2 };
  assert.strictEqual(V.fdStatusHtml(base), '');
  assert.match(V.fdStatusHtml(Object.assign({}, base, { sourceOk: false })), /Lenke til nye saker/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { appOk: false })), /Start-Apper/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { blocked: true })), /stoppet det nye vinduet/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { error: '<x>' })), /&lt;x&gt;/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { waiting: true })), /Klikk på bokmerket/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { timedOut: true })), /Fikk ikke svar/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { hasData: false })), /Hent fra SharePoint/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { total: 0, shown: 0 })), /Ingen saker til fordeling/);
  assert.match(V.fdStatusHtml(Object.assign({}, base, { shown: 0 })), /passer filteret/);
});

// ── Etter review ────────────────────────────────────

test('fdFilterRows: a date can be searched as shown in the table (yyyy.mm.dd) and as in SharePoint', () => {
  const p = F.fdParsePayload(payload([row({ Fristfortilbakemelding: '16.12.2026' }), row({ Fristfortilbakemelding: '05.01.2027' })]));
  assert.deepEqual(F.fdFilterRows(p, { query: '2026.12.16' }, {}), [0]);
  assert.deepEqual(F.fdFilterRows(p, { query: '05.01.2027' }, {}), [1]);
});

test('Faggruppe: a choice that contains a comma stays one value', () => {
  const p = F.fdParsePayload(payload([row({ Faggruppe: ['Maskin, bygg', 'Skip'] }), row({ Faggruppe: ['Skip'] }),
    row({ Faggruppe: 'Bygg' }), row({ Faggruppe: '' })]));
  assert.deepEqual(F.fdGroups(p), ['Bygg', 'Maskin, bygg', 'Skip']);
  assert.deepEqual(F.fdFilterRows(p, { group: 'Maskin, bygg' }, {}), [0]);
  assert.deepEqual(F.fdFilterRows(p, { group: 'Skip' }, {}), [0, 1]);
  assert.deepEqual(F.fdFilterRows(p, { group: 'Bygg' }, {}), [2]);
  // Teksten i tabellen er den samme som før
  assert.strictEqual(p.rows[0][3], 'Maskin, bygg, Skip');
});

// ── Avkrysning og «Legg til N saker» ────────────────

const S = loadFunctions(['fdRowKeys', 'fdSelectedRows', 'fdPruneSelection', 'fdDraftRows', 'fdAddPlan', 'fdRevealScroll', '_fdCases', 'fdAddLabel', 'fdAddMessage',
  'fdRowPrefill', 'fdCaseNumberForApp', 'fdCaseKey', 'fdDateIso', 'fdColumnIndex', 'fdExistingKeys'], { vars: ['FD_COLS'] });
const plain = (x) => JSON.parse(JSON.stringify(x));
const list = () => F.fdParsePayload(payload([row(), row({ LinkTitle: '20241203', Leveringsfrist: '' }),
  row({ LinkTitle: '20241090' }), row({ LinkTitle: '' }), row({ LinkTitle: 'NO20241187' })]));

test('fdRowKeys: unique per row, also for the same case twice; none without a case number', () => {
  assert.deepEqual(plain(S.fdRowKeys(list())), ['20241187#1', '20241203#1', '20241090#1', '', '20241187#2']);
});

test('fdSelectedRows / fdPruneSelection: only rows in the list that are not in PatentDesk', () => {
  const sel = { '20241187#1': true, '20241090#1': true, '19990001#1': true, '': true };
  const ex = S.fdExistingKeys([{ caseNumber: '2024 1090' }]);
  assert.deepEqual(plain(S.fdSelectedRows(list(), sel, ex)), [0]);
  assert.deepEqual(plain(S.fdPruneSelection(list(), sel, ex)), { '20241187#1': true });
  assert.deepEqual(plain(S.fdSelectedRows(null, sel, ex)), []);
});

test('fdDraftRows: a row without a valid deadline gets no draft', () => {
  assert.deepEqual(plain(S.fdDraftRows(list(), [0, 1])),
    [{ key: '20241187#1', cn: '2024 1187', title: 'Hydraulisk løfteanordning', date: '2027-03-15', checked: true }]);
});

test('fdAddPlan: creates with a deadline, sends the rest to «Flere saker», skips existing and repeated', () => {
  const plan = plain(S.fdAddPlan(list(), [0, 1, 2, 4], S.fdExistingKeys([{ caseNumber: '20241090' }])));
  assert.deepEqual(plan.create.map((c) => [c.caseNumber, c.dueDate]), [['2024 1187', '2027-03-15']]);
  assert.deepEqual(plan.missing.map((c) => c.caseNumber), ['2024 1203']);
  assert.strictEqual(plan.skipped, 1);
  assert.strictEqual(plan.repeated, 1);
});

test('fdAddPlan: the same case twice uses the row that has a deadline', () => {
  const p = F.fdParsePayload(payload([row({ Leveringsfrist: '' }), row()]));
  const plan = plain(S.fdAddPlan(p, [0, 1], {}));
  assert.deepEqual([plan.create.map((c) => c.dueDate), plan.missing, plan.skipped, plan.repeated], [['2027-03-15'], [], 0, 1]);
  assert.match(S.fdAddMessage(1, 0, 0, 1), /flere ganger/);
  assert.doesNotMatch(S.fdAddMessage(1, 0, 0, 1), /fantes fra før/);
});

test('fdRevealScroll: moves only as far as needed', () => {
  assert.strictEqual(S.fdRevealScroll(100, 200, 150, 200, 10), 100); // synlig
  assert.strictEqual(S.fdRevealScroll(100, 200, 50, 90, 10), 40);
  assert.strictEqual(S.fdRevealScroll(100, 200, 400, 450, 10), 260);
  assert.strictEqual(S.fdRevealScroll(100, 200, 5, 20, 10), 0);
  assert.strictEqual(S.fdRevealScroll(0, 200, 300, 600, 10), 290); // større enn utsnittet
});

test('fdTableHtml: «Mangler frist» is shown by the case number when the view has no Leveringsfrist column', () => {
  const p = V.fdParsePayload(payload([row(), row({ LinkTitle: '20241090' })], { fields: FIELDS.filter((f) => f.name !== 'Leveringsfrist') }));
  const html = V.fdTableHtml(p, [0, 1], V.fdExistingKeys([{ caseNumber: '2024 1090' }]), {});
  assert.strictEqual((html.match(/Mangler frist/g) || []).length, 1);
});

test('fdAddLabel and fdAddMessage: singular, plural and only what happened', () => {
  assert.strictEqual(S.fdAddLabel(0), 'Legg til saker');
  assert.strictEqual(S.fdAddLabel(1), 'Legg til 1 sak');
  assert.strictEqual(S.fdAddLabel(3), 'Legg til 3 saker');
  assert.strictEqual(S.fdAddMessage(2, 0, 0), '\u2713 2 saker lagt til som ikke fordelt.');
  assert.match(S.fdAddMessage(1, 1, 1), /1 sak lagt til.*1 sak mangler frist.*1 sak fantes fra før/);
  assert.strictEqual(S.fdAddMessage(0, 0, 0), '');
});

test('fdTableHtml: checkbox per selectable row, «Mangler frist», escaped label', () => {
  const p = V.fdParsePayload(payload([row(), row({ LinkTitle: '20241203', Leveringsfrist: 'snart' }), row({ LinkTitle: '20241090' }),
    row({ LinkTitle: '' }), row({ LinkTitle: '"><img src=x>' })]));
  const html = V.fdTableHtml(p, [0, 1, 2, 3, 4], V.fdExistingKeys([{ caseNumber: '2024 1090' }]), { sel: { '20241187#1': true } });
  assert.strictEqual((html.match(/type="checkbox"/g) || []).length, 3);
  assert.strictEqual((html.match(/ checked>/g) || []).length, 1);
  assert.strictEqual((html.match(/class="is-selected"/g) || []).length, 1);
  assert.strictEqual((html.match(/Mangler frist/g) || []).length, 1);
  assert.strictEqual(html.indexOf('<img'), -1);
});

test('timelineDraftLanes: no height without drafts, one lane each', () => {
  const T = loadFunctions(['timelineDraftLanes'], { vars: ['TL_LANE'] });
  assert.deepEqual(plain(T.timelineDraftLanes(0)), { h: 0, tops: [] });
  assert.deepEqual(plain(T.timelineDraftLanes(2)), { h: 47, tops: [4, 25] });
});

test('fdSetupOpen: the bookmarklet box stays closed once a fetch has worked', () => {
  const v = F.FD_VERSION;
  assert.equal(F.fdSetupOpen(null, false, false), true, 'never fetched');
  assert.equal(F.fdSetupOpen(String(v), false, false), false, 'worked before, page reloaded');
  assert.equal(F.fdSetupOpen(null, true, false), false, 'fetched this session, flag not stored (read-only tab)');
  assert.equal(F.fdSetupOpen(String(v - 1), false, false), true, 'the message format has changed since');
  assert.equal(F.fdSetupOpen(String(v), true, true), true, 'outdated bookmarklet');
  assert.equal(F.fdSetupOpen('garbage', false, false), true);
});
