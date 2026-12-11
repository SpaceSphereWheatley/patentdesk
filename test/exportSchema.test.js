'use strict';
// Eksportfilen bærer schemaVersion/appVersion, og en fil fra en nyere app
// gir advarsel ved import og blokkeres som arbeidsfil (TODO #3).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions, extractFunctionSource } = require('./extractFunctions');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');

const { importSchemaCheck, importNewerNotice } = loadFunctions(
  ['importSchemaCheck', 'importNewerNotice'], { globals: { SCHEMA_VERSION: 10 } });

// ── AC1: eksporten bærer versjonene ──────────────────
test('AC1 makeExportPayload writes schemaVersion and appVersion', () => {
  const src = extractFunctionSource(HTML, 'makeExportPayload');
  assert.match(src, /schemaVersion:\s*SCHEMA_VERSION/);
  assert.match(src, /appVersion:\s*APP_VERSION/);
});

// ── AC2/3/6: importSchemaCheck ───────────────────────
test('AC2 newer schemaVersion → newer', () => {
  assert.strictEqual(importSchemaCheck({ schemaVersion: 11 }), 'newer');
});

test('AC3 same, older or missing schemaVersion → ok', () => {
  assert.strictEqual(importSchemaCheck({ schemaVersion: 10 }), 'ok');
  assert.strictEqual(importSchemaCheck({ schemaVersion: 3 }), 'ok');
  assert.strictEqual(importSchemaCheck({ version: 2, cases: [] }), 'ok');
});

test('AC6 invalid schemaVersion counts as missing', () => {
  ['11', -1, 11.5, NaN, Infinity, null, true, {}, []].forEach((v) => {
    assert.strictEqual(importSchemaCheck({ schemaVersion: v }), 'ok', String(v));
  });
  assert.strictEqual(importSchemaCheck(null), 'ok');
  assert.strictEqual(importSchemaCheck(undefined), 'ok');
});

// ── AC2: advarselsteksten ────────────────────────────
test('AC2 notice names the file app version when it is valid', () => {
  const t = importNewerNotice({ schemaVersion: 11, appVersion: 'v4.120.0' });
  assert.match(t, /nyere PatentDesk \(v4\.120\.0\)/);
  assert.match(t, /oppdater/i);
});

test('AC2 notice leaves out an app version that is not a plain version', () => {
  const t = importNewerNotice({ schemaVersion: 11, appVersion: '<img src=x onerror=alert(1)>' });
  assert.doesNotMatch(t, /img|\(/);
  assert.match(t, /nyere PatentDesk/);
  assert.doesNotMatch(importNewerNotice({ schemaVersion: 11 }), /\(/);
});

test('AC3 no notice for an ok file', () => {
  assert.strictEqual(importNewerNotice({ schemaVersion: 10, appVersion: 'v4.109.0' }), '');
  assert.strictEqual(importNewerNotice({}), '');
});

// ── AC2: alle importveier får flagget ────────────────
test('AC2 prepareImportData returns newer for a newer file', () => {
  const { prepareImportData } = loadFunctions(['prepareImportData', 'importSchemaCheck'], {
    globals: {
      SCHEMA_VERSION: 10,
      decodeCase: (c) => c, migrateCases: (cs) => cs,
      _validateImportCase: () => true, normalizeImportSakDetails: (sd) => sd
    }
  });
  assert.strictEqual(prepareImportData({ schemaVersion: 11, cases: [] }).newer, true);
  assert.strictEqual(prepareImportData({ schemaVersion: 10, cases: [] }).newer, false);
  assert.strictEqual(prepareImportData({ cases: [] }).newer, false);
});

test('AC2 file import and snapshot restore pass the flag to the import modal', () => {
  assert.match(HTML, /_prepareImportModal\(prep\.skipped,\s*prep\.newer\)/);
  assert.match(extractFunctionSource(HTML, '_bkRestoreSnapshot'), /_prepareImportModal\(0,\s*prep\.newer\)/);
  assert.match(extractFunctionSource(HTML, '_prepareImportModal'), /import-newer-warning/);
  assert.match(HTML, /id="import-newer-warning"[^>]*hidden/);
});

// ── AC4: nyere arbeidsfil blokkeres ──────────────────
test('AC4 _wfSync stops on a newer work file before it loads or writes', () => {
  const src = extractFunctionSource(HTML, '_wfSync');
  const check = src.indexOf("importSchemaCheck(file) === 'newer'");
  assert.ok(check > -1, 'checks the schema');
  assert.ok(check < src.indexOf('workFileStartupAction'), 'before deciding load/write');
  // Grenen returnerer uten å skrive eller sette _wfReady
  const branch = src.slice(check, src.indexOf('}', src.indexOf('return', check)) + 1);
  assert.match(branch, /showToast\(/);
  assert.doesNotMatch(branch, /_wfReady\s*=\s*true|_wfWrite|_wfLoad/);
});

// ── AC5: ingen falsk konflikt etter oppgradering ─────
test('AC5 workFileSignature ignores schemaVersion and appVersion', () => {
  const { workFileSignature } = loadFunctions(['workFileSignature']);
  const oldFile = { version: 2, cases: [{ id: 'a' }] };
  const newPayload = { version: 2, schemaVersion: 10, appVersion: 'v4.110.0', cases: [{ id: 'a' }] };
  assert.strictEqual(workFileSignature(oldFile), workFileSignature(newPayload));
  const other = Object.assign({}, newPayload, { appVersion: 'v4.111.0', schemaVersion: 11 });
  assert.strictEqual(workFileSignature(other), workFileSignature(newPayload));
});
