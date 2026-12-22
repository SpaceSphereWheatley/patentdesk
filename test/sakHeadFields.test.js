'use strict';
// Sakshodet: klikk på en verdi kopierer den, blyanten åpner «Rediger sak» med
// riktig felt valgt. Her testes den rene logikken og at markup/CSS henger sammen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const { sakMetaParts, sakEditFieldId, sakHeadCopyable, sakFristCopyText } = loadFunctions(
  ['sakMetaParts', 'sakEditFieldId', 'sakHeadCopyable', 'sakFristCopyText'],
  { vars: ['SAK_HEAD_COPY_KEYS'], globals: { toDisplay: (d) => (d ? d.split('-').reverse().join('.') : '') } }
);

const J = (x) => JSON.parse(JSON.stringify(x));
const SRC = path.join(__dirname, '..', 'src');
const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');

// ── sakMetaParts: feltene i metalinjen med nøkkel, etikett og verdi ──
test('sakMetaParts: en søknad viser bare tittelen (resten står i tidslinjen)', () => {
  assert.deepStrictEqual(J(sakMetaParts({ isApplication: true, title: 'Anordning', filing: '2024-03-12',
    priority: '2023-03-14', bufferLabel: '3 dager', medl: 'Kari · 01.11.2026' })),
  [{ key: 'title', label: '', value: 'Anordning' }]);
});
test('sakMetaParts: OP-sak gir nøkler, etiketter og verdier i fast rekkefølge', () => {
  const p = sakMetaParts({ title: 'Anordning', filing: '2024-03-12', priority: '2023-03-14',
    bufferLabel: '3 dager · egen', medl: 'Kari · 01.11.2026' });
  assert.deepStrictEqual(J(p), [
    { key: 'title', label: '', value: 'Anordning' },
    { key: 'filing', label: 'Innlevert', value: '12.03.2024' },
    { key: 'priority', label: 'Prioritet', value: '14.03.2023' },
    { key: 'buffer', label: 'Buffer', value: '3 dager · egen' },
    { key: 'medl', label: 'Medlesing', value: 'Kari · 01.11.2026' }
  ]);
});
test('sakMetaParts: tomme felt er ikke med', () => {
  assert.deepStrictEqual(J(sakMetaParts({ title: ' ', filing: '', priority: null, bufferLabel: '', medl: '' })), []);
});
test('sakMetaParts: oppdrag gir tittel og varighet', () => {
  assert.deepStrictEqual(J(sakMetaParts({ title: 'Kvalitet', isOppdrag: true, durationLabel: '3 arb.dager' })), [
    { key: 'title', label: '', value: 'Kvalitet' },
    { key: 'duration', label: 'Varighet', value: '3 arb.dager' }
  ]);
});
test('sakMetaParts: verdien er nøyaktig det som vises (tittelen trimmes ikke innvendig)', () => {
  assert.strictEqual(sakMetaParts({ title: '  To  ord ' })[0].value, 'To  ord');
});
// ── sakHeadCopyable: bare saksnummer, tittel, innlevert og frist ──
test('sakHeadCopyable: saksnummer, tittel, innleveringsdato, prioritetsdato og frist kan kopieres', () => {
  ['caseNumber', 'title', 'filing', 'priority', 'due'].forEach((k) => assert.strictEqual(sakHeadCopyable(k), true, k));
});
test('sakHeadCopyable: buffer, medlesing og varighet kan ikke kopieres', () => {
  ['buffer', 'medl', 'duration', '', undefined, 'x'].forEach((k) => assert.strictEqual(sakHeadCopyable(k), false, String(k)));
});

// ── sakFristCopyText: fristen kopieres alltid som den faktiske fristen ──
test('sakFristCopyText: den faktiske fristen (dueDate), også med buffer eller utsettelse', () => {
  assert.strictEqual(sakFristCopyText({ status: 'ny', dueDate: '2027-01-06', caseBuffer: 3 }), '06.01.2027');
  assert.strictEqual(sakFristCopyText({ status: 'viderebehandling', dueDate: '2027-01-06', caseBuffer: -5 }), '06.01.2027');
  assert.strictEqual(sakFristCopyText({ status: 'fristarkiv', dueDate: '2027-01-06' }), '06.01.2027');
  assert.strictEqual(sakFristCopyText({ status: 'avsluttet', dueDate: '2027-01-06' }), '06.01.2027');
  assert.strictEqual(sakFristCopyText({ type: 'oppdrag', status: 'ny', dueDate: '2027-01-06' }), '06.01.2027');
  assert.strictEqual(sakFristCopyText({ type: 'op', status: 'op_avgjorelse', dueDate: '2027-01-06', caseBuffer: 4, op: {} }), '06.01.2027');
});
test('sakFristCopyText: ingen frist eller sak gir tom tekst', () => {
  assert.strictEqual(sakFristCopyText({ status: 'ny', dueDate: '' }), '');
  assert.strictEqual(sakFristCopyText(null), '');
});

// ── sakEditFieldId: hvilket felt i «Rediger sak» blyanten velger ──
const ny = { type: 'patent', status: 'ny' };
const videre = { type: 'patent', status: 'viderebehandling' };
const frist = { type: 'patent', status: 'fristarkiv' };
const avsl = { type: 'patent', status: 'avsluttet' };
const oppdrag = { type: 'oppdrag', status: 'ny' };
const op = { type: 'op', status: 'op_formalia', op: {} };

test('sakEditFieldId: søknad i alle statuser bruker søknadsfeltene', () => {
  [ny, videre, frist, avsl].forEach((c) => {
    assert.strictEqual(sakEditFieldId('caseNumber', c), 'f-case-number');
    assert.strictEqual(sakEditFieldId('due', c), 'f-due-date');
    assert.strictEqual(sakEditFieldId('title', c), 'f-title');
    assert.strictEqual(sakEditFieldId('filing', c), 'f-filing-date');
    assert.strictEqual(sakEditFieldId('priority', c), 'f-priority-date');
    assert.strictEqual(sakEditFieldId('buffer', c), 'f-case-buffer');
    assert.strictEqual(sakEditFieldId('medl', c), 'f-medl-reader');
  });
});
test('sakEditFieldId: oppdrag bruker oppdragsfeltene og har ingen søknadsfelt', () => {
  assert.strictEqual(sakEditFieldId('caseNumber', oppdrag), 'f-case-number-op');
  assert.strictEqual(sakEditFieldId('due', oppdrag), 'f-due-date-op');
  assert.strictEqual(sakEditFieldId('duration', oppdrag), 'f-duration');
  assert.strictEqual(sakEditFieldId('title', oppdrag), 'f-title');
  ['filing', 'priority', 'buffer', 'medl'].forEach((k) => assert.strictEqual(sakEditFieldId(k, oppdrag), null, k));
});
test('sakEditFieldId: OP-sak bruker OP-feltene og har ingen søknadsfelt', () => {
  assert.strictEqual(sakEditFieldId('caseNumber', op), 'f-op-number');
  assert.strictEqual(sakEditFieldId('due', op), 'f-op-due');
  assert.strictEqual(sakEditFieldId('duration', op), 'f-op-duration');
  assert.strictEqual(sakEditFieldId('title', op), 'f-title');
  ['filing', 'priority', 'buffer', 'medl'].forEach((k) => assert.strictEqual(sakEditFieldId(k, op), null, k));
});
test('sakEditFieldId: søknad har ikke varighet; ukjent nøkkel eller sak gir null', () => {
  assert.strictEqual(sakEditFieldId('duration', ny), null);
  assert.strictEqual(sakEditFieldId('x', ny), null);
  assert.strictEqual(sakEditFieldId('title', null), null);
});
test('sakEditFieldId: hvert felt den peker på finnes i dialogen', () => {
  const html = read('index.html');
  [ny, oppdrag, op].forEach((c) => {
    ['caseNumber', 'due', 'title', 'filing', 'priority', 'buffer', 'medl', 'duration'].forEach((k) => {
      const id = sakEditFieldId(k, c);
      if (id) assert.ok(html.includes('id="' + id + '"'), id);
    });
  });
});

// ── Markup og CSS ──
test('sakshodet: saksnummer og frist er kopierbare verdier med blyant', () => {
  const html = read('index.html');
  assert.match(html, /id="sak-page-title"[^>]*data-sak-copy="caseNumber"|data-sak-copy="caseNumber"[^>]*id="sak-page-title"/);
  assert.match(html, /id="sak-frist-date"[^>]*data-sak-copy="due"|data-sak-copy="due"[^>]*id="sak-frist-date"/);
  assert.match(html, /data-sak-edit="caseNumber"/);
  assert.match(html, /data-sak-edit="due"/);
});
test('sakshodet: blyanten er skjult i en skrivebeskyttet fane', () => {
  const css = fs.readdirSync(path.join(SRC, 'css')).map((f) => read('css/' + f)).join('\n');
  assert.match(css, /\.pd-readonly\s+\.sak-hf-edit\s*\{[^}]*display:\s*none/);
});
test('metalinjen: skilletegnet gjelder bare feltene, ikke delene inni et felt', () => {
  const css = read('css/06-case-detail.css');
  assert.match(css, /\.sak-meta-line\s*>\s*span\s*\+\s*span::before/);
  assert.doesNotMatch(css, /\.sak-meta-line span \+ span::before/);
});
