'use strict';
// Sakens hendelser: én kilde for tidslinjen i fristblokken og Historikk-vinduet.
process.env.TZ = 'Europe/Oslo';

const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));
const fns = () => loadFunctions(['caseEvents', 'caseTimeline', 'caseNextEvent', 'caseMedlFor', 'caseKeyDates', 'caseHistoryRows', 'addMonthsClamped', 'isoLocalDate', 'toDisplay', 'isValidDate', 'parseDate', 'historyEntryDate', 'responseChangesLabel', 'isApplication', 'isOpCase'], {
  vars: ['OUTCOMES'],
  globals: { STATUS_CONFIG: { ny: { label: 'Ny' }, fristarkiv: { label: 'Fristarkiv' }, viderebehandling: { label: 'Viderebehandling' }, avsluttet: { label: 'Avsluttet' } } }
});

const st = (date, from, to, extra) => Object.assign({ type: 'status', date: date + 'T10:00:00.000Z', from, to }, extra);
const c = (o) => Object.assign({ id: 'a', type: 'soknad', status: 'ny', dueDate: '2027-01-29', history: [st('2026-11-03', null, 'ny')] }, o);
const medl = (o) => Object.assign({ id: 'm', caseId: 'a', reader: 'Kari', sent: '2026-12-10', returned: null }, o);
const labels = (rows) => plain(rows.map((r) => r.date + ' ' + r.label));
const TODAY = '2026-12-22';

test('new application: filing, medlesing and the coming deadline (not «Lagt inn» or «Medlest»), oldest first', () => {
  const { caseTimeline } = fns();
  const t = caseTimeline(c(), { filingDate: '2026-06-12' }, [medl({ returned: '2026-12-18' }), medl({ caseId: 'b' })], TODAY);
  assert.deepStrictEqual(labels(t.rows), ['2026-06-12 Innlevert',
    '2026-12-10 Sendt til medlesing (Kari)', '2027-01-29 Frist 1. uttalelse']);
  assert.strictEqual(t.rows[2].next, true);
  assert.strictEqual(t.hidden, 0);
});

test('priority date comes first; a retroactive medlesing is one row', () => {
  const { caseTimeline } = fns();
  const t = caseTimeline(c({ history: [] }), { filingDate: '2026-06-12', priorityDate: '2025-06-12' },
    [medl({ returned: '2026-12-10' })], TODAY);
  assert.deepStrictEqual(labels(t.rows).slice(0, 3), ['2025-06-12 Prioritet', '2026-06-12 Innlevert', '2026-12-10 Sendt til medlesing (Kari)']);
});

test('letters are numbered, responses use the received date, applicant deadline', () => {
  const { caseTimeline } = fns();
  const history = [st('2026-02-01', 'ny', 'fristarkiv'),
    st('2026-05-05', 'fristarkiv', 'viderebehandling', { received: '2026-05-01', changes: ['claims'] }),
    st('2026-06-01', 'viderebehandling', 'fristarkiv')];
  const t = caseTimeline(c({ status: 'fristarkiv', history }), {}, [], TODAY);
  assert.deepStrictEqual(labels(t.rows), ['2026-02-01 1. uttalelse sendt til søker', '2026-05-01 Mottatt svar (endrede krav)',
    '2026-06-01 2. uttalelse sendt til søker', '2027-01-29 Søkers svarfrist']);
});

test('a letter taken back (Fristarkiv → Ny) is not on the timeline', () => {
  const { caseTimeline, caseEvents } = fns();
  const history = [st('2026-02-01', 'ny', 'fristarkiv'), st('2026-02-02', 'fristarkiv', 'ny')];
  const t = caseTimeline(c({ history }), {}, [], TODAY);
  assert.deepStrictEqual(labels(t.rows), ['2027-01-29 Frist 1. uttalelse']);
  assert.strictEqual(caseEvents(c({ history }), {}, []).length, 2, 'both rows stay in the history window');
});

test('closed: outcome on the last closing, no coming deadline', () => {
  const { caseTimeline } = fns();
  const history = [st('2026-02-01', 'ny', 'avsluttet'), st('2026-03-01', 'avsluttet', 'ny'), st('2026-04-01', 'ny', 'avsluttet')];
  const t = caseTimeline(c({ status: 'avsluttet', outcome: 'meddelt', history }), {}, [], TODAY);
  assert.deepStrictEqual(labels(t.rows), ['2026-02-01 Avsluttet', '2026-03-01 Gjenåpnet', '2026-04-01 Avsluttet · Meddelt']);
});

test('overdue deadline is marked; no deadline and no data give no rows', () => {
  const { caseTimeline } = fns();
  const t = caseTimeline(c({ dueDate: '2026-12-01', history: [] }), {}, [], TODAY);
  assert.strictEqual(t.rows[0].overdue, true);
  assert.strictEqual(t.rows[0].label, 'Frist 1. uttalelse (passert)');
  assert.deepStrictEqual(plain(caseTimeline(c({ dueDate: '', history: undefined }), null, undefined, TODAY).rows), []);
});

test('at most 6 rows: the latest, and the number left out', () => {
  const { caseTimeline } = fns();
  const log = [1, 2, 3, 4, 5].map((n) => medl({ id: 'm' + n, sent: '2026-12-0' + n, returned: '2026-12-0' + n }));
  const t = caseTimeline(c(), { filingDate: '2026-06-12', priorityDate: '2025-06-12' }, log, TODAY);
  assert.strictEqual(t.rows.length, 6);
  assert.strictEqual(t.hidden, 2);
  // prioritet og innlevering har blyant og blir stående; de eldste medlesingene faller ut
  assert.deepStrictEqual(plain(t.rows.map((r) => r.date)),
    ['2025-06-12', '2026-06-12', '2026-12-03', '2026-12-04', '2026-12-05', '2027-01-29']);
});

test('oppdrag and OP cases have no timeline; their history rows are unchanged', () => {
  const { caseTimeline, caseEvents } = fns();
  for (const type of ['oppdrag', 'op']) {
    assert.deepStrictEqual(plain(caseTimeline(c({ type }), { filingDate: '2026-01-01' }, [], TODAY).rows), []);
    assert.strictEqual(caseEvents(c({ type }), { filingDate: '2026-01-01' }, []).length, 1);
  }
});

test('deadline changes are in the history window only', () => {
  const { caseTimeline, caseEvents } = fns();
  const history = [{ type: 'frist', date: '2026-12-01T10:00:00.000Z', from: '2027-01-01', to: '2027-01-29' }];
  assert.strictEqual(caseTimeline(c({ history }), {}, [], TODAY).rows.length, 1);
  const ev = caseEvents(c({ history }), {}, []);
  assert.strictEqual(ev.length, 1);
  assert.strictEqual(ev[0].histIdx, 0);
});

// Brevene telles som resten av appen (lettersSent): bare de i historikken.
// Viderebehandling er likevel minst runde 2 (examinationRound).
test('letters are counted from the history, as the round line does', () => {
  const { caseTimeline } = fns();
  const added = [st('2026-03-01', null, 'viderebehandling')];
  const t = caseTimeline(c({ status: 'viderebehandling', history: added }), {}, [], TODAY);
  assert.strictEqual(t.rows[t.rows.length - 1].label, 'Frist 2. uttalelse');
  const sent = added.concat(st('2026-04-01', 'viderebehandling', 'fristarkiv'));
  const u = caseTimeline(c({ status: 'fristarkiv', history: sent }), {}, [], TODAY);
  assert.strictEqual(u.rows[0].label, '1. uttalelse sendt til søker');
  const answered = sent.concat(st('2026-05-01', 'fristarkiv', 'viderebehandling'));
  const v = caseTimeline(c({ status: 'viderebehandling', history: answered }), {}, [], TODAY);
  assert.strictEqual(v.rows[v.rows.length - 1].label, 'Frist 2. uttalelse');
});

test('added as Fristarkiv by mistake, corrected to Ny, then sent: it is the 1st letter', () => {
  const { caseTimeline } = fns();
  const history = [st('2026-02-01', null, 'fristarkiv'), st('2026-02-02', 'fristarkiv', 'ny'),
    st('2026-03-01', 'ny', 'fristarkiv')];
  const t = caseTimeline(c({ status: 'fristarkiv', history }), {}, [], TODAY);
  assert.strictEqual(t.rows[t.rows.length - 2].label, '1. uttalelse sendt til søker');
});

test('history rows on the same day keep the order they were recorded in', () => {
  const { caseEvents } = fns();
  const history = [st('2026-02-01', 'ny', 'fristarkiv'),
    st('2026-02-01', 'fristarkiv', 'viderebehandling'),
    { type: 'frist', date: '2026-02-01T14:00:00.000Z', from: '2027-01-01', to: '2027-01-29' }];
  const ev = caseEvents(c({ status: 'viderebehandling', history }), {}, []);
  assert.deepStrictEqual(plain(ev.map((e) => e.histIdx)), [0, 1, 2]);
});

test('medlesing on the day of the letter comes before the letter; filing comes first that day', () => {
  const { caseEvents } = fns();
  const history = [st('2026-02-01', null, 'ny'), st('2026-02-01', 'ny', 'fristarkiv')];
  const ev = caseEvents(c({ status: 'fristarkiv', history }), { filingDate: '2026-02-01' },
    [medl({ sent: '2026-02-01', returned: '2026-02-01' })]);
  assert.deepStrictEqual(plain(ev.map((e) => e.label)), ['Innlevert', 'Lagt inn som Ny', 'Sendt til medlesing (Kari)', '1. uttalelse sendt til søker']);
});

test('old migrated data (every status row without «from»): «Lagt inn» only once', () => {
  const { caseTimeline, caseEvents } = fns();
  const history = [st('2025-01-01', null, 'ny'), st('2025-02-01', null, 'fristarkiv')];
  const t = caseTimeline(c({ status: 'fristarkiv', history }), {}, [], TODAY);
  assert.deepStrictEqual(labels(t.rows), ['2027-01-29 Søkers svarfrist']);
  assert.strictEqual(caseEvents(c({ history }), {}, []).length, 2);
});

// ── Nøkkeldatoer ──
const keys = (o, data) => plain(fns().caseKeyDates(c(o), data, TODAY));

test('key dates: public 18 months after filing, age in whole months', () => {
  assert.deepStrictEqual(keys({}, { filingDate: '2026-03-02' }),
    { publicDate: '2027-09-02', from: 'innlevering', ageMonths: 9 });
});

test('key dates: priority decides the public date, filing the age', () => {
  assert.deepStrictEqual(keys({}, { filingDate: '2026-09-14', priorityDate: '2025-09-15' }),
    { publicDate: '2027-03-15', from: 'prioritet', ageMonths: 3 });
  assert.deepStrictEqual(keys({}, { priorityDate: '2025-09-15' }),
    { publicDate: '2027-03-15', from: 'prioritet', ageMonths: null });
});

test('key dates: month end, under a month, and a date ahead of today', () => {
  assert.strictEqual(keys({}, { filingDate: '2025-08-31' }).publicDate, '2027-02-28');
  assert.strictEqual(keys({}, { filingDate: '2026-04-30' }).ageMonths, 7);
  assert.strictEqual(keys({}, { filingDate: '2026-12-01' }).ageMonths, 0);
  assert.strictEqual(keys({}, { filingDate: '2027-01-01' }).ageMonths, null);
});

test('key dates: none without dates, for closed cases, oppdrag or OP', () => {
  assert.strictEqual(keys({}, {}), null);
  assert.strictEqual(keys({}, null), null);
  for (const o of [{ status: 'avsluttet' }, { type: 'oppdrag' }, { type: 'op' }]) {
    assert.strictEqual(keys(o, { filingDate: '2026-03-02' }), null);
  }
});

// ── Historikk-vinduet ──
const rowsOf = (o, data, log, all) => fns().caseHistoryRows(c(o), data, log, TODAY, all);

test('history window: case events only, oldest first, deadline last', () => {
  const rows = rowsOf({}, { filingDate: '2026-06-12' }, [medl({ returned: '2026-12-18' })], false);
  assert.deepStrictEqual(labels(rows), ['2026-06-12 Innlevert', '2026-12-10 Sendt til medlesing (Kari)',
    '2027-01-29 Frist 1. uttalelse']);
});

test('history window, all changes: also added, returned, deadline changes and corrections', () => {
  const history = [st('2026-11-03', null, 'ny'),
    { type: 'frist', date: '2026-11-04T10:00:00.000Z', from: '2027-01-01', to: '2027-01-29' },
    st('2026-11-05', 'ny', 'viderebehandling')];
  const rows = rowsOf({ history }, {}, [medl({ returned: '2026-12-18' })], true);
  assert.deepStrictEqual(labels(rows), ['2026-11-03 Lagt inn som Ny', '2026-11-04 Frist endret 2027.01.01 → 2027.01.29',
    '2026-11-05 Ny → Viderebehandling', '2026-12-10 Sendt til medlesing (Kari)', '2026-12-18 Medlest',
    '2027-01-29 Frist 1. uttalelse']);
  assert.strictEqual(rows[0].major, false);
});

test('history window: oppdrag and OP show every event, without a deadline row', () => {
  for (const type of ['oppdrag', 'op']) {
    const history = [st('2026-11-03', null, 'ny'), st('2026-11-05', 'ny', 'avsluttet')];
    assert.deepStrictEqual(labels(rowsOf({ type, history }, {}, [], false)),
      ['2026-11-03 Lagt inn som Ny', '2026-11-05 Ny → Avsluttet']);
  }
});

// ── Blyantene ──
test('rows the pencil can edit carry their field: priority, filing and the latest medlesing', () => {
  const { caseEvents } = loadFunctions(['caseEvents', 'caseMedlFor', 'isoLocalDate', 'historyEntryDate', 'responseChangesLabel', 'isApplication', 'isOpCase'], {
    vars: ['OUTCOMES'], globals: { STATUS_CONFIG: {} } });
  const ev = caseEvents(c({ history: [] }), { filingDate: '2026-06-12', priorityDate: '2025-06-12' },
    [medl({ id: 'old', sent: '2026-07-01', returned: '2026-07-05' }), medl({ id: 'new', sent: '2026-12-10', returned: '2026-12-18' })]);
  assert.deepStrictEqual(plain(ev.map((e) => e.date + ' ' + (e.key || '-'))), ['2025-06-12 priority', '2026-06-12 filing',
    '2026-07-01 -', '2026-07-05 -', '2026-12-10 medl', '2026-12-18 -']);
});

test('the 6-row limit never drops a row with a pencil (priority, filing, medlesing)', () => {
  const { caseTimeline } = fns();
  const history = [st('2026-02-01', null, 'ny'), st('2026-03-01', 'ny', 'fristarkiv'),
    st('2026-04-01', 'fristarkiv', 'viderebehandling'), st('2026-05-01', 'viderebehandling', 'fristarkiv')];
  const t = caseTimeline(c({ status: 'fristarkiv', history }), { filingDate: '2026-01-01', priorityDate: '2025-01-01' },
    [medl({ sent: '2026-02-10', returned: '2026-02-12' })], TODAY);
  assert.deepStrictEqual(labels(t.rows), ['2025-01-01 Prioritet', '2026-01-01 Innlevert', '2026-02-10 Sendt til medlesing (Kari)',
    '2026-04-01 Mottatt svar', '2026-05-01 2. uttalelse sendt til søker', '2027-01-29 Søkers svarfrist']);
  assert.strictEqual(t.hidden, 1);
});

test('key dates: a malformed imported date counts as missing', () => {
  assert.strictEqual(keys({}, { filingDate: '2026.06.12' }), null);
  assert.deepStrictEqual(keys({}, { filingDate: '2026-03-02', priorityDate: 'ukjent' }),
    { publicDate: '2027-09-02', from: 'innlevering', ageMonths: 9 });
});
