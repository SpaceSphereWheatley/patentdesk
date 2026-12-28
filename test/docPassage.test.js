'use strict';
// «Relevante deler» på patentmothold (4.151.0): felt i Detaljer, linje i
// Rapport, og hva OPS gjør med teksten. Lappen i xft: test/absExport.test.js.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'mhReadHtml', 'mhReadNplHtml', 'mhClassRowHtml', 'mhCpcHtml', 'mhReadValueHtml', 'mhEditHtml', 'mhEditNplHtml',
  'mhDateHtml', 'mhPartyHtml', 'mhCiteInputHtml', 'mhReportHtml', 'mhCatsHtml', 'mhRoundBadgeHtml', 'docFirstRound',
  'docCategoryLabel', 'formatClaimRanges', 'nplCitationText', 'formatCiteDate', 'partialDateRange', 'citeSentence', 'docIsNpl', 'opsFillPlan', 'opsReplacePlan',
  'mhReplaceText', 'esc', 'toDisplay',
], { vars: ['PARTY_MAX_LEN', 'CPC_MAX_LEN', 'CITE_MAX_LEN', 'MH_DETAIL_FIELDS'], globals: { cpcTooltipHtml: () => '' } });

const EVIL = '"><img src=x onerror=alert(1)>';
const doc = (over) => Object.assign({ id: 'D1', ref: 'EP 1000023 A1', title: '', pubDate: '', effDate: '',
  applicants: '', inventors: '', cpc: '', ipc: '', p: false, e: false, d: false, withdrawn: false,
  npl: false, url: '', retrieved: '', publisher: '', passage: '' }, over);
const NONE = [{ X: [], Y: [], A: [] }];

test('patent har feltet «Relevante deler» sist i redigering, escapet og med maks 500 tegn', () => {
  const html = F.mhEditHtml(doc({ passage: EVIL }), 0);
  assert.match(html, /class="mh-cite-inp"[^>]*data-field="passage"/);
  assert.match(html, /maxlength="500"/);
  assert.ok(html.indexOf('data-field="passage"') > html.indexOf('mh-title-inp'));
  assert.ok(!/<img/i.test(html), html);
});

test('patent viser «Relevante deler» i lesevisningen, escapet; tomt felt er «—»', () => {
  const html = F.mhReadHtml(doc({ passage: 'fig. 3' }), 0);
  assert.match(html, />Relevante deler<\/span><span[^>]*data-copy[^>]*>fig\. 3</);
  assert.match(F.mhReadHtml(doc(), 0), />Relevante deler<\/span><span[^>]*mh-v-empty/);
  assert.ok(!/<img/i.test(F.mhReadHtml(doc({ passage: EVIL }), 0)));
});

test('Rapport viser relevante deler på egen linje bare når feltet er fylt ut', () => {
  const html = F.mhReportHtml([doc({ passage: 'fig. 3' })], NONE, []);
  assert.match(html, /class="mr-passage"/);
  assert.match(html, /data-copy[^>]*>fig\. 3</);
  assert.doesNotMatch(F.mhReportHtml([doc()], NONE, []), /mr-passage/);
  assert.ok(!/<img/i.test(F.mhReportHtml([doc({ passage: EVIL })], NONE, [])));
});

test('Rapport: NPL (står i siteringen) og trukket mothold får ingen egen linje', () => {
  assert.doesNotMatch(F.mhReportHtml([doc({ npl: true, passage: 'x' })], NONE, []), /mr-passage/);
  assert.doesNotMatch(F.mhReportHtml([doc({ withdrawn: true, passage: 'x' })], NONE, []), /mr-passage/);
});

// Tømmingen ved «Erstatt» skjer idet du svarer ja: test/e2e/opsAppLookup.e2e.js
test('OPS-svaret rører aldri relevante deler', () => {
  assert.ok(!('passage' in F.opsFillPlan(doc({ passage: 'fig. 3' }), { title: 'T' }).patch));
  assert.ok(!('passage' in F.opsReplacePlan({ title: 'T' }).patch));
});

test('spørsmålet om å erstatte sier fra når relevante deler tømmes', () => {
  assert.match(F.mhReplaceText(0, 'EP 1', 'EP 2', doc({ passage: 'fig. 3' })), /D1: EP 1 → EP 2.*«Relevante deler» tømmes/);
  assert.doesNotMatch(F.mhReplaceText(0, 'EP 1', 'EP 2', doc()), /Relevante deler/);
});
