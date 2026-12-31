'use strict';
// «Send til medlesing» er hovedknappen for en Ny-sak som ikke er medlest;
// «Brev sendt uten medlesing» er et aktivt valg i ⋯-menyen.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { needsMedlesing, forwardAction, rowAction, statusMenuHint, sendNoMedlItemHtml } = loadFunctions([
  'needsMedlesing', 'canSendToMedleser', 'isUnassigned', 'canBeUnassigned', 'isApplication', 'isOpCase', 'opPhase', 'hasPriorityClaim',
  'forwardAction', 'opForwardAction', 'rowAction', 'statusMenuHint', 'sendNoMedlItemHtml', 'esc'
], { vars: ['OP_PHASES'] });

const plain = (v) => JSON.parse(JSON.stringify(v));
function c(o) { return Object.assign({ id: 'a', caseNumber: 'NO20250001', status: 'ny', type: 'sak', title: 'T' }, o); }
function e(o) { return Object.assign({ id: 'm1', caseId: 'a', caseNumber: 'NO20250001', reader: 'Kari', sent: '2026-10-20', returned: null }, o); }

// ── needsMedlesing ──────────────────────────────────
test('needsMedlesing: Ny-sak uten medlesing i loggen må medleses', () => {
  assert.strictEqual(needsMedlesing(c(), []), true);
  assert.strictEqual(needsMedlesing(c(), [e({ caseId: 'annen' })]), true);
});

test('needsMedlesing: hos medleser nå eller kommet tilbake → ikke lenger', () => {
  assert.strictEqual(needsMedlesing(c(), [e()]), false);
  assert.strictEqual(needsMedlesing(c(), [e({ returned: '2026-10-22' })]), false);
});

test('needsMedlesing: bare Ny-søknader som er dine', () => {
  ['fristarkiv', 'viderebehandling', 'avsluttet'].forEach(function(s) {
    assert.strictEqual(needsMedlesing(c({ status: s }), []), false, s);
  });
  assert.strictEqual(needsMedlesing(c({ type: 'oppdrag' }), []), false);
  assert.strictEqual(needsMedlesing(c({ type: 'op', status: 'op_formalia' }), []), false);
  assert.strictEqual(needsMedlesing(c({ unassigned: true }), []), false);
  assert.strictEqual(needsMedlesing(null, []), false);
});

test('needsMedlesing: tål manglende logg', () => {
  assert.strictEqual(needsMedlesing(c(), undefined), true);
});

test('needsMedlesing: Ny med Prioritet trenger ikke medlesing', () => {
  assert.strictEqual(needsMedlesing(c({ hasPriority: true }), []), false);
  assert.strictEqual(needsMedlesing(c({ hasPriority: false }), []), true);
  assert.strictEqual(sendNoMedlItemHtml(c({ hasPriority: true }), []), '');
});

// ── forwardAction ───────────────────────────────────
test('forwardAction: Ny som ikke er medlest → Send til medlesing', () => {
  assert.deepStrictEqual(plain(forwardAction('ny', false, true)),
    { label: 'Send til medlesing', toStatus: null, choice: 'medl' });
});

test('forwardAction: Ny som er medlest → Brev sendt som før', () => {
  assert.deepStrictEqual(plain(forwardAction('ny', false, false)),
    { label: 'Brev sendt', toStatus: 'fristarkiv', choice: null });
});

test('forwardAction: flagget påvirker ikke andre statuser eller oppdrag', () => {
  assert.strictEqual(forwardAction('viderebehandling', false, true).label, 'Avgjør');
  assert.strictEqual(forwardAction('fristarkiv', false, true).label, 'Svar mottatt');
  assert.strictEqual(forwardAction('ny', true, true).label, 'Merk som utført');
  assert.strictEqual(forwardAction('avsluttet', false, true), null);
});

// ── rowAction ───────────────────────────────────────
test('rowAction: Ny som ikke er medlest → Send til medlesing…', () => {
  assert.deepStrictEqual(plain(rowAction('ny', false, true)), { type: 'medl-send', label: 'Send til medlesing…' });
  assert.deepStrictEqual(plain(rowAction('ny', false, false)), { type: 'confirm', label: 'Brev sendt' });
  assert.strictEqual(rowAction('viderebehandling', false, true).type, 'choice-videre');
  assert.strictEqual(rowAction('ny', true, true).type, 'complete-oppdrag');
});

// ── statusMenuHint ──────────────────────────────────
test('statusMenuHint følger hovedknappen', () => {
  assert.match(statusMenuHint('ny', false, true), /«Send til medlesing»/);
  assert.match(statusMenuHint('ny', false, false), /«Brev sendt»/);
});

// ── «Brev sendt uten medlesing» i ⋯-menyen ─────────
test('sendNoMedlItemHtml: bare når saken må medleses', () => {
  const html = sendNoMedlItemHtml(c(), []);
  assert.match(html, /btn-send-no-medl/);
  assert.match(html, /Brev sendt uten medlesing/);
  assert.match(html, /data-id="a"/);
  assert.strictEqual(sendNoMedlItemHtml(c(), [e()]), '');
  assert.strictEqual(sendNoMedlItemHtml(c({ status: 'viderebehandling' }), []), '');
});

test('sendNoMedlItemHtml: id escapes', () => {
  assert.doesNotMatch(sendNoMedlItemHtml(c({ id: 'a"><x' }), []), /"><x/);
});
