'use strict';
// Advarselen når saken sendes ut og sjekklisten ikke er fullført. Den stopper
// aldri utsendingen; her testes bare hva den sier.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { sendWarnLines } = loadFunctions(
  ['sendWarnLines', 'checklistGroupsShown', 'checklistGroupCounts', 'isApplication', 'isOpCase', 'lettersSent', 'examinationRound', 'responseChecked'],
  { vars: ['RESPONSE_CHECKLIST'] }
);
const L = (...a) => JSON.parse(JSON.stringify(sendWarnLines(...a)));
const TPL = [{ phase: 'Gransking', items: [{ id: 'a' }, { id: 'b' }] }, { phase: 'Rapport', items: [{ id: 'c' }] }];
const NY = { type: 'sak', status: 'ny', history: [] };
const VIDERE = { type: 'sak', status: 'viderebehandling', history: [
  { type: 'status', date: '2026-03-02T09:00:00.000Z', from: 'ny', to: 'fristarkiv' },
  { type: 'status', date: '2026-10-21T09:00:00.000Z', from: 'fristarkiv', to: 'viderebehandling' }] };

test('Ny: bare gruppene med åpne punkter nevnes', () => {
  assert.deepStrictEqual(L(NY, { checklist: { a: true } }, TPL), ['Gransking: 1 av 2 gjenstår', 'Rapport: 1 av 1 gjenstår']);
  assert.deepStrictEqual(L(NY, { checklist: { a: true, b: true, c: false } }, TPL), ['Rapport: 1 av 1 gjenstår']);
});
test('Ny: alt krysset av, eller tom mal, gir ingen advarsel', () => {
  assert.deepStrictEqual(L(NY, { checklist: { a: true, b: true, c: true } }, TPL), []);
  assert.deepStrictEqual(L(NY, {}, []), []);
  assert.deepStrictEqual(L(NY, {}, null), []);
});
test('Ny: manglende saksdata teller som ikke krysset av', () => {
  assert.strictEqual(L(NY, null, TPL).length, 2);
});
test('Viderebehandling: svarsjekklisten for runden, ikke førsterundelisten', () => {
  assert.deepStrictEqual(L(VIDERE, { checklist: {}, responseChecks: { 2: ['read'] } }, TPL), ['Svar – runde 2: 3 av 4 gjenstår']);
  assert.deepStrictEqual(L(VIDERE, { checklist: {}, responseChecks: { 2: ['read', 'basis', 'reassess', 'search'] } }, TPL), []);
});
test('Fristarkiv, Avsluttet, oppdrag, OP-saker og manglende sak gir ingen advarsel', () => {
  [{ type: 'sak', status: 'fristarkiv' }, { type: 'sak', status: 'avsluttet' }, { type: 'oppdrag', status: 'ny' },
    { type: 'op', status: 'op_formalia' }, null].forEach((c) => assert.deepStrictEqual(L(c, {}, TPL), []));
});
