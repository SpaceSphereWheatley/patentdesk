'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { fristCountdownLabel, fristCountdownParts, claimFieldAriaLabel } = loadFunctions(
  ['fristCountdownLabel', 'fristCountdownParts', 'claimFieldAriaLabel']
);

function sak(status, type) {
  return { id: '1', caseNumber: '20240517', status: status, type: type || 'case' };
}

// ── fristCountdownLabel ────────────────────────────
// Arbeidsdager er saksbehandlerens målestokk. Søkerens svarfrist er en
// kalenderfrist — søkeren jobber ikke etter vår arbeidskalender.

test('fristCountdownLabel: egen frist telles i arbeidsdager', () => {
  assert.strictEqual(fristCountdownLabel(sak('ny'), 70, 50), '50 arbeidsdager igjen');
  assert.strictEqual(fristCountdownLabel(sak('viderebehandling'), 70, 50), '50 arbeidsdager igjen');
});

test('fristCountdownLabel: søkers frist telles i kalenderdager', () => {
  assert.strictEqual(fristCountdownLabel(sak('fristarkiv'), 112, 80), '112 dager igjen');
});

test('fristCountdownLabel: oppdrag bruker kalenderdager', () => {
  assert.strictEqual(fristCountdownLabel(sak('ny', 'oppdrag'), 10, 8), '10 dager igjen');
});

test('fristCountdownLabel: i dag sies rett ut', () => {
  assert.strictEqual(fristCountdownLabel(sak('ny'), 0, 0), 'i dag');
  assert.strictEqual(fristCountdownLabel(sak('fristarkiv'), 0, 0), 'i dag');
});

test('fristCountdownLabel: forfalt telles i kalenderdager uansett eier', () => {
  assert.strictEqual(fristCountdownLabel(sak('ny'), -3, 0), '3 dager på overtid');
  assert.strictEqual(fristCountdownLabel(sak('fristarkiv'), -3, 0), '3 dager på overtid');
});

test('fristCountdownLabel: én dag bøyes ikke feil', () => {
  assert.strictEqual(fristCountdownLabel(sak('fristarkiv'), 1, 1), '1 dag igjen');
  assert.strictEqual(fristCountdownLabel(sak('ny'), 1, 1), '1 arbeidsdag igjen');
  assert.strictEqual(fristCountdownLabel(sak('ny'), -1, 0), '1 dag på overtid');
});

// Avsluttet: arbeidet er gjort. Et ferdig oppdrag/en avsluttet sak er ikke på
// overtid, uansett hvor langt fristen ligger bak oss.

test('fristCountdownLabel: avsluttet oppdrag er «Utført», uansett dager', () => {
  assert.strictEqual(fristCountdownLabel(sak('avsluttet', 'oppdrag'), -257, 0), 'Utført');
  assert.strictEqual(fristCountdownLabel(sak('avsluttet', 'oppdrag'), 0, 0), 'Utført');
  assert.strictEqual(fristCountdownLabel(sak('avsluttet', 'oppdrag'), 30, 20), 'Utført');
});

test('fristCountdownLabel: avsluttet sak (ikke oppdrag) er «Avsluttet», uansett dager', () => {
  assert.strictEqual(fristCountdownLabel(sak('avsluttet'), -257, 0), 'Avsluttet');
  assert.strictEqual(fristCountdownLabel(sak('avsluttet'), 0, 0), 'Avsluttet');
  assert.strictEqual(fristCountdownLabel(sak('avsluttet'), 30, 20), 'Avsluttet');
  assert.strictEqual(fristCountdownLabel(sak('avsluttet', 'annet'), -1, 0), 'Avsluttet');
});

// ── fristCountdownParts ────────────────────────────
// Funksjonen lastes i en egen VM-kontekst, så objektene kopieres via JSON før sammenligning.
function parts(c, days, wd) { return JSON.parse(JSON.stringify(fristCountdownParts(c, days, wd))); }

// Fristblokken viser tallet stort og enheten ved siden av. Delene må alltid
// gi samme tekst som fristCountdownLabel når de settes sammen.

test('fristCountdownParts: arbeidsdager for egen frist, med entall', () => {
  assert.deepStrictEqual(parts(sak('ny'), 70, 50), { num: '50', unit: 'arbeidsdager igjen' });
  assert.deepStrictEqual(parts(sak('viderebehandling'), 3, 3), { num: '3', unit: 'arbeidsdager igjen' });
  assert.deepStrictEqual(parts(sak('ny'), 1, 1), { num: '1', unit: 'arbeidsdag igjen' });
});

test('fristCountdownParts: søkers frist og oppdrag i kalenderdager', () => {
  assert.deepStrictEqual(parts(sak('fristarkiv'), 90, 60), { num: '90', unit: 'dager igjen' });
  assert.deepStrictEqual(parts(sak('fristarkiv'), 1, 1), { num: '1', unit: 'dag igjen' });
  assert.deepStrictEqual(parts(sak('ny', 'oppdrag'), 10, 8), { num: '10', unit: 'dager igjen' });
});

test('fristCountdownParts: overtid i kalenderdager', () => {
  assert.deepStrictEqual(parts(sak('ny'), -7, 0), { num: '7', unit: 'dager på overtid' });
  assert.deepStrictEqual(parts(sak('ny'), -1, 0), { num: '1', unit: 'dag på overtid' });
});

test('fristCountdownParts: «i dag», «Avsluttet» og «Utført» har ikke noe tall', () => {
  assert.deepStrictEqual(parts(sak('ny'), 0, 0), { num: '', unit: 'i dag' });
  assert.deepStrictEqual(parts(sak('avsluttet'), -5, 0), { num: '', unit: 'Avsluttet' });
  assert.deepStrictEqual(parts(sak('avsluttet', 'oppdrag'), 3, 3), { num: '', unit: 'Utført' });
});

test('fristCountdownParts: delene gir samme tekst som fristCountdownLabel', () => {
  const cases = [sak('ny'), sak('viderebehandling'), sak('fristarkiv'), sak('ny', 'oppdrag'), sak('avsluttet')];
  for (const c of cases) {
    for (const [days, wd] of [[-9, 0], [-1, 0], [0, 0], [1, 1], [2, 1], [40, 28]]) {
      const p = parts(c, days, wd);
      assert.strictEqual((p.num ? p.num + ' ' : '') + p.unit, fristCountdownLabel(c, days, wd));
    }
  }
});

// ── claimFieldAriaLabel ────────────────────────────
// Feltene i kravtabellen har bare plassholdere; en skjermleser trenger å vite
// hvilket krav og hvilken kolonne den står i.

test('claimFieldAriaLabel: navngir krav og kolonne', () => {
  assert.strictEqual(claimFieldAriaLabel(3, 'dep'), 'Krav 3 — avhengig av');
  assert.strictEqual(claimFieldAriaLabel(3, 'note'), 'Krav 3 — notat');
  assert.strictEqual(claimFieldAriaLabel(12, 'label'), 'Krav 12 — etikett');
});

test('claimFieldAriaLabel: ukjent felt gir et brukbart navn framfor å kaste', () => {
  assert.strictEqual(claimFieldAriaLabel(1, 'tull'), 'Krav 1');
});

// ── fristDisplayDate / fristMetaMode ───────────────
// Fristblokken på sakssiden. For en avsluttet sak er planen (bufferen)
// uinteressant: vis den faktiske fristen og ingen plan-/bufferlinje.
// Lastes per test, slik at en manglende funksjon bare feiler disse testene.

const FRIST_DEPS = ['isoLocalDate', 'getEffectiveDueDate', 'effDueFor', 'bufferAppliesTo', 'typeBufferFor',
  'bufferDaysFor', 'canPostpone', 'postponedDaysFor', 'deadlineFor'];

function fristFns() {
  return loadFunctions(['fristDisplayDate', 'fristMetaMode'].concat(FRIST_DEPS), {
    globals: {
      // Standardbuffer slik at en buffer faktisk trekkes fra der den gjelder
      typeBuffers: { ny: 3, viderebehandling: 1 },
      isNonWorkday: () => false,
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 },
    },
  });
}

function fsak(status, extra) {
  return Object.assign({ id: 'f', caseNumber: 'F', type: 'sak', status: status, dueDate: '2026-11-04' }, extra);
}

test('fristDisplayDate/fristMetaMode: avsluttet med standardbuffer viser faktisk frist og ingen meta', () => {
  const { fristDisplayDate, fristMetaMode, effDueFor } = fristFns();
  const c = fsak('avsluttet');
  assert.notStrictEqual(effDueFor(c), c.dueDate, 'forutsetning: bufferen gjelder for avsluttet');
  assert.strictEqual(fristDisplayDate(c), '2026-11-04');
  assert.strictEqual(fristMetaMode(c), '');
});

test('fristDisplayDate/fristMetaMode: avsluttet med egen positiv buffer viser faktisk frist og ingen meta', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  const c = fsak('avsluttet', { caseBuffer: 5 });
  assert.strictEqual(fristDisplayDate(c), '2026-11-04');
  assert.strictEqual(fristMetaMode(c), '');
});

test('fristDisplayDate/fristMetaMode: ny med buffer viser bufret dato og bufferlinje', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  const c = fsak('ny');
  assert.strictEqual(fristDisplayDate(c), '2026-11-01');
  assert.strictEqual(fristMetaMode(c), 'buffer');
  const own = fsak('ny', { caseBuffer: 2 });
  assert.strictEqual(fristDisplayDate(own), '2026-11-02');
  assert.strictEqual(fristMetaMode(own), 'buffer');
});

test('fristDisplayDate/fristMetaMode: utsatt viderebehandling viser faktisk frist og utsatt-linje', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  const c = fsak('viderebehandling', { caseBuffer: -2 });
  assert.strictEqual(fristDisplayDate(c), '2026-11-04');
  assert.strictEqual(fristMetaMode(c), 'postponed');
});

test('fristDisplayDate/fristMetaMode: viderebehandling med positiv buffer er en vanlig buffer', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  const c = fsak('viderebehandling');
  assert.strictEqual(fristDisplayDate(c), '2026-11-03');
  assert.strictEqual(fristMetaMode(c), 'buffer');
});

test('fristDisplayDate/fristMetaMode: ny uten buffer har ingen meta', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  const c = fsak('ny', { caseBuffer: 0 });
  assert.strictEqual(fristDisplayDate(c), '2026-11-04');
  assert.strictEqual(fristMetaMode(c), '');
});

test('fristDisplayDate/fristMetaMode: oppdrag bruker alltid faktisk frist og har ingen meta', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  for (const status of ['ny', 'viderebehandling', 'fristarkiv', 'avsluttet']) {
    const c = fsak(status, { type: 'oppdrag', caseBuffer: 4 });
    assert.strictEqual(fristDisplayDate(c), '2026-11-04', status);
    assert.strictEqual(fristMetaMode(c), '', status);
  }
});

test('fristDisplayDate/fristMetaMode: fristarkiv viser søkers faktiske frist og ingen meta', () => {
  const { fristDisplayDate, fristMetaMode } = fristFns();
  for (const extra of [{}, { caseBuffer: 4 }, { caseBuffer: -2 }]) {
    const c = fsak('fristarkiv', extra);
    assert.strictEqual(fristDisplayDate(c), '2026-11-04');
    assert.strictEqual(fristMetaMode(c), '');
  }
});
