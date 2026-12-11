// ════════════════════════════════════════════════════════════════════════════
// ── Sjekk mot SANT ─────────────────────────────────
// Saksoversikten fra SANT limes inn, og forskjellene mot sakene i PatentDesk
// vises: frist, status, tittel og saker som bare finnes på én side. SANT er
// fasit. Ingenting lagres før du klikker «Bruk», og ingenting sendes til SANT.
// Innlimingen og forskjellene lever bare mens dialogen er åpen (ingen lagrede
// data).
//
// Alt som avhenger av formatet fra SANT, ligger i parseSantOverview (leseren).
// Resten tar rader i et fast format og vet ingenting om innlimingen:
//   { caseNo, dueDate?, status?, title?, kind? }
//   caseNo  – saksnummeret slik SANT viser det
//   dueDate – fristen for saken, 'YYYY-MM-DD' (tom/mangler = sammenlignes ikke)
//   status  – PatentDesk-status ('ny', 'fristarkiv', 'viderebehandling',
//             'avsluttet', OP-fase), når leseren kan avgjøre den sikkert;
//             mangler = sammenlignes ikke. Leseren for SANT gir den aldri.
//   title   – tittelen (mangler = sammenlignes ikke). SANT avkorter lange
//             titler med «(...)»: da sammenlignes bare starten.
//   kind    – SANTs egen oppgavetekst, vises bare som tekst
//
// Regler:
// - Saker kobles på saksnummer uten mellomrom og uten forskjell på store og
//   små bokstaver. 20261406P og 20261406 er ikke samme sak; et slikt par vises
//   som uklart.
// - Frist mot dueDate, den faktiske fristen — ikke planen (buffer). Ny,
//   Viderebehandling, Fristarkiv (søkerens frist) og oppdrag kan oppdateres.
// - OP-saker: det er ikke sikkert hvilken fase SANT-fristen gjelder. Forskjellen
//   vises, men brukes ikke.
// - Status vises, men brukes aldri herfra: et statusbytte går gjennom
//   saksflyten (historikk, statistikk, søkerens frist).
// - Saksoversikten i SANT viser bare dine oppgaver på patentsøknader. Saker i
//   Fristarkiv, oppdrag og OP-saker som ikke står der, telles bare
//   (notCompared); de står ikke under «Bare i PatentDesk».

// Leseren: saksoversikten kopiert fra SANT → rader i formatet over. Gir
// { rows } eller { rows: [], empty: true }. Kopien er en tabell med tabulator
// mellom cellene, og hver sak går over flere linjer:
//   [merknad]  20251420  [Utløpt frist ]2026.12.24  Redigere
//   Oppdatere realitetsbehandling  [kommentar]
//   Redigere  ABC  SØKER, STED  FULLMEKTIG|-  Ja|AKS  Tittel
// En sak starter med en celle med saksnummer (8 siffer, ev. P) rett fulgt av
// en celle med frist. Oppgaveteksten (kind) er første celle etter fristen som
// ikke er «Redigere». Tittelen er siste celle på linja som starter med
// «Redigere», bare når linja har minst 6 celler (ellers er kolonnen usikker).
// Status leses aldri. Ren funksjon — se test/santDiff.test.js og
// test/fixtures/sant-overview.txt.
// Sikkerhet: bare ren tekst fra utklippstavlen (aldri text/html), linje for
// linje og celle for celle, regexer uten nøstede kvantorer og med lengdegrense
// før regexen, ingen feilmelding med innlimt tekst.
// Settes til false hvis leseren må tas ut igjen: da er «Sjekk mot SANT» merket
// «Under arbeid» (knappen og dialogen), se santWipSync.
var SANT_READER_READY = true;
// Største innliming som behandles, og lengste tittel som tas imot fra SANT
// (samme grense som tittelfeltet i «Rediger sak»). Oppgaveteksten kuttes.
var SANT_MAX_CHARS = 1000000;
var SANT_TITLE_MAX = 200;
var SANT_KIND_MAX = 200;

// Cellene på én linje, uten usynlige tegn og uten tomme celler på slutten.
function _santCells(line) {
  var cells = line.split('\t').map(function(c) { return santClean(c).trim(); });
  while (cells.length && !cells[cells.length - 1]) cells.pop();
  return cells;
}

function parseSantOverview(text) {
  if (!String(text || '').trim()) return { rows: [], empty: true };
  var reNo = /^\d{8}[Pp]?$/;
  var reDate = /^[^\d\t]{0,40}(\d{4}\.\d{2}\.\d{2})$/;
  var recs = [], cur = null;
  String(text).split(/\r\n|\n|\r/).forEach(function(line) {
    var cells = _santCells(line);
    for (var i = 0; i + 1 < cells.length; i++) {
      var cn = cells[i];
      if (cn.length > 9 || !reNo.test(cn)) continue;
      var dc = cells[i + 1];
      var m = dc.length <= 60 ? reDate.exec(dc) : null;
      if (!m) continue;
      cur = { row: { caseNo: cn, dueDate: parseDate(m[1]) }, after: cells.slice(i + 2), lines: [] };
      recs.push(cur);
      return;
    }
    if (cur) cur.lines.push(cells);
  });
  return { rows: recs.map(function(r) {
    var row = r.row;
    // Oppgaveteksten: før linja som starter med «Redigere» (der står
    // saksbehandlerens initialer). Linje for linje, uten å kopiere dem sammen.
    var lines = [r.after].concat(r.lines), kind = '';
    for (var k = 0; k < lines.length && !kind; k++) {
      if (k > 0 && lines[k][0] === 'Redigere') break;
      for (var i = 0; i < lines[k].length; i++) {
        if (lines[k][i] && lines[k][i] !== 'Redigere') { kind = lines[k][i]; break; }
      }
    }
    if (kind) row.kind = kind.slice(0, SANT_KIND_MAX);
    for (var j = r.lines.length - 1; j >= 0; j--) {
      var l = r.lines[j];
      if (l[0] === 'Redigere') { if (l.length >= 6) row.title = l[l.length - 1]; break; }
    }
    return row;
  }) };
}

// Nøkkelen et saksnummer sammenlignes på.
// Tekst fra SANT uten usynlige tegn (nullbreddemellomrom, bløt bindestrek, BOM,
// retningstegn som kan snu teksten). Dette er teksten som vises og lagres:
// SANTs egne tegn beholdes (CO₂ forblir CO₂).
function santClean(s) {
  return String(s == null ? '' : s).normalize('NFC').replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '');
}

// Bare til sammenligning: samme tegnform (NFKC) på toppen av santClean.
function santFold(s) {
  return santClean(s).normalize('NFKC');
}

function santCnKey(cn) {
  return santFold(cn).replace(/\s+/g, '').toLowerCase();
}

// Titler er like når bare mellomrom og store/små bokstaver skiller.
function santNormTitle(t) {
  return santFold(t).replace(/\s+/g, ' ').trim().toLowerCase();
}

function _santHas(v) { return v != null && String(v).trim() !== ''; }

// SANT avkorter lange titler med «(...)» på slutten. Gir starten (kan være
// tom) for en avkortet tittel, ellers null. Ren funksjon.
function santTitleCut(t) {
  t = String(t == null ? '' : t);
  if (t.length > SANT_TITLE_MAX + 10) return null;
  var m = /\((?:\.\.\.|…)\)$/.exec(t);
  return m ? t.slice(0, m.index).trim() : null;
}

// En dato fra SANT til sammenligning: samme dato skrevet på to måter er lik.
function _santDateKey(v) {
  var t = _santHas(v) ? String(v).trim() : '';
  return t && isValidDate(t) ? parseDate(t) : t;
}

// Forskjellene mellom radene fra SANT og sakene. todayIso: 'YYYY-MM-DD'. Gir
//   total    – antall ulike saksnumre fra SANT
//   same     – saker som stemmer
//   diffs    – [{ id, caseId, cn, type, status, kind, field: 'dueDate'|'title',
//                 pd, sant, delta, overdue, checked }] — kan brukes
//   unclear  – [{ caseId, cn, type, status, kind, reason, pd, sant, estimate,
//                 near, count }] — vises, brukes aldri
//   onlySant – [{ cn, title, date, kind, status }]
//   onlyPd   – [{ caseId, cn, type, status, title, dueDate }] — bare åpne
//              patentsøknader som ikke er i Fristarkiv
//   notCompared – { fristarkiv, other }: saker som ikke står i innlimingen og
//              heller ikke i saksoversikten i SANT (Fristarkiv; oppdrag og OP)
// Ren funksjon — se test/santDiff.test.js.
function santDiff(rows, cases, todayIso) {
  var out = { total: 0, same: 0, diffs: [], unclear: [], onlySant: [], onlyPd: [],
    notCompared: { fristarkiv: 0, other: 0 } };
  // Uten prototype: saksnumre som «constructor» eller «__proto__» er vanlige nøkler
  var byKey = Object.create(null);
  (cases || []).forEach(function(c) {
    if (!c || c.provisional) return;
    var k = santCnKey(c.caseNumber);
    if (!k) return;
    (byKey[k] = byKey[k] || []).push(c);
  });
  // Samme saksnummer flere ganger: likt teller én gang, ulikt er uklart
  var order = [], firstByKey = Object.create(null), conflict = Object.create(null);
  (rows || []).forEach(function(r) {
    var k = santCnKey(r && r.caseNo);
    if (!k) return;
    if (!firstByKey[k]) { firstByKey[k] = r; order.push(k); return; }
    var f = firstByKey[k];
    if (_santDateKey(f.dueDate) !== _santDateKey(r.dueDate) || String(f.status || '') !== String(r.status || '') ||
        santNormTitle(f.title) !== santNormTitle(r.title)) conflict[k] = true;
  });
  out.total = order.length;
  var pasted = Object.create(null), nearUsed = Object.create(null);
  order.forEach(function(k) { pasted[k] = true; });

  function base(c, r) {
    return { caseId: c ? c.id : null, cn: c ? c.caseNumber : santClean(String(r.caseNo)), type: c ? (c.type || 'sak') : null,
      status: c ? c.status : null, kind: r.kind ? santClean(String(r.kind)) : '' };
  }
  function unclear(c, r, reason, extra) {
    out.unclear.push(Object.assign(base(c, r), { reason: reason }, extra || {}));
  }

  order.forEach(function(k) {
    var r = firstByKey[k];
    var list = byKey[k] || [];
    var rDate = _santHas(r.dueDate) ? String(r.dueDate).trim() : '';
    // Status fra en fast liste: alt annet regnes som manglende
    var rStatus = _santHas(r.status) ? String(r.status).trim() : '';
    if (rStatus && !Object.prototype.hasOwnProperty.call(STATUS_CONFIG, rStatus)) rStatus = '';
    if (conflict[k]) { unclear(list.length === 1 ? list[0] : null, r, 'paste-conflict'); return; }
    if (!list.length) {
      // 20261406P mot 20261406 (eller omvendt): kanskje samme sak
      var alt = /p$/.test(k) ? k.slice(0, -1) : k + 'p';
      var near = !pasted[alt] && byKey[alt] && byKey[alt].length === 1 ? byKey[alt][0] : null;
      if (near && /^\d{8}p?$/.test(k)) {
        nearUsed[alt] = true;
        unclear(null, r, 'near', { near: near.caseNumber, nearId: near.id, sant: rDate });
        return;
      }
      if (rStatus === 'avsluttet') return; // avsluttet i SANT og ikke her: ingenting å gjøre
      out.onlySant.push({ cn: santClean(r.caseNo), title: r.title ? santClean(r.title) : '', date: rDate,
        kind: r.kind ? santClean(String(r.kind)) : '', status: rStatus });
      return;
    }
    if (list.length > 1) { unclear(null, r, 'pd-dup', { count: list.length, sant: rDate }); return; }
    var c = list[0];
    var found = 0;
    // Status: bare vist. Uten status fra SANT betyr «står i lista» at saken er åpen der.
    if (rStatus ? rStatus !== c.status : c.status === 'avsluttet') {
      found++;
      unclear(c, r, rStatus ? 'status' : 'closed', { pd: c.status, sant: rStatus });
    }
    if (c.status === 'avsluttet' || rStatus === 'avsluttet') { if (!found) out.same++; return; }
    if (rDate && !isValidDate(rDate)) {
      found++;
      unclear(c, r, 'bad-date', { pd: c.dueDate || '', sant: santClean(rDate) });
    } else if (rDate && parseDate(rDate) !== c.dueDate) {
      rDate = parseDate(rDate);
      found++;
      if (isOpCase(c)) {
        unclear(c, r, 'op-date', { pd: c.dueDate || '', sant: rDate, estimate: opDueIsEstimate(c) });
      } else {
        // Forfalt følger deadlineFor (planen, eller den faktiske fristen for en
        // utsatt sak). Fristarkiv er søkerens frist: aldri forfalt, bare passert.
        var dl = c.dueDate ? deadlineFor(c) : '';
        var applicant = c.status === 'fristarkiv' && c.type !== 'oppdrag';
        out.diffs.push(Object.assign(base(c, r), {
          id: c.id + ':dueDate', field: 'dueDate', pd: c.dueDate || '', sant: rDate,
          delta: c.dueDate ? daysBetweenIso(c.dueDate, rDate) : null,
          overdue: !applicant && !!dl && dl < todayIso,
          applicantPast: applicant && !!c.dueDate && c.dueDate < todayIso, checked: true
        }));
      }
    }
    var rTitle = _santHas(r.title) ? sanitizeText(santClean(r.title)).replace(/\s+/g, ' ').trim() : '';
    var cut = santTitleCut(rTitle);
    if (cut != null) {
      // Avkortet: bare starten sammenlignes, og den brukes aldri
      var head = santNormTitle(cut);
      if (head && santNormTitle(c.title).indexOf(head) !== 0) {
        found++;
        unclear(c, r, 'short-title', { pd: c.title || '', sant: rTitle.slice(0, SANT_TITLE_MAX) });
      }
    } else if (rTitle.length > SANT_TITLE_MAX) {
      found++;
      unclear(c, r, 'long-title', { sant: '' });
    } else if (rTitle && santNormTitle(rTitle) !== santNormTitle(c.title)) {
      found++;
      out.diffs.push(Object.assign(base(c, r), {
        id: c.id + ':title', field: 'title', pd: c.title || '', sant: rTitle,
        delta: null, overdue: false, checked: false
      }));
    }
    if (c.unassigned) { found++; unclear(c, r, 'unassigned'); }
    if (!found) out.same++;
  });

  (cases || []).forEach(function(c) {
    if (!c || c.provisional || c.status === 'avsluttet' || c.unassigned) return;
    var k = santCnKey(c.caseNumber);
    if (!k || pasted[k] || nearUsed[k]) return;
    if (!isApplication(c)) { out.notCompared.other++; return; }
    if (c.status === 'fristarkiv') { out.notCompared.fristarkiv++; return; }
    out.onlyPd.push({ caseId: c.id, cn: c.caseNumber, type: c.type || 'sak', status: c.status,
      title: c.title || '', dueDate: c.dueDate || '' });
  });
  return out;
}

// Avkryssingen du har gjort, beholdes for radene som fortsatt er der når
// lista regnes ut på nytt (etter «Bruk» eller «Angre»). Endrer newRes og
// gir den tilbake. Ren funksjon — se test/santDiff.test.js.
function santCarryTicks(oldRes, newRes) {
  if (!oldRes || !newRes) return newRes;
  var was = Object.create(null);
  (oldRes.diffs || []).forEach(function(d) { was[d.id] = d.checked; });
  (newRes.diffs || []).forEach(function(d) { if (d.id in was) d.checked = was[d.id]; });
  return newRes;
}

// Antall avkryssede forskjeller («Bruk valgte (n)»).
function santCountChecked(res) {
  return ((res && res.diffs) || []).filter(function(d) { return d.checked; }).length;
}

// Endringen på én sak fra SANT: { dueDate?, title? }. Fristendringen føres i
// historikken som i «Rediger sak»; bufferen (planen) røres ikke. OP-saker får
// aldri frist herfra, og avsluttede saker endres ikke. null når ingenting
// endres. Ren funksjon — se test/santDiff.test.js.
function santApplyPatch(c, change) {
  if (!c || !change || c.status === 'avsluttet') return null;
  var patch = {};
  if (change.dueDate && !isOpCase(c) && isValidDate(change.dueDate)) {
    var d = parseDate(change.dueDate);
    if (d !== c.dueDate) {
      patch.dueDate = d;
      patch.history = appendHistory(c, null, null, 'frist', c.dueDate, d);
    }
  }
  if (typeof change.title === 'string') {
    var t = sanitizeText(santClean(change.title)).replace(/\s+/g, ' ').trim();
    // For lang tittel: nektes, ikke kuttet
    if (t && t.length <= SANT_TITLE_MAX && t !== c.title) patch.title = t;
  }
  return Object.keys(patch).length ? patch : null;
}

// ── Visning ───────────────────────────────────────
// All tekst fra innlimingen og fra sakene går gjennom esc().
function _santStatusPill(type, status) {
  if (status === 'avsluttet') return '<span class="status-pill s-avsluttet">Avsluttet</span>';
  if (type === 'oppdrag') return '<span class="status-pill s-oppdrag">Oppdrag</span>';
  var cfg = Object.prototype.hasOwnProperty.call(STATUS_CONFIG, status) ? STATUS_CONFIG[status] : {};
  return '<span class="status-pill ' + esc(cfg.pill || '') + '">' + esc(cfg.label || status || '') + '</span>';
}

function _santCaseCell(cn, type, status, kind) {
  var meta = (status ? _santStatusPill(type, status) : '') +
    (kind ? '<span class="sd-kind">SANT: ' + esc(kind) + '</span>' : '');
  return '<div class="sd-case"><span class="sd-cn">' + esc(cn) + '</span>' +
    (meta ? '<span class="sd-meta">' + meta + '</span>' : '') + '</div>';
}

function santDiffHtml(res, opts) {
  if (!res) return '';
  var ro = !!(opts && opts.readOnly);
  var dis = ro ? ' disabled' : '';
  function chip(n, label, cls) {
    return '<span class="sd-chip' + (cls ? ' ' + cls : '') + '"><strong>' + n + '</strong> ' + label + '</span>';
  }
  function d(iso) { return iso ? esc(toDisplay(iso)) : '—'; }
  function openBtn(id) {
    return id ? '<button type="button" class="sd-btn is-quiet" data-sd-open="' + esc(id) + '" data-feature="sant-open-case">Åpne sak</button>' : '<span></span>';
  }
  var html = '<div class="sd-summary">' + chip(res.total, res.total === 1 ? 'sak limt inn' : 'saker limt inn') +
    chip(res.same, 'like') +
    (res.diffs.length ? chip(res.diffs.length, 'avvik', 'is-diff') : '') +
    (res.unclear.length ? chip(res.unclear.length, 'uklart', 'is-unclear') : '') +
    (res.onlySant.length ? chip(res.onlySant.length, 'bare i SANT') : '') +
    (res.onlyPd.length ? chip(res.onlyPd.length, 'bare i PatentDesk') : '') + '</div>';

  var nc = res.notCompared || { fristarkiv: 0, other: 0 };
  var ncParts = [];
  if (nc.fristarkiv) ncParts.push(nc.fristarkiv + (nc.fristarkiv === 1 ? ' sak' : ' saker') + ' i Fristarkiv');
  if (nc.other) ncParts.push(nc.other + (nc.other === 1 ? ' oppdrag/OP-sak' : ' oppdrag/OP-saker'));
  var ncNote = ncParts.length ? '<p class="sd-note">' + ncParts.join(' og ') +
    ' er ikke sammenlignet: de står ikke i saksoversikten i SANT.</p>' : '';

  if (!res.diffs.length && !res.unclear.length && !res.onlySant.length && !res.onlyPd.length) {
    return html + '<div class="sd-empty">Alt stemmer med SANT.</div>' + ncNote;
  }

  if (res.diffs.length) {
    if (ro) html += '<p class="sd-note">Denne fanen er skrivebeskyttet, så «Bruk» er av. Ta over fanen først.</p>';
    html += '<section class="sd-sec"><h3 class="sd-sec-title"><span>Avvik</span></h3><div class="sd-rows">' +
      res.diffs.map(function(x) {
        var isDate = x.field === 'dueDate';
        var change = isDate
          ? '<span class="sd-old">' + d(x.pd) + '</span><span class="sd-arrow" aria-hidden="true">→</span>' +
            '<span class="sd-new">' + d(x.sant) + '</span>' +
            (x.delta != null ? '<span class="sd-delta">' + (x.delta > 0 ? '+' : '') + x.delta + (Math.abs(x.delta) === 1 ? ' dag' : ' dager') + '</span>' : '') +
            (x.overdue ? '<span class="sd-flag is-overdue">forfalt i PatentDesk</span>' : '') +
            (x.applicantPast ? '<span class="sd-flag">søkerens frist er passert i PatentDesk</span>' : '')
          : '<span class="sd-old sd-title-txt">' + (esc(x.pd) || '—') + '</span><span class="sd-arrow" aria-hidden="true">→</span>' +
            '<span class="sd-new sd-title-txt">' + esc(x.sant) + '</span>';
        var what = isDate ? 'frist' : 'tittel';
        return '<div class="sd-row">' +
          '<input type="checkbox" class="sd-check" data-sd-id="' + esc(x.id) + '"' + (x.checked ? ' checked' : '') + dis +
            ' aria-label="' + esc('Bruk SANT-' + what + ' for ' + x.cn) + '" data-feature="sant-select-row"/>' +
          _santCaseCell(x.cn, x.type, x.status, x.kind) +
          '<span class="sd-field">' + (isDate ? 'Frist' : 'Tittel') + '</span>' +
          '<div class="sd-change">' + change + '</div>' +
          '<button type="button" class="sd-btn" data-sd-apply="' + esc(x.id) + '" data-feature="sant-apply-row"' + dis + '>Bruk</button>' +
        '</div>';
      }).join('') + '</div></section>';
  }

  if (res.unclear.length) {
    html += '<section class="sd-sec"><h3 class="sd-sec-title"><span>Uklart — sjekk selv</span></h3><div class="sd-rows">' +
      res.unclear.map(function(u) {
        var why;
        switch (u.reason) {
          case 'op-date':
            why = 'Frist i SANT ' + d(u.sant) + ', i PatentDesk ' + d(u.pd) +
              (u.estimate ? ' <span class="sd-flag">anslag</span>' : '') +
              '. Hvilken fase SANT-fristen gjelder, er ikke sikkert. Sett datoen på sakssiden.';
            break;
          case 'closed': why = 'Står i saksoversikten i SANT, men er avsluttet i PatentDesk.'; break;
          case 'status': why = 'Status i SANT: ' + _santStatusPill(u.type, u.sant) + '. Endre status på sakssiden, så føres byttet i historikken.'; break;
          case 'short-title': why = 'Tittelen i SANT er avkortet og stemmer ikke med starten av tittelen her: ' +
            esc(u.sant) + '. Tittelen er ikke brukt.'; break;
          case 'long-title': why = 'Tittelen fra SANT er for lang (over ' + SANT_TITLE_MAX + ' tegn), så tittelen er ikke sammenlignet.'; break;
          case 'bad-date': why = 'Fristen fra SANT (' + esc(u.sant) + ') er ikke en gyldig dato, så fristen er ikke sammenlignet.'; break;
          case 'near': why = 'Finnes ikke i PatentDesk, men ' + esc(u.near) + ' gjør. Er det samme sak?'; break;
          case 'paste-conflict': why = 'Limt inn flere ganger med ulik frist eller tittel. Ingenting er sammenlignet.'; break;
          case 'pd-dup': why = u.count + ' saker i PatentDesk har dette saksnummeret. Ingenting er sammenlignet.'; break;
          case 'unassigned': why = 'Står i SANT, men er «ikke fordelt» i PatentDesk.'; break;
          default: why = '';
        }
        return '<div class="sd-row is-info"><span class="sd-icon" aria-hidden="true">⚠</span>' +
          _santCaseCell(u.cn, u.type, u.status, u.kind) +
          '<div class="sd-why">' + why + '</div>' + openBtn(u.caseId || u.nearId) + '</div>';
      }).join('') + '</div></section>';
  }

  if (res.onlySant.length) {
    html += '<section class="sd-sec"><h3 class="sd-sec-title"><span>Bare i SANT (' + res.onlySant.length + ')</span></h3><div class="sd-rows">' +
      res.onlySant.map(function(x) {
        return '<div class="sd-row is-info"><span></span>' + _santCaseCell(x.cn, null, x.status || null, x.kind) +
          '<div class="sd-title-txt">' + esc(x.title || '') + (x.date ? ' · frist ' + d(x.date) : '') + '</div><span></span></div>';
      }).join('') + '</div>' +
      '<p class="sd-note">Legg dem inn med «+ Legg til saker».</p></section>';
  }

  if (res.onlyPd.length) {
    html += '<section class="sd-sec"><h3 class="sd-sec-title"><span>Bare i PatentDesk (' + res.onlyPd.length + ')</span></h3><div class="sd-rows">' +
      res.onlyPd.map(function(x) {
        return '<div class="sd-row is-info"><span></span>' + _santCaseCell(x.cn, x.type, x.status, '') +
          '<div class="sd-title-txt">' + esc(x.title || '') + (x.dueDate ? ' · frist ' + d(x.dueDate) : '') + '</div>' +
          openBtn(x.caseId) + '</div>';
      }).join('') + '</div>' +
      '<p class="sd-note">Kan være avsluttet i SANT, eller ikke med i det du limte inn.</p>' +
      '</section>';
  }
  return html + ncNote;
}

// ── Dialogen ──────────────────────────────────────
// Knappen står på alle sakslistene (PAGES), ikke på Hjem, Statistikk,
// Innstillinger, Medlesing eller saksiden. Ren funksjon.
function santButtonVisible(page) {
  return typeof page === 'string' && Object.prototype.hasOwnProperty.call(PAGES, page);
}

// «Under arbeid»: alle elementer med data-sant-wip vises bare mens leseren
// for SANT-teksten mangler. Knappen får en tekst som sier det samme.
function santWipSync(ready) {
  document.querySelectorAll('[data-sant-wip]').forEach(function(el) { el.hidden = !!ready; });
  var btn = document.getElementById('btn-sant-check');
  if (btn) {
    var t = ready ? 'Lim inn saksoversikten fra SANT og se forskjellene'
      : 'Sjekk mot SANT — under arbeid: lesing av tekst fra SANT er ikke støttet ennå';
    btn.title = t;
    btn.setAttribute('aria-label', t);
  }
}
santWipSync(SANT_READER_READY);

var _santRes = null;

function openSantCheck(text) {
  var ta = document.getElementById('sd-paste');
  ta.value = text || '';
  santCancelPending();
  _santRefresh();
  openBackdrop('sant-backdrop');
}

// Hva dialogen viser for en innliming: { html, res }. res er null når
// adapteren ikke ga rader. Ren funksjon — se test/santDiff.test.js.
function santRefreshView(text, cases, todayIso, opts) {
  if (String(text || '').length > SANT_MAX_CHARS) {
    return { res: null, html: '<div class="sd-empty is-warn">Teksten er for lang (over ' + SANT_MAX_CHARS + ' tegn). Lim inn bare saksoversikten.</div>' };
  }
  var p = parseSantOverview(text);
  if (p.empty) return { res: null, html: '<div class="sd-empty">Lim inn saksoversikten for å se forskjellene.</div>' };
  if (p.error) return { res: null, html: '<div class="sd-empty is-warn">' + esc(p.error) + '</div>' };
  if (!p.rows.length) return { res: null, html: '<div class="sd-empty is-warn">Fant ingen saker i det du limte inn.</div>' };
  var res = santDiff(p.rows, cases, todayIso);
  return { res: res, html: santDiffHtml(res, opts) };
}

// keepTicks: etter «Bruk» og «Angre» beholdes avkryssingen; ny innliming
// starter på nytt
function _santRefresh(keepTicks) {
  var opts = { readOnly: isReadOnlyTab() };
  var v = santRefreshView(document.getElementById('sd-paste').value, cases, todayStr(), opts);
  if (keepTicks && v.res) v.html = santDiffHtml(santCarryTicks(_santRes, v.res), opts);
  _santRes = v.res;
  document.getElementById('sd-result').innerHTML = v.html;
  _santSyncApplyBtn();
}

function _santSyncApplyBtn() {
  var n = santCountChecked(_santRes);
  var btn = document.getElementById('btn-sd-apply');
  btn.textContent = n ? 'Bruk valgte (' + n + ')' : 'Bruk valgte';
  btn.disabled = !n || isReadOnlyTab();
}

// Endringene på de valgte radene, samlet per sak, i én handling (én «Angre»).
function _santApply(ids) {
  santCancelPending();
  if (!_santRes) return;
  var want = Object.create(null);
  ids.forEach(function(id) { want[id] = true; });
  var byCase = Object.create(null), order = [];
  _santRes.diffs.forEach(function(x) {
    if (!want[x.id]) return;
    if (!byCase[x.caseId]) { byCase[x.caseId] = { id: x.caseId }; order.push(x.caseId); }
    byCase[x.caseId][x.field] = x.sant;
  });
  if (!order.length) return;
  dispatch('CASES_SANT_APPLY', { changes: order.map(function(id) { return byCase[id]; }) });
  _santRefresh(true);
}

// Etter «Angre»: står dialogen åpen, regnes lista ut på nytt
function santRefreshIfOpen() {
  var bd = document.getElementById('sant-backdrop');
  if (bd && bd.classList.contains('open')) _santRefresh(true);
}

// Ikke på hvert tastetrykk: en stor innliming skal ikke regnes ut flere ganger
var _santInputTimer = null;
function santCancelPending() { clearTimeout(_santInputTimer); _santInputTimer = null; }
function santScheduleRefresh() {
  clearTimeout(_santInputTimer);
  _santInputTimer = setTimeout(function() { _santInputTimer = null; _santRefresh(false); }, 150);
}
function _santClose() { santCancelPending(); closeBackdrop('sant-backdrop'); }
document.getElementById('sd-paste').addEventListener('input', santScheduleRefresh);
document.getElementById('btn-sant-check').addEventListener('click', function() { openSantCheck(''); });
document.getElementById('btn-sd-close').addEventListener('click', _santClose);
document.getElementById('btn-sd-cancel').addEventListener('click', _santClose);
document.getElementById('sant-backdrop').addEventListener('click', function(e) { if (e.target === this) _santClose(); });
document.getElementById('btn-sd-apply').addEventListener('click', function() {
  if (!_santRes) return;
  _santApply(_santRes.diffs.filter(function(x) { return x.checked; }).map(function(x) { return x.id; }));
});
document.getElementById('sd-result').addEventListener('change', function(e) {
  var cb = e.target.closest('.sd-check');
  if (!cb || !_santRes) return;
  _santRes.diffs.forEach(function(x) { if (x.id === cb.dataset.sdId) x.checked = cb.checked; });
  _santSyncApplyBtn();
});
document.getElementById('sd-result').addEventListener('click', function(e) {
  var apply = e.target.closest('[data-sd-apply]');
  if (apply) { _santApply([apply.dataset.sdApply]); return; }
  var open = e.target.closest('[data-sd-open]');
  if (open) { _santClose(); navigateTo('sak/' + open.dataset.sdOpen); return; }
});

