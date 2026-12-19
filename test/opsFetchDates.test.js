'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) });
const okBody = (kind) => ({ 'ops:world-patent-data': { 'exchange-documents': { 'exchange-document': {
  '@kind': kind,
  'bibliographic-data': { 'publication-reference': { 'document-id': [{ date: { $: '20130313' } }] },
    'application-reference': { 'document-id': [{ date: { $: '20121120' } }] } } } } } });

function load(responses) {
  const calls = [];
  const queue = responses.slice();
  const g = {
    fetch: (url) => { calls.push(url); return Promise.resolve(queue.shift()); },
    opsAccessToken: () => Promise.resolve('tok'),
  };
  const f = loadFunctions(['opsFetchDates', 'OpsError', 'opsPubNumber', 'normalizePubNumber', 'opsDocIdDate',
    'opsDate', 'opsAsArray', 'parseOpsBiblio', 'opsTitle', 'opsParties', 'opsCpc', 'opsIpc', 'opsPartyName', 'capCpcText', 'capPartyText', 'sanitizeText'],
    { vars: ['OPS_BASE', 'CPC_MAX_CLASSES', 'CPC_MAX_LEN', 'PARTY_MAX_LEN', 'NON_LATIN_RE'], globals: g });
  return { opsFetchDates: f.opsFetchDates, calls };
}

test('opsFetchDates tries the plain epodoc number first', async () => {
  const { opsFetchDates, calls } = load([resp(200, okBody('A'))]);
  const r = await opsFetchDates('CN 102345678 A');
  assert.strictEqual(r.pubDate, '2013-03-13');
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].endsWith('/publication/epodoc/CN102345678/biblio'));
});

test('opsFetchDates retries with the kind code after a 404 (CN utility model)', async () => {
  const { opsFetchDates, calls } = load([resp(404, {}), resp(200, okBody('U'))]);
  const r = await opsFetchDates('CN202789304U');
  assert.strictEqual(r.pubDate, '2013-03-13');
  assert.strictEqual(r.kind, 'U');
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[1].endsWith('/publication/epodoc/CN202789304U/biblio'));
});

test('opsFetchDates then tries docdb format, and reports notfound when all fail', async () => {
  const { opsFetchDates, calls } = load([resp(404, {}), resp(404, {}), resp(404, {})]);
  await assert.rejects(() => opsFetchDates('CN202789304U'), (e) => e.kind === 'notfound');
  assert.strictEqual(calls.length, 3);
  assert.ok(calls[2].endsWith('/publication/docdb/CN.202789304.U/biblio'));
});

test('opsFetchDates does not retry without a kind code', async () => {
  const { opsFetchDates, calls } = load([resp(404, {})]);
  await assert.rejects(() => opsFetchDates('CN202789304'), (e) => e.kind === 'notfound');
  assert.strictEqual(calls.length, 1);
});

test('opsFetchDates does not retry on other errors', async () => {
  const { opsFetchDates, calls } = load([resp(403, {})]);
  await assert.rejects(() => opsFetchDates('CN202789304U'), (e) => e.kind === 'quota');
  assert.strictEqual(calls.length, 1);
});
