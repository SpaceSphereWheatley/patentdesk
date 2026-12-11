'use strict';
// Forløpssporet i sakslistene (minisporet): én form i alle lister, også i
// Alle saker. Tre steg for en aktiv søknad, en utfallsetikett for en avsluttet.
// Se src/js/07-ui-nav-lists.js (trackHtml).
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { trackHtml } = loadFunctions(
  ['trackHtml', '_trkIcon', 'caseTrack', 'opTrack', 'currentTrackSlot', 'examinationRound', 'lettersSent', 'esc'],
  { vars: ['OUTCOMES', 'OP_PHASES', 'TRK_ICONS', 'TRK_STATE_TEXT'],
    globals: {
      isApplication: (c) => !!c && c.type !== 'oppdrag' && c.type !== 'op',
      isOpCase: (c) => !!c && c.type === 'op',
      opPhaseIndex: (s) => ['op_formalia', 'op_svar', 'op_oppstart', 'op_skrift', 'op_avgjorelse'].indexOf(s),
    } }
);

function st(from, to) { return { type: 'status', date: '2026-01-01T10:00:00.000Z', from: from, to: to }; }
const NY       = [st(null, 'ny')];
const R1_SENT  = NY.concat([st('ny', 'fristarkiv')]);
const R1_REPLY = R1_SENT.concat([st('fristarkiv', 'viderebehandling')]);
const R2_SENT  = R1_REPLY.concat([st('viderebehandling', 'fristarkiv')]);
const R2_REPLY = R2_SENT.concat([st('fristarkiv', 'viderebehandling')]);
function sak(status, history, extra) {
  return Object.assign({ id: 'x', type: 'sak', status: status, history: history || [] }, extra);
}
const segs = (html) => html.match(/<span class="trk-mini-seg[^"]*"/g) || [];
const currentIdx = (html) => segs(html).findIndex((s) => s.indexOf('is-current') !== -1);

test('Ny: three segments, the first is current, no round mark', () => {
  const h = trackHtml(sak('ny', NY));
  assert.match(h, /class="trk-mini"/);
  assert.match(h, /trk-mini-label trk-active">Ny</);
  assert.strictEqual(segs(h).length, 3);
  assert.strictEqual(currentIdx(h), 0);
  assert.doesNotMatch(h, /trk-round/);
});

test('Fristarkiv round 1: plain label (no icon), second segment current, no round mark', () => {
  const h = trackHtml(sak('fristarkiv', R1_SENT));
  assert.match(h, /trk-mini-label trk-wait">Fristarkiv</);
  assert.strictEqual(currentIdx(h), 1);
  assert.doesNotMatch(h, /trk-round/);
  assert.deepStrictEqual(segs(h).map((s) => s.replace(/.*trk-mini-seg /, '').replace(/"$/, '')),
    ['trk-done', 'trk-wait is-current', 'trk-future']);
});

test('Fristarkiv round 2: round mark R2, Viderebehandling segment done', () => {
  const h = trackHtml(sak('fristarkiv', R2_SENT));
  assert.match(h, /<span class="trk-round">R2<\/span>/);
  assert.strictEqual(currentIdx(h), 1);
  assert.match(segs(h)[2], /trk-done/);
});

test('Viderebehandling round 2: own state, round mark R2, last segment current', () => {
  const h = trackHtml(sak('viderebehandling', R1_REPLY));
  assert.match(h, /trk-mini-label trk-videre">Viderebehandling<span class="trk-round">R2<\/span>/);
  assert.strictEqual(currentIdx(h), 2);
});

test('Viderebehandling round 3+: warning icon and warning round mark, full label', () => {
  const h = trackHtml(sak('viderebehandling', R2_REPLY));
  // The warning sits in the round mark, so the label text starts where every other label starts
  assert.match(h, /trk-mini-label trk-caution">Viderebehandling<span class="trk-round is-warn"><svg[^>]*>.*ti-alert-triangle.*<\/svg>R3<\/span>/);
});

test('the tooltip names the step and the round', () => {
  assert.match(trackHtml(sak('viderebehandling', R2_REPLY)), /title="Viderebehandling, runde 3 — pågår, mange runder"/);
  assert.match(trackHtml(sak('ny', NY)), /title="Ny — pågår"/);
});

test('Avsluttet with an outcome: an outcome label in place of the track, no chevrons', () => {
  const cases = { meddelt: ['granted', 'Meddelt', 'ti-check'], avslatt: ['refused', 'Avslått', 'ti-x'], henlagt: ['closed', 'Henlagt', 'ti-minus'] };
  Object.keys(cases).forEach((k) => {
    const [state, label, ico] = cases[k];
    const h = trackHtml(sak('avsluttet', R1_REPLY, { outcome: k }));
    assert.match(h, new RegExp('class="trk-mini trk-mini-outcome"'), k);
    assert.match(h, new RegExp('trk-outcome trk-' + state + '".*' + ico + '.*' + label), k);
    assert.doesNotMatch(h, /trk-mini-bar/, k);
  });
});

test('an outcome tooltip is just the outcome, not repeated', () => {
  assert.match(trackHtml(sak('avsluttet', R1_REPLY, { outcome: 'meddelt' })), /title="Meddelt"/);
  assert.match(trackHtml(sak('avsluttet', [])), /title="Avsluttet"/);
});

test('Avsluttet without an outcome: neutral «Avsluttet» label', () => {
  const h = trackHtml(sak('avsluttet', []));
  assert.match(h, /trk-outcome trk-ended">Avsluttet</);
  assert.doesNotMatch(h, /trk-mini-bar/);
});

test('Oppdrag keep their own bar', () => {
  assert.match(trackHtml({ type: 'oppdrag', status: 'ny', duration: 5 }), /trk-mini-label trk-opp">Oppdrag · 5 d</);
  assert.match(trackHtml({ type: 'oppdrag', status: 'ny' }), /trk-mini-label trk-opp">Oppdrag</);
  assert.match(trackHtml({ type: 'oppdrag', status: 'avsluttet', duration: 5 }), /trk-mini-label trk-opp">Oppdrag · utført</);
});

test('OP cases: one segment per phase, the active phase is current', () => {
  const h = trackHtml({ type: 'op', status: 'op_oppstart', op: {} });
  assert.match(h, /trk-mini-label trk-active">Oppstart</);
  assert.strictEqual(segs(h).length, 5);
  assert.strictEqual(currentIdx(h), 2);
});

test('every list gets the same block, whatever the old mini flag says', () => {
  const c = sak('fristarkiv', R2_SENT);
  assert.strictEqual(trackHtml(c, true), trackHtml(c, false));
  assert.strictEqual(trackHtml(c), trackHtml(c, true));
});

test('no status label starts with an icon: the text lines up in every row', () => {
  const S = (f, t) => ({ type: 'status', date: '2026-01-01T10:00:00.000Z', from: f, to: t });
  const H = [S(null, 'ny'), S('ny', 'fristarkiv'), S('fristarkiv', 'viderebehandling'), S('viderebehandling', 'fristarkiv'), S('fristarkiv', 'viderebehandling')];
  [['ny', 1], ['fristarkiv', 2], ['fristarkiv', 4], ['viderebehandling', 3], ['viderebehandling', 5]].forEach(([status, n]) => {
    assert.match(trackHtml(sak(status, H.slice(0, n))), /trk-mini-label trk-[a-z]+">[A-ZÆØÅ]/, status + ' ' + n);
  });
  assert.match(trackHtml({ type: 'op', status: 'op_svar', op: {} }), /trk-mini-label trk-wait">Venter/);
});
