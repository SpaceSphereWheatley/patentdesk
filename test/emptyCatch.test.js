'use strict';
// Guard: a silent catch must be a decision. Every empty catch in src/ —
// `catch (e) {}` or a promise `.catch(function () {})` — must carry a comment
// saying why nothing is reported. Otherwise report it (console.warn with
// context) or route it to an existing error path.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const ROOT = path.join(__dirname, '..');

const CATCH_RE = /(?:\bcatch\s*(?:\([^)]*\))?\s*\{([^{}]*)\})|(?:\.catch\(\s*(?:function\s*\([^)]*\)|\([^)]*\)\s*=>|\w+\s*=>)\s*\{([^{}]*)\}\s*\))/g;

// Empty catches in text: [{ line, commented }].
function findEmptyCatches(text) {
  const out = [];
  CATCH_RE.lastIndex = 0;
  let m;
  while ((m = CATCH_RE.exec(text))) {
    const body = m[1] !== undefined ? m[1] : m[2];
    const code = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').trim();
    if (code) continue;
    out.push({ line: text.slice(0, m.index).split('\n').length, commented: body.trim() !== '' });
  }
  return out;
}

test('scanner finds empty catches in every form', () => {
  const src = [
    'try { a(); } catch (e) {}',
    'try { a(); } catch {}',
    'try { a(); } catch(e) { /* why */ }',
    'p.catch(function() {});',
    'p.catch(function (e) { // why\n});',
    'p.catch(() => {});',
    'p.catch(e => {});',
    'try { a(); } catch (e) { console.warn(e); }',
    'p.catch(function(e) { return null; });',
  ].join('\n');
  assert.deepEqual(findEmptyCatches(src), [
    { line: 1, commented: false },
    { line: 2, commented: false },
    { line: 3, commented: true },
    { line: 4, commented: false },
    { line: 5, commented: true },
    { line: 7, commented: false },
    { line: 8, commented: false },
  ]);
});

test('every empty catch in src/ has a comment saying why it is silent', () => {
  const files = fs.readdirSync(path.join(ROOT, 'src', 'js')).filter((f) => f.endsWith('.js'))
    .map((f) => 'src/js/' + f).concat(['src/index.html']);
  const silent = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const c of findEmptyCatches(text)) if (!c.commented) silent.push(f + ':' + c.line);
  }
  assert.deepEqual(silent, [],
    'Empty catch without a comment. Report the failure (console.warn with context) or add a comment saying why it is safe to ignore.');
});

// ── Reported (class b) failures keep their old result and warn ──────────────
function warnSpy() {
  const calls = [];
  return { calls, console: { warn: (...a) => calls.push(a) } };
}
function brokenStorage(raw) {
  return { getItem: () => raw, setItem: () => {}, removeItem: () => {} };
}

test('loadMedlesing: corrupt JSON still gives [] and warns', () => {
  const spy = warnSpy();
  const { loadMedlesing } = loadFunctions(['loadMedlesing'], {
    vars: ['MEDLESING_KEY'], globals: { localStorage: brokenStorage('{oops'), console: spy.console },
  });
  assert.equal(JSON.stringify(loadMedlesing()), '[]'); // array from the vm realm
  assert.equal(spy.calls.length, 1);
  assert.match(spy.calls[0][0], /^PatentDesk: /);
});

test('getChecklistTemplate: corrupt JSON still gives the default and warns', () => {
  const spy = warnSpy();
  const DEF = [{ id: 'x' }];
  const { getChecklistTemplate } = loadFunctions(['getChecklistTemplate'], {
    vars: ['CHECKLIST_KEY'], globals: { localStorage: brokenStorage('{oops'), console: spy.console, CHECKLIST_DEFAULT: DEF },
  });
  assert.equal(getChecklistTemplate(), DEF);
  assert.equal(spy.calls.length, 1);
  assert.match(spy.calls[0][0], /^PatentDesk: /);
});

test('getChecklistTemplate: a missing key is not a failure (no warning)', () => {
  const spy = warnSpy();
  const DEF = [{ id: 'x' }];
  const { getChecklistTemplate } = loadFunctions(['getChecklistTemplate'], {
    vars: ['CHECKLIST_KEY'], globals: { localStorage: brokenStorage(null), console: spy.console, CHECKLIST_DEFAULT: DEF },
  });
  assert.equal(getChecklistTemplate(), DEF);
  assert.equal(spy.calls.length, 0);
});

test('loadPlanRules: corrupt JSON still gives the defaults and warns', () => {
  const spy = warnSpy();
  const { loadPlanRules, normalizePlanRules } = loadFunctions(['loadPlanRules', 'normalizePlanRules'], {
    vars: ['PLAN_RULES_KEY', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX'], globals: { localStorage: brokenStorage('{oops'), console: spy.console },
  });
  assert.equal(JSON.stringify(loadPlanRules()), JSON.stringify(normalizePlanRules(null)));
  assert.equal(spy.calls.length, 1);
  assert.match(spy.calls[0][0], /^PatentDesk: /);
});

test('loadPlanRules: a missing key is not a failure (no warning)', () => {
  const spy = warnSpy();
  const { loadPlanRules } = loadFunctions(['loadPlanRules', 'normalizePlanRules'], {
    vars: ['PLAN_RULES_KEY', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX'], globals: { localStorage: brokenStorage(null), console: spy.console },
  });
  loadPlanRules();
  assert.equal(spy.calls.length, 0);
});

// The JSON SyntaxError message can quote the stored text (case numbers, names,
// file names). Warnings log only the error name, never the input.
test('warnings never contain the corrupt input', () => {
  const SECRET = 'NO 20261234 Hemmelig'; // V8 quotes short invalid input in the message
  const loaders = [
    ['loadMedlesing', ['MEDLESING_KEY'], {}],
    ['getChecklistTemplate', ['CHECKLIST_KEY'], { CHECKLIST_DEFAULT: [] }],
    ['loadPlanRules', ['PLAN_RULES_KEY', 'PLAN_RULES_DEFAULTS', 'PLAN_POSTPONE_MAX'], {}, ['normalizePlanRules']],
  ];
  for (const [name, vars, extra, more] of loaders) {
    const spy = warnSpy();
    const fns = loadFunctions([name].concat(more || []), {
      vars, globals: Object.assign({ localStorage: brokenStorage(SECRET), console: spy.console }, extra),
    });
    fns[name]();
    assert.equal(spy.calls.length, 1, name);
    const text = spy.calls[0].map((a) => (a instanceof Error || (a && a.message) ? String(a.message) + String(a.stack) : String(a))).join(' ');
    assert.ok(!/20261234|Hemmelig/.test(text), name + ' leaks the input: ' + text);
    assert.equal(spy.calls[0][1], 'SyntaxError', name);
  }
});

test('every new PatentDesk warning in a catch logs only the error name', () => {
  const offenders = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'src', 'js')).filter((x) => x.endsWith('.js'))) {
    fs.readFileSync(path.join(ROOT, 'src', 'js', f), 'utf8').split('\n').forEach((l, i) => {
      // The migration warning keeps the whole error: it comes from code, not from stored text.
      if (/console\.warn\('PatentDesk: /.test(l) && !/Migrasjon v/.test(l) && /, e2?\)/.test(l)) offenders.push(f + ':' + (i + 1));
    });
  }
  assert.deepEqual(offenders, [], 'log e && e.name, not the error object (it may quote stored data)');
});

module.exports = { findEmptyCatches };
