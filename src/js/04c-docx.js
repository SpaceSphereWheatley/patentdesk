// ── Word-leser (.docx) ─────────────────────────────
// .docx-filer i saksmappen vises formatert i dokumentpanelene og i en ny fane
// (bare via den lokale serveren), i samme ramme som Markdown (04b-markdown.js):
// iframe med sandbox (uten skript) og streng CSP. Nettleseren pakker ut filen
// selv (DecompressionStream) og leser word/document.xml med en liten
// XML-parser, så ingen bibliotek trengs. docxToHtml lager bare sine egne
// tagger; all tekst fra filen escapes, og bare http-, https- og mailto-lenker
// blir klikkbare. Bilder, formler og innebygde objekter vises som tekst.
// Rene funksjoner — se test/docx.test.js.
var DOCX_MAX_BYTES = 20 * 1024 * 1024;
var DOCX_MAX_UNPACKED = 20 * 1024 * 1024;
var DOCX_MAX_DEPTH = 20;
var DOCX_ERR = { empty: 'Filen er tom.', invalid: 'Filen er ikke en gyldig .docx (skadet eller en annen filtype).', locked: 'Filen er passordbeskyttet og kan ikke vises her. Åpne den i Word.', tooBig: 'Filen er for stor til å vises.', unsupported: 'Nettleseren kan ikke pakke ut .docx-filer.' };
var DOCX_DOC_CSS = '.dx p,.dx h1,.dx h2,.dx h3,.dx h4,.dx h5,.dx h6{white-space:pre-wrap;tab-size:4}.dx p{margin:.45em 0}' +
  '.dx td p{margin:.2em 0}.dx-table{overflow-x:auto;margin:.8em 0}.dx table{margin:0}.dx-c{text-align:center}.dx-r{text-align:right}.dx-j{text-align:justify}' +
  '.dx-li{text-indent:-2em}.dx-l0{padding-left:2em}.dx-l1{padding-left:3.5em}.dx-l2{padding-left:5em}.dx-l3{padding-left:6.5em}' +
  '.dx-l4{padding-left:8em}.dx-l5{padding-left:9.5em}.dx-l6{padding-left:11em}.dx-l7{padding-left:12.5em}.dx-l8{padding-left:14em}' +
  '.dx-num{display:inline-block;min-width:2em;padding-right:.4em;text-indent:0;box-sizing:border-box}' +
  '.dx-page{display:block;border-top:1px dashed #d1d5db;margin:1em 0}.dx-pb{border-top:1px dashed #d1d5db;padding-top:1em;margin-top:1em}' +
  '.dx-ph{color:#687080;font-style:italic}';
// Symbol-fonten (w:sym): de vanligste tegnene i patenttekster
var DOCX_SYMBOL = { 0x41: 'Α', 0x42: 'Β', 0x43: 'Χ', 0x44: 'Δ', 0x45: 'Ε', 0x46: 'Φ', 0x47: 'Γ', 0x48: 'Η', 0x49: 'Ι', 0x4B: 'Κ', 0x4C: 'Λ', 0x4D: 'Μ', 0x4E: 'Ν', 0x4F: 'Ο', 0x50: 'Π', 0x51: 'Θ', 0x52: 'Ρ', 0x53: 'Σ', 0x54: 'Τ', 0x55: 'Υ', 0x57: 'Ω', 0x58: 'Ξ', 0x59: 'Ψ', 0x5A: 'Ζ', 0x61: 'α', 0x62: 'β', 0x63: 'χ', 0x64: 'δ', 0x65: 'ε', 0x66: 'φ', 0x67: 'γ', 0x68: 'η', 0x69: 'ι', 0x6A: 'ϕ', 0x6B: 'κ', 0x6C: 'λ', 0x6D: 'μ', 0x6E: 'ν', 0x6F: 'ο', 0x70: 'π', 0x71: 'θ', 0x72: 'ρ', 0x73: 'σ', 0x74: 'τ', 0x75: 'υ', 0x77: 'ω', 0x78: 'ξ', 0x79: 'ψ', 0x7A: 'ζ', 0xA3: '≤', 0xA5: '∞', 0xAE: '→', 0xB0: '°', 0xB1: '±', 0xB3: '≥', 0xB4: '×', 0xB7: '•', 0xB8: '÷', 0xB9: '≠', 0xBB: '≈', 0xD6: '√' };

// ── XML ──────────────────────────────────────────────
function _docxXmlDecode(s) {
  return s.indexOf('&') === -1 ? s : s.replace(/&(#x[0-9a-fA-F]{1,8}|#[0-9]{1,10}|lt|gt|amp|quot|apos);/g, function(m, e) {
    if (e[0] !== '#') return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e];
    var c = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return (c > 0 && c <= 0x10FFFF && (c < 0xD800 || c > 0xDFFF)) ? String.fromCodePoint(c) : '';
  });
}

// Liten, tilgivende XML-parser uten rekursjon: gir rotelementet som
// { n: navn, a: attributter, c: barn } (tekst som { t }), eller null.
// Navnerom-prefikser fjernes (w:p → p, r:id → id). Kaster aldri.
function docxParseXml(src) {
  var s = String(src || ''), L = s.length, i = 0;
  var root = { n: '#root', a: Object.create(null), c: [] }, stack = [root];
  // Antall åpne elementer per navn: en sluttagg uten åpent element hoppes
  // over uten å lete gjennom stakken (ellers kvadratisk tid på fiendtlig XML).
  var open = Object.create(null);
  function local(n) { return n.replace(/^[^:]*:/, ''); }
  function text(t) {
    var top = stack[stack.length - 1].c, last = top[top.length - 1];
    if (last && last.t != null) last.t += t; else top.push({ t: t });
  }
  while (i < L) {
    var lt = s.indexOf('<', i);
    if (lt < 0) lt = L;
    if (lt > i) text(_docxXmlDecode(s.slice(i, lt)));
    if (lt >= L) break;
    var e;
    if (s.startsWith('<!--', lt)) { e = s.indexOf('-->', lt + 4); i = e < 0 ? L : e + 3; continue; }
    if (s.startsWith('<![CDATA[', lt)) { e = s.indexOf(']]>', lt + 9); text(s.slice(lt + 9, e < 0 ? L : e)); i = e < 0 ? L : e + 3; continue; }
    if (s[lt + 1] === '?' || s[lt + 1] === '!') { e = s.indexOf('>', lt); i = e < 0 ? L : e + 1; continue; }
    var j = lt + 1, q = null;
    while (j < L) {
      var ch = s[j];
      if (q) { if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; else if (ch === '>') break;
      j++;
    }
    if (j >= L) break;
    var body = s.slice(lt + 1, j);
    i = j + 1;
    if (body[0] === '/') {
      var close = local(body.slice(1).trim());
      if (!open[close]) continue;
      // Hvert element tas av stakken bare én gang, så dette er lineært totalt
      var popped;
      do { popped = stack.pop(); open[popped.n]--; } while (popped.n !== close);
      continue;
    }
    var self = body[body.length - 1] === '/';
    if (self) body = body.slice(0, -1);
    var m = /^[^\s\/>]+/.exec(body);
    if (!m) continue;
    var el = { n: local(m[0]), a: Object.create(null), c: [] };
    var re = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, am, rest = body.slice(m[0].length);
    while ((am = re.exec(rest))) {
      var key = local(am[1]);
      if (!(key in el.a)) el.a[key] = _docxXmlDecode(am[2] != null ? am[2] : am[3]);
    }
    stack[stack.length - 1].c.push(el);
    if (!self) { stack.push(el); open[el.n] = (open[el.n] || 0) + 1; }
  }
  for (var r = 0; r < root.c.length; r++) if (root.c[r].n) return root.c[r];
  return null;
}

function _docxKids(el, name) {
  return el && el.c ? el.c.filter(function(c) { return c.n === name; }) : [];
}
function _docxKid(el, name) {
  if (!el || !el.c) return null;
  for (var i = 0; i < el.c.length; i++) if (el.c[i].n === name) return el.c[i];
  return null;
}
function _docxAttr(el, name) {
  return el && el.a && name in el.a ? el.a[name] : null;
}
// En av/på-egenskap (w:b, w:i …): på når den finnes, uten val eller med en sann val
function _docxOn(el) {
  if (!el) return false;
  var v = _docxAttr(el, 'val');
  return v == null || ['0', 'false', 'off', 'none'].indexOf(String(v).toLowerCase()) === -1;
}

// ── Stiler, nummerering, relasjoner ──────────────────
function _docxStyles(root) {
  var out = Object.create(null);
  _docxKids(root, 'style').forEach(function(st) {
    var id = _docxAttr(st, 'styleId');
    if (id == null) return;
    var pPr = _docxKid(st, 'pPr'), numPr = _docxKid(pPr, 'numPr');
    var ol = parseInt(_docxAttr(_docxKid(pPr, 'outlineLvl'), 'val'), 10);
    out[id] = {
      name: _docxAttr(_docxKid(st, 'name'), 'val') || '',
      basedOn: _docxAttr(_docxKid(st, 'basedOn'), 'val'),
      outline: isNaN(ol) ? null : ol,
      numId: numPr ? _docxAttr(_docxKid(numPr, 'numId'), 'val') : null,
      ilvl: numPr ? _docxAttr(_docxKid(numPr, 'ilvl'), 'val') : null
    };
  });
  return out;
}

function _docxNumbering(root) {
  var abs = Object.create(null), nums = Object.create(null);
  _docxKids(root, 'abstractNum').forEach(function(an) {
    var lvls = Object.create(null);
    _docxKids(an, 'lvl').forEach(function(l) {
      var start = parseInt(_docxAttr(_docxKid(l, 'start'), 'val'), 10);
      lvls[_docxAttr(l, 'ilvl')] = {
        start: isNaN(start) ? 1 : start,
        fmt: _docxAttr(_docxKid(l, 'numFmt'), 'val') || 'decimal',
        text: _docxAttr(_docxKid(l, 'lvlText'), 'val') || ''
      };
    });
    abs[_docxAttr(an, 'abstractNumId')] = lvls;
  });
  _docxKids(root, 'num').forEach(function(n) {
    var overrides = Object.create(null), any = false;
    _docxKids(n, 'lvlOverride').forEach(function(o) {
      var v = parseInt(_docxAttr(_docxKid(o, 'startOverride'), 'val'), 10);
      if (!isNaN(v)) { overrides[_docxAttr(o, 'ilvl')] = v; any = true; }
    });
    nums[_docxAttr(n, 'numId')] = { abs: _docxAttr(_docxKid(n, 'abstractNumId'), 'val'), overrides: overrides, restart: any };
  });
  return { abs: abs, nums: nums };
}

function _docxRels(root) {
  var out = Object.create(null);
  _docxKids(root, 'Relationship').forEach(function(r) {
    out[_docxAttr(r, 'Id')] = {
      type: _docxAttr(r, 'Type') || '', target: _docxAttr(r, 'Target') || '',
      external: _docxAttr(r, 'TargetMode') === 'External'
    };
  });
  return out;
}

function _docxRoman(n) {
  var v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  var s = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'], out = '';
  for (var i = 0; i < v.length; i++) while (n >= v[i]) { out += s[i]; n -= v[i]; }
  return out;
}
// a … z, aa … zz, aaa … (som Word)
function _docxLetters(n) {
  return String.fromCharCode(97 + (n - 1) % 26).repeat(Math.floor((n - 1) / 26) + 1);
}
function _docxFmtNum(n, fmt) {
  if (fmt === 'none') return '';
  if (n >= 1 && n <= 3999) {
    if (fmt === 'lowerRoman') return _docxRoman(n).toLowerCase();
    if (fmt === 'upperRoman') return _docxRoman(n);
  }
  if (n >= 1 && n <= 780) {
    if (fmt === 'lowerLetter') return _docxLetters(n);
    if (fmt === 'upperLetter') return _docxLetters(n).toUpperCase();
  }
  if (fmt === 'decimalZero' && n >= 0 && n < 10) return '0' + n;
  return String(n);
}

// Nummerteksten for et avsnitt (rå tekst, ikke escapet), eller null.
// Tellere deles av alle num-er på samme liste, unntatt en num med
// startOverride, som starter sin egen. Dypere nivåer starter på nytt.
function _docxNumText(ctx, numId, ilvl) {
  var num = ctx.numbering.nums[numId];
  var lvls = num ? ctx.numbering.abs[num.abs] : null;
  if (!lvls) return null;
  var key = num.restart ? 'n' + numId : 'a' + num.abs;
  var st = ctx.counters[key] || (ctx.counters[key] = []);
  var def = function(k) { return lvls[k] || { start: 1, fmt: 'decimal', text: '' }; };
  var startOf = function(k) { return num.overrides[k] != null ? num.overrides[k] : def(k).start; };
  st[ilvl] = st[ilvl] == null ? startOf(ilvl) : st[ilvl] + 1;
  for (var k = ilvl + 1; k < 9; k++) st[k] = null;
  var d = def(ilvl);
  if (d.fmt === 'bullet') return d.text.replace(/[-]/g, '•');
  return d.text.replace(/%([1-9])/g, function(m, x) {
    var lv = Number(x) - 1;
    if (lv > ilvl) return '';
    return _docxFmtNum(st[lv] == null ? startOf(lv) : st[lv], def(lv).fmt);
  });
}

// ── Innhold ──────────────────────────────────────────
function _docxRun(r, ctx, depth) {
  var rPr = _docxKid(r, 'rPr');
  if (_docxOn(_docxKid(rPr, 'vanish'))) return '';
  var out = '';
  var ph = function(t) { return !ctx.hidden ? '<span class="dx-ph">[' + t + ']</span>' : ''; };
  (function walk(el, d) {
    if (d > DOCX_MAX_DEPTH) return;
    el.c.forEach(function(c) {
      var shown = !ctx.hidden;
      switch (c.n) {
        case 't': if (shown) out += esc(c.c.map(function(x) { return x.t || ''; }).join('')); break;
        case 'tab': case 'ptab': if (shown) out += '\t'; break;
        case 'br': if (shown) out += _docxAttr(c, 'type') === 'page' ? '<span class="dx-page"></span>' : '<br>'; break;
        case 'cr': if (shown) out += '<br>'; break;
        case 'noBreakHyphen': if (shown) out += '‑'; break;
        case 'sym': {
          var code = parseInt(_docxAttr(c, 'char'), 16);
          if (code >= 0xF000 && code <= 0xF0FF) code -= 0xF000;
          var ch = DOCX_SYMBOL[code] || (code >= 0x20 && code < 0x7F ? String.fromCharCode(code) : '');
          if (shown) out += esc(ch);
          break;
        }
        case 'fldChar': {
          var t = _docxAttr(c, 'fldCharType');
          var top = ctx.fields.length - 1;
          if (t === 'begin') { ctx.fields.push(true); ctx.hidden++; }
          else if (t === 'separate') { if (top >= 0 && ctx.fields[top]) { ctx.fields[top] = false; ctx.hidden--; } }
          else if (t === 'end' && top >= 0) { if (ctx.fields.pop()) ctx.hidden--; }
          break;
        }
        case 'drawing': case 'pict': out += ph(_docxHasTextBox(c) ? 'tekstboks' : 'bilde'); break;
        case 'object': out += ph('objekt'); break;
        case 'AlternateContent': {
          var alt = _docxKid(c, 'Choice') || _docxKid(c, 'Fallback');
          if (alt) walk(alt, d + 1);
          break;
        }
        default: break;
      }
    });
  })(r, depth);
  if (!out) return '';
  var va = _docxAttr(_docxKid(rPr, 'vertAlign'), 'val');
  if (va === 'subscript') out = '<sub>' + out + '</sub>';
  else if (va === 'superscript') out = '<sup>' + out + '</sup>';
  if (_docxOn(_docxKid(rPr, 'strike')) || _docxOn(_docxKid(rPr, 'dstrike'))) out = '<s>' + out + '</s>';
  if (_docxOn(_docxKid(rPr, 'u'))) out = '<u>' + out + '</u>';
  if (_docxOn(_docxKid(rPr, 'i'))) out = '<em>' + out + '</em>';
  if (_docxOn(_docxKid(rPr, 'b'))) out = '<strong>' + out + '</strong>';
  return out;
}

// Inneholder tegningen en tekstboks? (søker uten rekursjon, stopper ved første)
function _docxHasTextBox(el) {
  var todo = [el];
  while (todo.length) {
    var e = todo.pop();
    if (e.n === 'txbxContent') return true;
    if (e.c) for (var i = 0; i < e.c.length; i++) if (e.c[i].n) todo.push(e.c[i]);
  }
  return false;
}

// Innholdet i et avsnitt (eller en beholder inni det) som HTML.
function _docxInline(el, ctx, depth) {
  if (!el || depth > DOCX_MAX_DEPTH) return '';
  var out = '';
  el.c.forEach(function(c) {
    switch (c.n) {
      case 'r': out += _docxRun(c, ctx, depth + 1); break;
      case 'hyperlink': {
        var inner = _docxInline(c, ctx, depth + 1);
        var rel = ctx.rels[_docxAttr(c, 'id')];
        var url = rel && rel.external ? mdSafeUrl(rel.target) : null;
        out += url && inner ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>' : inner;
        break;
      }
      case 'ins': case 'moveTo': case 'smartTag': case 'customXml': case 'fldSimple': case 'dir': case 'bdo':
        out += _docxInline(c, ctx, depth + 1); break;
      case 'sdt': out += _docxInline(_docxKid(c, 'sdtContent'), ctx, depth + 1); break;
      case 'AlternateContent': out += _docxInline(_docxKid(c, 'Choice') || _docxKid(c, 'Fallback'), ctx, depth + 1); break;
      case 'oMath': case 'oMathPara':
        if (!ctx.hidden) out += '<span class="dx-ph">[formel]</span>';
        break;
      default: break;
    }
  });
  return out;
}

// Overskriftsnivå 1–6 fra stilen (navn, id eller dispositionsnivå), ellers 0.
function _docxHeading(ctx, styleId) {
  var seen = [], id = styleId;
  while (id != null && seen.indexOf(id) === -1 && seen.length < 20) {
    seen.push(id);
    var st = ctx.styles[id];
    var m = /^(?:heading|overskrift)\s*([1-6])$/i.exec(st ? st.name : '') || (seen.length === 1 && /^(?:heading|overskrift)\s*([1-6])$/i.exec(id));
    if (m) return Number(m[1]);
    if (st && /^(title|tittel)$/i.test(st.name)) return 1;
    if (st && st.outline != null) return st.outline >= 0 && st.outline <= 5 ? st.outline + 1 : 0;
    id = st ? st.basedOn : null;
  }
  return 0;
}

// Nummereringen fra stilen (følger basedOn), som { numId, ilvl } eller null.
function _docxStyleNum(ctx, styleId) {
  var seen = [], id = styleId;
  while (id != null && seen.indexOf(id) === -1 && seen.length < 20) {
    seen.push(id);
    var st = ctx.styles[id];
    if (!st) return null;
    if (st.numId != null) return { numId: st.numId, ilvl: st.ilvl };
    id = st.basedOn;
  }
  return null;
}

function _docxPara(p, ctx, depth) {
  var pPr = _docxKid(p, 'pPr');
  var inner = _docxInline(p, ctx, depth + 1);
  if (!inner && _docxKid(_docxKid(pPr, 'rPr'), 'del')) return '';
  var styleId = _docxAttr(_docxKid(pPr, 'pStyle'), 'val');
  var ol = parseInt(_docxAttr(_docxKid(pPr, 'outlineLvl'), 'val'), 10);
  var level = !isNaN(ol) ? (ol >= 0 && ol <= 5 ? ol + 1 : 0) : _docxHeading(ctx, styleId);
  var cls = [], numHtml = '';
  var numPr = _docxKid(pPr, 'numPr');
  var sn = _docxStyleNum(ctx, styleId);
  var numId = numPr && _docxKid(numPr, 'numId') ? _docxAttr(_docxKid(numPr, 'numId'), 'val') : (sn ? sn.numId : null);
  var ilvl = parseInt((numPr && _docxKid(numPr, 'ilvl') ? _docxAttr(_docxKid(numPr, 'ilvl'), 'val') : null) || (sn ? sn.ilvl : null) || 0, 10);
  if (isNaN(ilvl) || ilvl < 0 || ilvl > 8) ilvl = 0;
  if (numId != null && numId !== '0') {
    var t = _docxNumText(ctx, numId, ilvl);
    if (t != null) {
      cls.push('dx-li', 'dx-l' + ilvl);
      if (t) numHtml = '<span class="dx-num">' + esc(t) + '</span>';
    }
  }
  var jc = _docxAttr(_docxKid(pPr, 'jc'), 'val');
  if (jc === 'center') cls.push('dx-c');
  else if (jc === 'right' || jc === 'end') cls.push('dx-r');
  else if (jc === 'both' || jc === 'distribute') cls.push('dx-j');
  if (_docxOn(_docxKid(pPr, 'pageBreakBefore'))) cls.push('dx-pb');
  var content = numHtml + inner;
  if (!content) { content = '<br>'; if (!level) cls.push('dx-empty'); }
  var tag = level ? 'h' + level : 'p';
  return '<' + tag + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + '>' + content + '</' + tag + '>';
}

// Elementer av navnet name i el, også inni innholdskontroller og egendefinert XML.
function _docxFlatKids(el, name, depth, out) {
  out = out || [];
  if (!el || depth > DOCX_MAX_DEPTH) return out;
  el.c.forEach(function(c) {
    if (c.n === name) out.push(c);
    else if (c.n === 'sdt') _docxFlatKids(_docxKid(c, 'sdtContent'), name, depth + 1, out);
    else if (c.n === 'customXml') _docxFlatKids(c, name, depth + 1, out);
  });
  return out;
}

function _docxTable(tbl, ctx, depth) {
  if (depth > DOCX_MAX_DEPTH) return '';
  var clamp = function(v, lo, def) { v = parseInt(v, 10); return isNaN(v) ? def : Math.max(lo, Math.min(64, v)); };
  var rows = _docxFlatKids(tbl, 'tr', 0).map(function(tr) {
    var before = clamp(_docxAttr(_docxKid(_docxKid(tr, 'trPr'), 'gridBefore'), 'val'), 0, 0);
    var col = before;
    var cells = _docxFlatKids(tr, 'tc', 0).map(function(tc) {
      var tcPr = _docxKid(tc, 'tcPr');
      var span = clamp(_docxAttr(_docxKid(tcPr, 'gridSpan'), 'val'), 1, 1);
      var vmEl = _docxKid(tcPr, 'vMerge');
      var vm = vmEl ? (_docxAttr(vmEl, 'val') === 'restart' ? 'restart' : 'continue') : null;
      var cell = { tc: tc, col: col, span: span, vm: vm };
      col += span;
      return cell;
    });
    var byCol = Object.create(null);
    cells.forEach(function(c) { byCol[c.col] = c; });
    return { before: before, cells: cells, byCol: byCol };
  });
  var out = '<div class="dx-table"><table><tbody>';
  rows.forEach(function(row, r) {
    out += '<tr>';
    if (row.before) out += '<td' + (row.before > 1 ? ' colspan="' + row.before + '"' : '') + '></td>';
    row.cells.forEach(function(c) {
      if (c.vm === 'continue') return;
      var rowspan = 1;
      if (c.vm === 'restart') {
        for (var r2 = r + 1; r2 < rows.length; r2++) {
          var below = rows[r2].byCol[c.col];
          if (!below || below.vm !== 'continue') break;
          rowspan++;
        }
      }
      out += '<td' + (c.span > 1 ? ' colspan="' + c.span + '"' : '') + (rowspan > 1 ? ' rowspan="' + rowspan + '"' : '') + '>' +
        _docxBlocks(c.tc, ctx, depth + 1) + '</td>';
    });
    out += '</tr>';
  });
  return out + '</tbody></table></div>';
}

function _docxBlocks(el, ctx, depth) {
  if (!el || depth > DOCX_MAX_DEPTH) return '';
  var out = '';
  el.c.forEach(function(c) {
    switch (c.n) {
      case 'p': out += _docxPara(c, ctx, depth); break;
      case 'tbl': out += _docxTable(c, ctx, depth + 1); break;
      case 'sdt': out += _docxBlocks(_docxKid(c, 'sdtContent'), ctx, depth + 1); break;
      case 'customXml': case 'ins': case 'moveTo': out += _docxBlocks(c, ctx, depth + 1); break;
      default: break;
    }
  });
  return out;
}

// parts: { document, styles, numbering, rels } som XML-tekst (bare document
// er påkrevd). Gir HTML-en for dokumentet, eller kaster DOCX_ERR.invalid.
function docxToHtml(parts) {
  var p = parts || {};
  var root = docxParseXml(p.document);
  var body = root && root.n === 'document' ? _docxKid(root, 'body') : null;
  if (!body) throw new Error(DOCX_ERR.invalid);
  var ctx = {
    styles: _docxStyles(p.styles ? docxParseXml(p.styles) : null),
    numbering: _docxNumbering(p.numbering ? docxParseXml(p.numbering) : null),
    rels: _docxRels(p.rels ? docxParseXml(p.rels) : null),
    counters: Object.create(null),
    // Feltkoder: stakk (true = i koden, før separate) og antall skjulte nivåer
    fields: [],
    hidden: 0
  };
  return _docxBlocks(body, ctx, 0);
}

// ── ZIP ──────────────────────────────────────────────
// Oppføringene i ZIP-filen bytes (Uint8Array) etter navn:
// { method, csize, size, start, encrypted }. Kaster DOCX_ERR-meldinger.
function docxZipEntries(bytes) {
  var n = bytes ? bytes.length : 0;
  if (!n) throw new Error(DOCX_ERR.empty);
  // Et passordbeskyttet Office-dokument er en OLE-fil, ikke en ZIP
  if (n >= 8 && bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) throw new Error(DOCX_ERR.locked);
  var bad = function() { return new Error(DOCX_ERR.invalid); };
  var u16 = function(o) { return bytes[o] | (bytes[o + 1] << 8); };
  var u32 = function(o) { return u16(o) + u16(o + 2) * 65536; };
  var eocd = -1;
  for (var i = n - 22; i >= 0 && i >= n - 22 - 65535; i--) if (u32(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw bad();
  var count = u16(eocd + 10), cdOff = u32(eocd + 16);
  if (cdOff + u32(eocd + 12) > eocd) throw bad();
  var out = Object.create(null), p = cdOff;
  for (var k = 0; k < count; k++) {
    if (p + 46 > eocd || u32(p) !== 0x02014b50) throw bad();
    var nl = u16(p + 28), lo = u32(p + 42), csize = u32(p + 20);
    if (p + 46 + nl > eocd) throw bad();
    var name = '';
    for (var c = 0; c < nl; c++) name += String.fromCharCode(bytes[p + 46 + c]);
    if (lo + 30 > n || u32(lo) !== 0x04034b50) throw bad();
    var start = lo + 30 + u16(lo + 26) + u16(lo + 28);
    if (start + csize > n) throw bad();
    out[name] = { method: u16(p + 10), csize: csize, size: u32(p + 24), start: start, encrypted: (u16(p + 8) & 1) === 1 };
    p += 46 + nl + u16(p + 30) + u16(p + 32);
  }
  return out;
}

// Pakker ut én oppføring (0 = lagret, 8 = deflate) og stopper ved limit
// byte, uansett hvilken størrelse filen selv oppgir.
function docxInflate(data, method, limit) {
  if (method === 0) return data.length > limit ? Promise.reject(new Error(DOCX_ERR.tooBig)) : Promise.resolve(data);
  if (method !== 8) return Promise.reject(new Error(DOCX_ERR.invalid));
  if (typeof DecompressionStream !== 'function') return Promise.reject(new Error(DOCX_ERR.unsupported));
  var reader, chunks = [], total = 0;
  try {
    reader = new Response(data).body.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  } catch (e) { return Promise.reject(new Error(DOCX_ERR.unsupported)); } // eldre nettleser uten deflate-raw
  function pump() {
    return reader.read().then(function(r) {
      if (r.done) {
        var all = new Uint8Array(total), o = 0;
        chunks.forEach(function(ch) { all.set(ch, o); o += ch.length; });
        return all;
      }
      total += r.value.length;
      if (total > limit) {
        reader.cancel().catch(function() { /* allerede avbrutt */ });
        throw new Error(DOCX_ERR.tooBig);
      }
      chunks.push(r.value);
      return pump();
    });
  }
  return pump().catch(function(e) {
    throw (e && e.message === DOCX_ERR.tooBig) ? e : new Error(DOCX_ERR.invalid);
  });
}

function _docxDecodeText(b) {
  var utf16 = b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE;
  return new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(b);
}

// Stien til target sett fra mappen dir ('word/'); '/x' er fra roten.
function _docxResolve(dir, target) {
  var parts = (target[0] === '/' ? target.slice(1) : dir + target).split('/'), out = [];
  parts.forEach(function(s) {
    if (s === '..') out.pop();
    else if (s && s !== '.') out.push(s);
  });
  return out.join('/');
}
// Den første interne relasjonen der typen ender på kind, som sti, eller null.
function _docxRelTarget(relsXml, dir, kind) {
  var rels = _docxRels(relsXml ? docxParseXml(relsXml) : null);
  for (var id in rels) {
    var r = rels[id];
    if (!r.external && r.target && r.type.slice(-kind.length - 1) === '/' + kind) return _docxResolve(dir, r.target);
  }
  return null;
}

// Hele .docx-filen (Uint8Array) som HTML. Avviser med en DOCX_ERR-melding.
function docxBytesToHtml(bytes) {
  return Promise.resolve().then(function() {
    var entries = docxZipEntries(bytes);
    var budget = DOCX_MAX_UNPACKED;
    var read = function(name) {
      var e = name ? entries[name] : null;
      if (!e) return Promise.resolve(null);
      if (e.encrypted) return Promise.reject(new Error(DOCX_ERR.locked));
      return docxInflate(bytes.subarray(e.start, e.start + e.csize), e.method, budget).then(function(b) {
        budget -= b.length;
        return _docxDecodeText(b);
      });
    };
    var parts = {};
    return read('_rels/.rels').then(function(rootRels) {
      var main = _docxRelTarget(rootRels, '', 'officeDocument') || 'word/document.xml';
      if (!entries[main]) throw new Error(DOCX_ERR.invalid);
      var dir = main.replace(/[^\/]*$/, '');
      parts.main = main;
      parts.dir = dir;
      return read(dir + '_rels/' + main.slice(dir.length) + '.rels');
    }).then(function(rels) {
      parts.rels = rels;
      return read(parts.main);
    }).then(function(d) {
      parts.document = d;
      return read(_docxRelTarget(parts.rels, parts.dir, 'numbering') || parts.dir + 'numbering.xml');
    }).then(function(nx) {
      parts.numbering = nx;
      return read(_docxRelTarget(parts.rels, parts.dir, 'styles') || parts.dir + 'styles.xml');
    }).then(function(sx) {
      parts.styles = sx;
      return docxToHtml(parts);
    });
  });
}

// Meldingen når filen ikke kan hentes (status 0 = ingen kontakt), ellers null.
function docxReadProblem(status, size) {
  if (!status) return 'Kunne ikke lese filen (ingen kontakt med serveren).';
  if (status < 200 || status >= 300) return 'Kunne ikke lese filen (' + status + ').';
  if (size > DOCX_MAX_BYTES) return DOCX_ERR.tooBig;
  return null;
}

// Henter filen fra den lokale serveren og gir hele dokumentet som skal vises.
function docxLoadDocument(url, title) {
  var show = function(body) { return mdDocumentHtml(title, '<div class="dx">' + body + '</div>', DOCX_DOC_CSS); };
  var problem = function(msg) { return show('<p class="md-problem">' + esc(msg) + '</p>'); };
  var known = function(e) {
    var m = e && e.message;
    return Object.keys(DOCX_ERR).some(function(k) { return DOCX_ERR[k] === m; }) ? m : DOCX_ERR.invalid;
  };
  var ctl = typeof AbortController === 'function' ? new AbortController() : null;
  return fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function(res) {
    if (!res.ok) return problem(docxReadProblem(res.status, 0));
    var tooBig = docxReadProblem(res.status, Number(res.headers.get('Content-Length')) || 0);
    if (tooBig) { if (ctl) ctl.abort(); return problem(tooBig); }
    return res.arrayBuffer().then(function(buf) {
      var p = docxReadProblem(res.status, buf.byteLength);
      if (p) return problem(p);
      return docxBytesToHtml(new Uint8Array(buf)).then(show, function(e) { return problem(known(e)); });
    });
  }).catch(function() { return problem(docxReadProblem(0, 0)); });
}

// Et formatert dokument (.md eller .docx) til panelet eller fanen; title er
// filnavnet, og filtypen velger leseren.
function docRenderedLoad(url, title) {
  return _fileIsDocx(title) ? docxLoadDocument(url, title) : mdLoadDocument(url, title);
}
