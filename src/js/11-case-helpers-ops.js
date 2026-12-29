// ── Saksdetaljer: hjelpere ─────────────────────────

// Kanonisk uttrykk for domenereglene per krav; brukes ikke av UI-koden,
// men holdes i live som kjørbar dokumentasjon via test/claimRules.test.js
// eslint-disable-next-line no-unused-vars
function claimResultLabel(c) {
  if (c.novelty === null || c.inventive === null) return null; // ikke vurdert
  var issues = [];
  if (c.novelty   === false) issues.push('Mangler nyhet');
  if (c.inventive === false) issues.push('Mangler oppfinnelseshøyde');
  if (c.formal    === true) {
    var ft = formalTypesText(activeFormalTypes(c));
    issues.push('Formelle feil' + (ft ? ' (' + ft + ')' : ''));
  }
  if (!issues.length) return 'patenterbar';
  return issues.join(', ');
}

// eslint-disable-next-line no-unused-vars
function claimResultClass(c) {
  if (c.novelty === null || c.inventive === null) return 'claim-unassessed';
  var issues = [];
  if (c.novelty   === false) issues.push(1);
  if (c.inventive === false) issues.push(1);
  if (c.formal    === true)  issues.push(1);
  return issues.length ? 'claim-rejected' : 'claim-ok';
}

// Kravene med formelle feil fordelt på type; uspesifisert = ja uten type.
// Et krav med flere typer står under hver av dem. Ren funksjon — se
// test/formalTypes.test.js.
function formalSummary(claims) {
  var out = { uspesifisert: [] };
  FORMAL_TYPES.forEach(function(t) { out[t] = []; });
  (Array.isArray(claims) ? claims : []).forEach(function(c) {
    if (!c || c.formal !== true) return;
    var types = activeFormalTypes(c);
    if (!types.length) out.uspesifisert.push(c.num);
    types.forEach(function(t) { out[t].push(c.num); });
  });
  return out;
}

function triToggle(current) {
  // null → true → false → null
  if (current === null)  return true;
  if (current === true)  return false;
  return null;
}

function triToggleFormal(current) {
  // null → true → false → null  (true = har formelle feil)
  if (current === null)  return true;
  if (current === true)  return false;
  return null;
}

// ── Ikke vurdert pga. formelle feil ────────────────
// Se normalizeClaimSkip for feltet. Rene funksjoner — test/claimSkip.test.js.
var CLAIM_SKIP_MARK = 'i.v.';

// Kravet merket kommer fra: kravets eget nummer, eller nummeret til det
// nærmeste overordnede som er merket. null = kravet vurderes som vanlig.
function claimSkipSource(claims, claim) {
  var cur = claim, seen = {};
  while (cur && !seen[cur.num]) {
    seen[cur.num] = true;
    if (cur.skipped === true && cur.formal === true) return cur.num;
    if (cur.skipped === false || !cur.dep) return null;
    var dep = cur.dep;
    cur = (claims || []).find(function(c) { return c && c.num === dep; });
  }
  return null;
}

// Merker kravet, eller fjerner merket. Verdier og mothold blir liggende.
// Et krav som følger et merket krav trenger ingen egen formell feil.
function toggleClaimSkip(claims, claim) {
  var on = claimSkipSource(claims, claim) !== null;
  delete claim.skipped;
  var inherited = claimSkipSource(claims, claim) !== null;
  if (on) {
    if (inherited) claim.skipped = false;
  } else if (!inherited) {
    claim.skipped = true;
    setClaimFormal(claim, true);
  }
  return claim;
}

// Setter nyhet eller oppfinnelseshøyde (ja/nei/null). På et krav som ikke er
// vurdert, betyr ja/nei at det vurderes likevel; tømmes begge, følger det
// igjen kravet det avhenger av. Returnerer false når ingenting kan endres.
function setClaimAssessment(claims, claim, field, value) {
  var skipped = claimSkipSource(claims, claim) !== null;
  if (skipped) {
    if (value === null) return false;
    // En skjult nyhet = nei skal ikke låse høyden du nettopp satte
    if (field === 'inventive' && claim.novelty === false) claim.novelty = null;
  } else if (field === 'inventive' && effectiveClaimValue(claims, claim, 'novelty') === false) {
    return false; // låst: kravet mangler nyhet
  }
  claim[field] = value;
  if (field === 'novelty') claim.inventive = value === false ? false : null;
  if (skipped) {
    delete claim.skipped;
    if (claimSkipSource(claims, claim) !== null) claim.skipped = false;
  } else if (claim.skipped === true || (claim.skipped === false && claim.novelty === null && claim.inventive === null)) {
    delete claim.skipped; // hvilende merke, eller en overstyring som er tømt
  }
  return true;
}

// Ferdig vurdert: begge verdiene er satt, eller kravet er ikke vurdert med vilje.
function claimAssessed(claims, claim) {
  return claimSkipSource(claims, claim) !== null ||
    (effectiveClaimValue(claims, claim, 'novelty') !== null && effectiveClaimValue(claims, claim, 'inventive') !== null);
}

// Kravnumrene per svar, til sammendraget og den faste linjen øverst.
function claimResultGroups(claims) {
  var g = { noveltyYes: [], noveltyNo: [], noveltyNull: [], inventiveYes: [], inventiveNo: [], inventiveNull: [],
            formalYes: [], formalNo: [], patentable: [], patentableFormal: [], notPatentable: [], notAssessed: [], skipped: [] };
  (claims || []).forEach(function(c) {
    var skipped = claimSkipSource(claims, c) !== null;
    var n = effectiveClaimValue(claims, c, 'novelty');
    var i = effectiveClaimValue(claims, c, 'inventive');
    (n === true ? g.noveltyYes : n === false ? g.noveltyNo : g.noveltyNull).push(c.num);
    if (n === false) g.inventiveNo.push(c.num);
    else if (n === true) (i === true ? g.inventiveYes : i === false ? g.inventiveNo : g.inventiveNull).push(c.num);
    else if (skipped) g.inventiveNull.push(c.num);
    // Feil vises på alle krav; «Nei» bare på vurderte krav
    if (c.formal === true) g.formalYes.push(c.num);
    else if (n !== null && i !== null) g.formalNo.push(c.num);
    if (skipped)                        g.skipped.push(c.num);
    else if (n === null || i === null)  g.notAssessed.push(c.num);
    else if (n !== true || i !== true)  g.notPatentable.push(c.num);
    else (c.formal ? g.patentableFormal : g.patentable).push(c.num);
  });
  return g;
}

// ── Konklusjon til brevet ──────────────────────────
// Rene funksjoner — se docs/claims.md og test/claimConclusion.test.js.

// «claim 1», «claims 1-3 and 8»: etterfølgende krav skrives som område, med
// vanlig bindestrek i brevet (formatClaimRanges har tankestrek).
// L er språket, standard engelsk.
function claimNumList(nums, L) {
  L = L || CLAIM_CONCL.en;
  if (nums.length === 1) return L.one + ' ' + nums[0];
  var s = formatClaimRanges(nums).replace(/–/g, '-').split(', ');
  if (s.length === 1) return L.many + ' ' + s[0];
  return L.many + ' ' + s.slice(0, -1).join(', ') + L.and + s[s.length - 1];
}

// Setningsdelene per språk. {k} er kravlisten; en liste er [ett krav, flere].
var CLAIM_CONCL = {
  en: {
    name: 'Engelsk', one: 'claim', many: 'claims', and: ' and ',
    notNovel: 'the subject matter of {k} is not novel',
    noStep: 'the subject matter of {k} does not involve an inventive step',
    ok: ['{k} is novel, and appears to involve an inventive step', '{k} are novel, and appear to involve an inventive step'],
    formal: ['{k} has formal deficiencies that need to be remedied', '{k} have formal deficiencies that need to be remedied'],
    skipped: ['{k} is not assessed with respect to novelty and inventive step, due to [XXX]',
              '{k} are not assessed with respect to novelty and inventive step, due to [XXX]'],
    open: '{k}: assessment not completed',
    end: '[Additional info here]'
  },
  no: {
    name: 'Norsk', one: 'krav', many: 'kravene', and: ' og ',
    notNovel: '{k} mangler nyhet',
    noStep: '{k} mangler oppfinnelseshøyde',
    ok: ['{k} er nytt, og anses å inneha oppfinnelseshøyde', '{k} er nye, og anses å inneha oppfinnelseshøyde'],
    formal: '{k} har formelle mangler som må rettes',
    skipped: '{k} er ikke vurdert med hensyn til nyhet og oppfinnelseshøyde, på grunn av [XXX]',
    open: '{k}: vurderingen er ikke fullført',
    end: '[Tilleggsinformasjon her]'
  }
};

// Konklusjonen vises når minst ett krav er ferdig vurdert.
function claimConclusionReady(claims) {
  return (claims || []).some(function(c) { return claimAssessed(claims, c); });
}

// Meldingen etter kopiering, med kravene som ikke er ferdig vurdert.
function claimConclusionToast(claims, lang) {
  var open = claimResultGroups(claims).notAssessed;
  return '✓ ' + CLAIM_CONCL[lang].name + ' konklusjon kopiert' + (open.length ? '. Ikke ferdig vurdert: krav ' + formatClaimRanges(open) : '');
}

// Klammene fylles ut i brevet; uferdige krav står også i klammer, så de ikke
// faller ut uten at det synes.
// tpl er en egen mal (getConclusionTemplate); uten den brukes standardteksten.
function claimConclusionText(claims, lang, tpl) {
  var L = Object.assign({}, CLAIM_CONCL[lang], tpl);
  var g = claimResultGroups(claims);
  var noStep = g.inventiveNo.filter(function(n) { return g.noveltyNo.indexOf(n) === -1; });
  function part(nums, phrase) {
    if (!nums.length) return '';
    return (Array.isArray(phrase) ? phrase[nums.length === 1 ? 0 : 1] : phrase).split('{k}').join(claimNumList(nums, L));
  }
  function upper(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  var out = [
    [part(g.noveltyNo, L.notNovel), part(noStep, L.noStep)],
    [part(g.patentable.concat(g.patentableFormal), L.ok)],
    [part(g.formalYes, L.formal), part(g.skipped, L.skipped)]
  ].map(function(parts) { return parts.filter(Boolean).join(',' + L.and); })
    .filter(Boolean).map(function(s) { return upper(s) + '.'; });
  if (g.notAssessed.length) out.push('[' + upper(part(g.notAssessed, L.open)) + ']');
  if (L.end) out.push(L.end);
  return out.join(' ');
}

function claimConclusionEn(claims, tpl) { return claimConclusionText(claims, 'en', tpl); }
function claimConclusionNo(claims, tpl) { return claimConclusionText(claims, 'no', tpl); }

// ── Kravs-cascade: arv nyhet/OH fra overordnet krav ──
// Returnerer true hvis alle forfedre (transitivt) har field === true, ellers null.
function getClaimCascadeValue(claims, claimNum, field) {
  var claim = claims.find(function(c) { return c.num === claimNum; });
  if (!claim || !claim.dep) return null;
  var parent = claims.find(function(c) { return c.num === claim.dep; });
  if (!parent || claimSkipSource(claims, parent) !== null) return null;
  // Effektiv verdi på forelder (lagret eller arvet)
  var parentVal = parent[field] !== null ? parent[field] : getClaimCascadeValue(claims, parent.num, field);
  if (parentVal !== true) return null;
  // For OH: nyhet må også være effektivt true
  if (field === 'inventive') {
    var parentNovelty = parent.novelty !== null ? parent.novelty : getClaimCascadeValue(claims, parent.num, 'novelty');
    if (parentNovelty !== true) return null;
  }
  return true;
}

// Effektiv verdi for et krav (lagret verdi prioriteres, ellers cascade).
// Et krav uten nyhet er alltid låst til ingen oppfinnelseshøyde — regelen
// bor her, så ingen kaller trenger å lappe rundt inkonsistent lagret data.
function effectiveClaimValue(claims, claim, field) {
  if (claimSkipSource(claims, claim) !== null) return null; // ikke vurdert pga. formelle feil
  if (field === 'inventive' && effectiveClaimValue(claims, claim, 'novelty') === false) return false;
  if (claim[field] !== null) return claim[field];
  return getClaimCascadeValue(claims, claim.num, field);
}

// ── Mothold (prior art) og granskingsrapport ────────
// Et mothold er { id:'D1', ref, title, p, e, d, withdrawn, … }. Per krav peker
// noveltyDoc på det ene motholdet som tar nyheten, og inventiveDocs på det
// ene eller de to som til sammen tar oppfinnelseshøyden.
var MAX_INVENTIVE_DOCS = 2;

// Motholdene som kan velges for nyhet eller oppfinnelseshøyde. E-dokumenter
// (eldre søknader) teller bare for nyhet, jf. patentloven § 2 tredje ledd —
// aldri mot oppfinnelseshøyden. D (sitert av søker) påvirker ikke valget.
function claimDocSelectable(docs, field) {
  return (docs || []).filter(function(d) {
    return !d.withdrawn && !(field === 'inventive' && d.e);
  });
}

// Teksten i angre-toasten når et mothold slettes før første brev: hvilke
// mothold som får nytt nummer. docsBefore er listen før slettingen.
function docRemoveToast(docsBefore, idx) {
  var docs = docsBefore || [];
  var removed = docs[idx] ? docs[idx].id : 'D' + (idx + 1);
  var renamed = [];
  for (var j = idx + 1; j < docs.length; j++) renamed.push(docs[j].id + ' heter nå D' + j);
  return removed + ' fjernet' + (renamed.length ? ' – ' + renamed.join(', ') : '');
}

function nextDocId(docs) { return 'D' + ((docs || []).length + 1); }

// ── NPL (ikke-patentlitteratur) ──────────────────────
// Et mothold med npl: true er en artikkel, en nettside o.l. «ref» er da
// kilden (fri tekst), og motholdet har egen URL og hentet-dato (retrieved,
// ISO). Patentfeltene (prioritet, søker, oppfinner, CPC/IPC) skjules men
// beholdes, så et bytte tilbake til patent ikke mister noe. NPL er aldri E,
// slås aldri opp i OPS, eksporteres ikke til AbS og indekseres ikke i
// «Sitert i andre saker». Rene funksjoner — se test/nplDocs.test.js.
var URL_MAX_LEN = 2000;

function docIsNpl(d) { return !!d && d.npl === true; }

// URL-en slik den kan brukes i en href, eller null. Bare http(s), uten
// mellomrom eller kontrolltegn — aldri javascript:, data: o.l.
function safeDocUrl(url) {
  if (typeof url !== 'string') return null;
  var u = url.trim();
  if (!u || u.length > URL_MAX_LEN) return null;
  // eslint-disable-next-line no-control-regex
  if (!/^https?:\/\/[^\s\u0000-\u001f\u007f]+$/i.test(u)) return null;
  return u;
}

// Hvor ↗ peker: Espacenet for patenter, motholdets egen URL for NPL.
function docExtUrl(d) {
  if (!d) return null;
  return docIsNpl(d) ? safeDocUrl(d.url) : espacenetUrl(d.ref);
}

// Bytter mellom patent og NPL. Til NPL fjernes E (bare eldre patentsøknader
// kan være E); alt annet beholdes. Inn-objektet røres ikke.
function setDocKind(d, npl) {
  var out = Object.assign({}, d, { npl: !!npl });
  if (npl) out.e = false;
  return out;
}

// ── Delvis publiseringsdato (NPL, schema 14) ─────────
// En nettside er ofte bare datert til måned eller år. pubDate lagres som
// «åååå», «åååå-mm» eller «åååå-mm-dd». Ren — se test/nplCitation.test.js.
var NB_MONTH_NAMES = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august',
                      'september', 'oktober', 'november', 'desember'];

// Feltverdi → lagret verdi. '' = tom, null = ugyldig.
function partialDateFromInput(raw) {
  var t = String(raw == null ? '' : raw).trim().replace(/\./g, '-');
  if (!t) return '';
  if (/^\d{4}$/.test(t)) return t;
  var m = /^(\d{4})-(\d{2})$/.exec(t);
  if (m) return +m[2] >= 1 && +m[2] <= 12 ? t : null;
  return isValidDate(t) ? t : null;
}

// Første og siste dag datoen kan bety, eller null.
function partialDateRange(s) {
  if (typeof s !== 'string') return null;
  var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(s);
  if (!m) return null;
  var y = +m[1];
  if (!m[2]) return { start: s + '-01-01', end: s + '-12-31' };
  var mo = +m[2];
  if (mo < 1 || mo > 12) return null;
  if (m[3]) return isValidDate(s) ? { start: s, end: s } : null;
  var last = new Date(y, mo, 0).getDate();
  return { start: s + '-01', end: s + '-' + String(last).padStart(2, '0') };
}

// Datoen slik den står i sitatlinjen: full dato som åååå.mm.dd, måned som
// «september 2022», år som «2002». Ellers ''.
function formatCiteDate(s) {
  if (!partialDateRange(s)) return '';
  if (s.length === 4) return s;
  if (s.length === 7) return NB_MONTH_NAMES[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4);
  return s.replace(/-/g, '.');
}

// Advarsel når hentet-datoen er før publiseringsdatoen; '' ellers. Datoen
// lagres uansett. En delvis dato regnes fra første dag i perioden.
function nplDateWarning(d) {
  if (!docIsNpl(d) || !d.retrieved || !d.pubDate) return '';
  var r = partialDateRange(d.pubDate);
  if (!r) return '';
  return d.retrieved < r.start ? 'Hentet er før publisert — sjekk datoen' : '';
}

// Ledd i sitatlinjen: trimmet, med punktum bortsett fra etter . ? !
function citeSentence(s) {
  var t = String(s == null ? '' : s).trim();
  if (!t) return '';
  return /[.?!]$/.test(t) ? t : t + '.';
}

// Motholdslinjen til brevet (Patentretningslinjene del B kap. IV pkt. 4.2,
// WIPO ST.14): «FORFATTER. Tittel. Utgiver, dato [Hentet ÅÅÅÅ.MM.DD fra
// internett]. (URL) Relevante deler: …». Tomme ledd utelates; tom hentedato
// gir plassholder. Helt tomt mothold gir ''.
function nplCitationText(d) {
  if (!d) return '';
  var author = String(d.ref || '').trim().toLocaleUpperCase('nb');
  var title = String(d.title || '').trim();
  var publisher = String(d.publisher || '').trim();
  var date = formatCiteDate(d.pubDate);
  var url = String(d.url || '').trim();
  var passage = String(d.passage || '').trim();
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.retrieved || '');
  if (!author && !title && !publisher && !date && !url && !passage && !m) return '';
  var out = [];
  if (author) out.push(citeSentence(author));
  if (title) out.push(citeSentence(title));
  var pub = [publisher, date].filter(Boolean).join(', ');
  var retrieved = '[Hentet ' + (m ? m[1] + '.' + m[2] + '.' + m[3] : 'ÅÅÅÅ.MM.DD') + ' fra internett].';
  out.push((pub ? pub + ' ' : '') + retrieved);
  if (url) out.push('(' + url + ')');
  if (passage) out.push('Relevante deler: ' + passage);
  return out.join(' ');
}

// Lagret/importert URL: tekst uten kontrolltegn, kappet. Alt annet blir ''.
function capUrlText(s) {
  if (typeof s !== 'string') return '';
  return sanitizeText(s).trim().slice(0, URL_MAX_LEN);
}

// Utgiver (NPL) og relevante deler (schema 14): fri tekst, rengjort og kappet
// som søker/oppfinner.
var CITE_MAX_LEN = 500;
function capCiteText(s) {
  if (typeof s !== 'string') return '';
  return sanitizeText(s).replace(/\s+/g, ' ').trim().slice(0, CITE_MAX_LEN);
}

// Schema 13 → 14: gir hvert mothold publisher og passage når de mangler.
// Returnerer true når noe ble endret. Ren — se test/nplCitation.test.js.
function migrateDocCiteFields(data) {
  if (!data || !Array.isArray(data.docs)) return false;
  var changed = false;
  data.docs.forEach(function(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    if (!('publisher' in d)) { d.publisher = ''; changed = true; }
    if (!('passage' in d)) { d.passage = ''; changed = true; }
  });
  return changed;
}

// Schema 12 → 13: gir hvert mothold npl/url/retrieved når de mangler.
// Returnerer true når noe ble endret. Ren — se test/nplDocs.test.js.
function migrateDocNplFields(data) {
  if (!data || !Array.isArray(data.docs)) return false;
  var changed = false;
  data.docs.forEach(function(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    if (!('npl' in d)) { d.npl = false; changed = true; }
    if (!('url' in d)) { d.url = ''; changed = true; }
    if (!('retrieved' in d)) { d.retrieved = ''; changed = true; }
  });
  return changed;
}

// Gjelder et OPS-svar for motholdet slik det er nå? Ikke når nummeret er
// endret mens vi ventet, og aldri når motholdet er blitt NPL.
function opsResultApplies(doc, ref) {
  return !!doc && !docIsNpl(doc) && doc.ref === sanitizeText(ref);
}

// Lagret/importert hentet-dato: ISO-dato, ellers ''.
function isoDateOrEmpty(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

// Motholdsnummeret (D-nummer) til et publikasjonsnummer som allerede er i
// listen, ellers null. «EP 1 000 023 A1» og «EP1000023B1» er samme dokument
// (docMatchKey). Ren funksjon — se test/citedDocAdd.test.js.
function citedDocIdFor(docs, pn) {
  var key = docMatchKey(pn);
  if (!key) return null;
  var list = Array.isArray(docs) ? docs : [];
  for (var i = 0; i < list.length; i++) {
    if (list[i] && docMatchKey(list[i].ref) === key) return list[i].id || 'D' + (i + 1);
  }
  return null;
}

// Legger dokumentet sist i motholdslisten med bare nummeret utfylt (dato og
// kategori fyller saksbehandleren ut selv). Er det der fra før, eller er
// nummeret ulesbart, endres ingenting. Gir { status: 'added' | 'exists' |
// 'invalid', docs, docId, withdrawn }; inn-listen røres ikke.
function addCitedDoc(docs, pn) {
  var list = Array.isArray(docs) ? docs : [];
  if (!docMatchKey(pn)) return { status: 'invalid', docs: list, docId: null, withdrawn: false };
  var have = citedDocIdFor(list, pn);
  if (have) {
    var hit = list.filter(function(d) { return d && d.id === have; })[0];
    return { status: 'exists', docs: list, docId: have, withdrawn: !!(hit && hit.withdrawn) };
  }
  var id = nextDocId(list);
  var doc = { id: id, ref: String(pn).trim(), pubDate: '', effDate: '', title: '', applicants: '', inventors: '',
              cpc: '', ipc: '', p: false, e: false, d: false, withdrawn: false, npl: false, url: '', retrieved: '', publisher: '', passage: '' };
  return { status: 'added', docs: list.concat([doc]), docId: id, withdrawn: false };
}

// Når et brev er sendt, er D-numrene låst: de står i brevet søkeren har
// fått. «Fjern» merker da motholdet «Ikke lenger relevant» i stedet for å
// slette og renummerere.
function docRemoveWithdraws(c) {
  return lettersSent(c && c.history) > 0;
}

// Merker motholdet på idx som ikke lenger relevant. Nummeret beholdes, men
// kravsreferansene til det fjernes. Returnerer nye { docs, claims }.
function withdrawDocAt(docs, claims, idx) {
  docs = docs || []; claims = claims || [];
  if (idx < 0 || idx >= docs.length) return { docs: docs, claims: claims };
  var id = docs[idx].id;
  return {
    docs: docs.map(function(d, i) { return i === idx ? Object.assign({}, d, { withdrawn: true }) : d; }),
    claims: claims.map(function(c) {
      return Object.assign({}, c, {
        noveltyDoc: c.noveltyDoc === id ? null : c.noveltyDoc,
        inventiveDocs: (c.inventiveDocs || []).filter(function(x) { return x !== id; })
      });
    })
  };
}

// Gjør motholdet vanlig igjen. Kravsreferansene kommer ikke tilbake.
function restoreDocAt(docs, idx) {
  return (docs || []).map(function(d, i) { return i === idx ? Object.assign({}, d, { withdrawn: false }) : d; });
}

// Publikasjonsnummeret slik Espacenet vil ha det: «WO 2020/123456 A1» blir
// «WO2020123456A1». Mellomrom, skråstrek og tusenskilletegn fjernes.
function normalizePubNumber(ref) {
  return String(ref || '').replace(/[\s/.,-]+/g, '').toUpperCase();
}

// Lenke til et pn=-søk i Espacenet, eller null når feltet er tomt. Bare en
// lenke — appen gjør selv ingen nettverkskall.
function espacenetUrl(ref) {
  var pn = normalizePubNumber(ref);
  return pn ? 'https://worldwide.espacenet.com/patent/search?q=pn%3D' + encodeURIComponent(pn) : null;
}

// ── EPO OPS: rene hjelpere ──────────────────────────
// Referansen i OPS sitt epodoc-format, med kind-koden for seg:
// «WO 2016/169730 A1» → { epodoc: 'WO2016169730', kind: 'A1' }. null når
// referansen ikke ser ut som et publikasjonsnummer.
function opsPubNumber(ref) {
  var m = /^([A-Z]{2})(\d+)([A-Z]\d?)?$/.exec(normalizePubNumber(ref));
  if (!m) return null;
  var cc = m[1], num = m[2];
  // WO 2020/12345: løpenummeret etter et firesifret år har seks sifre i OPS
  if (cc === 'WO' && /^(19|20)\d\d/.test(num) && num.length > 4 && num.length < 10) {
    num = num.slice(0, 4) + num.slice(4).padStart(6, '0');
  }
  // US 2008/0264140: OPS dropper nullen foran løpenummeret
  if (cc === 'US' && num.length === 11 && num.charAt(4) === '0') {
    num = num.slice(0, 4) + num.slice(5);
  }
  return { epodoc: cc + num, kind: m[3] || '' };
}

// Ser referansen ut som et søknadsnummer? US: serieår-kode (2 sifre) + 6 sifre,
// «US 14/647,780». EP: 8 sifre, «EP 99203729» (publikasjonene har 7). Kind-kode
// bak nummeret ignoreres. null ellers. WO støttes ikke: PCT-nummeret har et eget
// format. Nummeret kan også være et utstedt US-patent (8 sifre) — derfor slås det
// først opp som publikasjon og bare etter et 404 som søknad.
function opsAppNumber(ref) {
  var m = /^(US|EP)(\d+)([A-Z]\d?)?$/.exec(normalizePubNumber(ref));
  if (!m) return null;
  if (m[2].length !== 8) return null;
  return { cc: m[1], num: m[2] };
}

// Publikasjonene i et published-data/search/biblio-svar, tidligste først:
// [{ ref: 'US9123456 B2', pubDate, title }]. Går gjennom svaret etter alle
// exchange-document, så formen rundt dem spiller ingen rolle. Uten nummer eller
// med samme referanse to ganger tas oppføringen ikke med.
function parseOpsAppHits(json) {
  var out = [], seen = {};
  function walk(x) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    Object.keys(x).forEach(function(k) {
      if (k === 'exchange-document') {
        opsAsArray(x[k]).forEach(function(d) {
          if (!d || typeof d !== 'object') return;
          var cc = String(d['@country'] || ''), num = String(d['@doc-number'] || ''), kind = String(d['@kind'] || '');
          if (!cc || !num) return;
          var ref = cc + num + (kind ? ' ' + kind : '');
          if (seen[ref]) return;
          seen[ref] = true;
          var bib = d['bibliographic-data'] || {};
          out.push({ ref: ref, pubDate: opsDocIdDate(bib['publication-reference']), title: opsTitle(bib) });
        });
      } else walk(x[k]);
    });
  }
  walk(json);
  // Uten dato sist, så det første treffet (valgt som standard) alltid har en dato når noen har det
  return out.sort(function(a, b) {
    if (!a.pubDate !== !b.pubDate) return a.pubDate ? -1 : 1;
    return a.pubDate < b.pubDate ? -1 : a.pubDate > b.pubDate ? 1 : 0;
  });
}

// Skal «Slå opp som søknadsnummer» tilbys etter en feil? Bare etter notfound,
// for et patent (ikke NPL) hvis nummer kan være et søknadsnummer.
function opsOffersAppLookup(errKind, ref, doc) {
  return errKind === 'notfound' && !!doc && !docIsNpl(doc) && !!opsAppNumber(ref);
}

// OPS-dato «20161027» → «2016-10-27»; alt annet → ''.
function opsDate(s) {
  return /^\d{8}$/.test(s || '') ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) : '';
}

// OPS-JSON gir et enkelt objekt når det er ett element, og en liste ellers.
function opsAsArray(x) { return x == null ? [] : (Array.isArray(x) ? x : [x]); }

// Datoen i en { document-id: [...] }-blokk, uansett hvilken id-type som har den.
function opsDocIdDate(ref) {
  var ids = opsAsArray(ref && ref['document-id']);
  for (var i = 0; i < ids.length; i++) {
    var d = opsDate(ids[i] && ids[i].date && ids[i].date.$);
    if (d) return d;
  }
  return '';
}

// Tittelen fra invention-title: engelsk når den finnes, ellers den første.
// Teksten beholdes slik OPS leverer den, bare med mellomrommene ryddet.
function opsTitle(bib) {
  var titles = opsAsArray(bib && bib['invention-title']);
  var t = titles.filter(function(x) { return x && x['@lang'] === 'en'; })[0] || titles[0];
  return String((t && t.$) || '').replace(/\s+/g, ' ').trim();
}

// Søkere og oppfinnere på et mothold er fri tekst: fra OPS, fra en importert
// fil eller skrevet selv. Kontrolltegn fjernes, mellomrom ryddes, og feltet
// kuttes så en fil ikke kan fylle opp lagringen. Alt som ikke er tekst blir ''.
var PARTY_MAX_LEN = 300;
function capPartyText(s) {
  if (typeof s !== 'string') return '';
  return sanitizeText(s).replace(/\s+/g, ' ').trim().slice(0, PARTY_MAX_LEN);
}

// Søkerne ('applicant') eller oppfinnerne ('inventor') fra bibliografien,
// i OPS sin rekkefølge, adskilt med «; ». Navnene tas slik de ble innlevert
// (original); finnes ikke det formatet, brukes epodoc («ACME AS [NO]»).
// Er noen av originalnavnene skrevet med ikke-latinske tegn (kinesisk,
// koreansk, japansk, kyrillisk …), brukes epodoc, som alltid er latinsk.
var NON_LATIN_RE = /[Ͱ-᷿⺀-퟿豈-￯]/;
function opsPartyName(x, kind) {
  var n = x[kind + '-name'] && x[kind + '-name'].name;
  return String((n && n.$) || '').replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
}
function opsParties(bib, kind) {
  var group = bib && bib.parties && bib.parties[kind + 's'];
  var all = opsAsArray(group && group[kind]).filter(function(x) { return x && typeof x === 'object'; });
  var original = all.filter(function(x) { return x['@data-format'] === 'original'; });
  var epodoc   = all.filter(function(x) { return x['@data-format'] === 'epodoc'; });
  var nonLatin = original.some(function(x) { return NON_LATIN_RE.test(opsPartyName(x, kind)); });
  var pick = original.length && !(nonLatin && epodoc.length) ? original : epodoc.length ? epodoc : all;
  var seen = {}, names = [];
  pick.slice().sort(function(a, b) {
    return (parseInt(a['@sequence'], 10) || 0) - (parseInt(b['@sequence'], 10) || 0);
  }).forEach(function(x) {
    var name = opsPartyName(x, kind);
    if (name && !seen[name]) { seen[name] = true; names.push(name); }
  });
  return capPartyText(names.join('; '));
}

// CPC-klassene på et mothold: fri tekst, «G01F25/15; G01N33/0006». Kuttes
// kortere enn navnene — fire klasser får godt plass.
var CPC_MAX_LEN = 100;
var CPC_MAX_CLASSES = 4;
function capCpcText(s) { return capPartyText(s).slice(0, CPC_MAX_LEN); }

// De første fire CPC-klassene fra bibliografien, i OPS sin rekkefølge, skrevet
// slik CPC-databasen og sakens egne klasser skriver dem («G01F25/15»). IPC
// og andre ordninger hoppes over.
function opsCpc(bib) {
  var group = bib && bib['patent-classifications'];
  var val = function(x, k) { return String((x && x[k] && x[k].$) || '').trim(); };
  var seen = {}, codes = [];
  opsAsArray(group && group['patent-classification'])
    .filter(function(x) {
      var sch = x && x['classification-scheme'] && x['classification-scheme']['@scheme'];
      return /^CPC/.test(String(sch || ''));
    })
    .sort(function(a, b) { return (parseInt(a['@sequence'], 10) || 0) - (parseInt(b['@sequence'], 10) || 0); })
    .forEach(function(x) {
      var head = val(x, 'section') + val(x, 'class') + val(x, 'subclass');
      var mg = val(x, 'main-group'), sg = val(x, 'subgroup');
      if (!/^[A-HY]\d\d[A-Z]$/.test(head) || !/^\d+$/.test(mg) || !/^\d+$/.test(sg)) return;
      var code = head + mg + '/' + sg;
      if (!seen[code]) { seen[code] = true; codes.push(code); }
    });
  return capCpcText(codes.slice(0, CPC_MAX_CLASSES).join('; '));
}

// IPC-klassene, når dokumentet ikke har CPC: de første fire fra
// classifications-ipcr («G01F  25/    00            A I»), i OPS sin
// rekkefølge, ellers fra den eldre classification-ipc (hovedklassen først).
// Skrives som CPC-klassene («G01F25/00»).
function opsIpc(bib) {
  var txt = function(x) { return String((x && x.$) || (typeof x === 'string' ? x : '')); };
  var texts = opsAsArray(bib && bib['classifications-ipcr'] && bib['classifications-ipcr']['classification-ipcr'])
    .filter(function(x) { return x && typeof x === 'object'; })
    .sort(function(a, b) { return (parseInt(a['@sequence'], 10) || 0) - (parseInt(b['@sequence'], 10) || 0); })
    .map(function(x) { return txt(x.text); });
  if (!texts.some(Boolean)) {
    var old = bib && bib['classification-ipc'];
    texts = opsAsArray(old && old['main-classification']).concat(opsAsArray(old && old['further-classification'])).map(txt);
  }
  var seen = {}, codes = [];
  texts.forEach(function(t) {
    var m = /([A-H]\d\d[A-Z])\s*(\d{1,4})\s*\/\s*(\d{1,6})/.exec(t);
    if (!m) return;
    var code = m[1] + m[2] + '/' + m[3];
    if (!seen[code]) { seen[code] = true; codes.push(code); }
  });
  return capCpcText(codes.slice(0, CPC_MAX_CLASSES).join('; '));
}

// Publiseringsdato, motholdets egen dato (tidligste prioritet, ellers
// inngivelsesdatoen) og tittel fra et published-data/biblio-svar. Har nummeret flere
// publiseringer (A1, B1 …), velges den med samme kind-kode, ellers den
// tidligste. null når svaret ikke har noen brukbar publisering.
function parseOpsBiblio(json, kind) {
  var root = json && json['ops:world-patent-data'];
  var docs = opsAsArray(root && root['exchange-documents'] && root['exchange-documents']['exchange-document'])
    .map(function(x) {
      var bib = (x && x['bibliographic-data']) || {};
      var cpc = opsCpc(bib);
      var prios = opsAsArray(bib['priority-claims'] && bib['priority-claims']['priority-claim'])
        .map(opsDocIdDate).filter(Boolean).sort();
      return { kind: (x && x['@kind']) || '',
               pubDate: opsDocIdDate(bib['publication-reference']),
               effDate: prios[0] || opsDocIdDate(bib['application-reference']),
               title: opsTitle(bib),
               applicants: opsParties(bib, 'applicant'),
               inventors: opsParties(bib, 'inventor'),
               cpc: cpc,
               ipc: cpc ? '' : opsIpc(bib) };
    })
    .filter(function(x) { return x.pubDate; })
    .sort(function(a, b) { return a.pubDate < b.pubDate ? -1 : a.pubDate > b.pubDate ? 1 : 0; });
  if (!docs.length) return null;
  return docs.filter(function(x) { return kind && x.kind === kind; })[0] || docs[0];
}

// Hva OPS skal fylle inn: bare tomme felt. Der feltet alt har en annen dato,
// røres det ikke, men forskjellen meldes i conflicts. En annen tittel, søker
// eller oppfinner meldes ikke — den kan godt være en du har skrevet selv.
function opsFillPlan(doc, dates) {
  var patch = {}, conflicts = [];
  ['pubDate', 'effDate', 'title', 'applicants', 'inventors', 'cpc', 'ipc'].forEach(function(f) {
    var ops = dates[f] || '', mine = (doc && doc[f]) || '';
    if (!ops) return;
    if (!mine) patch[f] = ops;
    else if (mine !== ops && (f === 'pubDate' || f === 'effDate')) conflicts.push({ field: f, mine: mine, ops: ops });
  });
  return { patch: patch, conflicts: conflicts };
}

// Feltene under motholdets nummer, i den rekkefølgen de vises. IPC er bare
// med når dokumentet ikke har CPC.
var MH_DETAIL_FIELDS = ['pubDate', 'effDate', 'applicants', 'inventors', 'cpc', 'ipc', 'title'];

function docHasDetails(d) {
  // URL og hentet-dato (NPL) teller også; de er ikke OPS-felt og står
  // derfor ikke i MH_DETAIL_FIELDS
  return !!d && (MH_DETAIL_FIELDS.some(function(f) { return !!d[f]; }) || !!d.url || !!d.retrieved || !!d.publisher || !!d.passage);
}

// Erstatt alt: brukes når nummeret er endret til et annet dokument og du har
// sagt ja til å bytte. Det OPS ikke har, tømmes — det hørte til det gamle.
// Relevante deler er ikke med her: de tømmes idet du svarer ja (closeMhReplace).
function opsReplacePlan(dates) {
  var patch = {};
  MH_DETAIL_FIELDS.forEach(function(f) { patch[f] = (dates && dates[f]) || ''; });
  return { patch: patch, conflicts: [] };
}

// Spørsmålet i «Erstatte opplysningene?». Sier fra når relevante deler tømmes.
function mhReplaceText(idx, prevRef, newRef, doc) {
  return 'Erstatte opplysningene med data for nytt nummer? D' + (idx + 1) + ': ' + prevRef + ' → ' + newRef + '. ' +
    'Datoer, søker, oppfinner, CPC og tittel byttes ut; det OPS ikke har, blir tomt.' +
    (doc && doc.passage ? ' «Relevante deler» tømmes, siden teksten gjaldt det gamle dokumentet.' : '');
}

// Hva som skal skje når et nytt publikasjonsnummer er ført inn (Enter, Tab,
// klikk utenfor): 'fill' slår opp og fyller tomme felt, 'ask' spør før
// opplysningene for det gamle nummeret byttes ut, 'none' gjør ingenting.
// doc er motholdet slik det var før nummeret ble endret.
function opsAutoAction(prevRef, newRef, doc, hasCreds) {
  if (!hasCreds || docIsNpl(doc)) return 'none';
  var np = opsPubNumber(newRef);
  if (!np) return 'none';
  if (normalizePubNumber(prevRef) === normalizePubNumber(newRef)) return 'none';
  if (!docHasDetails(doc)) return 'fill';
  var pp = opsPubNumber(prevRef);
  // Annet dokument: annet nummer, eller to ulike kind-koder (A1 → B1). Å legge
  // til eller fjerne kind-koden er samme dokument.
  if (pp && (pp.epodoc !== np.epodoc || (pp.kind && np.kind && pp.kind !== np.kind))) return 'ask';
  // Tom IPC mangler ikke når CPC er der
  return MH_DETAIL_FIELDS.some(function(f) { return !doc[f] && !(f === 'ipc' && doc.cpc); }) ? 'fill' : 'none';
}

// Ett oppslag om gangen per mothold. map er { nøkkel: token }; opsBusyStart
// gir et token, eller null når et oppslag alt pågår. opsBusyEnd frigjør bare
// når tokenet er det som gjelder, så et gammelt svar ikke rydder for et nytt.
var _opsBusySeq = 0;
function opsBusyStart(map, key) {
  if (map[key]) return null;
  map[key] = 'ops' + (++_opsBusySeq);
  return map[key];
}
function opsBusyEnd(map, key, token) {
  if (map[key] !== token) return false;
  delete map[key];
  return true;
}

function opsErrorMessage(kind) {
  switch (kind) {
    case 'nocreds':  return 'Legg inn OPS-nøklene under Innstillinger → Saksbehandling først.';
    case 'badref':   return 'Referansen ser ikke ut som et publikasjonsnummer, f.eks. WO 2020/123456 A1.';
    case 'auth':     return 'OPS avviste nøklene. Sjekk consumer key og secret i Innstillinger.';
    case 'notfound': return 'OPS fant ikke dokumentet. Sjekk publikasjonsnummeret.';
    case 'appnone':  return 'Fant ingen publikasjon for dette søknadsnummeret.';
    case 'quota':    return 'OPS avviste forespørselen (kvote eller fair use). Prøv igjen senere.';
    case 'network':  return 'Fikk ikke kontakt med OPS. Sjekk nettforbindelsen.';
    case 'parse':    return 'OPS svarte, men svaret manglet publiseringsdato.';
    default:         return 'Noe gikk galt i oppslaget mot OPS.';
  }
}

// Landkoden foran et publikasjonsnummer («NO», «US»), ellers tom.
function docCountry(ref) {
  var m = /^\s*([A-Za-z]{2})[\s\/-]*\d/.exec(String(ref || ''));
  return m ? m[1].toUpperCase() : '';
}

// § 2 tredje ledd gjelder søknader med virkning i Norge. NO, EP, WO og ukjent
// nummer kan være E; andre land ikke.
function docMayBeE(doc) {
  return !docIsNpl(doc) && ['', 'NO', 'EP', 'WO'].indexOf(docCountry(doc && doc.ref)) !== -1;
}

// P- og E-forslag ut fra datoene. eAuto: E som kan settes av seg selv (bare
// NO; se autoDocFlags). app = { filingDate, priorityDate }; motholdet har
// pubDate (publisert) og effDate (eget prioritets- eller inngivelsesdato).
// Alle datoer er ISO-strenger, så de sammenlignes som tekst.
//   P: publisert på/etter søknadens prioritet, men før inngivelsen. Uten
//      prioritet finnes ikke et slikt mellomrom.
//   E: eldre dato enn søknadens referansedato (prioritet, ellers inngivelse),
//      og publisert på/etter inngivelsesdagen.
function suggestDocFlags(doc, app) {
  doc = doc || {}; app = app || {};
  var filing = app.filingDate || '', priority = app.priorityDate || '';
  var pub = doc.pubDate || '', eff = doc.effDate || '';
  var refDate = priority || filing;
  // En delvis dato (NPL) teller bare når hele perioden ligger i vinduet
  var pr = partialDateRange(pub);
  var p = !!(pr && priority && filing && pr.start >= priority && pr.end < filing);
  // NPL er aldri E (§ 2 tredje ledd gjelder eldre patentsøknader)
  // Står en delvis dato igjen på et patent (etter bytte fra NPL), teller E bare når hele perioden er på/etter inngivelsen
  var pubStart = pr ? pr.start : pub;
  var e = docMayBeE(doc) && !!(pub && eff && filing && eff < refDate && pubStart >= filing);
  return {
    p: p, e: e, eAuto: e && docCountry(doc.ref) === 'NO',
    pReason: p ? 'Publisert ' + toDisplay(pub) + ', mellom prioritet og inngivelse' : '',
    eReason: e ? 'Eldre dato (' + toDisplay(eff) + '), publisert ' + toDisplay(pub) + ' — på eller etter inngivelsesdagen' : ''
  };
}

// Flaggene som skal endres av seg selv når en dato endres. Et flagg røres bare
// når konklusjonen fra datoene er en annen enn før, så et valg du har gjort
// med knappen blir stående. replaced: motholdet er byttet til et annet
// dokument, og flaggene tas rett fra de nye datoene.
function autoDocFlags(prevDoc, doc, prevApp, app, replaced) {
  var was = suggestDocFlags(prevDoc, prevApp), now = suggestDocFlags(doc, app);
  var patch = {};
  if ((replaced || was.p !== now.p) && !!doc.p !== now.p) patch.p = now.p;
  // E: settes bare når eAuto blir sann, men fjernes når datoene eller nummeret
  // ikke lenger gir E i det hele tatt (også på EP/WO)
  var e = replaced ? now.eAuto : was.e && !now.e ? false : !was.eAuto && now.eAuto ? true : null;
  if (e !== null && !!doc.e !== e) patch.e = e;
  return patch;
}

// Teksten under et mothold som er publisert for sent til å være kjent teknikk.
// Tom streng når det ikke er noe å si.
function docDateWarning(doc, app) {
  doc = doc || {}; app = app || {};
  var filing = app.filingDate || '';
  var pr = partialDateRange(doc.pubDate || '');
  if (doc.withdrawn || doc.e || !filing || !pr || pr.end < filing) return '';
  var shown = 'Publisert ' + toDisplay(doc.pubDate);
  if (pr.start < filing) return shown + ' kan være etter innlevering. Kontroller datoen.';
  // Uten egen dato kan et NO/EP/WO-dokument være E: ikke noe å si ennå
  if (docMayBeE(doc) && (!doc.effDate || doc.effDate < (app.priorityDate || filing))) return '';
  return shown + ', ikke før innlevering (' + toDisplay(filing) + '). Ikke kjent teknikk.';
}

// Kravene som bruker docId mot oppfinnelseshøyde (det E tar fra dem).
function docsLosingInventive(claims, docId) {
  return (claims || []).filter(function(c) { return (c.inventiveDocs || []).indexOf(docId) !== -1; })
    .map(function(c) { return c.num; });
}

// Prioritetsdatoen kan ikke ligge etter innleveringsdatoen. Tom streng = ok.
function applicationDatesError(filingDate, priorityDate) {
  if (filingDate && priorityDate && priorityDate > filingDate) {
    return 'Prioritetsdato kan ikke være etter innleveringsdato.';
  }
  return '';
}

// Normaliserer data.docs[] og kravenes dokumentfelt. Id-ene er posisjonelle
// (D1, D2, …), og referanser til ukjente eller bakgrunnsmothold ryddes bort.
function ensureSakDocs(data) {
  if (!Array.isArray(data.docs)) data.docs = [];
  data.docs = data.docs.map(function(d, i) {
    d = d || {};
    return { id: 'D' + (i + 1), ref: d.ref || '',
             pubDate: d.pubDate || '', effDate: d.effDate || '', title: d.title || '',
             applicants: capPartyText(d.applicants), inventors: capPartyText(d.inventors),
             cpc: capCpcText(d.cpc), ipc: capCpcText(d.ipc),
             p: !!d.p, e: !!d.e && d.npl !== true, d: !!d.d, withdrawn: !!d.withdrawn,
             npl: d.npl === true, url: capUrlText(d.url), retrieved: isoDateOrEmpty(d.retrieved),
             publisher: capCiteText(d.publisher), passage: capCiteText(d.passage) };
  });
  var forNovelty = {}, forInventive = {};
  claimDocSelectable(data.docs, 'novelty').forEach(function(d) { forNovelty[d.id] = true; });
  claimDocSelectable(data.docs, 'inventive').forEach(function(d) { forInventive[d.id] = true; });
  (data.claims || []).forEach(function(c) {
    if (!forNovelty[c.noveltyDoc]) c.noveltyDoc = null;
    var seen = {};
    c.inventiveDocs = (Array.isArray(c.inventiveDocs) ? c.inventiveDocs : []).filter(function(x) {
      if (!forInventive[x] || seen[x]) return false;
      seen[x] = true;
      return true;
    }).slice(0, MAX_INVENTIVE_DOCS);
  });
  return data;
}

// Fjerner motholdet på idx, renummererer resten og flytter kravsreferansene
// med. Rører ikke inn-arrayene — returnerer nye { docs, claims }.
function removeDocAt(docs, claims, idx) {
  docs = docs || []; claims = claims || [];
  if (idx < 0 || idx >= docs.length) return { docs: docs, claims: claims };
  var removedId = docs[idx].id;
  var remap = {};
  var nextDocs = docs.filter(function(d, i) { return i !== idx; }).map(function(d, i) {
    remap[d.id] = 'D' + (i + 1);
    return Object.assign({}, d, { id: 'D' + (i + 1) });
  });
  var nextClaims = claims.map(function(c) {
    return Object.assign({}, c, {
      noveltyDoc: (c.noveltyDoc && c.noveltyDoc !== removedId) ? remap[c.noveltyDoc] : null,
      inventiveDocs: (c.inventiveDocs || [])
        .filter(function(x) { return x !== removedId; })
        .map(function(x) { return remap[x]; })
        .filter(Boolean)
    });
  });
  return { docs: nextDocs, claims: nextClaims };
}

// Flytter motholdet på from til plass to, renummererer alle (D1, D2, …) og
// skriver kravsreferansene om, så hvert krav peker på samme dokument som før.
// null når flyttingen ikke gjør noe. Rører ikke inn-arrayene.
// Ren funksjon — se test/docMove.test.js.
function moveDocTo(docs, claims, from, to) {
  docs = docs || []; claims = claims || [];
  var n = docs.length;
  if (from === to || !(from >= 0 && from < n) || !(to >= 0 && to < n)) return null;
  var order = docs.slice();
  order.splice(to, 0, order.splice(from, 1)[0]);
  var remap = {};
  var nextDocs = order.map(function(d, i) {
    remap[d.id] = 'D' + (i + 1);
    return Object.assign({}, d, { id: 'D' + (i + 1) });
  });
  var nextClaims = claims.map(function(c) {
    return Object.assign({}, c, {
      noveltyDoc: c.noveltyDoc ? (remap[c.noveltyDoc] || null) : null,
      inventiveDocs: (c.inventiveDocs || []).map(function(x) { return remap[x]; }).filter(Boolean)
    });
  });
  return { docs: nextDocs, claims: nextClaims };
}

// Angre-toasten etter en flytting. docsBefore er listen før flyttingen.
function docMoveToast(docsBefore, from, to) {
  var d = (docsBefore || [])[from];
  return (d ? d.id : 'D' + (from + 1)) + ' er nå D' + (to + 1);
}

// Plassen raden på indeks i får når raden på from flyttes til to.
function docIndexAfterMove(i, from, to) {
  if (i === from) return to;
  if (from < to && i > from && i <= to) return i - 1;
  if (from > to && i >= to && i < from) return i + 1;
  return i;
}

// Redigeringstilstanden per rad (_mhEditing, etter indeks) etter en flytting.
function mhEditingAfterMove(editing, from, to) {
  var out = {};
  Object.keys(editing || {}).forEach(function(k) {
    out[docIndexAfterMove(parseInt(k, 10), from, to)] = editing[k];
  });
  return out;
}

// Rekkefølgen kan bare endres før første brev: etterpå står D-numrene i
// brevet søkeren har fått (samme regel som for sletting).
function docMoveAllowed(c) {
  return !!c && !docRemoveWithdraws(c);
}

// Velger/fravelger et mothold på et krav. Nyhet tar nøyaktig ett; klikk på
// et annet erstatter, klikk på samme fjerner. Oppfinnelseshøyde tar inntil
// MAX_INVENTIVE_DOCS — valg utover grensen ignoreres.
// Setter (eller fjerner, når docId er det samme) nyhetsmotholdet og lar et
// urørt oppfinnelseshøyde-utgangspunkt følge med. Brukes av valg og kopiering.
function setClaimNoveltyDoc(claim, docId, docs) {
  if (!Array.isArray(claim.inventiveDocs)) claim.inventiveDocs = [];
  var prev = claim.noveltyDoc;
  claim.noveltyDoc = (prev === docId) ? null : docId;
  // Oppfinnelseshøyden starter med nyhetsmotholdet. Et utgangspunkt som ikke
  // er rørt (tomt, eller bare det forrige nyhetsmotholdet) følger med; et
  // eget valg overskrives aldri. E-dokumenter kan ikke brukes mot OH.
  var untouched = !claim.inventiveDocs.length ||
    (claim.inventiveDocs.length === 1 && claim.inventiveDocs[0] === prev);
  if (untouched) {
    var seedOk = claim.noveltyDoc && (!docs || claimDocSelectable(docs, 'inventive').some(function(d) { return d.id === claim.noveltyDoc; }));
    claim.inventiveDocs = seedOk ? [claim.noveltyDoc] : [];
  }
  return claim;
}

function toggleClaimDoc(claim, field, docId, docs) {
  if (docs) {
    // Samme regel som velgerne (claimDocSelectable). Et valg som allerede
    // står på kravet kan likevel fjernes.
    var current = field === 'novelty' ? claim.noveltyDoc === docId
                : (Array.isArray(claim.inventiveDocs) && claim.inventiveDocs.indexOf(docId) !== -1);
    var ok = claimDocSelectable(docs, field).some(function(d) { return d.id === docId; });
    if (!ok && !current) return claim;
  }
  if (field === 'novelty') return setClaimNoveltyDoc(claim, docId, docs);
  if (!Array.isArray(claim.inventiveDocs)) claim.inventiveDocs = [];
  var i = claim.inventiveDocs.indexOf(docId);
  if (i !== -1) claim.inventiveDocs.splice(i, 1);
  else if (claim.inventiveDocs.length < MAX_INVENTIVE_DOCS) claim.inventiveDocs.push(docId);
  return claim;
}

// Velger kravet nyhetsmothold selv? Selvstendige krav, og et uselvstendig som
// vurderes selv om kravet det avhenger av ikke er vurdert (da er det ikke noe
// motholdsvalg å følge der).
function claimOwnsNoveltyDoc(claims, claim) {
  if (!claim.dep) return true;
  if (claimSkipSource(claims, claim) !== null) return false;
  var parent = (claims || []).find(function(c) { return c && c.num === claim.dep; });
  return !!parent && claimSkipSource(claims, parent) !== null;
}

// Motholdet nyhetsvurderingen ble gjort mot. Et selvstendig krav har sitt
// eget valg; et uselvstendig følger kravet det avhenger av (transitivt), også
// når nyheten er ✓. Gamle data: har det selvstendige kravet intet valg, står
// det uselvstendiges eget lagrede valg. Ren funksjon — test/claimDocBasis.test.js.
function claimNoveltyDocId(claims, claim) {
  var cur = claim, seen = {};
  while (cur && cur.dep && !seen[cur.num]) {
    if (claimOwnsNoveltyDoc(claims, cur)) break;
    seen[cur.num] = true;
    var parent = (claims || []).find(function(c) { return c && c.num === cur.dep; });
    if (!parent) break;
    cur = parent;
  }
  if (cur && cur !== claim && cur.noveltyDoc) return cur.noveltyDoc;
  return claim && claim.noveltyDoc ? claim.noveltyDoc : null;
}

// Motholdene et krav viser for field — det velgeren og chipen viser. Vises
// uansett om kravet har nyhet/oppfinnelseshøyde: det er dokumentene vurderingen
// ble gjort mot. Et krav uten nyhet viser nyhetsmotholdet også under
// oppfinnelseshøyde (låst, arvet).
function claimDocsShown(claims, claim, field) {
  if (claimSkipSource(claims, claim) !== null) return [];
  var novDoc = claimNoveltyDocId(claims, claim);
  if (field === 'novelty') return novDoc ? [novDoc] : [];
  if (field !== 'inventive') return [];
  if (effectiveClaimValue(claims, claim, 'novelty') === false) return novDoc ? [novDoc] : [];
  return Array.isArray(claim.inventiveDocs) ? claim.inventiveDocs : [];
}

// Om kravets valg for field kan endres: nyhetsmotholdet bare på selvstendige
// krav (uselvstendige følger), og oppfinnelseshøyden er låst (arver
// nyhetsmotholdet) når kravet mangler nyhet.
function canCopyClaimDocs(claims, claim, field) {
  if (claimSkipSource(claims, claim) !== null) return false;
  if (field === 'novelty') return claimOwnsNoveltyDoc(claims, claim);
  if (field !== 'inventive') return false;
  return effectiveClaimValue(claims, claim, 'novelty') !== false;
}

// Motholdene som vises for field på kravet rett over (num − 1), filtrert til
// det som kan velges for feltet. null når det ikke er noe å kopiere: krav 1,
// ingenting vist over, eller samme valg som kravet allerede har.
// Ren funksjon — se test/claimDocCopy.test.js.
function claimDocCopySource(claims, claimNum, field, docs) {
  var above = (claims || []).find(function(c) { return c && c.num === claimNum - 1; });
  var self  = (claims || []).find(function(c) { return c && c.num === claimNum; });
  if (!above || !self) return null;
  var ok = {};
  claimDocSelectable(docs, field).forEach(function(d) { ok[d.id] = true; });
  var ids = claimDocsShown(claims, above, field).filter(function(id) { return ok[id]; });
  if (field === 'inventive') ids = ids.slice(0, MAX_INVENTIVE_DOCS);
  if (!ids.length) return null;
  var cur = field === 'novelty' ? (self.noveltyDoc ? [self.noveltyDoc] : [])
          : (Array.isArray(self.inventiveDocs) ? self.inventiveDocs : []);
  if (cur.length === ids.length && cur.every(function(id, i) { return id === ids[i]; })) return null;
  return ids;
}

// Erstatter kravets valg for field med valget fra kravet rett over.
// Returnerer true hvis noe ble endret.
function copyClaimDocsFromAbove(claims, claimNum, field, docs) {
  var ids = claimDocCopySource(claims, claimNum, field, docs);
  if (!ids) return false;
  var self = claims.find(function(c) { return c && c.num === claimNum; });
  if (field === 'novelty') {
    // ids[0] er alltid et annet mothold enn kravets eget (claimDocCopySource)
    setClaimNoveltyDoc(self, ids[0], docs);
  } else self.inventiveDocs = ids.slice();
  return true;
}

// Har noen selvstendig krav et nyhetsmothold ennå? Brukes til å fylle ut
// kravsettet bare ved det aller første valget.
function anyIndependentNoveltyDoc(claims) {
  return (claims || []).some(function(c) { return c && !c.dep && !!c.noveltyDoc; });
}

// Første nyhetsvalg er utgangspunkt for hele kravsettet: de andre selvstendige
// kravene uten valg får samme mothold (og oppfinnelseshøyde-utgangspunktet).
// Et valg som allerede står overskrives aldri.
function fillEmptyNoveltyDocs(claims, fromClaim, docs) {
  // Et uselvstendig krav som velger selv (claimOwnsNoveltyDoc) er et unntak,
  // ikke et utgangspunkt; krav som ikke er vurdert får ingen skjulte valg.
  if (!fromClaim || !fromClaim.noveltyDoc || fromClaim.dep) return false;
  var changed = false;
  (claims || []).forEach(function(c) {
    if (!c || c === fromClaim || c.dep || c.noveltyDoc || claimSkipSource(claims, c) !== null) return;
    toggleClaimDoc(c, 'novelty', fromClaim.noveltyDoc, docs);
    changed = true;
  });
  return changed;
}

// Kategorien ett mothold får for ett krav: X, Y, A — eller null når kravet
// ikke er ferdig vurdert og derfor holdes utenfor rapporten.
function claimDocCategory(claims, claim, doc) {
  var effNovelty   = effectiveClaimValue(claims, claim, 'novelty');
  var effInventive = effectiveClaimValue(claims, claim, 'inventive');
  if (doc.withdrawn) return null;
  if (effNovelty === null || effInventive === null) return null;
  // Krav uten nyhet: bare nyhetsmotholdet er relevant. Oppfinnelseshøyden er
  // låst av for slike krav og arver nyhetsmotholdet, så øvrige mothold — og
  // en eventuell gammel OH-referanse — er bare bakgrunn for dette kravet.
  if (effNovelty === false) return claimNoveltyDocId(claims, claim) === doc.id ? 'X' : 'A';
  // Motsatt: et krav som har fått nyhet/OH tilbake beholder det lagrede
  // motholdet, men det skal ikke telle før vurderingen igjen er ✗.
  if (effInventive !== false) return 'A';
  // E-dokumenter kan ikke brukes mot oppfinnelseshøyden (§ 2 tredje ledd).
  if (doc.e) return 'A';
  var inv = claim.inventiveDocs || [];
  if (inv.indexOf(doc.id) === -1) return 'A';
  return inv.length > 1 ? 'Y' : 'X';
}

function buildSearchReport(claims, docs) {
  claims = claims || [];
  return (docs || []).map(function(doc) {
    var row = { docId: doc.id, X: [], Y: [], A: [] };
    claims.forEach(function(c) {
      var cat = claimDocCategory(claims, c, doc);
      if (cat) row[cat].push(c.num);
    });
    return row;
  });
}

// Kategorien slik den skrives i granskingsrapporten, i EPO-stil: hoved-
// kategorien først, så P (mellomliggende), E (eldre søknad, publisert senere)
// og D (sitert av søker): «X,P», «Y,P,D».
function docCategoryLabel(doc, cat) {
  return cat + (doc.p ? ',P' : '') + (doc.e ? ',E' : '') + (doc.d ? ',D' : '');
}

// ── Eksport til AbS (.xft) ───────────────────────────
// Samme «crossfile»-format som AbS eksporterer. Kategoriene og kravene står
// på den gule lappen, med relevante deler på ny linje under. Rene funksjoner — se test/absExport.test.js.

// Nummeret slik AbS skriver det: «WO 2013/171333 A1» → «WO2013171333».
// Et nummer som ikke kan tolkes, skrives normalisert med kind-koden.
// Kontrolltegn (ugyldige i XML) fjernes — importerte data kan ha dem.
function absPubNumber(ref) {
  // eslint-disable-next-line no-control-regex
  ref = String(ref || '').replace(/[\u0000-\u001f\u007f]/g, '');
  return docMatchKey(ref) || normalizePubNumber(ref);
}

// Den gule lappen: «X 1-4; Y 5-6», og relevante deler på neste linje. Det som
// mangler, utelates; '' når ingen krav er vurdert og feltet er tomt.
function absStickerText(doc, row) {
  row = row || {};
  var cats = ['X', 'Y', 'A'].filter(function(cat) { return row[cat] && row[cat].length; })
    .map(function(cat) {
      return docCategoryLabel(doc, cat) + ' ' + formatClaimRanges(row[cat]).replace(/–/g, '-');
    }).join('; ');
  return [cats, String(doc.passage || '').trim()].filter(Boolean).join('\n');
}

// Motholdene som tas med: ikke trukket og med et nummer. idx peker inn i docs.
function absExportableDocs(docs) {
  var out = [];
  (docs || []).forEach(function(d, i) {
    if (d && !d.withdrawn && !docIsNpl(d) && absPubNumber(d.ref)) out.push({ doc: d, idx: i });
  });
  return out;
}

function absExportFileName(caseNumber) {
  // eslint-disable-next-line no-control-regex
  var cn = String(caseNumber || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim();
  return (cn ? cn + ' ' : '') + 'mothold.xft';
}

// { fileName, xml } — eller null når ingen mothold kan eksporteres.
function buildAbsCrossfile(docs, claims, caseNumber) {
  var list = absExportableDocs(docs);
  if (!list.length) return null;
  var rows = buildSearchReport(claims || [], docs);
  var fileName = absExportFileName(caseNumber);
  var ids = list.map(function(x) {
    var sticker = absStickerText(x.doc, rows[x.idx]);
    return '<id hi-ref-id=""><value>' + esc(absPubNumber(x.doc.ref)) + '</value>' +
      (sticker ? '<yellow-sticker-content>' + esc(sticker) + '</yellow-sticker-content>' : '') + '</id>\n';
  }).join('');
  return {
    fileName: fileName,
    xml: '<?xml version="1.0" encoding="UTF-8"?>\n<crossfile>\n' +
      '<set name="" target="' + esc(fileName) + '">\n<ids>\n' + ids + '</ids>\n</set>\n</crossfile>\n'
  };
}

// ── Mothold sitert i andre saker ─────────────────────
// Nøkkelen et mothold sammenlignes på: landkode og nummer i OPS-form, uten
// kind-kode, så «WO 2020/123456 A1» og «WO2020123456A3» er samme dokument.
// null når referansen ikke ser ut som et publikasjonsnummer.
function docMatchKey(ref) {
  var pn = opsPubNumber(typeof ref === 'string' ? ref : '');
  return pn ? pn.epodoc : null;
}

// Alle motholdene i alle saker, etter nøkkel. detailsFn(id) gir saks-
// detaljene (pt_sak_*); hver sak leses én gang. Hver oppføring har det som
// trengs for å vise linjen: saken, D-nummeret og kategoriene der.
// Ren funksjon — se test/citedElsewhere.test.js.
function buildCitationIndex(list, detailsFn) {
  var index = {};
  (list || []).forEach(function(c) {
    if (!c || !c.id) return;
    var d = detailsFn(c.id);
    var docs = d && Array.isArray(d.docs) ? d.docs : [];
    if (!docs.length) return;
    var claims = Array.isArray(d.claims) ? d.claims.filter(function(x) { return x && typeof x === 'object'; }) : [];
    var rows = null;
    docs.forEach(function(doc, i) {
      if (!doc || typeof doc !== 'object' || docIsNpl(doc)) return;
      var key = docMatchKey(doc.ref);
      if (!key) return;
      var list2 = index[key] || (index[key] = []);
      // Samme nummer to ganger i samme sak (A1 og B1) gir én linje: den
      // første som er i bruk, og bare en «ikke lenger relevant» hvis alle er det.
      var prev = -1;
      list2.forEach(function(e, k) { if (e.caseId === c.id) prev = k; });
      if (prev > -1 && (!list2[prev].withdrawn || doc.withdrawn)) return;
      if (!rows) {
        try { rows = buildSearchReport(claims, docs.map(function(x, j) {
          return x && typeof x === 'object' ? x : { id: 'D' + (j + 1) };
        })); }
        catch (e) { rows = []; }
      }
      var row = rows[i] || { X: [], Y: [], A: [] };
      var id = typeof doc.id === 'string' && /^D\d+$/.test(doc.id) ? doc.id : 'D' + (i + 1);
      var entry = {
        caseId: c.id, caseNumber: String(c.caseNumber || ''), title: String(c.title || ''),
        status: String(c.status || ''), type: String(c.type || ''),
        docId: id, withdrawn: !!doc.withdrawn,
        cats: ['X', 'Y', 'A'].filter(function(cat) { return row[cat] && row[cat].length; })
          .map(function(cat) { return docCategoryLabel(doc, cat); })
      };
      if (prev > -1) list2[prev] = entry; else list2.push(entry);
    });
  });
  return index;
}

// De andre sakene som har samme dokument, sortert på saksnummer.
function citedElsewhere(index, ref, selfId) {
  var key = docMatchKey(ref);
  if (!key || !index || !index[key]) return [];
  return index[key].filter(function(e) { return e.caseId !== selfId; })
    .sort(function(a, b) { return a.caseNumber < b.caseNumber ? -1 : a.caseNumber > b.caseNumber ? 1 : 0; });
}

function triLabel(val, inverted) {
  if (val === null)  return '<span class="tri-null">—</span>';
  if (!inverted) return val ? '<span class="tri-ok">✓</span>' : '<span class="tri-no">✗</span>';
  return val ? '<span class="tri-no">✗</span>' : '<span class="tri-ok">✓</span>';
}

