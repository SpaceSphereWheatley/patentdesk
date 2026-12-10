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

// The scanner works on lines of text with regexes, not on parsed code: a `{`
// or `}` inside a comment or string in a catch body can hide or mis-read it.
// That is accepted; it is a guard against forgetting, not a parser.
const FN = '(?:async\\s+)?(?:function\\s*\\([^)]*\\)|\\([^)]*\\)\\s*=>|\\w+\\s*=>)';
const CATCH_RE = new RegExp(
  '(?:\\bcatch\\s*(?:\\([^)]*\\))?\\s*\\{([^{}]*)\\})' +                    // catch (e) { … }
  '|(?:\\.catch\\(\\s*' + FN + '\\s*\\{([^{}]*)\\}\\s*\\))' +                // .catch(function () { … })
  '|(?:\\.then\\(\\s*\\w+\\s*,\\s*' + FN + '\\s*\\{([^{}]*)\\}\\s*\\))' +    // .then(ok, function () { … })
  '|(?:\\.catch\\(\\s*(?:async\\s+)?(?:\\([^)]*\\)|\\w+)\\s*=>\\s*(?:null|undefined|void 0|-?\\d+|true|false|\'[^\']*\'|"[^"]*")\\s*\\))' + // .catch(() => null)
  '|(?:\\.catch\\(\\s*(\\w+)\\s*\\))', // .catch(noop)
  'g');
// A bare handler that is a real fallback action, not a way to ignore the error.
const CATCH_HANDLER_ALLOW = ['reportError', 'pick'];

// Empty catches in text: [{ line, commented }].
function findEmptyCatches(text) {
  const out = [];
  CATCH_RE.lastIndex = 0;
  let m;
  while ((m = CATCH_RE.exec(text))) {
    const line = text.slice(0, m.index).split('\n').length;
    if (m[4] !== undefined) { // .catch(identifier)
      if (!CATCH_HANDLER_ALLOW.includes(m[4])) out.push({ line, commented: false });
      continue;
    }
    const body = [m[1], m[2], m[3]].find((x) => x !== undefined);
    if (body === undefined) { out.push({ line, commented: false }); continue; } // expression body
    const code = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').trim();
    // Only `;`, a lone identifier or nothing counts as empty. A bare
    // return/continue/break is control flow (a decision), not silence.
    if (!/^;*\s*[\w$.]*\s*;*$/.test(code) || /^(?:return|continue|break)\b/.test(code)) continue;
    const comments = (body.match(/\/\*[\s\S]*?\*\/|\/\/.*$/gm) || []).join(' ');
    out.push({ line, commented: /[A-Za-zÆØÅæøå]{3,}/.test(comments) });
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

test('scanner also finds the quiet forms (expression bodies, bare handlers, .then rejection, stray tokens)', () => {
  const silent = [
    'p.catch(() => null);', 'p.catch(() => undefined);', 'p.catch(() => 0);', 'p.catch(e => false);',
    'p.catch(noop);', 'p.catch(Boolean);', 'p.catch(async () => {});', 'p.catch(async function () {});',
    'p.then(ok, function() {});', 'p.then(ok, (e) => {});',
    'try { a(); } catch (e) { ; }', 'try { a(); } catch (e) { e; }',
  ];
  for (const s of silent) assert.deepEqual(findEmptyCatches(s), [{ line: 1, commented: false }], s);
});

test('scanner does not flag handled catches or allow-listed handlers', () => {
  for (const s of ['p.catch(reportError);', 'p.catch(pick);', 'p.catch(() => fallback());', 'p.then(ok, function(e) { return 1; });',
    'try { a(); } catch (e) { handle(e); }']) assert.deepEqual(findEmptyCatches(s), [], s);
});

test('a comment must say something to count as a reason', () => {
  assert.deepEqual(findEmptyCatches('try { a(); } catch (e) { /**/ }'), [{ line: 1, commented: false }]);
  assert.deepEqual(findEmptyCatches('try { a(); } catch (e) { // }\n}'), [{ line: 1, commented: false }]);
  assert.deepEqual(findEmptyCatches('try { a(); } catch (e) { /* ok */ }'), [{ line: 1, commented: false }]);
  assert.deepEqual(findEmptyCatches('try { a(); } catch (e) { /* bruker avbrøt */ }'), [{ line: 1, commented: true }]);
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

// Console calls in src/ (warn, error, log, info): [{ text, line }], arguments
// found by counting parentheses, so a call split over several lines is seen.
function consoleCalls(text) {
  const out = [];
  const re = /console\.(?:warn|error|log|info|debug)\s*\(/g;
  let m;
  while ((m = re.exec(text))) {
    let depth = 1, i = re.lastIndex, q = null;
    for (; i < text.length && depth; i++) {
      const ch = text[i];
      if (q) { if (ch === '\\') i++; else if (ch === q) q = null; }
      else if (ch === '\'' || ch === '"' || ch === '`') q = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    out.push({ text: text.slice(re.lastIndex, i - 1), line: text.slice(0, m.index).split('\n').length });
  }
  return out;
}
// Leaks: a catch variable that is not used as `v.name`. Strings are blanked
// first, so words inside messages do not count.
const CATCH_VAR = /\b(e|e2|err|error|ex|exc)\b(?!\s*\.\s*name\b)(?!\s*&&\s*\1\s*\.\s*name\b)/;
function leakyConsoleCalls(text) {
  return consoleCalls(text).filter((c) => {
    const noStrings = c.text.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, '""');
    return CATCH_VAR.test(noStrings);
  }).map((c) => c.line);
}

test('log guard catches every way of logging stored text', () => {
  const bad = [
    "console.warn('PatentDesk: x', e)", "console.warn('PatentDesk: x', e2)", "console.warn('PatentDesk: x', err)",
    "console.warn('PatentDesk: x', e.message)", "console.warn('PatentDesk: x', e && e.stack)",
    "console.warn('PatentDesk: x ' + e)", "console.error('PatentDesk: x', e)", "console.log('x', e)",
    "console.warn(\n  'PatentDesk: x',\n  e\n)", "console.warn('PatentDesk: x', String(e))",
  ];
  for (const b of bad) assert.deepEqual(leakyConsoleCalls(b).length, 1, b);
  const good = [
    "console.warn('PatentDesk: x', e && e.name)", "console.warn('PatentDesk: x', e2 && e2.name)", "console.warn('PatentDesk: x', e.name)",
    "console.warn('PatentDesk: e is the error')", "console.log('PatentDesk: Schema på v' + V)",
    "console.warn(\n  'PatentDesk: x',\n  e && e.name\n)",
  ];
  for (const g of good) assert.deepEqual(leakyConsoleCalls(g), [], g);
});

test('no console call in src/ logs a caught error other than by name', () => {
  const offenders = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'src', 'js')).filter((x) => x.endsWith('.js'))) {
    for (const line of leakyConsoleCalls(fs.readFileSync(path.join(ROOT, 'src', 'js', f), 'utf8'))) offenders.push(f + ':' + line);
  }
  assert.deepEqual(offenders, [], 'log e && e.name, not the error object, message or stack (they may quote stored data)');
});

module.exports = { findEmptyCatches };
