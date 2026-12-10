'use strict';
// Sjekkliste for OP-saker: egen mal, én gruppe per fase. Siden 4.103.0 vises den
// i kortet «Oppgaver» (opTasksHtml), sammen med milepælene — se også test/opTasks.test.js.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

function fakeStorage(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

function load(storage) {
  return loadFunctions([
    'opTasksHtml', 'opTaskGroups', 'opNextTask', '_opMilestoneDue', '_opDaysBadgeHtml', '_opDaysTo',
    'normalizeOp', 'normalizeOpDate', 'normalizeOpText', 'isValidDate', 'parseDate', 'sanitizeText', 'toDisplay',
    'getOpChecklistTemplate', 'saveOpChecklistTemplate',
    'resetOpChecklistTemplate', '_customOpChecklistTemplate', 'isValidChecklistTemplate', 'readImportSettings',
    'checklistOpenKey', 'esc',
    'getChecklistTemplate', 'lsSetSafe', 'pdSetItem', 'pdRemoveItem', 'pdWriterFenceOk', 'lsIsQuotaError',
  ], {
    vars: ['PD_WRITER_KEY', 'OP_CHECKLIST_DEFAULT', 'CHECKLIST_OP_KEY', 'CHECKLIST_KEY', 'CHECKLIST_DEFAULT', 'OP_PHASES',
      'OP_MILESTONES', 'OP_WAIT_TEXT', 'OP_OUTCOMES', 'OP_DATE_FIELDS', 'OP_TEXT_FIELDS', 'OP_TEXT_MAX', 'OP_MAX_OPPONENTS'],
    globals: { localStorage: storage || fakeStorage(), showToast: () => {}, opPlan: { formaliaDays: 1, replyDays: 112 } },
  });
}

test('the default OP template has one group per phase, named like the phases, with unique ids', () => {
  const { OP_CHECKLIST_DEFAULT, OP_PHASES } = load();
  assert.deepStrictEqual(plain(OP_CHECKLIST_DEFAULT).map((g) => g.phase), plain(OP_PHASES).map((p) => p.label));
  const ids = plain(OP_CHECKLIST_DEFAULT).flatMap((g) => g.items.map((i) => i.id));
  assert.strictEqual(ids.length, 16);
  assert.strictEqual(new Set(ids).size, ids.length);
  ids.forEach((id) => assert.match(id, /^op-/));
});

test('AC1/5: the OP template is stored apart from the application template, and resets to the default', () => {
  const ls = fakeStorage();
  const S = load(ls);
  assert.deepStrictEqual(plain(S.getOpChecklistTemplate()), plain(S.OP_CHECKLIST_DEFAULT));
  const custom = [{ phase: 'Formalia', items: [{ id: 'x1', label: 'Mitt punkt', type: 'check' }] }];
  S.saveOpChecklistTemplate(custom);
  assert.deepStrictEqual(plain(S.getOpChecklistTemplate()), custom);
  // Søknadsmalen er urørt
  assert.deepStrictEqual(plain(S.getChecklistTemplate()), plain(S.CHECKLIST_DEFAULT));
  assert.strictEqual(ls.getItem(S.CHECKLIST_KEY), null);
  S.resetOpChecklistTemplate();
  assert.deepStrictEqual(plain(S.getOpChecklistTemplate()), plain(S.OP_CHECKLIST_DEFAULT));
});

test('an invalid stored OP template falls back to the default', () => {
  const S = load(fakeStorage({ pt_checklist_op_tpl: '{not json' }));
  assert.deepStrictEqual(plain(S.getOpChecklistTemplate()), plain(S.OP_CHECKLIST_DEFAULT));
  const S2 = load(fakeStorage({ pt_checklist_op_tpl: '[{"phase":1}]' }));
  assert.deepStrictEqual(plain(S2.getOpChecklistTemplate()), plain(S2.OP_CHECKLIST_DEFAULT));
});

const T = '2026-12-10';
function opc(status) {
  return { id: 'o1', caseNumber: 'OP 2026/00123', type: 'op', status: status, dueDate: '', op: { received: '2026-10-20' } };
}
const html = (S, checks, tpl, status) => S.opTasksHtml(opc(status), checks, tpl, T);

test('AC2: the current phase is shown open; past phases are folded; a closed case has all folded', () => {
  const S = load();
  const svar = html(S, {}, S.OP_CHECKLIST_DEFAULT, 'op_svar');
  assert.match(svar, /<details class="op-task-group is-past"><summary class="op-task-ph" data-feature="op-task-past">Formalia/);
  assert.match(svar, /<section class="op-task-group is-current"><h3 class="op-task-ph">Venter på svar/);
  const closed = html(S, {}, S.OP_CHECKLIST_DEFAULT, 'avsluttet');
  assert.doesNotMatch(closed, /is-current/);
  assert.strictEqual((closed.match(/<details class="op-task-group is-past"/g) || []).length, 5);
});

test('AC2/8: each group shows its count, and labels are escaped', () => {
  const S = load();
  const tpl = [
    { phase: 'Formalia', items: [{ id: 'a', label: '<b>x</b>' }, { id: 'b', label: 'B' }] },
    { phase: 'Avgjørelse', items: [{ id: 'c', label: 'C' }] },
  ];
  const h = html(S, { b: true }, tpl, 'op_formalia');
  assert.ok(!h.includes('<b>x</b>'));
  assert.match(h, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(h, /Formalia <span class="op-task-cnt">· 1 av 2 gjort/);
  // Avgjørelse: punktet C og milepælene «Protokoll ferdig» og «Avgjørelse sendt»
  assert.match(h, /Avgjørelse <span class="op-task-cnt">· 0 av 3 gjort/);
  assert.match(html(S, {}, tpl, 'op_svar'), /Formalia <span class="op-task-cnt">· 0 av 2 gjort/);
});

test('AC6: a removed item is not shown, but its tick is kept and comes back with the item', () => {
  const S = load();
  const data = { checklist: { gone: true, a: true } };
  const without = html(S, data.checklist, [{ phase: 'Formalia', items: [{ id: 'a', label: 'A' }] }], 'op_formalia');
  assert.doesNotMatch(without, /data-item-id="gone"/);
  assert.match(without, /1 av 1 gjort/);
  assert.strictEqual(data.checklist.gone, true);
  const back = html(S, data.checklist, [{ phase: 'Formalia', items: [{ id: 'a', label: 'A' }, { id: 'gone', label: 'G' }] }], 'op_formalia');
  assert.match(back, /data-item-id="gone" checked/);
});

test('AC7: the OP template travels with export/import; an export with the default template (null) gives the default', () => {
  const { readImportSettings } = load();
  const custom = [{ phase: 'Formalia', items: [{ id: 'x1', label: 'Mitt punkt', type: 'check' }] }];
  assert.deepStrictEqual(plain(readImportSettings({ checklistTemplateOp: custom })).checklistTemplateOp, custom);
  assert.strictEqual(readImportSettings({ checklistTemplateOp: null }).checklistTemplateOp, null);
  // Som for de andre feltene: en fil uten feltet (eller med en ugyldig mal) endrer ingenting
  assert.ok(!('checklistTemplateOp' in readImportSettings({})));
  assert.ok(!('checklistTemplateOp' in readImportSettings({ checklistTemplateOp: [{ phase: 1 }] })));
});

test('security: template ids are restricted to a safe pattern, and are escaped in the HTML', () => {
  const S = load();
  const { isValidChecklistTemplate } = S;
  const hostile = [{ phase: 'Formalia', items: [{ id: 'x" autofocus onfocus="alert(1)', label: 'A' }] }];
  assert.strictEqual(isValidChecklistTemplate(hostile), false);
  assert.strictEqual(isValidChecklistTemplate([{ phase: 'F', items: [{ id: '"><img src=x>', label: 'A' }] }]), false);
  assert.strictEqual(isValidChecklistTemplate([{ phase: 'F', items: [{ id: 'op-formkrav', label: 'A' }, { id: 'ci3k9x2a', label: 'B' }] }]), true);
  const h = html(S, {}, hostile, 'op_formalia');
  assert.ok(!h.includes('" autofocus'), h);
  assert.match(h, /data-item-id="x&quot; autofocus/);
});

test('the default templates pass the stricter id check', () => {
  const { isValidChecklistTemplate, OP_CHECKLIST_DEFAULT, CHECKLIST_DEFAULT } = load();
  assert.strictEqual(isValidChecklistTemplate(OP_CHECKLIST_DEFAULT), true);
  assert.strictEqual(isValidChecklistTemplate(CHECKLIST_DEFAULT), true);
});
