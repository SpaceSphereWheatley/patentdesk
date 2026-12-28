// ── Konklusjon-mal ─────────────────────────────────
// Egen ordlyd for konklusjonen til brevet (claimConclusionText), per språk.
// Lagres i pt_conclusion_tpl som { no: {…}, en: {…} }; et språk som mangler,
// bruker standardteksten i CLAIM_CONCL. Se docs/claims.md og
// test/conclusionTemplate.test.js.

var CONCL_TPL_KEY = 'pt_conclusion_tpl';
var CONCL_TEXT_MAX = 2000;
// Setningene, i samme rekkefølge som i editoren. Hver er [ett krav, flere].
var CONCL_FIELDS = [
  { id: 'notNovel', label: 'Ikke nytt' },
  { id: 'noStep',   label: 'Ikke oppfinnelseshøyde' },
  { id: 'ok',       label: 'Nytt, med oppfinnelseshøyde' },
  { id: 'formal',   label: 'Formelle feil' },
  { id: 'skipped',  label: 'Ikke vurdert (i.v.)' },
  { id: 'open',     label: 'Ikke ferdig vurdert' }
];

// Standardteksten for et språk, alltid med både entall og flertall.
function conclDefaults(lang) {
  var L = CLAIM_CONCL[lang], out = { end: L.end };
  CONCL_FIELDS.forEach(function(f) {
    out[f.id] = Array.isArray(L[f.id]) ? L[f.id].slice() : [L[f.id], L[f.id]];
  });
  return out;
}

// En setning på én linje, uten punktum til slutt (det settes inn av appen).
function conclTidySentence(s) {
  return s.replace(/\{\s*k\s*\}/gi, '{k}').replace(/\s+/g, ' ').trim().replace(/[\s.]+$/, '');
}

// Ryddet mal for ett språk, eller null når formen er feil (f.eks. fra en fil).
function conclNormalizeLang(raw) {
  if (!raw || typeof raw !== 'object') return null;
  function text(s) { return typeof s === 'string' && s.length <= CONCL_TEXT_MAX; }
  if (!text(raw.end)) return null;
  var out = { end: raw.end.trim() };
  var ok = CONCL_FIELDS.every(function(f) {
    var v = raw[f.id];
    if (!Array.isArray(v) || v.length !== 2 || !v.every(text)) return false;
    out[f.id] = v.map(conclTidySentence);
    return true;
  });
  return ok ? out : null;
}

// Setninger uten {k}: kravene ville falt ut av brevet uten at det synes.
function conclInvalidFields(t) {
  var out = [];
  CONCL_FIELDS.forEach(function(f) {
    t[f.id].forEach(function(s, i) { if (conclTidySentence(s).indexOf('{k}') === -1) out.push({ field: f.id, i: i }); });
  });
  return out;
}

// Hele malen: bare gyldige språk som avviker fra standard. null = standard.
function normalizeConclusionTpl(raw) {
  var out = {};
  if (!raw || typeof raw !== 'object') return null;
  ['no', 'en'].forEach(function(lang) {
    var t = conclNormalizeLang(raw[lang]);
    if (!t || conclInvalidFields(t).length) return;
    var d = conclDefaults(lang);
    var same = t.end === d.end && CONCL_FIELDS.every(function(f) { return t[f.id][0] === d[f.id][0] && t[f.id][1] === d[f.id][1]; });
    if (!same) out[lang] = t;
  });
  return out.no || out.en ? out : null;
}

function _customConclusionTemplate() {
  try { return normalizeConclusionTpl(JSON.parse(localStorage.getItem(CONCL_TPL_KEY))); }
  catch(e) { console.warn('PatentDesk: konklusjon-malen kunne ikke leses; bruker standard', e && e.name); return null; }
}

function getConclusionTemplate(lang) {
  var t = _customConclusionTemplate();
  return (t && t[lang]) || conclDefaults(lang);
}

// Returnerer false når lagringen feilet (lsSetSafe har da sagt fra).
function saveConclusionTemplate(tpl) {
  var t = normalizeConclusionTpl(tpl);
  if (t) return lsSetSafe(CONCL_TPL_KEY, JSON.stringify(t));
  try { return pdRemoveItem(CONCL_TPL_KEY); } catch(e) { return false; }
}

function conclSummary(t) {
  if (!t) return 'Standardtekst';
  return 'Egen tekst: ' + ['no', 'en'].filter(function(l) { return t[l]; })
    .map(function(l) { return CLAIM_CONCL[l].name.toLowerCase(); }).join(' og ');
}

// Krav til eksempelet: hver setning brukes én gang, med ett eller to krav.
function conclPreviewClaims(many) {
  var kinds = [{ novelty: false, inventive: false }, { novelty: true, inventive: false }, { novelty: true, inventive: true },
    { formal: true, skipped: true }, {}];
  var out = [];
  kinds.forEach(function(k) {
    for (var i = 0; i < (many ? 2 : 1); i++) {
      out.push(Object.assign({ num: out.length + 1, novelty: null, inventive: null, formal: null, dep: null }, k));
    }
  });
  return out;
}

// ── Konklusjon-mal: editoren ───────────────────────
var _conclLang = 'no', _conclDraft = null; // utkastet for begge språk, til du lagrer

function conclFieldHtml(id, i, label, value) {
  return '<textarea class="field-input concl-text" rows="2" maxlength="' + CONCL_TEXT_MAX + '" data-field="' + id + '"' +
    (i === null ? '' : ' data-i="' + i + '"') + ' aria-label="' + esc(label) + '">' + esc(value) + '</textarea>';
}

function renderConclEditor() {
  var t = _conclDraft[_conclLang];
  document.getElementById('concl-fields').innerHTML =
    '<div class="concl-row concl-head" aria-hidden="true"><span></span><span>Ett krav</span><span>Flere krav</span></div>' +
    CONCL_FIELDS.map(function(f) {
      return '<div class="concl-row"><span class="concl-label">' + esc(f.label) + '</span>' +
        conclFieldHtml(f.id, 0, f.label + ', ett krav', t[f.id][0]) +
        conclFieldHtml(f.id, 1, f.label + ', flere krav', t[f.id][1]) + '</div>';
    }).join('') +
    '<div class="concl-row concl-row-end"><span class="concl-label">Avslutning</span>' + conclFieldHtml('end', null, 'Avslutning', t.end) + '</div>';
  document.querySelectorAll('[data-concl-lang]').forEach(function(b) {
    var on = b.dataset.conclLang === _conclLang;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  _conclRefresh();
}

// Eksempelet og feilmerkingen, uten å tegne feltene på nytt (markøren står).
function _conclRefresh() {
  var t = conclNormalizeLang(_conclDraft[_conclLang]);
  var bad = conclInvalidFields(t);
  document.querySelectorAll('#concl-fields textarea[data-i]').forEach(function(el) {
    el.setAttribute('aria-invalid', String(bad.some(function(b) { return b.field === el.dataset.field && String(b.i) === el.dataset.i; })));
  });
  [['concl-preview-one', false], ['concl-preview-many', true]].forEach(function(x) {
    document.getElementById(x[0]).textContent = claimConclusionText(conclPreviewClaims(x[1]), _conclLang, t);
  });
  return bad;
}

function _conclStatus(msg) { document.getElementById('concl-status').textContent = msg; }

function _conclUpdateSummary() {
  document.getElementById('concl-settings-summary').textContent = conclSummary(_customConclusionTemplate());
}

function act_CONCLUSION_TEMPLATE_SAVE(payload) {
  if (!saveConclusionTemplate(payload.template)) return;
  _conclUpdateSummary();
  closeBackdrop('concl-backdrop');
  showToast('✓ Konklusjon-mal lagret');
  pulseConfirm(document.getElementById('btn-concl-tpl-open'));
}

document.getElementById('btn-concl-tpl-open').addEventListener('click', function() {
  _conclLang = 'no';
  _conclDraft = { no: getConclusionTemplate('no'), en: getConclusionTemplate('en') };
  _conclStatus('');
  renderConclEditor();
  openBackdrop('concl-backdrop');
});
document.querySelectorAll('[data-concl-lang]').forEach(function(b) {
  b.addEventListener('click', function() { _conclLang = b.dataset.conclLang; _conclStatus(''); renderConclEditor(); });
});
document.getElementById('concl-fields').addEventListener('input', function(e) {
  var el = e.target, t = _conclDraft[_conclLang];
  if (el.dataset.field === 'end') t.end = el.value;
  else t[el.dataset.field][Number(el.dataset.i)] = el.value;
  _conclStatus('');
  _conclRefresh();
});
document.getElementById('btn-concl-tpl-reset').addEventListener('click', function() {
  _conclDraft[_conclLang] = conclDefaults(_conclLang);
  renderConclEditor();
  _conclStatus('Standardteksten er satt inn. Lagre for å bruke den.');
});
document.getElementById('btn-concl-tpl-save').addEventListener('click', function() {
  var lang = [_conclLang, 'no', 'en'].filter(function(l) { return conclInvalidFields(_conclDraft[l]).length; })[0];
  if (lang) {
    _conclLang = lang;
    renderConclEditor();
    _conclStatus('Setningen må ha {k}, der kravene settes inn.');
    var bad = conclInvalidFields(_conclDraft[lang])[0];
    document.querySelector('#concl-fields textarea[data-field="' + bad.field + '"][data-i="' + bad.i + '"]').focus();
    return;
  }
  dispatch('CONCLUSION_TEMPLATE_SAVE', { template: _conclDraft });
});
['btn-concl-tpl-close', 'btn-concl-tpl-cancel'].forEach(function(id) {
  document.getElementById(id).addEventListener('click', function() { closeBackdrop('concl-backdrop'); });
});
document.getElementById('concl-backdrop').addEventListener('click', function(e) { if (e.target === this) closeBackdrop('concl-backdrop'); });
