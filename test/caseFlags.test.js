'use strict';
// Saksflagg: ett felles designspråk (.flag + variant) for Pågår, Ikke fordelt,
// Utsatt, anslag, Hos X og notatet. Notatet «Synlig i oversikten» er maks
// NOTE_VIS_MAX tegn på én linje; eldre, lengre notater beholdes uendret.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extractFunctions');

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Klassene til ett flagg, f.eks. ['flag', 'flag-active']
function flagClasses(html) {
  const m = /^<span class="([^"]+)"/.exec(html);
  return m ? m[1].split(' ') : [];
}

test('NOTE_VIS_MAX is 40', () => {
  const { NOTE_VIS_MAX } = loadFunctions([], { vars: ['NOTE_VIS_MAX'] });
  assert.strictEqual(NOTE_VIS_MAX, 40);
});

// ── Notatflagget ───────────────────────────────────────────────────────────
test('caseNoteFlagHtml: no flag without a note', () => {
  const { caseNoteFlagHtml } = loadFunctions(['caseNoteFlagHtml', 'caseNotePreview', 'esc']);
  assert.strictEqual(caseNoteFlagHtml({}), '');
  assert.strictEqual(caseNoteFlagHtml({ notes: '  \n ' }), '');
  assert.strictEqual(caseNoteFlagHtml(null), '');
});

test('caseNoteFlagHtml: a flag with icon, one-line text and the full note in the tooltip', () => {
  const { caseNoteFlagHtml } = loadFunctions(['caseNoteFlagHtml', 'caseNotePreview', 'esc']);
  const html = caseNoteFlagHtml({ notes: 'Ring søker\nfredag' });
  assert.deepEqual(flagClasses(html), ['flag', 'flag-note']);
  assert.ok(html.includes('#ti-file-text'), html);
  assert.ok(html.includes('<span class="flag-text">Ring søker fredag</span>'), html);
  assert.ok(html.includes('title="Ring søker\nfredag"'), html);
});

test('caseNoteFlagHtml escapes the note in text and tooltip', () => {
  const { caseNoteFlagHtml } = loadFunctions(['caseNoteFlagHtml', 'caseNotePreview', 'esc']);
  const html = caseNoteFlagHtml({ notes: '<b>"x"</b> & y' });
  assert.ok(!html.includes('<b>'), html);
  assert.ok(html.includes('&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; y'), html);
});

// ── Grensen på 40 tegn og én linje ─────────────────────────────────────────
test('oneLineNote joins line breaks (and the spaces around them) into one space', () => {
  const { oneLineNote } = loadFunctions(['oneLineNote']);
  assert.strictEqual(oneLineNote('Ring søker\r\n\n  fredag'), 'Ring søker fredag');
  // Mellomrom som skrives, blir stående: brukes mens notatet skrives.
  assert.strictEqual(oneLineNote('Ring '), 'Ring ');
  assert.strictEqual(oneLineNote(''), '');
  assert.strictEqual(oneLineNote(null), '');
});

test('visibleNoteOverLimit: more than 40 characters or more than one line', () => {
  const { visibleNoteOverLimit } = loadFunctions(['visibleNoteOverLimit'], { vars: ['NOTE_VIS_MAX'] });
  assert.strictEqual(visibleNoteOverLimit(''), false);
  assert.strictEqual(visibleNoteOverLimit(null), false);
  assert.strictEqual(visibleNoteOverLimit('x'.repeat(40)), false);
  assert.strictEqual(visibleNoteOverLimit('x'.repeat(41)), true);
  assert.strictEqual(visibleNoteOverLimit('kort\nnotat'), true);
  // Mellomrom i endene teller ikke
  assert.strictEqual(visibleNoteOverLimit('  ' + 'x'.repeat(40) + '\n '), false);
});

test('moveNoteToInternal moves the whole note to Intern, below what is there', () => {
  const { moveNoteToInternal: mv } = loadFunctions(['moveNoteToInternal']);
  // Objektet kommer fra en annen VM-kontekst; sammenlign som vanlig objekt.
  const moveNoteToInternal = (a, b) => ({ ...mv(a, b) });
  assert.deepEqual(moveNoteToInternal('Lang\nsynlig tekst ', ''), { notes: '', sakNotes: 'Lang\nsynlig tekst' });
  assert.deepEqual(moveNoteToInternal('Ny tekst', 'Gammel intern\n\n'), { notes: '', sakNotes: 'Gammel intern\n\nNy tekst' });
  assert.deepEqual(moveNoteToInternal('  ', 'Intern'), { notes: '', sakNotes: 'Intern' });
});

// ── Alle flaggene bruker .flag ─────────────────────────────────────────────
test('activeCasePillHtml is a flag in the accent variant', () => {
  const { activeCasePillHtml } = loadFunctions(['activeCasePillHtml', 'isActiveCaseId'], {
    globals: { activeCase: { id: 'a' } },
  });
  const html = activeCasePillHtml({ id: 'a' });
  assert.deepEqual(flagClasses(html), ['flag', 'flag-active']);
  assert.ok(html.includes('>Pågår</span>'), html);
  assert.strictEqual(activeCasePillHtml({ id: 'b' }), '');
});

test('unassignedPillHtml is a flag; stale adds is-stale', () => {
  const base = { esc, todayStr: () => '2026-12-08', unassignedReminder: 14, isUnassigned: () => true };
  let { unassignedPillHtml } = loadFunctions(['unassignedPillHtml'], {
    globals: Object.assign({ unassignedWaitDays: () => 3, isUnassignedStale: () => false }, base),
  });
  assert.deepEqual(flagClasses(unassignedPillHtml({})), ['flag', 'flag-unassigned']);
  ({ unassignedPillHtml } = loadFunctions(['unassignedPillHtml'], {
    globals: Object.assign({ unassignedWaitDays: () => 20, isUnassignedStale: () => true }, base),
  }));
  const html = unassignedPillHtml({});
  assert.deepEqual(flagClasses(html), ['flag', 'flag-unassigned', 'is-stale']);
  assert.ok(html.includes('Ikke fordelt · 20d'), html);
});

test('postponePillHtml is a flag', () => {
  const { postponePillHtml } = loadFunctions(['postponePillHtml', 'toDisplay'], {
    globals: { esc, postponedDaysFor: () => 2, effDueFor: () => '2026-11-06' },
  });
  assert.deepEqual(flagClasses(postponePillHtml({ dueDate: '2026-11-04' })), ['flag', 'flag-postpone']);
});

test('opEstimatePillHtml is a flag', () => {
  const { opEstimatePillHtml } = loadFunctions(['opEstimatePillHtml'], {
    globals: { opDueIsEstimate: () => true },
  });
  assert.deepEqual(flagClasses(opEstimatePillHtml({})), ['flag', 'flag-op-est']);
});

test('medlPillHtml is a flag and escapes the reader', () => {
  const { medlPillHtml } = loadFunctions(['medlPillHtml'], {
    globals: { esc, medlLog: [], openMedlFor: () => ({ reader: '<Ola>', sent: '2026-12-01' }),
      _medlSinceTxt: () => 'sendt 2026.12.01' },
  });
  const html = medlPillHtml({ id: 'a' });
  assert.deepEqual(flagClasses(html), ['flag', 'flag-medl']);
  assert.ok(html.includes('Hos &lt;Ola&gt;'), html);
});

test('visibleNoteWarnText explains an old note that is too long or has several lines', () => {
  const { visibleNoteWarnText } = loadFunctions(['visibleNoteWarnText', 'visibleNoteOverLimit'], { vars: ['NOTE_VIS_MAX'] });
  assert.strictEqual(visibleNoteWarnText('kort'), '');
  assert.strictEqual(visibleNoteWarnText(''), '');
  assert.strictEqual(visibleNoteWarnText('x'.repeat(52)),
    'Notatet er 52 tegn. Maks 40 tegn på én linje; i listene vises det kuttet.');
  assert.strictEqual(visibleNoteWarnText('to\nlinjer'),
    'Notatet har flere linjer. Maks 40 tegn på én linje; i listene vises det kuttet.');
});

test('caseNoteFlagHtml shows the note for every status and case type (AC7)', () => {
  const { caseNoteFlagHtml } = loadFunctions(['caseNoteFlagHtml', 'caseNotePreview', 'esc']);
  const kinds = [
    { status: 'ny' }, { status: 'fristarkiv' }, { status: 'viderebehandling' }, { status: 'avsluttet' },
    { type: 'oppdrag', status: 'ny' }, { type: 'op', status: 'op_formalia' }, { type: 'op', status: 'op_svar' },
    { status: 'ny', dueDate: '2020-01-01' } // forfalt
  ];
  kinds.forEach((k) => {
    const html = caseNoteFlagHtml(Object.assign({ notes: 'Ring søker' }, k));
    assert.deepEqual(flagClasses(html), ['flag', 'flag-note'], JSON.stringify(k));
  });
});

// «Flytt hele notatet til Intern» kan angres. Skriver eieren i et av
// notatfeltene på samme sak etterpå, forkastes angre-steget, så det ikke
// overskriver det nye.
test('undoInvalidatedBy drops a note-move undo when either note on that case changes', () => {
  const { undoInvalidatedBy } = loadFunctions(['undoInvalidatedBy']);
  const snap = { mode: 'patch', caseId: 'X', before: { notes: 'gammelt' }, sakNotesBefore: '' };
  assert.strictEqual(undoInvalidatedBy(snap, 'SAK_NOTES_CHANGE', { id: 'X' }), true);
  assert.strictEqual(undoInvalidatedBy(snap, 'CASE_FIELD_UPDATE', { id: 'X', patch: { notes: 'a' } }), true);
  assert.strictEqual(undoInvalidatedBy(snap, 'CASE_FIELD_UPDATE', { id: 'X', patch: { title: 'a' } }), false);
  // Lagring i «Rediger sak» (notatet er med i skjemaet)
  assert.strictEqual(undoInvalidatedBy(snap, 'CASE_EDIT', { id: 'X', notes: 'nytt' }), true);
  assert.strictEqual(undoInvalidatedBy(snap, 'CASE_EDIT', { id: 'Y', notes: 'nytt' }), false);
  assert.strictEqual(undoInvalidatedBy(snap, 'SAK_NOTES_CHANGE', { id: 'Y' }), false);
  assert.strictEqual(undoInvalidatedBy(snap, 'CHECKLIST_TOGGLE', { id: 'X' }), false);
  // Et vanlig patch-steg (uten notatflytting) påvirkes ikke
  const plain = { mode: 'patch', caseId: 'X', before: { notes: 'a' } };
  assert.strictEqual(undoInvalidatedBy(plain, 'SAK_NOTES_CHANGE', { id: 'X' }), false);
});

test('noteCountText counts like the field limit (raw length, spaces included)', () => {
  const { noteCountText } = loadFunctions(['noteCountText'], { vars: ['NOTE_VIS_MAX'] });
  assert.strictEqual(noteCountText('x'.repeat(39) + ' '), '40 / 40');
  assert.strictEqual(noteCountText(''), '0 / 40');
  assert.strictEqual(noteCountText(null), '0 / 40');
});
