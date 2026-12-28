'use strict';
// IPC-klasser fra OPS på motholdene, når dokumentet ikke har CPC.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

const F = loadFunctions([
  'normalizePubNumber', 'opsDate', 'opsAsArray', 'opsDocIdDate', 'opsTitle', 'opsParties', 'opsPartyName', 'opsCpc', 'opsIpc',
  'parseOpsBiblio', 'opsFillPlan', 'opsReplacePlan', 'opsFillMessage', 'opsAutoAction', 'opsPubNumber',
  'capPartyText', 'capCpcText', 'sanitizeText',
  'ensureSakDocs', 'claimDocSelectable', 'docHasDetails',
  'normalizeImportSakDetails', 'normalizeRounds', 'normalizeClaimMapping', 'normalizeObjections',
  'normalizeObjectionStates', 'isPositiveInt', 'searchCaseList', '_detailsMatch',
  'mhReadHtml', 'mhClassRowHtml', 'mhEditHtml', 'mhDateHtml', 'mhPartyHtml', 'mhCiteInputHtml', 'mhReadValueHtml', 'mhCpcHtml', 'esc', 'toDisplay',
], { vars: ['MAX_INVENTIVE_DOCS', 'PARTY_MAX_LEN', 'NON_LATIN_RE', 'CPC_MAX_LEN', 'CPC_MAX_CLASSES', 'MH_DETAIL_FIELDS'],
     globals: { _cpcDb: null, cpcTooltipHtml: () => '' } });

const WO = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ops-biblio-WO2016169730.json'), 'utf8'));

const ipcr = (list) => ({ 'classifications-ipcr': { 'classification-ipcr':
  list.map((t, i) => ({ '@sequence': String(i + 1), text: { $: t } })) } });
const cpcEntry = (seq) => ({ '@sequence': String(seq), 'classification-scheme': { '@scheme': 'CPCI' },
  section: { $: 'F' }, class: { $: '16' }, subclass: { $: 'L' }, 'main-group': { $: '1' }, subgroup: { $: '12' } });

// Et OPS-svar med ett dokument og den gitte bibliografien.
const resp = (extra) => ({ 'ops:world-patent-data': { 'exchange-documents': { 'exchange-document': {
  '@kind': 'A', 'bibliographic-data': Object.assign({
    'publication-reference': { 'document-id': { '@document-id-type': 'epodoc', date: { $: '20050512' } } },
  }, extra) } } } });

// ── AC1: CPC finnes → ingen IPC ──────────────────────────────

test('a document with CPC gets no IPC (real fixture has both)', () => {
  const d = F.parseOpsBiblio(WO, 'A1');
  assert.strictEqual(d.cpc, 'G01F25/15; G01N33/0006; G01F1/66');
  assert.strictEqual(d.ipc, '');
});

// ── AC2: bare IPC (ipcr) ─────────────────────────────────────

test('opsIpc reads the ipcr text, first four in OPS order, without duplicates', () => {
  const bib = ipcr(['G01F  25/    00            A I', 'G01N  33/    00            A I',
    'G01F  25/    00            A I', 'B63B  21/    50', 'E21B  17/01', 'H01R 13/52', 'A01B 1/00']);
  assert.strictEqual(F.opsIpc(bib), 'G01F25/00; G01N33/00; B63B21/50; E21B17/01');
});

test('opsIpc sorts by sequence and skips text that is not a class', () => {
  const bib = { 'classifications-ipcr': { 'classification-ipcr': [
    { '@sequence': '2', text: { $: 'G01N 33/00' } }, { '@sequence': '1', text: { $: 'G01F 25/00' } },
    { '@sequence': '3', text: { $: 'tull' } }, { '@sequence': '4' }, null ] } };
  assert.strictEqual(F.opsIpc(bib), 'G01F25/00; G01N33/00');
});

test('parseOpsBiblio fills IPC when CPC is missing', () => {
  const d = F.parseOpsBiblio(resp(ipcr(['G01F  25/    00            A I', 'G01N  33/    00'])), '');
  assert.strictEqual(d.cpc, '');
  assert.strictEqual(d.ipc, 'G01F25/00; G01N33/00');
});

test('parseOpsBiblio leaves IPC empty when CPC is present', () => {
  const d = F.parseOpsBiblio(resp(Object.assign(ipcr(['G01F 25/00']),
    { 'patent-classifications': { 'patent-classification': [cpcEntry(1)] } })), '');
  assert.strictEqual(d.cpc, 'F16L1/12');
  assert.strictEqual(d.ipc, '');
});

// ── AC3: eldre classification-ipc ────────────────────────────

test('opsIpc falls back to the older classification-ipc (main, then further)', () => {
  const bib = { 'classification-ipc': { 'main-classification': { $: 'G01F  25/00' },
    'further-classification': [{ $: 'G01N 33/00' }, { $: 'G01F25/00' }] } };
  assert.strictEqual(F.opsIpc(bib), 'G01F25/00; G01N33/00');
});

test('opsIpc prefers ipcr over the older classification-ipc', () => {
  const bib = Object.assign(ipcr(['B63B 21/50']), { 'classification-ipc': { 'main-classification': { $: 'G01F 25/00' } } });
  assert.strictEqual(F.opsIpc(bib), 'B63B21/50');
});

test('opsIpc reads an older edition-7 code like «G01F 25/00» and ignores leading edition marks', () => {
  const bib = { 'classification-ipc': { 'main-classification': { $: '7G01F  25/00' } } };
  assert.strictEqual(F.opsIpc(bib), 'G01F25/00');
});

// ── AC4: ingen av delene ─────────────────────────────────────

test('no classes at all gives two empty fields and no error', () => {
  assert.strictEqual(F.opsIpc({}), '');
  assert.strictEqual(F.opsIpc(null), '');
  const d = F.parseOpsBiblio(resp({}), '');
  assert.strictEqual(d.cpc, '');
  assert.strictEqual(d.ipc, '');
});

// ── AC5: lesevisning ─────────────────────────────────────────

test('read view labels the row CPC when the document has CPC', () => {
  const html = F.mhReadHtml({ cpc: 'F16L1/12', ipc: '' }, 0);
  assert.match(html, /<span class="mh-k">CPC<\/span>/);
  assert.ok(!/>IPC</.test(html));
});

test('read view labels the row IPC and shows the classes when only IPC is present', () => {
  const html = F.mhReadHtml({ cpc: '', ipc: 'G01F25/00; G01N33/00', title: 'T' }, 0);
  assert.match(html, /<span class="mh-k">IPC<\/span>/);
  assert.ok(!/>CPC</.test(html));
  assert.match(html, /data-copy[^>]*aria-label="IPC: G01F25\/00[^"]*"[^>]*>G01F25\/00</);
  assert.ok(html.indexOf('G01N33/00') < html.indexOf('>T<'), 'before the title');
});

test('read view shows «CPC —» when neither is present', () => {
  const html = F.mhReadHtml({ cpc: '', ipc: '' }, 0);
  assert.match(html, /CPC<\/span><span class="mh-v mh-v-wide mh-v-empty">—</);
});

test('read view shows both rows, CPC first, when both are filled', () => {
  const html = F.mhReadHtml({ cpc: 'F16L1/12', ipc: 'G01F25/00', title: 'T' }, 0);
  assert.match(html, /<span class="mh-k">CPC<\/span>/);
  assert.match(html, /<span class="mh-k">IPC<\/span>/);
  assert.ok(html.indexOf('F16L1/12') < html.indexOf('>IPC<'), 'CPC before IPC');
  assert.ok(html.indexOf('G01F25/00') < html.indexOf('>T<'), 'both before the title');
});

test('edit view has its own IPC field', () => {
  const html = F.mhEditHtml({ id: 'D1', ipc: 'G01F25/00' }, 0);
  assert.match(html, /data-field="ipc"[^>]*value="G01F25\/00"/);
  assert.match(html, /data-field="cpc"/);
});

test('mhCpcHtml escapes IPC text too', () => {
  assert.ok(!/<img/i.test(F.mhCpcHtml('"><img src=x>', 'IPC')));
});

// ── AC6: fyll uten å overskrive ──────────────────────────────

test('opsFillPlan fills an empty IPC field and never overwrites one you typed', () => {
  const ops = { pubDate: '', effDate: '', cpc: '', ipc: 'G01F25/00' };
  assert.strictEqual(F.opsFillPlan({ cpc: '', ipc: '' }, ops).patch.ipc, 'G01F25/00');
  assert.strictEqual(F.opsFillPlan({ ipc: 'B63B21/50' }, ops).patch.ipc, undefined);
  assert.strictEqual(F.opsFillPlan({ cpc: 'F16L1/12' }, ops).patch.cpc, undefined);
});

test('the fill message names IPC', () => {
  const msg = F.opsFillMessage({ patch: { ipc: 'G01F25/00' }, conflicts: [] }, { kind: 'A' });
  assert.match(msg, /IPC/);
});

test('a document with only IPC counts as having details', () => {
  assert.strictEqual(F.docHasDetails({ ipc: 'G01F25/00' }), true);
});

test('a filled document with CPC does not trigger a new lookup just because IPC is empty', () => {
  const doc = { pubDate: '2020-01-01', effDate: '2019-01-01', applicants: 'A', inventors: 'B',
    cpc: 'F16L1/12', ipc: '', title: 'T' };
  assert.strictEqual(F.opsAutoAction('WO 2020/123456', 'WO 2020/123456 A1', doc, true), 'none');
  assert.strictEqual(F.opsAutoAction('WO 2020/123456', 'WO 2020/123456 A1',
    Object.assign({}, doc, { cpc: '' }), true), 'fill');
});

// ── AC7: bytte dokument ──────────────────────────────────────

test('opsReplacePlan replaces and empties IPC like the other fields', () => {
  assert.strictEqual(F.opsReplacePlan({ ipc: 'G01F25/00' }).patch.ipc, 'G01F25/00');
  assert.strictEqual(F.opsReplacePlan({ cpc: 'F16L1/12' }).patch.ipc, '');
});

// ── AC8: lagring, import og søk ──────────────────────────────

test('ensureSakDocs keeps IPC and gives old documents an empty field', () => {
  const d = F.ensureSakDocs({ docs: [{ ref: 'a', ipc: 'G01F25/00' }, { ref: 'b', cpc: 'F16L1/12' }], claims: [] });
  assert.strictEqual(d.docs[0].ipc, 'G01F25/00');
  assert.strictEqual(d.docs[1].ipc, '');
  assert.strictEqual(d.docs[1].cpc, 'F16L1/12');
});

test('import caps IPC, turns non-text into empty, and leaves files without it alone', () => {
  const out = F.normalizeImportSakDetails({ docs: [{ ref: 'a', ipc: 'y'.repeat(500) }, { ref: 'b', ipc: ['x'] }, { ref: 'c' }] });
  assert.strictEqual(out.docs[0].ipc.length, 100);
  assert.strictEqual(out.docs[1].ipc, '');
  assert.strictEqual(Object.prototype.hasOwnProperty.call(out.docs[2], 'ipc'), false);
});

test('searchCaseList finds a case by a prior-art IPC class', () => {
  const cases = [{ id: 'a', caseNumber: '1', title: 'x' }, { id: 'b', caseNumber: '2', title: 'y' }];
  const details = { a: { docs: [{ ref: 'JP 1', cpc: '', ipc: 'G01F25/00; G01N33/00' }] } };
  const ids = (q) => plain(F.searchCaseList(q, cases, (id) => details[id] || null)).map((c) => c.id);
  assert.deepStrictEqual(ids('G01N 33/00'), ['a']);
});
