// ── Skrivelås og varsellinjer ──────────────────────
// Én fane skriver. Den første fanen får skrivelåsen (Web Locks); en fane til
// av PatentDesk på samme opprinnelse åpnes som kun-lesing: pdSetItem/
// pdRemoveItem (05-storage.js) skriver ingenting, _fsWriteText og IndexedDB-
// kopiene likeså, og dispatch kjører bare visningshandlinger.
//
// «Ta over»: fanen ber skriveren gi fra seg (BroadcastChannel «yield»; den
// lagrer ventende redigering, skriver ventende arbeidsfil og blir kun-lesing),
// laster seg selv på nytt og tar låsen med steal ved oppstart — så den skriver
// med ferske data. Svarer ikke skriveren (frosset fane), tas låsen likevel;
// gjerdet i pdSetItem (pt_writer, 05-storage.js) stopper da det den gamle
// skriveren ellers ville skrevet når den våkner.
//
// Laster skriveren seg selv inn på nytt (F5, «Installer»), merker den det i
// sessionStorage ved pagehide og tar låsen tilbake med steal. En kun-lesing-
// fane som får låsen fra køen i mellomtiden, venter litt før den sier at den
// andre fanen er lukket (pdFreedWait), så den ikke melder det feilaktig.
//
// Lukkes skriveren, får en kun-lesing-fane låsen fra køen, men blir kun-lesing
// til brukeren trykker «Rediger her»: minnet kan være eldre enn det den
// lukkede fanen lagret. Uten Web Locks (eldre nettleser, eller file:// der det
// kaster): som før — fanen skriver, og flerfanevarselet (17-…) gjelder.
//
// Varsellinjene (kun-lesing, lagringsplass, datamappe, ny versjon) står i én tynn rad
// under sidens topplinje (#pd-banners, flyttes av showView).

var PD_LOCK_NAME     = 'patentdesk-writer';
var PD_CHANNEL_NAME  = 'patentdesk-tabs';
var PD_TAKEOVER_FLAG = 'pt_takeover'; // sessionStorage: denne fanen tar over ved oppstart
var PD_RELOAD_FLAG   = 'pt_writer_reload'; // sessionStorage: skriveren lastet seg inn på nytt (tidspunkt)
// Så lenge venter «Ta over» på at skriveren har lagret og gitt fra seg (arbeidsfilen skrives først)
var PD_YIELD_WAIT_MS = 3000;
// Et merke om omlasting gjelder så lenge (en fane som gjenåpnes senere, tar ikke låsen)
var PD_RELOAD_FRESH_MS = 10000;
// Låsen fra køen: så lenge venter fanen før den sier at skriveren er lukket,
// og så lenge når skriveren har sagt at den laster seg inn på nytt
var PD_FREED_GRACE_MS  = 1000;
var PD_RELOAD_GRACE_MS = 5000;

// Handlinger som bare endrer visningen; de kjører også i en kun-lesing-fane.
var READ_ONLY_VIEW_ACTIONS = ['TAG_FILTER_SET', 'HOME_DEADLINE_FILTER_SET', 'DOC_LAYOUT_SET'];

// Ren funksjon — se test/dataSafety.test.js.
function readOnlyAllowsAction(action) {
  return READ_ONLY_VIEW_ACTIONS.indexOf(action) !== -1;
}

// Fanens modus etter en hendelse fra låsen. Ren funksjon — se test/dataSafety.test.js.
// granted: fikk låsen · denied: en annen fane har den · stolen: en annen fane
// tok den · freed: køen ga oss låsen (skriveren er lukket) · unsupported: ingen Web Locks.
function tabModeAfter(prev, event) {
  switch (event) {
    case 'granted':
    case 'unsupported': return { readOnly: false, reason: null };
    case 'denied':      return { readOnly: true, reason: 'other' };
    // En kun-lesing-fane som mister låsen den fikk fra køen (skriveren tok den
    // tilbake etter F5), er fortsatt «åpen i en annen fane»
    case 'stolen':      return prev && prev.readOnly && prev.reason === 'other' ? prev : { readOnly: true, reason: 'stolen' };
    case 'freed':       return prev && prev.readOnly ? { readOnly: true, reason: 'closed' } : prev;
    default:            return prev;
  }
}

// Hvordan fanen ber om låsen ved oppstart: steal etter «Ta over» eller når
// skriveren nettopp lastet seg inn på nytt; ellers bare hvis den er ledig.
// Ren funksjon — se test/dataSafety.test.js.
function pdStartMode(takeover, reloadMark, now) {
  if (takeover === '1') return 'steal';
  var t = Number(reloadMark);
  if (reloadMark && isFinite(t) && t <= now && now - t < PD_RELOAD_FRESH_MS) return 'steal';
  return 'ifAvailable';
}

// Hvor lenge (ms) en fane som fikk låsen fra køen ved grantedAt, skal vente
// før den sier at skriveren er lukket. reloadingAt: når skriveren sist sa at
// den laster seg inn på nytt (0 = aldri). Ren funksjon — se test/dataSafety.test.js.
function pdFreedWait(reloadingAt, grantedAt, now) {
  var until = grantedAt + PD_FREED_GRACE_MS;
  if (reloadingAt && reloadingAt > grantedAt - PD_RELOAD_GRACE_MS) until = Math.max(until, reloadingAt + PD_RELOAD_GRACE_MS);
  return Math.max(0, until - now);
}

// Varsellinjene i rekkefølge. s = { readOnly, roReason, usage: {total}|null,
// folder: dataFolderNotice(...)|null, folderName, folderDismissed,
// update: { remote, current, canInstall, phase, url }|null }.
// Hver linje: { kind, level, lead, text, buttons: [{ label, action, main, href }] };
// text begynner med lead (vises halvfet). Ren funksjon — se test/dataSafety.test.js.
function pdBanners(s) {
  var out = [];
  if (s.readOnly) {
    var ro = s.roReason === 'closed'
      ? { lead: 'Den andre fanen er lukket.', rest: ' Last inn på nytt for å redigere her.', btn: 'Rediger her' }
      : s.roReason === 'stolen'
        ? { lead: 'Redigeres i en annen fane — kun lesing.', rest: ' Endringer her lagres ikke.', btn: 'Ta over' }
        : { lead: 'Åpen i en annen fane — kun lesing.', rest: ' Endringer her lagres ikke.', btn: 'Ta over' };
    out.push({ kind: 'readonly', level: 'info', lead: ro.lead, text: ro.lead + ro.rest,
      buttons: [{ label: ro.btn, action: 'takeover', main: true }] });
  }
  if (s.usage) {
    var lv = storageLevel(s.usage.total, LS_LIMIT_BYTES);
    if (lv.level !== 'ok') {
      var lead = 'Nettleserlagringen er ' + lv.pct + ' % full';
      var amount = ' (' + fmtMB(s.usage.total) + ' MB av ~' + fmtMB(LS_LIMIT_BYTES).replace(',0', '') + ' MB).';
      out.push(lv.level === 'danger'
        ? { kind: 'storage', level: 'danger', lead: lead,
            text: lead + amount + ' Eksporter JSON nå — snart kan endringer ikke lagres.',
            buttons: [{ label: 'Eksporter JSON', action: 'export', main: true }, { label: 'Se lagring', action: 'storage-settings' }] }
        : { kind: 'storage', level: 'warn', lead: lead, text: lead + amount,
            buttons: [{ label: 'Se lagring', action: 'storage-settings' }] });
    }
  }
  if (!s.readOnly && s.folder && s.folder.warn && !s.folderDismissed) {
    var later = { label: 'Ikke nå', action: 'dismiss-folder' };
    var f;
    if (s.folder.btn === 'Gi tilgang') {
      var fl = s.folderName ? 'Datamappen «' + s.folderName + '» er ikke tilkoblet.' : 'Datamappen er ikke tilkoblet.';
      f = { lead: fl, rest: ' Data lagres foreløpig kun i nettleseren.', buttons: [{ label: 'Gi tilgang', action: 'grant', main: true }, later] };
    } else if (s.folder.btn) {
      f = { lead: 'Data lagres kun i nettleseren.', rest: ' Velg en datamappe for arbeidsfil og daglige kopier.',
            buttons: [{ label: s.folder.btn, action: 'pick-folder', main: true }, later] };
    } else {
      f = { lead: 'Data lagres kun i nettleseren.', rest: ' Denne nettleseren kan ikke bruke en mappe — eksporter JSON jevnlig.',
            buttons: [{ label: 'Eksporter JSON', action: 'export', main: true }, later] };
    }
    out.push({ kind: 'folder', level: 'warn', lead: f.lead, text: f.lead + f.rest, buttons: f.buttons });
  }
  if (!s.readOnly && s.update) out.push(pdUpdateBanner(s.update));
  return out;
}

// Linjen om en ny versjon, fra varsel til ferdig installert eller lastet ned.
// Ren funksjon — se test/updateBanner.test.js.
function pdUpdateBanner(u) {
  var close = { label: 'Lukk', action: 'update-dismiss' };
  var github = { label: 'Åpne på GitHub', href: u.url, main: true };
  var b;
  switch (u.phase) {
    case 'installing':      b = { lead: 'Installerer ' + u.remote + ' …', rest: '', buttons: [] }; break;
    case 'downloading':     b = { lead: 'Laster ned ' + u.remote + ' …', rest: '', buttons: [] }; break;
    case 'installed':       b = { lead: 'Installert ' + u.remote, rest: ' — laster inn på nytt …', buttons: [] }; break;
    case 'downloaded':      b = { lead: 'Lastet ned ' + u.remote, rest: ' — åpne den nyeste PatentDesk-filen i nedlastingsmappen.', buttons: [close] }; break;
    case 'install-failed':  b = { lead: 'Installasjon feilet.', rest: ' Du har fortsatt ' + u.current + '.', buttons: [github, close] }; break;
    case 'download-failed': b = { lead: 'Nedlasting feilet.', rest: ' Du har fortsatt ' + u.current + '.', buttons: [github, close] }; break;
    default:
      b = { lead: u.remote + ' er tilgjengelig.', rest: ' Du har ' + u.current + '.', buttons: [
        u.canInstall ? { label: 'Installer', action: 'update-install', main: true }
          : { label: 'Last ned', action: 'update-download', main: true },
        { label: 'Hva er nytt', action: 'update-changelog' },
        { label: 'Ikke nå', action: 'update-dismiss' }] };
  }
  return { kind: 'update', level: 'update', lead: b.lead, text: b.lead + b.rest, buttons: b.buttons };
}

// ── Tilstand ───────────────────────────────────────
var _pdModeKnown = false, _pdModeWaiters = [];
var _pdChannel = null;
var _pdQueued = false;
// Fast lengde: å bytte skrivermerket (pt_writer) krever aldri mer plass,
// så kravet kan ikke feile på full lagring bare fordi id-en ble lengre.
// Ren funksjon — se test/dataSafety.test.js.
function pdNewTabId(r) {
  return ((r == null ? Math.random() : r).toString(36).slice(2) + '000000000000').slice(0, 12);
}
var _pdTabId = pdNewTabId();
var _pdFreedAt = 0, _pdFreedTimer = null, _pdWriterReloadingAt = 0;
var _pdUsage = null, _pdUsageAt = null, _pdUsageTimer = null;
var _pdFolder = null, _pdFolderName = null, _pdFolderDismissed = false;
var _pdUpdate = null; // ny versjon funnet ved oppstart (17-cpc-search-misc.js)

// Sjekker også gjerdet (pdWriterFenceOk), så en frosset gammel skriver heller
// ikke skriver filer eller IndexedDB. Billig: ett getItem, og bare i en fane
// som har tatt skrivelåsen.
function isReadOnlyTab() { return !!(_pdTab && (_pdTab.readOnly || !pdWriterFenceOk())); }

// Kjører fn når fanen vet om den skriver (straks uten Web Locks).
function whenTabModeKnown(fn) {
  if (_pdModeKnown) fn(); else _pdModeWaiters.push(fn);
}

function _pdModeSettled() {
  if (_pdModeKnown) return;
  _pdModeKnown = true;
  var w = _pdModeWaiters; _pdModeWaiters = [];
  w.forEach(function(fn) { try { fn(); } catch(e) { console.warn('PatentDesk: etter skrivelås', e && e.name); } });
}

function _pdApply(event) {
  var next = tabModeAfter({ readOnly: _pdTab.readOnly, reason: _pdTab.reason }, event);
  var becameReadOnly = next.readOnly && !_pdTab.readOnly;
  _pdTab.readOnly = next.readOnly;
  _pdTab.reason = next.reason;
  if (becameReadOnly) {
    // Ventende skriving fra denne fanen skal ikke gå ut nå
    if (typeof _wfTimer !== 'undefined' && _wfTimer) { clearTimeout(_wfTimer); _wfTimer = null; }
    if (typeof _bkTimer !== 'undefined' && _bkTimer) { clearTimeout(_bkTimer); _bkTimer = null; }
  }
  document.documentElement.classList.toggle('pd-readonly', _pdTab.readOnly);
  _pdSyncTitle();
  if (_pdTab.readOnly && !_pdQueued) _pdQueue();
  _pdModeSettled();
  pdBannersRender();
}

function _pdHold() { return new Promise(function() {}); } // låsen holdes til fanen lukkes

// Gjerdet i pdSetItem fant en annen skriver: denne fanen har mistet låsen.
function onWriterLost() { _pdApply('stolen'); }

// Står i kø for låsen, så fanen merker når skriveren lukkes. Låsen holdes
// (en tredje fane forblir kun-lesing), men «lukket» meldes først etter en
// kort pause: en skriver som laster seg inn på nytt, tar den straks tilbake.
function _pdQueue() {
  _pdQueued = true;
  try {
    navigator.locks.request(PD_LOCK_NAME, function() {
      _pdFreedAt = Date.now();
      _pdFreedCheck();
      return _pdHold();
    }).catch(function(e) {
      _pdQueued = false;
      if (_pdFreedTimer) { clearTimeout(_pdFreedTimer); _pdFreedTimer = null; }
      if (e && e.name === 'AbortError') { _pdApply('stolen'); return; }
      console.warn('PatentDesk: kø for skrivelåsen virker ikke', e && e.name);
    });
  } catch(e) { _pdQueued = false; console.warn('PatentDesk: kø for skrivelåsen virker ikke', e && e.name); }
}

function _pdFreedCheck() {
  _pdFreedTimer = null;
  var wait = pdFreedWait(_pdWriterReloadingAt, _pdFreedAt, Date.now());
  if (wait > 0) { _pdFreedTimer = setTimeout(_pdFreedCheck, wait); return; }
  _pdApply('freed');
}

// Skriveren som lastes inn på nytt, merker det, så den tar låsen tilbake
// (pdStartMode) og den andre fanen ikke melder den lukket.
function _pdOnPageHide() {
  if (!_pdTab.lockSupported || _pdTab.readOnly || !_pdModeKnown) return;
  try { sessionStorage.setItem(PD_RELOAD_FLAG, String(Date.now())); } catch(e) { /* uten sessionStorage: låsen tas ved neste ledige */ }
  try { if (_pdChannel) _pdChannel.postMessage({ type: 'reloading', from: _pdTabId }); } catch(e) { /* kanalen er lukket */ }
}

function tabLockInit() {
  var locks = typeof navigator !== 'undefined' ? navigator.locks : null;
  if (!locks || typeof locks.request !== 'function') { _pdTab.lockSupported = false; _pdModeSettled(); return; }
  var steal = false;
  try {
    steal = pdStartMode(sessionStorage.getItem(PD_TAKEOVER_FLAG), sessionStorage.getItem(PD_RELOAD_FLAG), Date.now()) === 'steal';
    sessionStorage.removeItem(PD_TAKEOVER_FLAG);
    sessionStorage.removeItem(PD_RELOAD_FLAG);
  } catch(e) { /* uten sessionStorage: vanlig oppstart */ }
  var p;
  try {
    p = locks.request(PD_LOCK_NAME, steal ? { steal: true } : { ifAvailable: true }, function(lock) {
      if (!lock) { _pdApply('denied'); return null; }
      pdClaimWriter(_pdTabId);
      _pdApply('granted');
      return _pdHold();
    });
  } catch(e) { _pdTab.lockSupported = false; _pdApply('unsupported'); return; }
  _pdTab.lockSupported = true;
  p.catch(function(e) {
    if (e && e.name === 'AbortError') { _pdApply('stolen'); return; }
    // Låsen virker ikke her (f.eks. opak opprinnelse): som før denne vakten
    if (!_pdModeKnown) { _pdTab.lockSupported = false; _pdApply('unsupported'); }
  });
  try {
    if (typeof BroadcastChannel === 'function') {
      _pdChannel = new BroadcastChannel(PD_CHANNEL_NAME);
      _pdChannel.onmessage = _pdOnMessage;
    }
  } catch(e) { _pdChannel = null; }
  window.addEventListener('pagehide', _pdOnPageHide);
}

// Skriveren gir fra seg: lagrer det som venter (redigering, kopi, arbeidsfil)
// og blir kun-lesing før den andre fanen laster inn data på nytt.
function _pdOnMessage(e) {
  var m = e && e.data;
  if (!m) return;
  if (m.type === 'reloading') { _pdWriterReloadingAt = Date.now(); return; }
  if (m.type !== 'yield' || _pdTab.readOnly || !_pdTab.lockSupported || _pdYielding) return;
  _pdYielding = true;
  _pdFlushForYield().then(function() {
    _pdYielding = false;
    _pdApply('stolen');
    try { _pdChannel.postMessage({ type: 'yielded', to: m.from }); } catch(err) { /* kanalen er lukket */ }
  });
}

// Det som venter i skriveren, lagres nå: redigering i et felt, kopien i
// IndexedDB og arbeidsfilen (som ellers ville blitt forkastet).
var _pdYielding = false;
function _pdFlushForYield() {
  try { if (typeof flushPendingSakEdits === 'function') flushPendingSakEdits(); } catch(err) { console.warn('PatentDesk: ventende redigering ble ikke lagret før overtakelse', err && err.name); }
  try { if (_bkTimer) { clearTimeout(_bkTimer); runAutoBackup(); } } catch(err) { console.warn('PatentDesk: ventende kopi ble ikke tatt før overtakelse', err && err.name); }
  if (!_wfTimer) return Promise.resolve();
  clearTimeout(_wfTimer); _wfTimer = null;
  if (!_wfReady || !_bkDirHandle) return Promise.resolve();
  return _wfWrite().catch(function(err) { console.warn('PatentDesk: arbeidsfilen ble ikke skrevet før overtakelse', err && err.name); });
}

function pdTakeOver() {
  if (!isReadOnlyTab()) return;
  function go() {
    try { sessionStorage.setItem(PD_TAKEOVER_FLAG, '1'); } catch(e) { /* uten sessionStorage tas låsen ved neste ledige */ }
    location.reload();
  }
  if (_pdTab.reason === 'closed' || !_pdChannel) { go(); return; }
  var done = false;
  var timer = setTimeout(function() { if (!done) { done = true; go(); } }, PD_YIELD_WAIT_MS);
  _pdChannel.addEventListener('message', function onMsg(e) {
    var m = e && e.data;
    if (done || !m || m.type !== 'yielded' || m.to !== _pdTabId) return;
    done = true; clearTimeout(timer);
    _pdChannel.removeEventListener('message', onMsg);
    go();
  });
  try { _pdChannel.postMessage({ type: 'yield', from: _pdTabId }); } catch(e) { /* tas med steal etter ventetiden */ }
}

// Fanetittelen sier «Kun lesing · …» og slutter fortsatt på « — PatentDesk».
var PD_RO_TITLE_PREFIX = 'Kun lesing · ';
function _pdSyncTitle() {
  var t = document.title || '';
  var has = t.indexOf(PD_RO_TITLE_PREFIX) === 0;
  if (_pdTab.readOnly && !has) document.title = PD_RO_TITLE_PREFIX + t;
  else if (!_pdTab.readOnly && has) document.title = t.slice(PD_RO_TITLE_PREFIX.length);
}
(function() {
  var el = document.querySelector('title');
  if (el && typeof MutationObserver === 'function') {
    new MutationObserver(function() { if (_pdTab.readOnly) _pdSyncTitle(); }).observe(el, { childList: true, characterData: true, subtree: true });
  }
})();

// Én melding per 6 sekunder når noe ikke ble lagret fordi fanen er kun-lesing.
var _pdBlockedAt = 0;
function onReadOnlyWriteBlocked() {
  var now = Date.now();
  if (now - _pdBlockedAt < 6000) return;
  _pdBlockedAt = now;
  showToast('Kun lesing — endringen ble ikke lagret. Trykk «Ta over» øverst for å redigere i denne fanen.', true);
}

// ── Lagringsplass ──────────────────────────────────
// Måles ved oppstart og etter lagring, høyst hvert 30. sekund; en lagring
// som kommer for tidlig, gir én måling når de 30 sekundene er gått.
function pdStorageCheck(force) {
  var now = Date.now();
  if (!storageCheckDue(_pdUsageAt, now, force)) {
    if (!_pdUsageTimer) {
      _pdUsageTimer = setTimeout(function() { _pdUsageTimer = null; pdStorageCheck(true); }, STORAGE_CHECK_MS - (now - _pdUsageAt));
    }
    return;
  }
  if (_pdUsageTimer) { clearTimeout(_pdUsageTimer); _pdUsageTimer = null; }
  _pdUsageAt = now;
  try { _pdUsage = lsUsage(localStorage); } catch(e) { _pdUsage = null; }
  pdBannersRender();
  renderStorageUsageRow();
}

// Full lagring: blir stående til den lukkes, og kommer igjen ved neste feil.
function showStorageFull() {
  var el = document.getElementById('pd-storage-full');
  if (el) { el.hidden = false; return; }
  el = document.createElement('div');
  el.id = 'pd-storage-full';
  el.className = 'pdb pdb-danger pdb-full';
  el.setAttribute('role', 'alert');
  el.appendChild(_pdBannerBody({ level: 'danger', lead: 'Endringen ble IKKE lagret',
    text: 'Endringen ble IKKE lagret — nettleserlagringen er full. Eksporter JSON, og slett eller arkiver gamle saker.',
    buttons: [{ label: 'Eksporter JSON', action: 'export', main: true }, { label: 'Lukk', action: 'close-full' }] }));
  document.body.appendChild(el);
}

// ── Datamappe ──────────────────────────────────────
// Kalles fra _bkUpdateSettingsUI med det Datamappe-raden viser (null = i orden).
function pdSetFolderNotice(notice, dirName) {
  _pdFolder = notice || null;
  _pdFolderName = dirName || null;
  pdBannersRender();
}

// ── Ny versjon ─────────────────────────────────────
// u: se pdBanners (null = ingen linje).
function pdSetUpdate(u) {
  _pdUpdate = u || null;
  pdBannersRender();
}

// ── Tegning ────────────────────────────────────────
// Knappen (eller lenken) med nøkkelen for bruksstatistikken: én for alle
// varsellinjene, og de samme som i menyfoten for oppdateringslinjen.
function _pdBannerBtn(bt) {
  var el;
  if (bt.href) {
    el = document.createElement('a'); el.dataset.feature = 'update-download-link';
    el.href = bt.href; el.target = '_blank'; el.rel = 'noopener noreferrer';
    return el;
  }
  if (bt.action === 'update-dismiss') {
    el = document.createElement('button'); el.dataset.feature = 'update-dismiss';
  } else {
    el = document.createElement('button'); el.dataset.feature = 'storage-banner';
    if (bt.action === 'update-install') el.dataset.feature = 'update-install-link';
    else if (bt.action === 'update-download') el.dataset.feature = 'update-download-link';
    else if (bt.action === 'update-changelog') el.dataset.feature = 'update-changelog-link';
  }
  el.type = 'button';
  return el;
}

function _pdBannerBody(b) {
  var frag = document.createDocumentFragment();
  var ico = document.createElement('span');
  ico.className = 'pdb-ico'; ico.setAttribute('aria-hidden', 'true');
  ico.textContent = b.level === 'info' ? '🔒' : b.level === 'update' ? '↻' : b.level === 'danger' ? '✗' : '⚠';
  var txt = document.createElement('span');
  txt.className = 'pdb-text';
  var strong = document.createElement('b');
  strong.textContent = b.lead;
  txt.appendChild(strong);
  txt.appendChild(document.createTextNode(b.text.slice(b.lead.length)));
  var btns = document.createElement('span');
  btns.className = 'pdb-btns';
  b.buttons.forEach(function(bt) {
    var el = _pdBannerBtn(bt);
    el.className = 'pdb-btn' + (bt.main ? ' pdb-btn-main' : bt.action === 'dismiss-folder' || bt.action === 'close-full' || bt.action === 'update-dismiss' ? ' pdb-btn-quiet' : '');
    if (bt.action) el.dataset.pdbAction = bt.action;
    el.textContent = bt.label;
    btns.appendChild(el);
  });
  frag.appendChild(ico); frag.appendChild(txt); frag.appendChild(btns);
  return frag;
}

// En linje som kommer sent (datamappen leses asynkront) mens siden er rullet,
// ville skjøvet innholdet under brukeren. Er det bare datamappe-, oppdaterings- eller
// gul lagringslinje som er ny, venter den til neste sidebytte (pdBannersPlace).
// Kun-lesing og rød lagring vises straks. Ren funksjon — se test/dataSafety.test.js.
function pdBannersDefer(prevKinds, list, scrolled) {
  if (!scrolled) return false;
  var added = list.filter(function(b) { return prevKinds.indexOf(b.kind + ':' + b.level) === -1; });
  return added.length > 0 && added.every(function(b) { return b.kind === 'folder' || b.kind === 'update' || b.level === 'warn'; });
}

// Linjene som skal vises nå: venter de nye, vises de som alt sto der, så
// «Ikke nå» på én linje virker selv om en annen venter.
// Ren funksjon — se test/updateBanner.test.js.
function pdBannersNow(prevKinds, list, scrolled) {
  if (!pdBannersDefer(prevKinds, list, scrolled)) return list;
  return list.filter(function(b) { return prevKinds.indexOf(b.kind + ':' + b.level) !== -1; });
}

var _pdShownKinds = [], _pdShownSig = null, _pdPlacedOn = null;
function pdBannersRender(fromPlace) {
  var row = document.getElementById('pd-banners');
  if (!row) return;
  var list = pdBanners({ readOnly: isReadOnlyTab(), roReason: _pdTab.reason, usage: _pdUsage,
    folder: _pdFolder, folderName: _pdFolderName, folderDismissed: _pdFolderDismissed, update: _pdUpdate });
  if (!fromPlace) list = pdBannersNow(_pdShownKinds, list, (window.scrollY || 0) > 0);
  _pdShownKinds = list.map(function(b) { return b.kind + ':' + b.level; });
  // Samme linjer som sist: rør ikke DOM-en (skjermlesere leser role=alert/status
  // på nytt, og en knapp med fokus ville mistet det)
  var sig = JSON.stringify(list);
  if (sig === _pdShownSig && row.childElementCount === list.length) return;
  _pdShownSig = sig;
  row.textContent = '';
  list.forEach(function(b) {
    var el = document.createElement('div');
    el.className = 'pdb pdb-' + b.level;
    el.dataset.kind = b.kind;
    el.setAttribute('role', b.level === 'danger' ? 'alert' : 'status');
    el.appendChild(_pdBannerBody(b));
    row.appendChild(el);
  });
  row.hidden = list.length === 0;
}

// Raden står rett under topplinjen på siden som vises.
function pdBannersPlace(page) {
  var row = document.getElementById('pd-banners');
  if (!row) return;
  var known = { hjem: 1, statistikk: 1, innstillinger: 1, sak: 1, medlesing: 1 };
  var view = document.getElementById('view-' + (known[page] ? page : 'cases'));
  var bar = view && view.querySelector(':scope > .top-bar');
  if (bar) { if (bar.nextElementSibling !== row) bar.insertAdjacentElement('afterend', row); }
  else if (view && row.parentNode !== view) view.insertBefore(row, view.firstChild);
  // Linjer som ventet (pdBannersDefer), kommer med på en ny side eller sak, men
  // ikke når samme side tegnes på nytt (render() etter en endring)
  var place = page + '|' + (page === 'sak' ? activeSakId : page === 'medlesing' ? activeMedlesingId : '');
  var moved = place !== _pdPlacedOn;
  _pdPlacedOn = place;
  pdBannersRender(moved);
}

function _pdOnBannerClick(e) {
  var btn = e.target && e.target.closest ? e.target.closest('[data-pdb-action]') : null;
  if (!btn) return;
  var a = btn.dataset.pdbAction;
  if (a === 'takeover') pdTakeOver();
  else if (a === 'export') { var ex = document.getElementById('btn-export'); if (ex) ex.click(); }
  else if (a === 'storage-settings') { navigateTo('innstillinger'); showSettingsTab('data'); }
  else if (a === 'pick-folder') { var pf = document.getElementById('btn-backup-folder'); if (pf) pf.click(); }
  else if (a === 'grant') _wfRequestAccess();
  else if (a === 'dismiss-folder') { _pdFolderDismissed = true; _wfPermDismissed = true; pdBannersRender(); }
  else if (a.indexOf('update-') === 0) onUpdateBannerAction(a);
  else if (a === 'close-full') { var full = document.getElementById('pd-storage-full'); if (full) full.hidden = true; }
}
document.addEventListener('click', _pdOnBannerClick);

// ── Innstillinger › Data: Nettleserlagring ─────────
function renderStorageUsageRow() {
  var host = document.getElementById('storage-usage');
  if (!host) return;
  var u = _pdUsage || { cases: 0, details: 0, other: 0, foreign: 0, total: 0 };
  var lv = storageLevel(u.total, LS_LIMIT_BYTES);
  host.className = 'lsu' + (lv.level === 'ok' ? '' : ' is-' + lv.level);
  var title = host.querySelector('.lsu-title');
  if (title) title.textContent = 'Nettleserlagring: ' + fmtMB(u.total) + ' MB av ~' + fmtMB(LS_LIMIT_BYTES).replace(',0', '') + ' MB (' + lv.pct + ' %)';
  var bar = host.querySelector('.lsu-bar');
  if (bar) bar.setAttribute('aria-label', 'Nettleserlagring ' + lv.pct + ' prosent brukt');
  ['cases', 'details', 'other', 'foreign'].forEach(function(k) {
    var seg = host.querySelector('.lsu-seg-' + k + '[data-seg]');
    if (seg) seg.style.width = Math.min(100, u[k] / LS_LIMIT_BYTES * 100) + '%';
    var val = host.querySelector('[data-lsu="' + k + '"]');
    if (val) val.textContent = fmtMB(u[k]) + ' MB';
  });
}

// Låsen bes om med en gang skriptet er lest, så svaret er klart tidlig i oppstarten.
tabLockInit();
