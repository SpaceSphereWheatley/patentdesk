// ════════════════════════════════════════════════════
// «Til fordeling»: tabellen på SharePoint-siden for nye saker
// ════════════════════════════════════════════════════
// Appen kan ikke hente siden selv (egen CSP, CORS og innlogging hos Microsoft).
// Bokmerket «Send til PatentDesk» kjøres derfor på SharePoint-siden, med
// brukerens egen innlogging: det leser listen og visningen siden viser, og
// sender radene med postMessage til PatentDesk-vinduet som åpnet siden.
// Appen godtar bare meldinger fra sidens opphav og fra vinduet den selv åpnet,
// svarer med en kvittering (da lukker bokmerket vinduet) og lagrer ingenting fra listen.
// Rene funksjoner — se test/fordeling.test.js. Visningen: 20c-fordeling.js.

// Øk når meldingsformatet endres; et eldre bokmerke må da dras inn på nytt.
var FD_VERSION = 1;
var FD_MAX_ROWS = 500;
var FD_MAX_FIELDS = 30;
var FD_TEXT_MAX = 1000;
// Kolonnene som fyller ut «Legg til sak» eller styrer visningen:
// visningsnavn først, så internt navn (tåler at en kolonne gis nytt navn).
var FD_COLS = {
  caseNumber: { titles: ['Saksnr.', 'Saksnr', 'Saksnummer'], names: ['LinkTitle', 'LinkTitleNoMenu', 'Title'] },
  title:      { titles: ['Saksbeskrivelse'], names: ['Diverseinformasjon'] },
  due:        { titles: ['Leveringsfrist'], names: ['Leveringsfrist'] },
  feedback:   { titles: ['Frist for tilbakemelding'], names: ['Fristfortilbakemelding'] },
  group:      { titles: ['Faggruppe'], names: ['Faggruppe'] }
};

// Opphavet bokmerket skal sende til. file:// har ikke noe brukbart opphav
// (postMessage kan ikke rettes dit), så da virker ikke funksjonen.
function fdAppOrigin(loc) {
  if (!loc || (loc.protocol !== 'http:' && loc.protocol !== 'https:')) return null;
  return typeof loc.origin === 'string' && /^https?:\/\/[^\/]+$/.test(loc.origin) ? loc.origin : null;
}

// Knappen ved «Legg til saker». Åpnet som fil (uten app-opphav) kan appen
// ikke hente fra SharePoint: da er knappen en direktelenke til siden.
function fdOpenButton(src, appOrigin) {
  if (!src.url) return { hidden: true, direct: false, text: 'Til fordeling' };
  if (!appOrigin) return { hidden: false, direct: true, text: caseSourceTitle(src) + ' ↗' };
  return { hidden: false, direct: false, text: 'Til fordeling' };
}

// Skal boksen med bokmerket stå åpen? Appen ser ikke favorittlinjen, men en
// vellykket henting viser at bokmerket er der. okVersion er det lagrede
// flagget (FD_BM_OK_KEY): en ny FD_VERSION krever et nytt bokmerke.
function fdSetupOpen(okVersion, hasData, outdated) {
  return !!outdated || (!hasData && okVersion !== String(FD_VERSION));
}

// Opphavet til siden i «Lenke til nye saker» (bare https).
function fdSourceOrigin(url) {
  var m = /^https:\/\/([^\/?#\s]+)/i.exec(String(url == null ? '' : url).trim());
  return m ? 'https://' + m[1].toLowerCase() : null;
}

// Bare meldinger fra riktig opphav OG fra vinduet appen selv åpnet.
function fdAcceptMessage(ev, expectedOrigin, expectedSource) {
  if (!ev || !expectedOrigin || !expectedSource) return false;
  if (ev.origin !== expectedOrigin || ev.source !== expectedSource) return false;
  var d = ev.data;
  return !!d && typeof d === 'object' && !Array.isArray(d) && Object.prototype.hasOwnProperty.call(d, 'pdFordeling');
}

// En celle som tekst: oppslag (lookupValue), personer (title), valg (liste).
function fdCellText(v) {
  var s;
  if (v == null) s = '';
  else if (Array.isArray(v)) s = v.map(fdCellText).filter(Boolean).join(', ');
  else if (typeof v === 'object') s = fdCellText(v.lookupValue != null ? v.lookupValue : v.title != null ? v.title : '');
  else s = String(v);
  return s.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, FD_TEXT_MAX);
}

// Meldingen fra bokmerket → { list, view, fields:[{name,title,type}], rows:[[tekst]] }
// eller { error } (og outdated: true for et gammelt bokmerke). Kaster aldri.
function fdParsePayload(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { error: 'Ukjent melding fra SharePoint.' };
  if (d.pdFordeling !== FD_VERSION) {
    return { outdated: true, error: 'Bokmerket er utdatert. Dra «Send til PatentDesk» til favorittlinjen på nytt, og slett det gamle.' };
  }
  if (typeof d.error === 'string' && d.error) return { error: 'SharePoint: ' + fdCellText(d.error) };
  if (!Array.isArray(d.fields) || !Array.isArray(d.rows)) return { error: 'Meldingen fra SharePoint mangler tabellen.' };
  var fields = d.fields.filter(function(f) {
    return f && typeof f === 'object' && typeof f.name === 'string' && f.name;
  }).slice(0, FD_MAX_FIELDS).map(function(f) {
    return { name: fdCellText(f.name), title: fdCellText(typeof f.title === 'string' && f.title ? f.title : f.name),
      type: typeof f.type === 'string' ? fdCellText(f.type) : '' };
  });
  if (!fields.length) return { error: 'Fant ingen kolonner i listen på SharePoint-siden.' };
  var raw = d.rows.filter(function(r) { return r && typeof r === 'object' && !Array.isArray(r); }).slice(0, FD_MAX_ROWS);
  function own(r, f) { return Object.prototype.hasOwnProperty.call(r, f.name) ? r[f.name] : ''; }
  var rows = raw.map(function(r) { return fields.map(function(f) { return fdCellText(own(r, f)); }); });
  // Faggruppe som egne verdier: et valg kan selv inneholde komma
  var gi = fdColumnIndex(fields, FD_COLS.group);
  var groups = raw.map(function(r) {
    if (gi === -1) return [];
    var v = own(r, fields[gi]);
    return (Array.isArray(v) ? v : [v]).map(fdCellText).filter(Boolean);
  });
  return { list: typeof d.list === 'string' ? fdCellText(d.list) : '', view: typeof d.view === 'string' ? fdCellText(d.view) : '',
    fields: fields, rows: rows, groups: groups };
}

// SharePoint viser datoer som d.m.åååå i lokal tid → åååå-mm-dd, ellers ''.
function fdDateIso(s) {
  var m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(s == null ? '' : s).trim());
  if (!m) return '';
  var d = +m[1], mo = +m[2], y = +m[3];
  var dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

// Nøkkel for å kjenne igjen en sak: uten mellomrom, store bokstaver, uten NO foran.
function fdCaseKey(s) {
  return String(s == null ? '' : s).replace(/\s+/g, '').toUpperCase().replace(/^NO(?=\d)/, '');
}

// Saksnummeret i PatentDesk: åtte sifre deles etter årstallet («2024 1187»).
function fdCaseNumberForApp(s) {
  var raw = String(s == null ? '' : s).trim();
  var k = fdCaseKey(raw);
  if (/^\d{8}$/.test(k)) return k.slice(0, 4) + ' ' + k.slice(4);
  return raw.slice(0, 30);
}

function fdExistingKeys(list) {
  var out = {};
  (Array.isArray(list) ? list : []).forEach(function(c) {
    var k = fdCaseKey(c && c.caseNumber);
    if (k) out[k] = true;
  });
  return out;
}

function fdColumnIndex(fields, col) {
  if (!Array.isArray(fields) || !col) return -1;
  for (var i = 0; i < fields.length; i++) if (col.titles.indexOf(fields[i].title) !== -1) return i;
  for (var j = 0; j < fields.length; j++) if (col.names.indexOf(fields[j].name) !== -1) return j;
  return -1;
}

// Utfylling av «Legg til sak» for én rad (status Ny og «Ikke tildelt» settes i skjemaet).
function fdRowPrefill(p, idx) {
  if (!p || !Array.isArray(p.rows) || !p.rows[idx]) return null;
  var r = p.rows[idx];
  function cell(col) { var i = fdColumnIndex(p.fields, col); return i === -1 ? '' : r[i]; }
  return { caseNumber: fdCaseNumberForApp(cell(FD_COLS.caseNumber)), title: cell(FD_COLS.title).slice(0, 200),
    dueDate: fdDateIso(cell(FD_COLS.due)) };
}

// ── Avkrysning ──
// Nøkkel per rad: saksnummeret og hvilken gang det forekommer i listen (samme
// sak kan stå der to ganger). Rader uten saksnummer får '' og kan ikke velges.
function fdRowKeys(p) {
  var ci = fdColumnIndex(p.fields, FD_COLS.caseNumber), seen = {};
  return p.rows.map(function(r) {
    var k = ci === -1 ? '' : fdCaseKey(r[ci]);
    if (!k) return '';
    var id = '#' + k;
    seen[id] = (seen[id] || 0) + 1;
    return k + '#' + seen[id];
  });
}

// Radene som er krysset av (sel: { nøkkel: true }) og fortsatt kan legges til:
// i listen nå, og ikke i PatentDesk fra før. Et filter påvirker dem ikke.
function fdSelectedRows(p, sel, existing) {
  if (!p) return [];
  var ci = fdColumnIndex(p.fields, FD_COLS.caseNumber), out = [];
  fdRowKeys(p).forEach(function(k, i) {
    if (k && sel[k] && !existing[fdCaseKey(p.rows[i][ci])]) out.push(i);
  });
  return out;
}

// Avkrysningen uten rader som er borte fra listen eller er lagt inn i PatentDesk.
function fdPruneSelection(p, sel, existing) {
  var keys = fdRowKeys(p), out = {};
  fdSelectedRows(p, sel, existing).forEach(function(i) { out[keys[i]] = true; });
  return out;
}

// Utkastene til tidslinjen. Rader uten gyldig leveringsfrist har ingen plass der.
function fdDraftRows(p, idxs) {
  var keys = p ? fdRowKeys(p) : [];
  return idxs.map(function(i) {
    var pre = fdRowPrefill(p, i);
    return { key: keys[i], cn: pre.caseNumber, title: pre.title, date: pre.dueDate, checked: true };
  }).filter(function(d) { return !!d.date; });
}

// Hva «Legg til N saker» gjør: create opprettes direkte, og missing (uten gyldig
// frist) går til «Flere saker». skipped er saker som finnes fra før, repeated er
// samme sak valgt flere ganger; da brukes raden som har en frist.
function fdAddPlan(p, idxs, existing) {
  var byKey = Object.create(null), order = [], plan = { create: [], missing: [], skipped: 0, repeated: 0 };
  idxs.forEach(function(i) {
    var pre = fdRowPrefill(p, i);
    var k = pre ? fdCaseKey(pre.caseNumber) : '';
    if (!k) return;
    if (existing[k]) { plan.skipped++; return; }
    if (!byKey[k]) { byKey[k] = pre; order.push(k); return; }
    plan.repeated++;
    if (!byKey[k].dueDate && pre.dueDate) byKey[k] = pre;
  });
  order.forEach(function(k) { (byKey[k].dueDate ? plan.create : plan.missing).push(byKey[k]); });
  return plan;
}

function _fdCases(n) { return n + (n === 1 ? ' sak' : ' saker'); }
function fdAddLabel(n) { return n ? 'Legg til ' + _fdCases(n) : 'Legg til saker'; }

// Bekreftelsen etter «Legg til N saker».
function fdAddMessage(created, missing, skipped, repeated) {
  var parts = [];
  if (created) parts.push('\u2713 ' + _fdCases(created) + ' lagt til som ikke fordelt.');
  if (missing) parts.push(_fdCases(missing) + ' mangler frist: fyll inn datoen her.');
  if (skipped) parts.push(_fdCases(skipped) + ' fantes fra før og ble hoppet over.');
  if (repeated) parts.push('Samme sak var krysset av flere ganger og er tatt med bare én gang.');
  return parts.join(' ');
}

// Ny scrollposisjon (px) som får [from, to) inn i utsnittet [pos, pos + size),
// med pad luft. Er det alt synlig, endres ingenting; er det større enn
// utsnittet, vises starten.
function fdRevealScroll(pos, size, from, to, pad) {
  if (from - pad < pos || to - from + 2 * pad > size) return Math.max(0, from - pad);
  if (to + pad > pos + size) return to + pad - size;
  return pos;
}

function _fdGroupValues(p, i) {
  return (Array.isArray(p.groups) && Array.isArray(p.groups[i])) ? p.groups[i] : [];
}
function fdGroups(p) {
  if (!p || !Array.isArray(p.rows)) return [];
  var seen = {};
  p.rows.forEach(function(r, i) { _fdGroupValues(p, i).forEach(function(g) { seen[g] = true; }); });
  return Object.keys(seen).sort(function(a, b) { return a.localeCompare(b, 'nb'); });
}

// Søketeksten for en rad: datoer også slik tabellen viser dem (åååå.mm.dd).
function _fdSearchText(p, r) {
  return r.map(function(v, j) {
    var iso = p.fields[j] && p.fields[j].type === 'DateTime' ? fdDateIso(v) : '';
    return iso ? v + ' ' + iso.replace(/-/g, '.') : v;
  }).join('\n').toLowerCase();
}

// Indeksene til radene som vises: søk i alle kolonner, faggruppe, skjul de som finnes.
function fdFilterRows(p, f, existing) {
  if (!p || !Array.isArray(p.rows)) return [];
  f = f || {};
  var q = String(f.query || '').trim().toLowerCase();
  var ci = fdColumnIndex(p.fields, FD_COLS.caseNumber);
  var out = [];
  p.rows.forEach(function(r, i) {
    if (q && _fdSearchText(p, r).indexOf(q) === -1) return;
    if (f.group && _fdGroupValues(p, i).indexOf(f.group) === -1) return;
    if (f.hideExisting && ci !== -1 && existing && existing[fdCaseKey(r[ci])]) return;
    out.push(i);
  });
  return out;
}

// Frist for tilbakemelding nær: limit arbeidsdager eller færre igjen (også passert).
function fdDueSoon(iso, workDaysUntilFn, limit) {
  if (!iso) return false;
  return workDaysUntilFn(iso) <= limit;
}

// Bokmerket. Kjøres på SharePoint-siden, aldri i appen; teksten blir en
// javascript:-URL (fdBookmarkletHref). Ingen linjekommentarer inni: en
// innlimt URL mister linjeskiftene. Leser bare; POST går bare til contextinfo
// (digest) og RenderListDataAsStream (lesing av visningen). Asynkron inni: testharnessen henter
// funksjonen fra «function navn(», uten et «async» foran.
function fdBookmarklet(appOrigin, version) { return (async function() {
  var opener = window.opener;
  if (!opener) {
    alert('Åpne SharePoint-siden fra PatentDesk («Hent fra SharePoint») og klikk på bokmerket der.');
    return;
  }
  var acked = false;
  window.addEventListener('message', function(ev) {
    if (ev.source === opener && ev.origin === appOrigin && ev.data && ev.data.pdFordelingAck) { acked = true; window.close(); }
  });
  function send(msg) { msg.pdFordeling = version; opener.postMessage(msg, appOrigin); }
  try {
    var parts = location.pathname.split('/SitePages/');
    if (parts.length !== 2) throw new Error('Dette er ikke en SharePoint-side med en liste.');
    var web = parts[0];
    var N = 'application/json;odata=nometadata';
    var get = async function(u, init) {
      var r = await fetch(web + u, init || { headers: { Accept: N } });
      if (!r.ok) throw new Error('SharePoint svarte ' + r.status + '.');
      return r.json();
    };
    var page = decodeURIComponent(parts[1]).split("'").join("''");
    var pg = await get("/_api/sitepages/pages?$select=CanvasContent1&$filter=FileName eq '" + page + "'");
    var canvas = JSON.parse(((pg.value || [])[0] || {}).CanvasContent1 || '[]');
    var wp = canvas.map(function(c) { return c && c.webPartData && c.webPartData.properties; })
      .filter(function(p) { return p && p.selectedListId; })[0];
    if (!wp) throw new Error('Fant ingen liste på siden.');
    var list = "/_api/web/lists(guid'" + wp.selectedListId + "')";
    var viewPath = wp.selectedViewId ? "/views(guid'" + wp.selectedViewId + "')" : '/DefaultView';
    var view = await get(list + viewPath + '?$select=Title,Id');
    var names = (await get(list + viewPath + '/ViewFields')).Items || [];
    var defs = (await get(list + '/fields?$select=InternalName,Title,TypeAsString')).value || [];
    var listTitle = (await get(list + '?$select=Title')).Title;
    var digest = (await get('/_api/contextinfo', { method: 'POST', headers: { Accept: N } })).FormDigestValue;
    var rows = [], q = '?View=' + view.Id, n = 0;
    while (q && n < 20) {
      var res = await get(list + '/RenderListDataAsStream' + q, { method: 'POST',
        headers: { Accept: N, 'Content-Type': N, 'X-RequestDigest': digest },
        body: JSON.stringify({ parameters: { RenderOptions: 2 } }) });
      rows = rows.concat(res.Row || []);
      q = res.NextHref ? (res.NextHref.indexOf('View=') !== -1 ? res.NextHref : res.NextHref + '&View=' + view.Id) : '';
      n++;
    }
    var fields = names.map(function(nm) {
      var d = defs.filter(function(x) { return x.InternalName === nm; })[0];
      return { name: nm, title: d ? d.Title : nm, type: d ? d.TypeAsString : '' };
    });
    send({ list: listTitle, view: view.Title, fields: fields, rows: rows.map(function(r) {
      var o = {};
      names.forEach(function(nm) { o[nm] = r[nm] !== undefined ? r[nm] : (/^LinkTitle/.test(nm) && r.Title !== undefined ? r.Title : ''); });
      return o;
    }) });
  } catch (e) {
    send({ error: String((e && e.message) || e) });
  }
  setTimeout(function() {
    if (!acked) alert('PatentDesk svarte ikke. Er PatentDesk-vinduet fortsatt åpent? Klikk «Hent fra SharePoint» der og prøv igjen.');
  }, 5000);
})(); }

function fdBookmarkletHref(appOrigin, version) {
  return 'javascript:' + encodeURIComponent('(' + fdBookmarklet.toString() + ')(' + JSON.stringify(appOrigin) + ',' + Number(version) + ')');
}
