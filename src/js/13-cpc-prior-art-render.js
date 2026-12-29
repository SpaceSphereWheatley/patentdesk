// ── CPC-UI ─────────────────────────────────────────
function _cpcSetBanner(html) {
  var banner = document.getElementById('cpc-load-banner');
  if (banner) banner.innerHTML = html;
}

function _cpcSetLoaded() {
  _cpcSetBanner(
    '<span class="cpc-banner-loaded">✓ ' + _cpcKeys.length.toLocaleString('no') + ' klasser lastet</span>' +
    '<button class="cpc-load-banner-btn cpc-load-banner-btn-ml" id="btn-cpc-reload">Last inn på nytt</button>'
  );
  var rb = document.getElementById('btn-cpc-reload');
  if (rb) rb.addEventListener('click', function() { document.getElementById('cpc-file-input').click(); });
  _cpcUpdateSettingsStatus();
}

var CPC_NOTICE_DISMISSED_KEY = 'pt_cpc_notice_dismissed';

// Banneret på Oversikt vises mens CPC-databasen mangler, til du lukker det.
// Innlasting ligger fortsatt i Innstillinger. Ren funksjon — se test/cpcNotice.test.js.
function shouldShowCpcNotice(loaded, dismissed) {
  return !loaded && !dismissed;
}

function _cpcShowNotice() {
  var notice = document.getElementById('cpc-home-notice');
  if (!notice) return;
  if (!shouldShowCpcNotice(false, _lsGet(CPC_NOTICE_DISMISSED_KEY) === '1')) { notice.style.display = 'none'; return; }
  notice.className = 'cpc-home-notice';
  notice.innerHTML =
    '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" class="cpc-notice-icon">' +
      '<circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.2"/>' +
      '<line x1="8" y1="5" x2="8" y2="9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="8" cy="11.5" r="0.8" fill="currentColor"/>' +
    '</svg>' +
    '<span>CPC-databasen er ikke lastet. Autofullfør for klasser er ikke tilgjengelig.</span>' +
    '<button class="cpc-load-banner-btn" id="btn-cpc-notice-load">Last inn</button>' +
    '<button type="button" class="cpc-notice-dismiss" id="btn-cpc-notice-dismiss" title="Skjul — CPC-databasen lastes inn under Innstillinger → Saksbehandling" aria-label="Skjul varselet">' +
      '<svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg></button>';
  notice.style.display = 'flex';
  document.getElementById('btn-cpc-notice-dismiss').addEventListener('click', function() {
    _lsSet(CPC_NOTICE_DISMISSED_KEY, '1');
    _cpcHideNotice();
  });
  document.getElementById('btn-cpc-notice-load').addEventListener('click', function() {
    document.getElementById('cpc-file-input').click();
  });
}

function _cpcHideNotice() {
  var notice = document.getElementById('cpc-home-notice');
  if (notice) notice.style.display = 'none';
}

function _cpcCheckFirstTime() {
  if (!localStorage.getItem(ONBOARDING_KEY)) {
    openBackdrop('onboarding-backdrop');
  } else {
    _cpcShowNotice();
  }
}

function _cpcUpdateSettingsStatus() {
  var el = document.getElementById('settings-cpc-status');
  if (!el) return;
  if (_cpcDb && _cpcKeys) {
    el.textContent = '✓ ' + _cpcKeys.length.toLocaleString('no') + ' klasser lastet';
    el.style.color = 'var(--color-ok)';
  } else {
    el.textContent = 'Ikke lastet — velg cpc_v2.json';
    el.style.color = '';
  }
}

// Nullstiller CPC-databasen helt: minne, IndexedDB og UI
function _cpcResetState() {
  _cpcDb = null;
  _cpcKeys = null;
  _cpcIndex = null;
  try { indexedDB.deleteDatabase(_CPC_DB_NAME); } catch(e) { /* beste forsøk */ }
  _cpcSetBanner(
    '<span class="cpc-banner-text">Autofullfør ikke tilgjengelig</span>' +
    '<button class="cpc-load-banner-btn" id="btn-cpc-load">Last inn</button>'
  );
  _initCpcLoadButton();
  _cpcUpdateSettingsStatus();
  _cpcHideNotice();
}

// ── CPC-klasser: velg, sorter, flytt ───────────────
// Rekkefølgen er rekkefølgen i data.classes; ingenting nytt lagres.
// Rene funksjoner — se test/cpcOrder.test.js.

// Slik koden vises: mellomrom etter underklassen («B63B35/00» → «B63B 35/00»).
// Lagres og kopieres uten mellomrom. En kode med en annen form vises som lagret.
function cpcDisplayCode(code) {
  var raw = String(code == null ? '' : code);
  var m = /^([A-HY]\d{2}[A-Z])(\d{1,4}\/\d+)$/.exec(raw.replace(/\s+/g, '').toUpperCase());
  return m ? m[1] + ' ' + m[2] : raw;
}

// «H04L 9/0819» → deler som kan sammenlignes. null når koden ikke kan leses.
function cpcParse(code) {
  var s = String(code == null ? '' : code).replace(/\s+/g, '').toUpperCase();
  var m = /^([A-HY])(\d{2})?([A-Z])?(?:(\d{1,4})(?:\/(\d+))?)?$/.exec(s);
  if (!m) return null;
  return { sec: m[1], cls: m[2] ? +m[2] : -1, sub: m[3] || '',
           main: m[4] ? +m[4] : -1, subg: m[5] == null ? null : m[5] };
}

// Undergruppen er en desimalbrøk: 02 < 021 < 03 < 1. Ingen undergruppe først.
function _cpcSubgCompare(a, b) {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  var n = Math.max(a.length, b.length);
  while (a.length < n) a += '0';
  while (b.length < n) b += '0';
  return a < b ? -1 : a > b ? 1 : 0;
}

function cpcCompare(a, b) {
  var pa = cpcParse(a), pb = cpcParse(b);
  if (!pa || !pb) {
    if (pa) return -1;
    if (pb) return 1;
    var sa = String(a || '').toUpperCase(), sb = String(b || '').toUpperCase();
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }
  if (pa.sec !== pb.sec) return pa.sec < pb.sec ? -1 : 1;
  if (pa.cls !== pb.cls) return pa.cls - pb.cls;
  if (pa.sub !== pb.sub) return pa.sub < pb.sub ? -1 : 1;
  if (pa.main !== pb.main) return pa.main - pb.main;
  return _cpcSubgCompare(pa.subg, pb.subg);
}

// I/A-merket som gjelder: bare valgte («I bruk») klasser har et merke. Uten
// lagret merke (eldre data) er en valgt klasse I. Et merke på en uvalgt klasse
// ligger sovende og kommer tilbake når den krysses av igjen.
function cpcClassRole(cls) {
  if (!cls || !cls.inUse) return null;
  return cls.role === 'A' ? 'A' : 'I';
}

// Notatet på en klasse: én linje, trimmet, maks 500 tegn (= maxlength på
// notatfeltet i cpcRowHtml; test/cpcRoleNote.test.js holder dem like). Tomt = ingen notat.
function cpcCleanNote(note) {
  return String(note == null ? '' : note).replace(/\s+/g, ' ').trim().slice(0, 500);
}

// Ny liste: valgte I-klasser, så valgte A-klasser, så uvalgte; hver gruppe i
// CPC-rekkefølge. Like koder beholder rekkefølgen.
function cpcSortClasses(arr) {
  function group(c) { var r = cpcClassRole(c); return r === 'I' ? 0 : r === 'A' ? 1 : 2; }
  return (arr || []).map(function(c, i) { return { c: c, i: i, g: group(c) }; })
    .sort(function(x, y) { return (x.g - y.g) || cpcCompare(x.c.code, y.c.code) || (x.i - y.i); })
    .map(function(x) { return x.c; });
}

// Er anc en overordnet klasse til code? hierFn(code) gir databasens kjede
// (_cpcHierarchy) når den er lastet. Uten den: underklassen er forelder til
// alle gruppene sine, og x/00 til undergruppene i hovedgruppen.
function cpcIsAncestor(anc, code, hierFn) {
  var a = cpcParse(anc), c = cpcParse(code);
  if (!a || !c) return false;
  var flatA = String(anc).replace(/\s+/g, '').toUpperCase();
  var flatC = String(code).replace(/\s+/g, '').toUpperCase();
  if (flatA === flatC) return false;
  // Ulik seksjon, klasse eller underklasse: aldri forelder (og spar oppslaget).
  if (a.sec !== c.sec || a.cls !== c.cls || a.sub !== c.sub) return false;
  if (hierFn) {
    var chain = hierFn(flatC) || [];
    for (var i = 0; i < chain.length - 1; i++) if (chain[i].code === flatA) return true;
  }
  if (a.sec !== c.sec || a.cls !== c.cls || a.sub !== c.sub) return false;
  if (a.cls < 0 || !a.sub) return false;
  if (a.main < 0) return c.main >= 0;
  return a.main === c.main && (a.subg == null || /^0+$/.test(a.subg)) &&
    c.subg != null && !/^0+$/.test(c.subg);
}

// Innrykk per rad: antall overordnede klasser i blokken over raden.
// groups (valgfri): gruppen per rad (I, A, uvalgt) — innrykk bare innenfor en gruppe.
function cpcIndentLevels(list, hierFn, groups) {
  var stack = [];
  // Databasens kjede slås opp én gang per kode (oppslaget går gjennom 253K nøkler).
  if (hierFn) {
    var inner = hierFn, memo = Object.create(null);
    hierFn = function(code) { return code in memo ? memo[code] : (memo[code] = inner(code)); };
  }
  return (list || []).map(function(code, i) {
    if (groups && i > 0 && groups[i] !== groups[i - 1]) stack = [];
    while (stack.length && !cpcIsAncestor(stack[stack.length - 1], code, hierFn)) stack.pop();
    var depth = stack.length;
    stack.push(code);
    return depth;
  });
}

// Det kopiknappene tar med. scope: 'all' (alle klasser), 'selected' (bare de
// «I bruk»; ingen valgte gir tom liste) eller 'one' (raden med indeks idx).
function cpcCopyList(arr, scope, idx) {
  arr = arr || [];
  if (scope === 'one') return arr[idx] ? [arr[idx]] : [];
  var list = arr.filter(function(c) { return c && (scope !== 'selected' || c.inUse); });
  // Alltid i CPC-rekkefølge, uansett hvordan eieren har sortert listen eller satt I/A.
  return list.map(function(c, i) { return { c: c, i: i }; })
    .sort(function(x, y) { return cpcCompare(x.c.code, y.c.code) || (x.i - y.i); })
    .map(function(x) { return x.c; });
}

// kind 'rough': fire tegn (H04L); 'low': hovedgruppe + /low; 'full': hele koden
// (H04L9/0819). Deduplisert.
function cpcCopyText(list, kind) {
  var seen = {};
  return (list || []).reduce(function(acc, cls) {
    var code = String((cls && cls.code) || '').replace(/\s+/g, '').toUpperCase();
    var part = kind === 'full' ? code : kind === 'rough' ? code.slice(0, 4) : (code.split('/')[0] ? code.split('/')[0] + '/low' : '');
    if (part && !seen[part]) { seen[part] = true; acc.push(part); }
    return acc;
  }, []).join(', ');
}

// Ny liste med klassen flyttet fra from til to, eller null når ingenting skjer.
function cpcMoveClass(arr, from, to) {
  arr = arr || [];
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return null;
  var out = arr.slice();
  var item = out.splice(from, 1)[0];
  out.splice(to, 0, item);
  return out;
}

// Dra og slipp: innsettingsplass pos (0..n, før rad pos) → endelig indeks.
function cpcInsertToIndex(from, pos) {
  return pos > from ? pos - 1 : pos;
}

function renderSakClasses(data) {
  var el = document.getElementById('sak-classes-list');
  var arr = data.classes || [];
  if (!arr.length) {
    el.innerHTML = '<button type="button" class="sak-empty-action" id="btn-cpc-empty-add">' +
      '<svg class="ti" aria-hidden="true"><use href="#ti-plus"/></svg> Ingen klasser lagt til — legg til den første</button>';
    el.classList.remove('sak-classes-tree');
    var emptySortBtn = document.getElementById('btn-sort-classes');
    if (emptySortBtn) emptySortBtn.hidden = true;
    return;
  }
  var movable = arr.length > 1;
  var depths = cpcIndentLevels(arr.map(function(c) { return c.code; }), _cpcDb ? _cpcHierarchy : null,
    arr.map(cpcClassRole));
  el.classList.toggle('sak-classes-tree', depths.some(function(d) { return d > 0; }));
  el.innerHTML = arr.map(function(cls, i) {
    var desc = (_cpcDb && _cpcDb[cls.code]) ? _cpcDb[cls.code].t : '';
    return cpcRowHtml(cls, i, desc, cpcTooltipHtml(cls.code, 2), { movable: movable, depth: depths[i], readOnly: isReadOnlyTab() });
  }).join('');
  var sortBtn = document.getElementById('btn-sort-classes');
  if (sortBtn) sortBtn.hidden = !movable;
}

// Hierarki-tooltipen for en CPC-klasse, eller '' når databasen ikke er lastet
// eller klassen ikke finnes. minRows: hvor mange nivåer som må til før den
// vises (sakens klasser viser beskrivelsen i raden, så der trengs to).
function cpcTooltipHtml(code, minRows) {
  if (!_cpcDb || !_cpcDb[code]) return '';
  var hier = _cpcHierarchy(code);
  if (hier.length < (minRows || 1)) return '';
  var rows = hier.map(function(item) {
    var isCurrent = item.code === code;
    var dots = '';
    for (var d = 0; d <= item.indent; d++) dots += (d > 0 ? ' ●' : '●');
    var sep = isCurrent && hier.length > 1 ? '<div class="sak-class-tooltip-sep"></div>' : '';
    return sep + '<div class="sak-class-tooltip-row">' +
      '<span class="sak-class-tooltip-dots">' + dots + '</span>' +
      '<span class="sak-class-tooltip-code">' + esc(cpcDisplayCode(item.code)) + '</span>' +
      '<span class="sak-class-tooltip-desc' + (isCurrent ? ' is-current' : '') + '">' + esc(item.entry.t) + '</span>' +
    '</div>';
  }).join('');
  return '<div class="sak-class-tooltip" role="tooltip">' +
    '<div class="sak-class-tooltip-title">Hierarki</div>' +
    rows +
  '</div>';
}

// Raden ligger i et rutenett med fire faste kolonner. Beskrivelsen ble
// tidligere bare skrevet ut når den fantes, og da gled slettekrysset inn i dens
// plass. Kolonnen skrives derfor alltid — og når CPC-databasen ikke er lastet
// sier den det, i stedet for å stå tom og se ut som en mangel ved klassen.
// Ren funksjon — se test/sakRender.test.js.
// opts.movable: gi raden et grep (dra, eller Alt + ↑/↓); opts.depth: innrykk;
// opts.readOnly: notatfeltet låses (fane som bare kan lese).
function cpcRowHtml(cls, i, desc, tooltipHtml, opts) {
  opts = opts || {};
  var depth = Math.min(4, Math.max(0, opts.depth || 0));
  var descHtml = desc
    ? '<span class="sak-class-desc">' + esc(desc) + '</span>'
    : '<span class="sak-class-desc sak-class-desc-missing">beskrivelse ikke tilgjengelig</span>';
  var role = cpcClassRole(cls);
  var roleHtml = role
    ? '<button type="button" class="sak-class-role sak-class-role-' + role.toLowerCase() + '" data-idx="' + i + '" data-feature="cpc-role"' +
      ' title="' + (role === 'I' ? 'I: oppfinnelsesinformasjon — klikk for A' : 'A: tilleggsinformasjon — klikk for I') + '"' +
      ' aria-label="' + (role === 'I' ? 'Merket I, bytt til A' : 'Merket A, bytt til I') + '">' + role + '</button>'
    : '<span class="sak-class-role-slot"></span>';
  var note = typeof cls.note === 'string' ? cpcCleanNote(cls.note) : '';
  var grip = opts.movable
    ? '<button type="button" class="sak-class-grip" draggable="true" data-feature="cpc-move" data-idx="' + i + '"' +
      ' title="Dra, eller Alt + ↑/↓ for å flytte" aria-label="Flytt klasse ' + esc(cpcDisplayCode(cls.code)) + '">' +
      '<svg class="ti" aria-hidden="true"><use href="#ti-grip-vertical"/></svg></button>'
    : '';
  return '<div class="sak-class-row' + (opts.movable ? ' sak-class-row-movable' : '') +
    (depth ? ' sak-class-depth-' + depth : '') + '" data-idx="' + i + '">' +
    (tooltipHtml || '') + grip +
    '<label class="sak-class-inuse-label" title="I bruk">' +
      '<input type="checkbox" class="sak-class-inuse-cb" data-idx="' + i + '"' + (cls.inUse ? ' checked' : '') + '  data-feature="cpc-in-use"/>' +
    '</label>' +
    roleHtml +
    '<button type="button" class="sak-class-tag' + (cls.inUse ? ' sak-class-tag-active' : '') + '" data-idx="' + i + '" data-kind="full" data-feature="cpc-copy-one-full"' +
      ' title="Klikk for å kopiere ' + esc(cpcCopyText([cls], 'full')) + '" aria-label="Kopier klasse ' + esc(cpcDisplayCode(cls.code)) + '">' +
      (depth ? '<span class="sak-class-dot" aria-hidden="true"></span>' : '') + esc(cpcDisplayCode(cls.code)) + '</button>' +
    descHtml +
    '<input type="text" class="sak-class-note-input" data-idx="' + i + '" maxlength="500"' +
      ' placeholder="Notat" aria-label="Notat til klasse ' + esc(cpcDisplayCode(cls.code)) + '"' +
      ' value="' + esc(note) + '" title="' + esc(note) + '"' + (opts.readOnly ? ' readonly' : '') + '/>' +
    '<span class="sak-class-actions">' +
      '<button type="button" class="btn-icon btn-sak-class-copy" data-idx="' + i + '" data-kind="rough" data-feature="cpc-copy-one-rough"' +
        ' title="Kopier grovklasse ' + esc(cpcCopyText([cls], 'rough')) + '" aria-label="Kopier grovklasse for ' + esc(cpcDisplayCode(cls.code)) + '">' +
        esc(cpcCopyText([cls], 'rough')) + '</button>' +
      '<button type="button" class="btn-icon btn-sak-class-copy" data-idx="' + i + '" data-kind="low" data-feature="cpc-copy-one-low"' +
        ' title="Kopier hovedgruppe ' + esc(cpcCopyText([cls], 'low')) + '" aria-label="Kopier hovedgruppe for ' + esc(cpcDisplayCode(cls.code)) + '">' +
        esc(cpcCopyText([cls], 'low')) + '</button>' +
      '<button class="btn-icon btn-sak-class-del" data-idx="' + i + '" title="Fjern" aria-label="Fjern klasse"><svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg></button>' +
    '</span>' +
  '</div>';
}

function triButtonClass(val, isFormal) {
  // For formal: true = negativ (feil finnes), false/null = positiv/nøytral
  if (isFormal) {
    if (val === true)  return 'sak-tri-btn sak-tri-btn-no';
    if (val === false) return 'sak-tri-btn sak-tri-btn-ok';
    return 'sak-tri-btn sak-tri-btn-null';
  }
  if (val === true)  return 'sak-tri-btn sak-tri-btn-ok';
  if (val === false) return 'sak-tri-btn sak-tri-btn-no';
  return 'sak-tri-btn sak-tri-btn-null';
}

function claimRowClass(c) {
  if (c.novelty === true && c.inventive === true && c.formal === true)  return 'claim-row-formal';
  if (c.novelty === true && c.inventive === true)                        return 'claim-row-ok';
  if (c.novelty === false || c.inventive === false)                      return 'claim-row-no';
  return '';
}

// Prikken i kravtreet viser det samme svaret som kravtabellen: ett nei er nok
// til rødt, og kravet er uvurdert til begge er satt. «i.v.» har sin egen ring.
// Rene funksjoner — se test/claimTree.test.js og docs/claims.md.
function claimDotClass(c, claims) {
  if (claimSkipSource(claims, c) !== null) return 'kt-dot-skip';
  var n = effectiveClaimValue(claims, c, 'novelty');
  var i = effectiveClaimValue(claims, c, 'inventive');
  if (n === false || i === false) return 'kt-dot-no';
  if (n !== true || i !== true) return 'kt-dot-null';
  return c.formal === true ? 'kt-dot-formal' : 'kt-dot-ok';
}

// Merket for formelle feil, bare der prikken ikke alt sier det (rød og grå).
function claimTreeFormalMark(c, claims) {
  var dot = claimDotClass(c, claims);
  return c.formal === true && (dot === 'kt-dot-no' || dot === 'kt-dot-null');
}

// Statusen i ord, til verktøytips og skjermleser.
function claimTreeText(c, claims) {
  var types = formalTypesText(activeFormalTypes(c));
  var formal = 'formelle feil' + (types ? ' (' + types + ')' : '');
  var dot = claimDotClass(c, claims);
  if (dot === 'kt-dot-skip') return 'Krav ' + c.num + ': ikke vurdert pga. ' + formal;
  var n = effectiveClaimValue(claims, c, 'novelty');
  var txt = 'nyhet og oppfinnelseshøyde';
  if (dot === 'kt-dot-null') txt = 'ikke ferdig vurdert';
  else if (dot === 'kt-dot-no') txt = n === false ? 'mangler nyhet' : 'mangler oppfinnelseshøyde';
  return 'Krav ' + c.num + ': ' + txt + (c.formal === true ? ', ' + formal : '');
}

var _ktCollapsed = {};

function ktGroupClass(c, claims) {
  var dot = claimDotClass(c, claims);
  if (dot === 'kt-dot-ok')     return 'kt-group kt-group-ok';
  if (dot === 'kt-dot-no')     return 'kt-group kt-group-no';
  if (dot === 'kt-dot-formal') return 'kt-group kt-group-formal';
  if (dot === 'kt-dot-skip')   return 'kt-group kt-group-skip';
  return 'kt-group kt-group-null';
}

function renderSakClaimsTree(data, activeClaim) {
  var el = document.getElementById('sak-claims-tree');
  if (!el) return;
  if (!data.numClaims || data.numClaims < 1) {
    el.innerHTML = '<div class="kt-empty">\u2014</div>';
    return;
  }
  function dotHtml(c) {
    return '<div class="kt-dot ' + claimDotClass(c, data.claims) + '" role="img" aria-label="' + esc(claimTreeText(c, data.claims)) + '"></div>';
  }
  function markHtml(c) {
    return claimTreeFormalMark(c, data.claims) ? '<span class="kt-formal-mark" aria-hidden="true"></span>' : '';
  }
  function titleAttr(c) { return ' title="' + esc(claimTreeText(c, data.claims)) + '"'; }
  function kids(num) { return data.claims.filter(function(c) { return c.dep === num; }); }
  function renderChildren(parentNum, depth, isCollapsed) {
    var children = kids(parentNum);
    if (!children.length) return '';
    var rows = children.map(function(c) {
      var childActive = c.num === activeClaim ? ' kt-active' : '';
      var childTag = c.label ? '<span class="kt-tag-chip">' + esc(c.label) + '</span>' : '';
      var indent = 'padding-left:' + (10 + depth * 12) + 'px';
      var row = '<div class="kt-child-row' + childActive + '" data-kt-num=\"' + esc(c.num) + '\" style="' + indent + '"' + titleAttr(c) + '>' +
        '<span class="kt-connector">&#9492;</span>' +
        dotHtml(c) +
        '<span class="kt-lbl">' + esc(c.num) + '</span>' + markHtml(c) + childTag +
      '</div>';
      return row + renderChildren(c.num, depth + 1, false);
    }).join('');
    return '<div class="kt-group-children"' + (isCollapsed ? ' style="display:none"' : '') + '>' + rows + '</div>';
  }
  var roots = data.claims.filter(function(c) { return !c.dep; });
  var groups = roots.map(function(root) {
    var hasKids = kids(root.num).length > 0;
    var isCollapsed = !!_ktCollapsed[root.num];
    var tagHtml = root.label ? '<span class="kt-tag-chip">' + esc(root.label) + '</span>' : '';
    var chevHtml = hasKids
      ? '<span class="kt-group-chevron' + (isCollapsed ? '' : ' kt-open') + '">&#9658;</span>'
      : '<span class="kt-group-chevron" style="opacity:0;pointer-events:none">&#9658;</span>';
    var headerActive = root.num === activeClaim ? ' kt-active' : '';
    var header = '<div class="kt-group-header' + headerActive + '" data-kt-num=\"' + esc(root.num) + '\" data-kt-toggle=\"' + esc(root.num) + '\"' + titleAttr(root) + '>' +
      chevHtml +
      dotHtml(root) +
      '<span class="kt-lbl">' + esc(root.num) + '</span>' + markHtml(root) + tagHtml +
    '</div>';
    var childrenHtml = renderChildren(root.num, 1, isCollapsed);
    return '<div class="' + ktGroupClass(root, data.claims) + '">' + header + childrenHtml + '</div>';
  }).join('');
  el.innerHTML = '<div class="kt-outer">' + groups + '</div>';
}

var _sakActiveClaimNum = null;
// Åpen mothold-velger i kravstabellen: { claimNum, field } eller null
var _sakOpenDocPop = null;

// Nyhet- og oppfinnelseshøyde-knappene til ett krav, med arv fra overordnet
// krav og låsing når nyhet mangler. Felles for kravtabellen og kravpanelet på
// fanen Dokumenter, så begge viser og endrer det samme på samme måte.
function claimTriButtons(claims, c) {
  var effNovelty   = effectiveClaimValue(claims, c, 'novelty');
  var effInventive = effectiveClaimValue(claims, c, 'inventive');
  var noveltyIsCascade   = c.novelty === null && effNovelty === true;
  var inventiveIsCascade = c.inventive === null && effInventive === true;

  // Knappene viser bare en glyf, så hver av dem må si hvilket krav og hvilken
  // kolonne den hører til — ellers leser en skjermleser sju like knapper.
  function ariaFor(field, val, isCascade, isLocked) {
    return ' aria-label="' + esc(triAriaLabel(c.num, field, val, isCascade, isLocked)) + '"';
  }

  // Ikke vurdert pga. formelle feil: begge viser «i.v.», og et klikk vurderer
  // kravet likevel (setClaimAssessment).
  var skipSrc = claimSkipSource(claims, c);
  if (skipSrc !== null) {
    var inh = skipSrc !== c.num;
    var why = inh ? 'Følger krav ' + skipSrc + ', som ikke er vurdert pga. formelle feil — klikk for å vurdere kravet likevel'
                  : 'Ikke vurdert pga. formelle feil — klikk for å vurdere kravet likevel';
    var skipBtn = function(field) {
      return '<button class="sak-tri-btn sak-tri-btn-skip' + (inh ? ' sak-tri-btn-skip-inherit' : '') + '" data-claim="' + esc(c.num) + '" data-field="' + field + '"' +
        ' title="' + esc(why) + '" aria-label="' + esc(triAriaLabel(c.num, field, null, false, false) + (inh ? ' (følger krav ' + skipSrc + ')' : ' pga. formelle feil')) + '"' +
        ' data-feature="claim-not-assessed">' + CLAIM_SKIP_MARK + '</button>';
    };
    return { novelty: skipBtn('novelty'), inventive: skipBtn('inventive'), effNovelty: null, effInventive: null };
  }

  // Nyhet-knapp
  var noveltyBtn;
  if (noveltyIsCascade) {
    noveltyBtn = '<button class="sak-tri-btn sak-tri-btn-cascade" data-claim=\"' + esc(c.num) + '\" data-field="novelty" title="Arvet fra overordnet krav"' + ariaFor('novelty', true, true, false) + ' data-feature="claim-novelty-inherited">' + triLabel(true, false) + '</button>';
  } else {
    noveltyBtn = '<button class="' + triButtonClass(c.novelty, false) + '" data-claim=\"' + esc(c.num) + '\" data-field="novelty"' + ariaFor('novelty', c.novelty, false, false) + ' data-feature="claim-novelty">' + triLabel(c.novelty, false) + '</button>';
  }

  // Oppfinnelseshøyde-knapp
  var inventiveLocked = effNovelty === false;
  var inventiveBtn;
  if (inventiveLocked) {
    inventiveBtn = '<button class="sak-tri-btn sak-tri-btn-no sak-tri-locked" disabled title="Låst: krav mangler nyhet"' + ariaFor('inventive', false, false, true) + '>' + triLabel(false, false) + '</button>';
  } else if (inventiveIsCascade) {
    inventiveBtn = '<button class="sak-tri-btn sak-tri-btn-cascade" data-claim=\"' + esc(c.num) + '\" data-field="inventive" title="Arvet fra overordnet krav"' + ariaFor('inventive', true, true, false) + ' data-feature="claim-inventive-inherited">' + triLabel(true, false) + '</button>';
  } else {
    inventiveBtn = '<button class="' + triButtonClass(c.inventive, false) + '" data-claim=\"' + esc(c.num) + '\" data-field="inventive"' + ariaFor('inventive', c.inventive, false, false) + ' data-feature="claim-inventive">' + triLabel(c.inventive, false) + '</button>';
  }

  return { novelty: noveltyBtn, inventive: inventiveBtn, effNovelty: effNovelty, effInventive: effInventive };
}

// Én kravrad. Trukket ut som egen funksjon slik at en endring kan tegne bare
// radene den faktisk påvirker, i stedet for å bytte ut hele tabellkroppen —
// det siste tok fokus og markørposisjon fra notat- og etikettfeltene.
function claimRowHtml(data, c) {
    var tri = claimTriButtons(data.claims, c);
    var effNovelty = tri.effNovelty, effInventive = tri.effInventive;
    var noveltyBtn = tri.novelty, inventiveBtn = tri.inventive;

    // Radklasse basert på effektive verdier
    var cEff = Object.assign({}, c, { novelty: effNovelty, inventive: effInventive });
    var rowCls = claimRowClass(cEff);
    var isIndependent = !c.dep;
    if (isIndependent) rowCls = (rowCls ? rowCls + ' ' : '') + 'claim-row-independent';
    if (c.num === _sakActiveClaimNum) rowCls = (rowCls ? rowCls + ' ' : '') + 'sak-claim-active-row';

    // Kravkobling: en underrad bare når saken er i en runde med endrede krav.
    // Uten den er raden nøyaktig som før.
    var kmRound = claimMappingRoundFor(data);
    var kmSub = '';
    if (kmRound) {
      var kmMap = claimMapping(c, kmRound);
      var kmState = kmMap ? 'km-' + kmMap.change : 'km-unset';
      kmSub = claimMappingRowHtml(data, c, kmRound, kmMap, kmState, claimRowClass(cEff));
      rowCls = 'km-has-sub ' + kmState + (rowCls ? ' ' + rowCls : '');
    }

    // Dep input
    // Feltet og ↺ står i et rutenett med fast plass til knappen, så feltene
    // står likt på manuelle og automatiske rader.
    var depCell = '<span class="sak-dep-wrap"><input type="number" class="sak-dep-inp' + (c.depManual ? ' dep-manual' : '') + '" data-claim-dep=\"' + esc(c.num) + '\" min="1" placeholder="—" aria-label="' + esc(claimFieldAriaLabel(c.num, 'dep')) + '" value="' + (c.dep !== null ? c.dep : '') + '" />' +
      depResetHtml(c) + '</span>';

    // Kravnummeret er selv bryteren for selvstendig/uselvstendig: fet i
    // ramme = selvstendig, dempet = uselvstendig. Krav 1 kan ikke byttes.
    var numCell = '<button type="button" class="sak-num-tog' + (isIndependent ? ' is-indep' : '') + '" data-claim-dep-tog=\"' + esc(c.num) + '\"' +
      (c.num === 1 ? ' disabled' : '') +
      ' aria-label="' + esc(depToggleAriaLabel(c.num, isIndependent, c.depManual)) + '"' +
      ' title="' + esc(c.num === 1 ? 'Selvstendig' : isIndependent ? 'Selvstendig — klikk (eller S) for uselvstendig' : 'Uselvstendig — klikk (eller S) for selvstendig') + '" data-feature="claim-dependency-toggle">' +
      esc(c.num) + '</button>';

    // Label cell
    var labelCell = (c.num === _sakEditingLabelNum)
      ? '<input class="sak-tag-input" type="text" data-claim=\"' + esc(c.num) + '\" value="' + esc(c.label || '') + '" placeholder="Etikett…" aria-label="' + esc(claimFieldAriaLabel(c.num, 'label')) + '" />'
      : '<span class="sak-tag-display' + (!c.label ? ' sak-tag-empty' : '') + '" data-claim-label=\"' + esc(c.num) + '\"' +
        ' tabindex="0" role="button" aria-label="' + esc(claimLabelAriaLabel(c.num, c.label)) + '">' + esc(c.label || 'etikett') + '</span>';

    return '<tr' + (rowCls ? ' class="' + rowCls + '"' : '') + ' data-claim=\"' + esc(c.num) + '\">' +
      '<td class="sak-td-krav">' + numCell + '</td>' +
      '<td>' + labelCell + '</td>' +
      '<td class="sak-td-check sak-td-dep">' + depCell + '</td>' +
      '<td class="sak-td-check"><span class="claim-doc-wrap">' + noveltyBtn + claimDocChipHtml(data, c, 'novelty', effNovelty) + '</span></td>' +
      '<td class="sak-td-check"><span class="claim-doc-wrap">' + inventiveBtn + claimDocChipHtml(data, c, 'inventive', effNovelty) + '</span></td>' +
      '<td class="sak-td-check">' + claimFormalCellHtml(c, ' aria-label="' + esc(formalAriaLabel(c)) + '"', data.claims) + '</td>' +
      '<td class="sak-td-notes"><input class="sak-claim-note" type="text" data-claim=\"' + esc(c.num) + '\" value="' + esc(c.notes || '') + '" placeholder="Notat…" aria-label="' + esc(claimFieldAriaLabel(c.num, 'note')) + '" /></td>' +
    '</tr>' + kmSub;
}

// Runden kravene i den åpne saken kobles mot, eller null.
function claimMappingRoundFor(data) {
  if (typeof activeSakId === 'undefined' || !activeSakId || typeof cases === 'undefined') return null;
  var c = cases.find(function(x) { return x.id === activeSakId; });
  return c ? mappingRound(c, roundsOf(data)) : null;
}

// Kravet hvis opphavsfelt er åpent: { num, value, error } eller null
var _kmEditingOrigin = null;

var KM_P13_TITLE = 'Endringen har grunnlag i søknaden som innlevert (patentloven § 13)';

// Underraden med opphav, endret/uendret, forrige vurdering og § 13.
// All tekst som kan komme fra brukeren går gjennom esc.
function claimMappingRowHtml(data, c, round, m, stateCls, verdictCls) {
  var n = c.num;
  // Nummer går alltid gjennom esc, også om de er rare etter en import
  var nh = esc(n), rn = esc(round.n);
  var html = '<div class="km-line">';
  if (_kmEditingOrigin && _kmEditingOrigin.num === n) {
    var err = _kmEditingOrigin.error;
    html += '<input class="km-origin-inp' + (err ? ' km-inp-err' : '') + '" type="text" maxlength="200" data-claim-origin-inp="' + nh + '"' +
      ' value="' + esc(_kmEditingOrigin.value) + '" placeholder="f.eks. 1+4 eller ny"' +
      ' aria-label="Opphav i brev ' + rn + ', krav ' + nh + '"' + (err ? ' aria-invalid="true"' : '') + ' />' +
      (err ? '<span class="km-err" role="alert">' + esc(err) + '</span>' : '');
  } else if (!m) {
    var sameExists = Array.isArray(round.claims) && round.claims.some(function(x) { return x && x.num === n; });
    html += '<span class="km-ask">Fra hvilket krav i brev ' + rn + '?</span>' +
      (sameExists ? '<button type="button" class="km-quick" data-claim-quick="' + nh + '" data-quick="same" aria-label="Fra krav ' + nh + ' i brev ' + rn + ', krav ' + nh + '" data-feature="claim-origin-same">Krav ' + nh + '</button>' : '') +
      '<button type="button" class="km-quick" data-claim-quick="' + nh + '" data-quick="ny" aria-label="Nytt krav, krav ' + nh + '" data-feature="claim-origin-new">Nytt krav</button>' +
      '<button type="button" class="km-origin" data-claim-origin="' + nh + '" title="Skriv kravnumre, f.eks. 1+4 eller 2-3" aria-label="Annet opphav, krav ' + nh + '" data-feature="claim-origin">Annet…</button>';
  } else {
    html += '<button class="km-origin" data-claim-origin="' + nh + '" title="' + esc(claimOriginHint(c, round, data.docs || [])) + ' — klikk for å endre opphav" data-feature="claim-origin">' + esc(claimOriginLabel(m)) + '</button>';
  }
  if (m && !(_kmEditingOrigin && _kmEditingOrigin.num === n)) {
    if (m.origin.length === 1) {
      html += '<span class="km-seg" role="group" aria-label="Endring, krav ' + nh + '">' +
        '<button type="button" data-claim-change="' + nh + '" data-change="endret" aria-pressed="' + (m.change === 'endret') + '" data-feature="claim-change-changed">Endret</button>' +
        '<button type="button" data-claim-change="' + nh + '" data-change="uendret" aria-pressed="' + (m.change === 'uendret') + '" data-feature="claim-change-unchanged">Uendret</button>' +
        '</span>';
    } else if (m.origin.length > 1) {
      html += '<span class="km-chip km-chip-endret">Endret</span>';
    }
    var prev = claimPrevVerdictText(m, round, data.docs || []);
    if (prev) html += '<span class="km-prev" title="' + esc(prev) + '">' + esc(prev) + '</span>';
    if (m.change !== 'uendret') {
      var p13Cls = m.p13 === true ? 'sak-tri-btn-ok' : m.p13 === false ? 'sak-tri-btn-no' : 'sak-tri-btn-null';
      var p13Txt = m.p13 === true ? '§13 ✓' : m.p13 === false ? '§13 ✗ mangler grunnlag' : '§13 —';
      html += '<button type="button" class="sak-tri-btn ' + p13Cls + ' km-p13-btn" data-claim-p13="' + nh + '" title="' + KM_P13_TITLE + '"' +
        ' aria-label="§ 13-grunnlag, krav ' + nh + ': ' + p13Txt + '" data-feature="claim-p13">' + p13Txt + '</button>' +
        '<input class="km-basis" type="text" maxlength="' + CLAIM_MAPPING_BASIS_MAX + '" data-claim-basis="' + nh + '" value="' + esc(m.basis) + '"' +
        ' placeholder="Grunnlag (side, linje) …" aria-label="Grunnlag § 13, krav ' + nh + '" />';
    }
  }
  html += '</div>';
  return '<tr class="km-row ' + stateCls + (verdictCls ? ' ' + verdictCls : '') + '"><td colspan="7">' + html + '</td></tr>';
}

// Endres ett krav, arver alle krav som henger under det den nye verdien. Det er
// nøyaktig de radene som må tegnes på nytt. Ren funksjon — se
// test/sakRender.test.js.
function claimsAffectedBy(claims, claimNum) {
  var out = [claimNum], queue = [claimNum];
  while (queue.length) {
    var cur = queue.shift();
    (claims || []).forEach(function(c) {
      if (c.dep === cur && out.indexOf(c.num) === -1) { out.push(c.num); queue.push(c.num); }
    });
  }
  return out.sort(function(a, b) { return a - b; });
}

// Uten krav er det ingenting å vise i tabellen: tomtilstanden tar over.
function claimsTableShown(data) {
  return !!(data && data.numClaims && data.numClaims >= 1);
}

function renderSakClaimsTable(data) {
  var tbody = document.getElementById('sak-claims-tbody');
  var shown = claimsTableShown(data);
  var wrap = document.querySelector('#view-sak .krav-wrap');
  var empty = document.getElementById('sak-claims-empty');
  if (wrap) wrap.hidden = !shown;
  if (empty) empty.hidden = shown;
  if (!shown) {
    tbody.innerHTML = '';
    renderKmTools(data);
    renderSakClaimsTree(data, null);
    return;
  }
  tbody.innerHTML = data.claims.map(function(c) { return claimRowHtml(data, c); }).join('');
  renderKmTools(data);
  renderSakClaimsTree(data, _sakActiveClaimNum);
  positionDocPop();
}

// «Samme nummer for resten»: vises bare når minst ett krav kan fylles ut.
function renderKmTools(data) {
  var el = document.getElementById('km-tools');
  if (!el) return;
  var round = claimsTableShown(data) ? claimMappingRoundFor(data) : null;
  el.hidden = !round || !applySameNumberRest(data.claims, round, data.docs || []).count;
}

// Bytter ut de oppgitte radene uten å røre resten av tabellen. Feltet som har
// fokus beholder det, med markøren der den sto.
function renderClaimRows(data, claimNums) {
  var tbody = document.getElementById('sak-claims-tbody');
  if (!tbody || !data.numClaims) { renderSakClaimsTable(data); return; }

  var active = document.activeElement;
  var keep = active && tbody.contains(active) && active.dataset && active.dataset.claim
    ? { claim: active.dataset.claim, field: active.dataset.field || null,
        cls: (active.className || '').split(' ')[0],
        start: active.selectionStart, end: active.selectionEnd }
    : null;

  claimNums.forEach(function(num) {
    var c  = data.claims.find(function(x) { return x.num === num; });
    var tr = tbody.querySelector('tr[data-claim="' + claimSelVal(num) + '"]');
    if (!c || !tr) return;
    var tmp = document.createElement('tbody');
    tmp.innerHTML = claimRowHtml(data, c);
    // Kravkoblingens underrad hører til raden og byttes sammen med den
    var sub = tr.nextElementSibling;
    if (sub && sub.classList.contains('km-row')) sub.parentNode.removeChild(sub);
    var frag = document.createDocumentFragment();
    while (tmp.firstChild) frag.appendChild(tmp.firstChild);
    tr.replaceWith(frag);
  });

  if (keep) {
    var sel = '[data-claim="' + claimSelVal(keep.claim) + '"]' + (keep.cls ? '.' + keep.cls : '') +
              (keep.field ? '[data-field="' + keep.field + '"]' : '');
    var again = tbody.querySelector(sel);
    if (again) {
      again.focus();
      if (again.setSelectionRange && keep.start !== null && keep.start !== undefined) {
        try { again.setSelectionRange(keep.start, keep.end); } catch(e) { /* bare markeringen */ }
      }
    }
  }

  renderKmTools(data);
  renderSakClaimsTree(data, _sakActiveClaimNum);
  positionDocPop();
}


// ── Mothold: render ────────────────────────────────
function renderSakDocs(data) {
  var el = document.getElementById('sak-docs-mothold');
  if (!el) return;
  var docs = data.docs || [];
  var view = loadMhView();
  syncMhViewControls(view);
  syncMhAbsExport(docs);

  // Advarselen om uvurderte krav hører til hele seksjonen, ikke til én rad.
  var warn = document.getElementById('sak-gr-warn');
  if (warn) {
    var unassessed = (data.claims || []).filter(function(c) {
      return !claimAssessed(data.claims, c);
    }).map(function(c) { return c.num; });
    if (docs.length && unassessed.length) {
      warn.textContent = 'Krav ' + formatClaimRanges(unassessed) + ' ikke ferdig vurdert';
      warn.style.display = '';
    } else {
      warn.style.display = 'none';
    }
  }

  if (!docs.length) {
    el.innerHTML = '<button type="button" class="sak-empty-action" id="btn-mh-empty-add">' +
      '<svg class="ti" aria-hidden="true"><use href="#ti-plus"/></svg> Ingen mothold lagt til — legg til det første</button>';
    return;
  }

  // Kategoriene utledes av kravsvurderingen (buildSearchReport).
  var rows = buildSearchReport(data.claims || [], docs);
  var app  = { filingDate: data.filingDate, priorityDate: data.priorityDate };
  var docsCase = cases.find(function(c) { return c.id === activeSakId; });
  var locked = docRemoveWithdraws(docsCase);
  var docRounds = visibleRounds(docsCase, roundsOf(data));
  // Rekkefølgen kan endres før første brev, og bare i Detaljer
  var movable = view !== 'report' && docs.length > 1 && docMoveAllowed(docsCase);
  el.classList.toggle('mh-list-movable', movable);
  if (view === 'report') { el.innerHTML = mhReportHtml(docs, rows, docRounds); return; }
  var cited = citationIndex();
  // Et mothold du står og skriver i, blir stående i redigering selv om det
  // nå har opplysninger — ellers ville feltet forsvinne under markøren.
  var act = document.activeElement;
  var focusRow = act && act.closest && act.closest('#sak-docs-mothold .mh-details');
  var focusIdx = focusRow ? parseInt(focusRow.dataset.idx, 10) : -1;

  el.innerHTML = docs.map(function(d, i) {
    var row  = rows[i];

    if (d.withdrawn) {
      return '<div class="mh-row mh-row-withdrawn" data-idx="' + i + '">' +
        '<span class="mh-id">' + (movable ? mhGripHtml(d, i) : '') + esc(d.id) + '</span>' +
        '<span class="mh-ref"><span class="mh-ref-struck">' + esc(d.ref || '—') + '</span></span>' +
        '<span class="mh-cats"><span class="mh-withdrawn-label">Ikke lenger relevant</span></span>' +
        '<span class="mh-flags"></span><span></span>' +
        '<button type="button" class="mh-restore" data-mh-restore="' + i + '"' +
          ' title="Gjør motholdet relevant igjen. Kravkoblingene må settes på nytt." data-feature="priorart-restore">Gjenopprett</button>' +
      '</div>';
    }

    _mhEditing[i] = mhEditStateOnRender(d, _mhEditing[i]);
    var editing = i === focusIdx || mhIsEditing(d, _mhEditing[i]);
    var isNpl = docIsNpl(d);
    return '<div class="mh-row' + (isNpl ? ' mh-row-npl' : '') + '" data-idx="' + i + '"' + (isNpl ? ' data-npl="1"' : '') + '>' +
      '<span class="mh-id">' + (movable ? mhGripHtml(d, i) : '') + esc(d.id) + '</span>' +
      '<span class="mh-ref">' +
        mhKindHtml(d, i) +
        (isNpl
          ? '<input class="mh-ref-inp" type="text" data-idx="' + i + '" value="' + esc(d.ref) + '" placeholder="Forfatter eller organisasjon" aria-label="Forfatter/organisasjon for ' + esc(d.id) + '" />'
          : '<input class="mh-ref-inp" type="text" data-idx="' + i + '" value="' + esc(d.ref) + '" placeholder="f.eks. WO 2020/123456 A1" aria-label="Publikasjonsnummer for ' + esc(d.id) + '" />') +
        mhExtLinkHtml(d) +
        (isNpl ? '' : mhOpsBtnHtml(d, i)) +
      '</span>' +
      '<span class="mh-cats">' + '<span class="mh-cited-slot" data-idx="' + i + '">' + mhCitedHtml(mhCitedFor(cited, d, activeSakId)) + '</span>' +
        mhRoundBadgeHtml(docRounds, d.id) + '<span class="mh-cat-slot">' + mhCatsHtml(d, row) + '</span></span>' +
      '<span class="mh-flags">' + mhFlagsHtml(d, i, app) + '</span>' +
      mhEditBtnHtml(d, i, editing) +
      '<button class="btn-icon btn-sak-class-del" data-mh-del="' + i + '" data-feature="priorart-delete"' +
        ' title="' + (locked ? 'Ikke lenger relevant – brev er sendt, motholdet beholder nummeret sitt' : 'Fjern') + '"' +
        ' aria-label="' + esc((locked ? 'Merk ikke lenger relevant: ' : 'Fjern ') + d.id) + '"><svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg></button>' +
      mhLateHtml(d, i, app) +
      '<div class="mh-details" data-idx="' + i + '">' +
        mhDetailsInnerHtml(d, i, editing) +
      '</div>' +
    '</div>';
  }).join('');
  el.querySelectorAll('.mh-date-inp').forEach(autoFormatDateInput);
}

// Dra-håndtaket foran D-nummeret (dra, eller Alt + ↑/↓).
function mhGripHtml(d, i) {
  return '<button type="button" class="mh-grip" draggable="true" data-feature="priorart-move" data-idx="' + i + '"' +
    ' title="Dra, eller Alt + ↑/↓ for å flytte. Kravvurderingen følger med." aria-label="Flytt ' + esc(d.id) + '">' +
    '<svg class="ti" aria-hidden="true"><use href="#ti-grip-vertical"/></svg></button>';
}

// «AbS» i overskriften vises bare når noe kan eksporteres.
function syncMhAbsExport(docs) {
  var btn = document.getElementById('btn-mh-abs-export');
  if (btn) btn.hidden = !absExportableDocs(docs).length;
}

// Kategoriene for ett mothold: «X 1–3», «Y,P,D 4–5» … eller at ingen krav
// er vurdert. Brukes i begge visningene.
function mhCatsHtml(d, row) {
  row = row || {};
  var cats = ['X', 'Y', 'A'].filter(function(cat) { return row[cat] && row[cat].length; })
    .map(function(cat) {
      return '<span class="mh-cat mh-cat-' + cat.toLowerCase() + '">' +
        '<b>' + esc(docCategoryLabel(d, cat)) + '</b> ' + esc(formatClaimRanges(row[cat])) +
      '</span>';
    }).join('');
  return cats || '<span class="mh-cats-none">ingen vurderte krav</span>';
}

// ── Visning: Detaljer eller Rapport ──
// Valget gjelder alle saker og huskes i pt_mh_view (MH_VIEW_KEY).
function mhViewMode(v) { return v === 'report' ? 'report' : 'full'; }
function loadMhView() {
  try { return mhViewMode(localStorage.getItem(MH_VIEW_KEY)); } catch (e) { return 'full'; }
}
function saveMhView(v) {
  try { pdSetItem(MH_VIEW_KEY, mhViewMode(v)); } catch (e) { /* bare et visningsvalg */ }
}
// Velgeren i overskriften og «Legg til mothold» følger visningen.
function syncMhViewControls(view) {
  document.querySelectorAll('.sak-seg-btn[data-mh-view]').forEach(function(b) {
    var on = b.dataset.mhView === view;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  var add = document.getElementById('btn-mothold-add');
  if (add) add.hidden = view === 'report';
}

// Rapport-visningen: én linje per mothold med nummer, publiseringsdato, søker
// og kategoriene, og relevante deler på egen linje når de er fylt ut. NPL har i stedet hele siteringen (nplCitationText) som ett felt. Verdiene kopieres ved klikk; D-nummeret går til motholdet i
// Detaljer. Ren — se test/mhReportView.test.js.
function mhReportHtml(docs, rows, rounds) {
  return (docs || []).map(function(d, i) {
    var gone = !!d.withdrawn;
    var idBtn = '<button type="button" class="mr-id" data-mh-goto="' + i + '"' +
      ' title="' + esc('Vis ' + d.id + ' i Detaljer') + '" data-feature="priorart-goto-details">' + esc(d.id) + '</button>';
    // NPL: hele siteringen som ett felt (4.133.0), også når motholdet er trukket
    var npl = docIsNpl(d), cite = npl ? nplCitationText(d) : '';
    if (gone) {
      return '<div class="mr-row mr-row-withdrawn' + (npl ? ' mr-row-npl' : '') + '">' + idBtn +
        (npl
          ? '<span class="mr-ref mr-cite">' + esc(cite || d.ref || '—') + '</span>'
          : '<span class="mr-ref">' + esc(d.ref || '—') + '</span><span></span><span></span>') +
        '<span class="mr-cats"><span class="mh-withdrawn-label">Ikke lenger relevant</span></span></div>';
    }
    if (npl) {
      return '<div class="mr-row mr-row-npl">' + idBtn +
        '<span class="mr-cite">' + mhReadValueHtml(cite, 'Sitering', 'mh-v-wide') + '</span>' +
        '<span class="mr-cats">' + mhRoundBadgeHtml(rounds, d.id) + mhCatsHtml(d, (rows || [])[i]) + '</span>' +
      '</div>';
    }
    return '<div class="mr-row">' + idBtn +
      '<span class="mr-ref">' + mhReadValueHtml(d.ref, 'Publikasjonsnummer') + '</span>' +
      '<span class="mr-date">' + mhReadValueHtml(toDisplay(d.pubDate), 'Publisert') + '</span>' +
      '<span class="mr-app">' + mhReadValueHtml(d.applicants, 'Søker') + '</span>' +
      '<span class="mr-cats">' + mhRoundBadgeHtml(rounds, d.id) + mhCatsHtml(d, (rows || [])[i]) + '</span>' +
      (d.passage ? '<span class="mr-passage"><span class="mh-k">Relevante deler</span> ' +
        mhReadValueHtml(d.passage, 'Relevante deler') + '</span>' : '') +
    '</div>';
  }).join('');
}

// ── Motholdets opplysninger: tekst, eller felt etter «Rediger» ──
// _mhEditing[idx]: true etter «Rediger», false etter «Ferdig», 'pinned' når
// motholdet ble tegnet tomt (se mhEditStateOnRender), ellers ikke satt.
// Nullstilles når en sak åpnes og når et mothold fjernes.
var _mhEditing = {};

// Et mothold som tegnes uten opplysninger, låses i redigering til «Ferdig»
// eller til saken åpnes på nytt — ellers ville det hoppe til tekst ved neste
// tegning så snart én dato er skrevet inn.
function mhEditStateOnRender(d, explicit) {
  if (explicit === undefined && !docHasDetails(d)) return 'pinned';
  return explicit;
}

// Etter et OPS-oppslag: tilbake til tekst bare når redigeringen kom av at
// motholdet var tomt — ikke når du selv valgte «Rediger», og ikke mens du
// står i feltene.
function mhLeaveAfterFill(state, focusInFields) {
  return state === 'pinned' && !focusInFields;
}

// Et felt under nummeret (dato, søker, oppfinner, tittel) — ikke nummerfeltet.
function isMhDetailInput(el) {
  return !!el && el.matches('input') && !!el.closest('.mh-details');
}

// Pågående OPS-oppslag, nøkkel «saks-id|idx» (se opsBusyStart).
var _mhOpsBusy = {};
function mhOpsBusyKey(idx) { return activeSakId + '|' + idx; }

function mhDetailsInnerHtml(d, i, editing) {
  var busy = !!_mhOpsBusy[mhOpsBusyKey(i)];
  return (editing ? mhEditHtml(d, i) : mhReadHtml(d, i)) +
    '<span class="mh-busy"' + (busy ? '' : ' hidden') + '>Henter fra OPS…</span>';
}

// Oppdaterer opplysningene på én rad etter et oppslag, uten å tegne lista på
// nytt: står du og skriver et annet sted, beholder du markøren og teksten.
// Står du i et felt på denne raden, fylles bare de andre feltene.
function refreshMhDetails(data, idx) {
  var el = document.querySelector('#sak-docs-mothold .mh-details[data-idx="' + idx + '"]');
  var d = data && data.docs && data.docs[idx];
  if (!el || !d) return;
  var act = document.activeElement;
  if (act && el.contains(act) && isMhDetailInput(act)) {
    el.querySelectorAll('input').forEach(function(inp) {
      if (inp === act) return;
      var f = inp.dataset.field || (inp.classList.contains('mh-title-inp') ? 'title' : '');
      if (!f) return;
      var v = mhDetailInputValue(d, f);
      inp.value = v; inp.title = v;
    });
  } else {
    var editing = mhIsEditing(d, _mhEditing[idx]);
    // Sto fokus på en verdi, får samme plass fokus igjen etter oppdateringen
    var vals = Array.prototype.slice.call(el.querySelectorAll('.mh-v'));
    var vPos = act && el.contains(act) ? vals.indexOf(act) : -1;
    el.innerHTML = mhDetailsInnerHtml(d, idx, editing);
    if (vPos > -1) { var nv = el.querySelectorAll('.mh-v')[vPos]; if (nv && nv.hasAttribute('tabindex')) nv.focus(); }
    el.querySelectorAll('.mh-date-inp').forEach(autoFormatDateInput);
    // Knappen skal si det samme som visningen
    var eb = document.querySelector('#sak-docs-mothold [data-mh-edit="' + idx + '"]');
    if (eb) {
      var hadFocus = eb === document.activeElement;
      eb.outerHTML = mhEditBtnHtml(d, idx, editing);
      if (hadFocus) { var nb = document.querySelector('#sak-docs-mothold [data-mh-edit="' + idx + '"]'); if (nb) nb.focus(); }
    }
  }
  refreshMhFlags(data);
}

// Verdien et felt under nummeret skal vise: datoer som åååå.mm.dd.
function mhDetailInputValue(d, f) {
  var isDate = f === 'pubDate' || f === 'effDate' || f === 'retrieved';
  return isDate ? toDisplay(d[f]) : (d[f] || '');
}

// Et mothold uten opplysninger står i redigering til du sier «Ferdig».
function mhIsEditing(d, explicit) {
  if (explicit === 'pinned') return true;
  if (explicit === true || explicit === false) return explicit;
  return !docHasDetails(d);
}

function mhEditBtnHtml(d, i, editing) {
  return '<button type="button" class="mh-edit" data-mh-edit="' + i + '" aria-pressed="' + (editing ? 'true' : 'false') + '"' +
    ' title="' + (editing ? 'Vis opplysningene som tekst (Esc)' : docIsNpl(d) ? 'Rediger utgiver, datoer, tittel, URL og relevante deler' : 'Rediger datoer, søker, oppfinner, tittel og relevante deler') + '"' +
    ' aria-label="' + esc((editing ? 'Ferdig med ' : 'Rediger ') + d.id) + '" data-feature="priorart-edit">' +
    (editing ? '✓ Ferdig' : '✎ Rediger') + '</button>';
}

// Én verdi i lesevisningen. Klikk (eller Enter) kopierer den; en tom verdi
// er «—» og kopierer ingenting.
function mhReadValueHtml(value, label, cls) {
  var c = 'mh-v' + (cls ? ' ' + cls : '');
  if (!value) return '<span class="' + c + ' mh-v-empty">—</span>';
  return '<span class="' + c + '" data-copy role="button" tabindex="0"' +
    ' title="Klikk for å kopiere" aria-label="' + esc(label + ': ' + value + ' – klikk for å kopiere') + '">' + esc(value) + '</span>';
}

// Lesevisningen: datoene, så søker og oppfinner, tittelen og relevante deler. Ingenting
// kuttes; en lang tittel brytes.
function mhReadHtml(d, i) {
  var k = function(t) { return '<span class="mh-k">' + esc(t) + '</span>'; };
  if (docIsNpl(d)) return mhReadNplHtml(d, i, k);
  return '<div class="mh-read" data-idx="' + i + '">' +
    k('Publisert') + mhReadValueHtml(toDisplay(d.pubDate), 'Publisert') +
    k('Prioritet/inng.') + mhReadValueHtml(toDisplay(d.effDate), 'Prioritet/inng.') +
    k('Søker') + mhReadValueHtml(d.applicants, 'Søker') +
    k('Oppfinner') + mhReadValueHtml(d.inventors, 'Oppfinner') +
    mhClassRowHtml(d) +
    k('Tittel') + mhReadValueHtml(d.title, 'Tittel', 'mh-v-wide') +
    k('Relevante deler') + mhReadValueHtml(d.passage, 'Relevante deler', 'mh-v-wide') +
  '</div>';
}

// NPL som tekst: datoene, så tittel, URL og hele motholdslinjen til brevet.
function mhReadNplHtml(d, i, k) {
  return '<div class="mh-read" data-idx="' + i + '">' +
    k('Publisert') + mhReadValueHtml(toDisplay(d.pubDate), 'Publisert') +
    k('Hentet') + mhReadValueHtml(toDisplay(d.retrieved), 'Hentet') +
    k('Utgiver') + mhReadValueHtml(d.publisher, 'Utgiver', 'mh-v-wide') +
    k('Tittel') + mhReadValueHtml(d.title, 'Tittel', 'mh-v-wide') +
    k('URL') + mhReadValueHtml(d.url, 'URL', 'mh-v-wide mh-v-url') +
    k('Relevante deler') + mhReadValueHtml(d.passage, 'Relevante deler', 'mh-v-wide') +
    k('Sitering') + mhReadValueHtml(nplCitationText(d), 'Sitering', 'mh-v-wide') +
  '</div>';
}

// Klasseradene: CPC, og IPC når den er fylt. Har dokumentet bare IPC, vises
// bare IPC-raden; har det ingen av delene, «CPC —».
function mhClassRowHtml(d) {
  var row = function(label, text) {
    return '<span class="mh-k">' + label + '</span>' +
      (text ? '<span class="mh-v-wide mh-cpc-list">' + mhCpcHtml(text, label) + '</span>'
            : '<span class="mh-v mh-v-wide mh-v-empty">—</span>');
  };
  return (d.cpc || !d.ipc ? row('CPC', d.cpc) : '') + (d.ipc ? row('IPC', d.ipc) : '');
}

// Feltene, i samme rekkefølge som teksten.
function mhEditHtml(d, i) {
  if (docIsNpl(d)) return mhEditNplHtml(d, i);
  return '<span class="mh-dates">' +
      mhDateHtml(d, i, 'pubDate', 'Publisert') +
      mhDateHtml(d, i, 'effDate', 'Prioritet/inng.') +
    '</span>' +
    '<span class="mh-parties">' +
      mhPartyHtml(d, i, 'applicants', 'Søker') +
      mhPartyHtml(d, i, 'inventors', 'Oppfinner') +
    '</span>' +
    '<span class="mh-parties">' +
      mhPartyHtml(d, i, 'cpc', 'CPC', CPC_MAX_LEN, 'f.eks. G01F25/15; G01N33/0006') +
      mhPartyHtml(d, i, 'ipc', 'IPC', CPC_MAX_LEN, 'hentes når CPC mangler') +
    '</span>' +
    '<label class="mh-title">Tittel ' +
      '<input class="mh-title-inp" type="text" data-idx="' + i + '" value="' + esc(d.title) + '"' +
      ' title="' + esc(d.title) + '" placeholder="hentes med ⤓, eller skriv selv" autocomplete="off"' +
      ' aria-label="' + esc('Tittel for ' + d.id) + '" /></label>' +
    mhCiteInputHtml(d, i, 'passage', 'Relevante deler', 'f.eks. avsnitt [0012]–[0018], fig. 3');
}

// NPL-feltene: Publisert og Hentet (med advarsel når Hentet er tidligst),
// Tittel og URL.
function mhEditNplHtml(d, i) {
  var warn = nplDateWarning(d);
  return '<span class="mh-dates">' +
      mhDateHtml(d, i, 'pubDate', 'Publisert', 'åååå.mm(.dd)') +
      mhDateHtml(d, i, 'retrieved', 'Hentet') +
      '<span class="mh-npl-warn" data-idx="' + i + '" role="status"' + (warn ? '' : ' hidden') + '>' + esc(warn) + '</span>' +
    '</span>' +
    mhCiteInputHtml(d, i, 'publisher', 'Utgiver', 'publikasjon eller utgiver, f.eks. Hook and Net Magazine') +
    '<label class="mh-title">Tittel ' +
      '<input class="mh-title-inp" type="text" data-idx="' + i + '" value="' + esc(d.title) + '"' +
      ' title="' + esc(d.title) + '" placeholder="tittel på artikkelen eller siden" autocomplete="off"' +
      ' aria-label="' + esc('Tittel for ' + d.id) + '" /></label>' +
    '<label class="mh-title">URL ' +
      '<input class="mh-url-inp" type="url" data-idx="' + i + '" data-field="url" value="' + esc(d.url) + '"' +
      ' title="' + esc(d.url) + '" placeholder="https://…" maxlength="' + URL_MAX_LEN + '" autocomplete="off"' +
      ' aria-label="' + esc('URL for ' + d.id) + '" /></label>' +
    mhCiteInputHtml(d, i, 'passage', 'Relevante deler', 'f.eks. avsnittet som begynner «…», eller pkt. 2.0–2.1');
}

// Utgiver (NPL) og relevante deler: fri tekst, én linje.
function mhCiteInputHtml(d, i, field, label, placeholder) {
  return '<label class="mh-title">' + esc(label) + ' ' +
    '<input class="mh-cite-inp" type="text" data-idx="' + i + '" data-field="' + field + '" value="' + esc(d[field]) + '"' +
    ' title="' + esc(d[field]) + '" placeholder="' + esc(placeholder) + '" maxlength="' + CITE_MAX_LEN + '" autocomplete="off"' +
    ' aria-label="' + esc(label + ' for ' + d.id) + '" /></label>';
}

// Klassene i CPC-feltet, hver for seg: klikk kopierer én klasse, og hover
// eller fokus viser hierarkiet fra CPC-databasen når den er lastet — som for
// sakens egne klasser. IPC vises på samme måte; hierarkiet hentes fra
// CPC-databasen når samme symbol finnes der.
function mhCpcHtml(text, label) {
  return String(text || '').split(';').map(function(c) { return c.trim(); }).filter(Boolean)
    .map(function(code) {
      return '<span class="mh-cpc-item">' + mhReadValueHtml(code, label || 'CPC', 'mh-cpc') +
        cpcTooltipHtml(code.replace(/\s+/g, ''), 1) + '</span>';
    }).join('<span class="mh-cpc-sep" aria-hidden="true"> · </span>');
}

// «✓ Kopiert: …» — en lang tittel kortes i meldingen (ikke i det som kopieres).
function copyToastText(v) {
  v = String(v || '');
  return '✓ Kopiert: ' + (v.length > 60 ? v.slice(0, 59) + '…' : v);
}

function mhPartyHtml(d, i, field, label, maxLen, placeholder) {
  return '<label class="mh-party">' + esc(label) + ' ' +
    '<input class="mh-party-inp" type="text" data-idx="' + i + '" data-field="' + field + '"' +
    ' value="' + esc(d[field]) + '" title="' + esc(d[field]) + '" maxlength="' + (maxLen || PARTY_MAX_LEN) + '"' +
    ' placeholder="' + esc(placeholder || 'hentes med ⤓, eller skriv selv') + '" autocomplete="off"' +
    ' aria-label="' + esc(label + ' for ' + d.id) + '" /></label>';
}

// ── Sitert i andre saker ──
// Indeksen bygges når en sak åpnes (renderSak nullstiller den) og gjenbrukes
// til saken forlates: de andre sakene endrer seg ikke mens du står her, og
// denne saken selv er aldri med i treffene.
var _citedIndex = null; // { forId, index }
function citationIndex() {
  if (!_citedIndex || _citedIndex.forId !== activeSakId) {
    _citedIndex = { forId: activeSakId, index: buildCitationIndex(cases, loadSakDataQuiet) };
  }
  return _citedIndex.index;
}

// Som loadSakData, men uten varsel og uten å bevare råteksten: indeksen
// leser alle de andre sakene, og en korrupt sak skal meldes når den åpnes,
// ikke hver gang en annen sak åpnes.
function loadSakDataQuiet(id) {
  try { var raw = localStorage.getItem(sakKey(id)); return raw ? JSON.parse(raw) : null; }
  catch (e) { return null; }
}

// Statusen slik Ctrl+K skriver den: et ferdig oppdrag er «Avsluttet oppdrag».
function citedStatusLabel(e) {
  if (e.type === 'oppdrag') return e.status === 'avsluttet' ? 'Avsluttet oppdrag' : 'Oppdrag';
  if (e.type === 'op') return 'OP-sak · ' + opPhaseLabel(e.status);
  return (STATUS_CONFIG[e.status] || {}).label || e.status;
}

function citedBadgeText(n) { return 'også i ' + n + (n === 1 ? ' sak' : ' saker'); }

// «D2 · X, Y», «D1 · ikke lenger relevant» eller «D3 · ikke vurdert».
function citedEntryWhat(e) {
  return e.docId + ' · ' + (e.withdrawn ? 'ikke lenger relevant' : e.cats.length ? e.cats.join(', ') : 'ikke vurdert');
}

function mhCitedHtml(entries) {
  if (!entries.length) return '';
  return '<details class="mh-cited"><summary title="Dokumentet er også mothold i andre saker" data-feature="priorart-cited-elsewhere">' +
    esc(citedBadgeText(entries.length)) + '</summary>' +
    '<ul class="mh-cited-list">' + entries.map(function(e) {
      var status = citedStatusLabel(e);
      return '<li><button type="button" class="mh-cited-open" data-cited-open="' + esc(e.caseId) + '" data-feature="priorart-cited-open">' +
        '<span class="mh-cited-cn">' + esc(e.caseNumber) + '</span>' +
        '<span class="mh-cited-t">' + esc(e.title) + '</span>' +
        '<span class="mh-cited-st">' + esc(status) + '</span>' +
        '<span class="mh-cited-what' + (e.withdrawn ? ' mh-cited-gone' : '') + '">' + esc(citedEntryWhat(e)) + '</span>' +
      '</button></li>';
    }).join('') + '</ul></details>';
}

// Etter at et publikasjonsnummer er endret: bare merkene byttes, så feltet
// du skriver i beholder fokus.
function refreshMhCited(data) {
  var cited = citationIndex();
  (data.docs || []).forEach(function(d, i) {
    var slot = document.querySelector('#sak-docs-mothold .mh-cited-slot[data-idx="' + i + '"]');
    if (slot) slot.innerHTML = mhCitedHtml(mhCitedFor(cited, d, activeSakId));
  });
}

// De andre sakene som har samme dokument; aldri for NPL.
function mhCitedFor(cited, d, selfId) {
  return docIsNpl(d) ? [] : citedElsewhere(cited, d && d.ref, selfId);
}

// «ny i runde N» på et mothold som ikke var med i første runde. Ingen merking
// når saken ikke har lagrede runder.
function mhRoundBadgeHtml(rounds, docId) {
  var first = docFirstRound(rounds, docId);
  if (!first || first <= 1) return '';
  return '<span class="mh-round-new" title="' + esc('Kom til i runde ' + first + ' – ikke med i tidligere brev') + '">' +
    esc('ny i runde ' + first) + '</span>';
}

// Varselet om et mothold som er publisert for sent (docDateWarning).
function mhLateHtml(d, i, app) {
  var w = docDateWarning(d, app);
  return '<span class="mh-late" data-idx="' + i + '" role="status"' + (w ? '' : ' hidden') + '>' + esc(w) + '</span>';
}

// P/E/D-knappene. Et forslag vises som stiplet kant med begrunnelsen i
// verktøytipset, men bare så lenge flagget ikke er satt — klikk godtar det.
// D (sitert av søker) kan ikke utledes av datoene og foreslås aldri.
function mhFlagsHtml(d, i, app) {
  var sug = suggestDocFlags(d, app);
  return mhFlagHtml(i, 'p', d.p, sug.p, sug.pReason, 'P — mellomliggende dokument') +
         (docIsNpl(d) ? '' : mhFlagHtml(i, 'e', d.e, sug.e, sug.eReason, 'E — eldre søknad publisert på eller etter inngivelsesdagen')) +
         mhFlagHtml(i, 'd', d.d, false, '', 'D — dokument sitert av søker');
}

// En datoendring påvirker forslagene, flaggene, kategoriene og varselet. Å tegne hele lista på nytt ville
// tatt fokus fra feltet du tabbet til.
function refreshMhFlags(data) {
  var app = { filingDate: data.filingDate, priorityDate: data.priorityDate };
  var rows = buildSearchReport(data.claims, data.docs);
  (data.docs || []).forEach(function(d, i) {
    var cats = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + i + '"] .mh-cat-slot');
    if (cats) cats.innerHTML = mhCatsHtml(d, rows[i]);
    var late = document.querySelector('#sak-docs-mothold .mh-late[data-idx="' + i + '"]');
    if (late) { var lw = docDateWarning(d, app); late.textContent = lw; late.hidden = !lw; }
    var flags = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + i + '"] .mh-flags');
    if (flags) flags.innerHTML = mhFlagsHtml(d, i, app);
    var warn = document.querySelector('#sak-docs-mothold .mh-npl-warn[data-idx="' + i + '"]');
    if (warn) { var w = nplDateWarning(d); warn.textContent = w; warn.hidden = !w; }
  });
}

function mhFlagHtml(i, flag, pressed, suggested, reason, title) {
  var hint = suggested && !pressed;
  return '<button class="mh-flag' + (hint ? ' mh-flag-suggest' : '') + '" data-flag="' + flag + '" data-idx="' + i + '"' +
    ' aria-pressed="' + (pressed ? 'true' : 'false') + '"' +
    ' title="' + esc(hint ? 'Foreslått ' + flag.toUpperCase() + ': ' + reason : title) + '" data-feature="priorart-flag">' + flag.toUpperCase() + '</button>';
}

function mhDateHtml(d, i, field, label, placeholder) {
  return '<label class="mh-date">' + esc(label) +
    ' <input class="mh-date-inp" type="text" data-idx="' + i + '" data-field="' + field + '"' +
    ' value="' + esc(toDisplay(d[field])) + '" placeholder="' + esc(placeholder || 'åååå.mm.dd') + '" maxlength="10" autocomplete="off"' +
    ' aria-label="' + esc(label + ' for ' + d.id) + '" /></label>';
}


// ↗-lenken etter referansefeltet. Den står der også når feltet er tomt, men
// er da grå og uten mål; syncMhExtLink() holder den à jour mens du skriver.
function mhExtLinkHtml(d) {
  var url = docExtUrl(d);
  var npl = docIsNpl(d);
  var title = npl ? (url ? 'Åpne lenken' : 'Ingen gyldig URL ennå (må begynne med http:// eller https://)') : 'Åpne i Espacenet';
  return '<a class="mh-ext" ' + (url ? 'href="' + esc(url) + '"' : 'aria-disabled="true"') +
    ' target="_blank" rel="noopener noreferrer" title="' + esc(title) + '" ' +
    'aria-label="' + esc('Åpne ' + d.id + (npl ? ' (lenke)' : ' i Espacenet')) + '"><svg class="ti" aria-hidden="true"><use href="#ti-external-link"/></svg></a>';
}

// Patent | NPL foran referansefeltet.
function mhKindHtml(d, i) {
  var npl = docIsNpl(d);
  var b = function(kind, label, on, title) {
    return '<button type="button" class="mh-kind-btn" data-mh-kind="' + kind + '" data-idx="' + i + '"' +
      ' aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(title) + '" data-feature="priorart-kind">' + label + '</button>';
  };
  return '<span class="mh-kind" role="group" aria-label="' + esc('Type for ' + d.id) + '">' +
    b('patent', 'Patent', !npl, 'Patentdokument') +
    b('npl', 'NPL', npl, 'Ikke-patentlitteratur: artikkel, nettside o.l.') +
  '</span>';
}

function syncMhExtLink(inp) {
  var row = inp.closest && inp.closest('.mh-row');
  var npl = !!(row && row.dataset.npl === '1');
  var a = row ? row.querySelector('.mh-ref .mh-ext') : (inp.parentNode && inp.parentNode.querySelector('.mh-ext'));
  if (!a) return;
  // NPL: lenken følger URL-feltet; endringer i kilden rører den ikke
  if (npl && !inp.classList.contains('mh-url-inp')) return;
  var url = npl ? safeDocUrl(inp.value) : espacenetUrl(inp.value);
  if (url) { a.href = url; a.removeAttribute('aria-disabled'); }
  else     { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
  if (npl) a.title = url ? 'Åpne lenken' : 'Ingen gyldig URL ennå (må begynne med http:// eller https://)';
  var btn = inp.parentNode.querySelector('.mh-ops');
  if (btn) btn.outerHTML = mhOpsBtnHtml({ id: btn.dataset.docId, ref: inp.value }, parseInt(btn.dataset.ops, 10));
}

// ⤓-knappen: henter datoene fra EPO OPS. Grå når referansen mangler eller
// nøklene ikke er lagt inn; verktøytipset sier hvorfor.
function mhOpsBtnHtml(d, i) {
  var why = !hasOpsCreds() ? 'Legg inn OPS-nøklene under Innstillinger for å hente datoer'
          : !opsPubNumber(d.ref) ? 'Skriv et publikasjonsnummer først'
          : '';
  return '<button type="button" class="mh-ops" data-ops="' + i + '" data-doc-id="' + esc(d.id) + '"' +
    (why ? ' aria-disabled="true"' : '') +
    (_mhOpsBusy[mhOpsBusyKey(i)] ? ' aria-busy="true"' : '') +
    ' title="' + esc(why || 'Hent datoer, søker, oppfinner og tittel fra EPO OPS igjen (fyller bare tomme felt). Skjer av seg selv når du fører inn et nytt nummer.') + '"' +
    ' aria-label="Hent opplysninger for ' + esc(d.id) + ' fra EPO OPS" data-feature="priorart-ops">' +
    '<svg class="ti" aria-hidden="true"><use href="#ti-download"/></svg></button>';
}

// Teksten etter et oppslag: hva som ble fylt inn, og hvor OPS er uenig med
// datoer du alt har ført inn (de røres ikke).
function opsFillMessage(plan, dates) {
  var label = { pubDate: 'publisert', effDate: 'prioritet/inng.' };
  // Tittelen er for lang for meldingen — den står i feltet
  var words = { title: 'tittel', applicants: 'søker', inventors: 'oppfinner', cpc: 'CPC', ipc: 'IPC' };
  var filled = Object.keys(plan.patch).map(function(f) {
    return words[f] || label[f] + ' ' + toDisplay(plan.patch[f]);
  });
  var parts = [];
  parts.push(filled.length ? '✓ Hentet fra OPS (' + dates.kind + '): ' + filled.join(', ')
                           : 'Ingen tomme datofelt å fylle (OPS ' + dates.kind + ')');
  // Bare når oppslaget faktisk lette etter navn (parseOpsBiblio setter feltene)
  if ('applicants' in dates || 'inventors' in dates) {
    var missing = [dates.applicants ? '' : 'søker', dates.inventors ? '' : 'oppfinner'].filter(Boolean);
    if (missing.length) parts.push('OPS har ikke ' + missing.join(' eller '));
  }
  plan.conflicts.forEach(function(c) {
    parts.push('OPS sier ' + label[c.field] + ' ' + toDisplay(c.ops) + ', du har ' + toDisplay(c.mine) + ' — ikke endret');
  });
  return parts.join('. ') + '.';
}

// Chip ved siden av tri-state-knappen: viser hvilke mothold vurderingen ble
// gjort mot, uansett om kravet har nyhet/oppfinnelseshøyde eller ikke.
// Nyhet: ett mothold per selvstendig krav; uselvstendige viser kravet de
// avhenger av (ikke klikkbar). Oppfinnelseshøyde: klikkbar på alle krav, bortsett
// fra krav uten nyhet, som arver nyhetsmotholdet (låst).
function claimDocChipHtml(data, c, field, effNovelty) {
  var isNovelty = field === 'novelty';
  // Ikke vurdert: ingen mothold å vise eller velge, men plassen holdes
  if (claimSkipSource(data.claims, c) !== null) {
    return '<span class="claim-doc-chip claim-doc-chip-empty claim-doc-chip-placeholder" aria-hidden="true">velg</span>';
  }
  var novDoc = claimNoveltyDocId(data.claims, c);

  // Uselvstendig krav følger kravet det avhenger av.
  if (isNovelty && !claimOwnsNoveltyDoc(data.claims, c)) {
    if (!novDoc) return '<span class="claim-doc-chip claim-doc-chip-empty claim-doc-chip-placeholder" aria-hidden="true">velg</span>';
    return '<span class="claim-doc-chip claim-doc-chip-inherit" title="Følger kravet det avhenger av">' + esc(novDoc) + '</span>';
  }

  // Krav uten nyhet har låst oppfinnelseshøyde og arver nyhetsmotholdet.
  if (!isNovelty && effNovelty === false) {
    return '<span class="claim-doc-chip claim-doc-chip-inherit" title="Arvet fra nyhetsvurderingen">' +
      esc(novDoc || '—') + '</span>';
  }

  var ids  = isNovelty ? (novDoc ? [novDoc] : []) : (c.inventiveDocs || []);
  var open = _sakOpenDocPop && _sakOpenDocPop.claimNum === c.num && _sakOpenDocPop.field === field;
  var cls  = 'claim-doc-chip' + (ids.length ? '' : ' claim-doc-chip-empty');
  return '<span class="claim-doc-wrap">' +
    '<button class="' + cls + '" data-doc-pop=\"' + esc(c.num) + '\" data-field="' + field + '" title="Velg mothold" data-feature="claim-doc-popover">' +
      (ids.length ? esc(ids.join('+')) : 'velg') +
    '</button>' +
    (open ? claimDocPopHtml(data, c, field, ids) : '') +
  '</span>';
}

// Cellen for formelle feil. Uten feil er den nøyaktig som før (bare knappen);
// med feil krymper knappen og typechipen står ved siden av, så kolonnen
// beholder bredden.
function claimFormalCellHtml(c, aria, claims) {
  var on = c.formal === true;
  var btn = '<button class="' + triButtonClass(c.formal, true) + (on ? ' sak-tri-btn-ftyped' : '') + '" data-claim=\"' + esc(c.num) + '\" data-field="formal"' + aria + ' data-feature="claim-formal">' + triLabel(c.formal, true) + '</button>';
  if (!on) return btn;
  return '<span class="claim-doc-wrap claim-ftype-wrap">' + btn + claimFormalChipHtml(c, claims) + '</span>';
}

// Chip ved formelle feil-knappen: hvilke typer (KS …). Bare når formelle
// feil = ja; «velg» = uspesifisert. Velgeren er den samme som for
// motholdene (_sakOpenDocPop med field 'formal').
function claimFormalChipHtml(c, claims) {
  var types = activeFormalTypes(c);
  var open = _sakOpenDocPop && _sakOpenDocPop.claimNum === c.num && _sakOpenDocPop.field === 'formal';
  var names = types.map(function(t) { return FORMAL_TYPE_LABEL[t]; }).join(', ');
  return '<span class="claim-doc-wrap">' +
    '<button class="claim-doc-chip claim-ftype-chip' + (types.length ? '' : ' claim-doc-chip-empty') + '" data-doc-pop=\"' + esc(c.num) + '\" data-field="formal"' +
      ' title="' + esc((names || 'Uspesifisert') + ' — velg type. Når markøren står i kravtabellen: 4 klarhet · 5 støtte · 6 enhetlighet · 7 annet') + '"' +
      ' aria-haspopup="true" aria-expanded="' + (open ? 'true' : 'false') + '"' +
      ' aria-label="' + esc('Krav ' + c.num + ', type formelle feil: ' + (names || 'uspesifisert')) + '" data-feature="claim-formal-types">' +
      (types.length ? esc(types.map(function(t) { return FORMAL_TYPE_SHORT[t]; }).join('')) : 'velg') +
    '</button>' +
    (open ? claimFormalPopHtml(c, types, claims) : '') +
  '</span>';
}

function claimFormalPopHtml(c, types, claims) {
  var skipped = claimSkipSource(claims, c) !== null; // også når det følger et annet krav
  var keyOf = {};
  Object.keys(FORMAL_TYPE_KEYS).forEach(function(k) { keyOf[FORMAL_TYPE_KEYS[k]] = k; });
  var opts = FORMAL_TYPES.map(function(t) {
    var on = types.indexOf(t) !== -1;
    return '<button class="doc-pop-opt" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '"' +
      ' data-formal-pick="' + t + '" data-claim=\"' + esc(c.num) + '\" data-feature="claim-formal-type-option">' +
      '<span class="doc-pop-box">' + (on ? '✓' : '') + '</span>' +
      FORMAL_TYPE_LABEL[t] + '<kbd class="doc-pop-kbd">' + keyOf[t] + '</kbd>' +
    '</button>';
  }).join('');
  return '<span class="doc-pop" role="group" aria-label="' + esc('Formelle feil, krav ' + c.num) + '">' +
    '<span class="doc-pop-title">Formelle feil</span>' + opts +
    '<span class="doc-pop-skip"><button class="doc-pop-opt" role="checkbox" aria-checked="' + (skipped ? 'true' : 'false') + '"' +
      ' data-claim-skip="' + esc(c.num) + '" data-claim="' + esc(c.num) + '" data-feature="claim-skip-option">' +
      '<span class="doc-pop-box">' + (skipped ? '✓' : '') + '</span>' +
      'Nyhet og OH ikke vurdert<kbd class="doc-pop-kbd">8</kbd></button></span>' +
    '<span class="doc-pop-hint">Ingen valgt = uspesifisert. N eller ? skjuler typene.</span>' +
  '</span>';
}

function claimDocPopHtml(data, c, field, ids) {
  var isNovelty  = field === 'novelty';
  var selectable = claimDocSelectable(data.docs, field);
  if (!selectable.length) {
    var onlyE = !isNovelty && claimDocSelectable(data.docs, 'novelty').length > 0;
    return '<span class="doc-pop"><span class="doc-pop-hint" style="border-top:none;margin-top:0;">' +
      (onlyE ? 'E-dokumenter teller bare for nyhet, ikke for oppfinnelseshøyde.'
             : 'Ingen mothold registrert ennå.') + '</span></span>';
  }
  var opts = selectable.map(function(d) {
    var on   = ids.indexOf(d.id) !== -1;
    var full = !isNovelty && !on && ids.length >= MAX_INVENTIVE_DOCS;
    return '<button class="doc-pop-opt" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '"' +
      (full ? ' disabled' : '') +
      ' data-doc-pick="' + esc(d.id) + '" data-claim=\"' + esc(c.num) + '\" data-field="' + field + '" data-feature="claim-doc-popover-option">' +
      '<span class="doc-pop-box">' + (on ? '✓' : '') + '</span>' +
      '<strong>' + esc(d.id) + '</strong><span>' + esc(d.ref || '') + '</span>' +
    '</button>';
  }).join('');
  var copyIds = claimDocCopySource(data.claims, c.num, field, data.docs);
  var copy = copyIds
    ? '<button class="doc-pop-copy" data-doc-copy=\"' + esc(c.num) + '\" data-field="' + field + '"' +
        ' title="Erstatt valget med motholdene fra krav ' + esc(c.num - 1) + ' (hurtigtast C)" data-feature="claim-doc-popover-copy">' +
        '⧉ Som krav ' + esc(c.num - 1) + ' (' + esc(copyIds.join('+')) + ')</button>'
    : '';
  return '<span class="doc-pop">' + copy +
    '<span class="doc-pop-title">' + (isNovelty ? 'Nyheten vurdert mot' : 'Oppfinnelseshøyden vurdert mot') + '</span>' +
    opts +
    '<span class="doc-pop-hint">' + (isNovelty
      ? 'Ett mothold. Uselvstendige krav følger.'
      : 'Starter med nyhetsmotholdet. Ved ✗ gir ett mothold X, to gir Y. Maks ' + MAX_INVENTIVE_DOCS + '.') + '</span>' +
  '</span>';
}

// Plasserer den åpne mothold-velgeren under chipen, og over den hvis det er
// for lite plass under. Kalles etter hver tegning av kravstabellen.
function positionDocPop() {
  var pop = document.querySelector('.doc-pop');
  if (!pop) return;
  var chip = pop.parentNode.querySelector('[data-doc-pop]');
  if (!chip) return;
  var r = chip.getBoundingClientRect();
  var w = pop.offsetWidth, h = pop.offsetHeight, gap = 6, edge = 8;
  var left = r.left + (r.width - w) / 2;
  left = Math.max(edge, Math.min(left, window.innerWidth - w - edge));
  var top = r.bottom + gap;
  if (top + h > window.innerHeight - edge) top = Math.max(edge, r.top - h - gap);
  pop.style.left = left + 'px';
  pop.style.top  = top + 'px';
}

function formatClaimRanges(nums) {
  if (!nums.length) return '—';
  nums = nums.slice().sort(function(a,b){ return a-b; });
  var ranges = [], start = nums[0], end = nums[0];
  for (var i = 1; i < nums.length; i++) {
    if (nums[i] === end + 1) { end = nums[i]; }
    else { ranges.push(start === end ? String(start) : start + '–' + end); start = end = nums[i]; }
  }
  ranges.push(start === end ? String(start) : start + '–' + end);
  return ranges.join(', ');
}

function renderSakConclusion(data) {
  document.getElementById('sak-conclusion').hidden = !(data.numClaims > 0 && claimConclusionReady(data.claims));
}

function renderSakResultSummary(data) {
  renderSakConclusion(data);
  var el = document.getElementById('sak-result-summary');
  if (!data.numClaims || data.numClaims < 1) {
    el.innerHTML = '';
    return;
  }

  var g = claimResultGroups(data.claims);

  // Undertypene med antall, bare de som forekommer (samme krav som «Ja»)
  var fSum = formalSummary(data.claims);
  var formalTypeRows = FORMAL_TYPES.concat(['uspesifisert']).filter(function(t) { return fSum[t].length; }).map(function(t) {
    return { label: '· ' + (FORMAL_TYPE_LABEL[t] || 'Uspesifisert') + ' (' + fSum[t].length + ')', nums: fSum[t], cls: 'res-formal-yes res-formal-type' };
  });

  var sections = [
    {
      title: 'Nyhet',
      rows: [
        { label: 'Ja',           nums: g.noveltyYes,  cls: 'res-ok' },
        { label: 'Nei',          nums: g.noveltyNo,   cls: 'res-no' },
        { label: 'Ikke vurdert', nums: g.noveltyNull, cls: 'res-unassessed' }
      ]
    },
    {
      title: 'Oppfinnelseshøyde',
      rows: [
        { label: 'Ja',           nums: g.inventiveYes,  cls: 'res-ok' },
        { label: 'Nei',          nums: g.inventiveNo,   cls: 'res-no' },
        { label: 'Ikke vurdert', nums: g.inventiveNull, cls: 'res-unassessed' }
      ]
    },
    {
      title: 'Formelle feil',
      rows: [
        { label: 'Nei', nums: g.formalNo,  cls: 'res-ok' },
        { label: 'Ja' + (g.formalYes.length ? ' (' + g.formalYes.length + ')' : ''), nums: g.formalYes, cls: 'res-formal-yes' }
      ].concat(formalTypeRows)
    },
    {
      title: 'Resultat',
      rows: [
        { label: 'Patenterbar',              nums: g.patentable,       cls: 'res-patent' },
        { label: 'Patenterbar (form. feil)', nums: g.patentableFormal, cls: 'res-patent-formal' },
        { label: 'Ikke patenterbar',         nums: g.notPatentable,    cls: 'res-no' },
        { label: 'Ikke vurdert',             nums: g.notAssessed,      cls: 'res-unassessed' },
        { label: 'Ikke vurdert pga. formelle feil', nums: g.skipped, cls: 'res-unassessed res-skipped' }
      ]
    }
  ];

  var noteHtml = g.patentableFormal.length
    ? '<div class="res-footnote">* patenterbar, men med formelle feil</div>' : '';

  el.innerHTML = '<div class="sak-result-cols">' +
    sections.map(function(sec) {
      return '<div class="sak-result-col">' +
        '<div class="sak-result-col-title">' + sec.title + '</div>' +
        sec.rows.map(function(r) {
          return '<div class="res-row ' + r.cls + (r.nums.length === 0 ? ' res-row-empty' : '') + '">' +
            '<span class="res-label">' + r.label + ':</span>' +
            '<span class="res-nums">' + (r.nums.length ? formatClaimRanges(r.nums) : '—') + '</span>' +
          '</div>';
        }).join('') +
      '</div>';
    }).join('') +
  '</div>' + noteHtml;
}

function updateSakProgress(data) {
  // Sjekkliste-progress (i Viderebehandling: sjekklisten for svaret)
  var progCase = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
  var prog    = sakChecklistProgress(progCase, data, getChecklistTemplate());
  var total   = prog.total;
  var done    = prog.done;
  var clPct   = total ? Math.round((done / total) * 100) : 0;
  document.getElementById('sak-prog-checklist-label').textContent = prog.label;
  document.getElementById('sak-sticky-cl-label').textContent = prog.label;
  document.getElementById('sak-prog-checklist-pct').textContent = done + ' / ' + total;
  document.getElementById('sak-prog-checklist-bar').style.width  = clPct + '%';

  // Kravsvurdering-progress — vurdert = effektiv nyhet OG effektiv oppfinnelseshøyde er satt
  var numC    = data.numClaims || 0;
  var assessed = (data.claims || []).filter(function(c) {
    return claimAssessed(data.claims, c);
  }).length;
  var crPct   = numC ? Math.round((assessed / numC) * 100) : 0;
  document.getElementById('sak-prog-claims-pct').textContent = assessed + ' / ' + numC;
  document.getElementById('sak-prog-claims-bar').style.width  = crPct + '%';

  // Sync sticky bar
  document.getElementById('sak-sticky-cl-pct').textContent = done + ' / ' + total;
  document.getElementById('sak-sticky-cl-bar').style.width  = clPct + '%';
  document.getElementById('sak-sticky-cr-pct').textContent = assessed + ' / ' + numC;
  document.getElementById('sak-sticky-cr-bar').style.width  = crPct + '%';

  // Kolonneoverskrifter — fremdrift per kolonne
  if (numC > 0) {
    var noveltyDone    = (data.claims || []).filter(function(c) {
      return claimSkipSource(data.claims, c) !== null || effectiveClaimValue(data.claims, c, 'novelty') !== null;
    }).length;
    var inventiveDone  = (data.claims || []).filter(function(c) {
      var en = effectiveClaimValue(data.claims, c, 'novelty');
      var ei = effectiveClaimValue(data.claims, c, 'inventive');
      return en === false || ei !== null || claimSkipSource(data.claims, c) !== null;
    }).length;
    var inventiveTotal = numC;
    var formalDone     = (data.claims || []).filter(function(c) { return c.formal !== null; }).length;

    function thHtml(label, doneCount, totalCount) {
      var allDone = doneCount >= totalCount;
      var sub = allDone
        ? '<span class="th-col-progress th-col-done">✓ Ferdig</span>'
        : '<span class="th-col-progress">' + doneCount + ' / ' + totalCount + '</span>';
      return '<span class="th-col-label">' + label + '</span>' + sub;
    }

    var thN = document.getElementById('sak-th-novelty');
    var thI = document.getElementById('sak-th-inventive');
    var thF = document.getElementById('sak-th-formal');
    if (thN) thN.innerHTML = thHtml('Nyhet', noveltyDone, numC);
    if (thI) thI.innerHTML = thHtml('Oppfinnelses&shy;høyde', inventiveDone, inventiveTotal || numC);
    if (thF) thF.innerHTML = thHtml('Formelle feil', formalDone, numC);
  }

  updateStickySummary(data);
}

function updateStickySummary(data) {
  var el = document.getElementById('sak-sticky-summary');
  if (!el || !data.numClaims) { if (el) el.innerHTML = ''; return; }

  var g = claimResultGroups(data.claims);

  function badge(lbl, nums, cls) {
    if (!nums.length) return '';
    return '<span class="ss-badge ' + cls + '"><span class="ss-badge-lbl">' + lbl + '</span>' + formatClaimRanges(nums) + '</span>';
  }
  var sep = '<div class="ss-col-sep"></div>';

  // Rad 1: ✓-rader
  var row1 =
    '<span class="ss-row-lbl"></span>' +
    '<div class="ss-cell">' + badge('N✓', g.noveltyYes, 'ss-badge-ok') + '</div>' +
    sep +
    '<div class="ss-cell">' + badge('OH✓', g.inventiveYes, 'ss-badge-ok') + '</div>' +
    sep +
    '<div class="ss-cell">' +
      badge('✓', g.patentable, 'ss-badge-ok') +
      badge('✓*', g.patentableFormal, 'ss-badge-patf') +
    '</div>';

  // Rad 2: ✗-rader
  var row2 =
    '<span class="ss-row-lbl"></span>' +
    '<div class="ss-cell">' + badge('N✗', g.noveltyNo, 'ss-badge-no') + '</div>' +
    sep +
    '<div class="ss-cell">' + badge('OH✗', g.inventiveNo, 'ss-badge-no') + '</div>' +
    sep +
    '<div class="ss-cell">' +
      badge('✗', g.notPatentable, 'ss-badge-no') +
      badge('?', g.notAssessed, 'ss-badge-null') +
      badge(CLAIM_SKIP_MARK, g.skipped, 'ss-badge-null') +
    '</div>';

  el.innerHTML = '<div class="sak-sticky-grid">' + row1 + row2 + '</div>';
}

// ── Fanelinjen: er sakshodet bladd forbi? ─────────
// Da viser fanelinjen saksnummer, status og handlinger i stedet (is-head-out).
// Er sakshodet skjult (fokus, eller en annen side), har det ingen høyde og sier
// ingenting om blaing; fokus har sin egen klasse.
var _sakHeadObserver = null;

function initSakHeadObserver() {
  if (_sakHeadObserver) return;
  _sakHeadObserve();
}

// Kalles også når fokus slås på eller av: går sakshodet fra skjult til bladd
// forbi, er det ute av syne både før og etter, og en gammel observer sier ikke fra.
function _sakHeadObserve() {
  var view = document.getElementById('view-sak');
  if (_sakHeadObserver) _sakHeadObserver.disconnect();
  _sakHeadObserver = new IntersectionObserver(function(entries) {
    var en = entries[entries.length - 1];
    view.classList.toggle('is-head-out', !en.isIntersecting && en.boundingClientRect.height > 0);
  }, { threshold: 0, rootMargin: '-52px 0px 0px 0px' });
  _sakHeadObserver.observe(view.querySelector('.top-bar'));
}

