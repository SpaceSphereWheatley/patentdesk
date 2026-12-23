'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HTML_PATH = path.join(__dirname, '..', 'PatentDesk.html');

// Extracts a top-level `function name(...) { ... }` block from PatentDesk.html
// by brace-counting from the `function name(` declaration.
function extractFunctionSource(html, name) {
  const re = new RegExp('function\\s+' + name + '\\s*\\(');
  const match = re.exec(html);
  if (!match) throw new Error('Function not found: ' + name);
  const start = match.index;
  const braceStart = html.indexOf('{', start);
  let depth = 0;
  let i = braceStart;
  for (; i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') {
      depth--;
      if (depth === 0) { i++; break; }
    }
  }
  return html.slice(start, i);
}

// Extracts a top-level `var name = ...;` declaration from PatentDesk.html.
function extractVarSource(html, name) {
  const re = new RegExp('var\\s+' + name + '\\s*=');
  const match = re.exec(html);
  if (!match) throw new Error('Var not found: ' + name);
  const start = match.index;
  const end = html.indexOf(';\n', start);
  if (end === -1) throw new Error('Unterminated var: ' + name);
  return html.slice(start, end + 1);
}

// Loads the named pure functions (and optional top-level vars / extra globals)
// from PatentDesk.html into a sandbox and returns them as callable JS values,
// so domain-logic tests don't need to spin up the full single-file app (DOM,
// IndexedDB, localStorage, etc).
// Felles typepredikater for sakstypene (src/js/04a-op-cases.js). De brukes av
// svært mange domenefunksjoner, så de lastes alltid med — med mindre testen
// laster dem selv eller stubber dem som globals.
const CORE_FUNCTIONS = ['isOpCase', 'isApplication', 'hasPriorityClaim', 'isPrioritySoft', 'isPriorityPastDue', 'opPhaseIndex', 'opPhase', 'opPhaseLabel',
  'isOpWorkPhase', 'isOpWaitPhase', 'opForwardAction',
  // OP-planen fra inndatoen: den anslåtte Avgjørelse-blokken inngår i belegget og tidslinjen
  'opProvisionalCases', 'opProvisionalCase', 'opPlanDates', 'opDueIsEstimate', 'opControlDeadlines',
  'normalizeOpPlan', '_opPlusDays', '_opPlusMonths', 'addMonthsClamped', 'isoLocalDate', 'addDaysLocal', 'opPlanDue',
  // bufferDaysFor kapper Ny-bufferen: aldri påbegynt mer enn 3 måneder før fristen
  'maxBufferFor', 'planEarliestStart', 'workWindowDays',
  // Sakene som teller i belegget: delt av computeBelegg og kurven per dag
  'beleggCountedCases',
  // Mothold kan være NPL (schema 13): typepredikatet og de små URL-/dato-
  // hjelperne brukes av mange motholdsfunksjoner (ensureSakDocs, OPS, AbS …)
  'docIsNpl', 'safeDocUrl', 'docExtUrl', 'capUrlText', 'isoDateOrEmpty',
  // schema 14: utgiver og relevante deler på NPL
  'capCiteText', 'partialDateRange', 'isValidDate', 'parseDate',
  // schema 15: ikke vurdert pga. formelle feil — inngår i alle effektive verdier
  'claimSkipSource', 'claimOwnsNoveltyDoc', 'normalizeClaimSkip'];
const CORE_VARS = ['TYPE_BUFFER_MAX', 'OP_PHASES', 'OP_PLAN_DEFAULTS', 'OP_PLAN_MAX', 'OP_MEETING_DAYS', 'OP_CONTROL_MONTHS',
  'URL_MAX_LEN', 'CITE_MAX_LEN', 'NB_MONTH_NAMES', 'CLAIM_SKIP_MARK'];

function loadFunctions(names, opts) {
  opts = opts || {};
  const vars = opts.vars || [];
  const globals = opts.globals || {};
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const extraFns = CORE_FUNCTIONS.filter((n) => names.indexOf(n) === -1 && !(n in globals));
  const extraVars = CORE_VARS.filter((n) => vars.indexOf(n) === -1 && !(n in globals));
  const sources = names.concat(extraFns).map((name) => extractFunctionSource(html, name))
    .concat(vars.concat(extraVars).map((name) => extractVarSource(html, name)));
  // console er med som standard (feil som bare rapporteres, kan testes); globals kan overstyre.
  const sandbox = Object.assign({ module: { exports: {} }, console }, globals);
  vm.createContext(sandbox);
  const exported = names.concat(vars);
  vm.runInContext(sources.join('\n') + '\nmodule.exports = { ' + exported.join(', ') + ' };', sandbox);
  return sandbox.module.exports;
}

module.exports = { extractFunctionSource, extractVarSource, loadFunctions };
