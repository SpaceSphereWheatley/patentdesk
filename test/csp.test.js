'use strict';
// Content-Security-Policy in <head> (src/index.html). The policy must allow
// exactly the hosts the code talks to, and nothing broader.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'PatentDesk.html'), 'utf8');
const JS_DIR = path.join(ROOT, 'src', 'js');
const SOURCES = fs.readdirSync(JS_DIR).filter((f) => f.endsWith('.js'))
  .map((f) => ({ file: f, text: fs.readFileSync(path.join(JS_DIR, f), 'utf8') }));

// https:// hosts that are only links or navigation (not governed by CSP) or comments.
const NAVIGATION_ONLY = ['github.com', 'worldwide.espacenet.com', 'en.wikipedia.org'];

function cspMeta(html) {
  const head = html.slice(0, html.indexOf('</head>'));
  const re = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/gi;
  const all = [];
  let m;
  while ((m = re.exec(head))) all.push({ index: m.index, content: m[1] });
  return { head, all };
}

function parseCsp(content) {
  const out = {};
  content.split(';').map((s) => s.trim()).filter(Boolean).forEach((d) => {
    const parts = d.split(/\s+/);
    out[parts[0].toLowerCase()] = parts.slice(1);
  });
  return out;
}

const { head, all } = cspMeta(HTML);
const csp = all.length ? parseCsp(all[0].content.replace(/&#39;|&apos;/g, "'")) : {};

test('there is exactly one CSP meta in <head>, before any script', () => {
  assert.equal(all.length, 1);
  const firstScript = head.indexOf('<script');
  assert.ok(firstScript === -1 || all[0].index < firstScript, 'the CSP meta must come before the first <script>');
});

test('default-src, object-src are none; base-uri and form-action are none', () => {
  assert.deepEqual(csp['default-src'], ["'none'"]);
  assert.deepEqual(csp['object-src'], ["'none'"]);
  assert.deepEqual(csp['base-uri'], ["'none'"]);
  assert.deepEqual(csp['form-action'], ["'none'"]);
});

test('scripts and styles: inline only, no eval', () => {
  assert.deepEqual(csp['script-src'], ["'unsafe-inline'"]);
  assert.deepEqual(csp['style-src'], ["'unsafe-inline'"]);
  for (const vals of Object.values(csp)) assert.ok(!vals.includes("'unsafe-eval'"));
});

test('the code itself needs no eval (app and Chart.js)', () => {
  const offenders = SOURCES.filter((s) => /\bnew Function\s*\(|(^|[^.\w])eval\s*\(/.test(s.text)).map((s) => s.file);
  assert.deepEqual(offenders, []);
  const chart = fs.readFileSync(path.join(ROOT, 'src', 'vendor', 'chart.min.js'), 'utf8');
  assert.ok(!/new Function|[^.\w]eval\(/.test(chart), 'Chart.js must not need unsafe-eval');
});

test('no source is wildcard or a bare scheme (except file: for frames, data: for the favicon)', () => {
  for (const [dir, vals] of Object.entries(csp)) {
    for (const v of vals) {
      assert.ok(!v.includes('*'), dir + ' must not contain a wildcard: ' + v);
      assert.ok(!['http:', 'https:', 'blob:', 'ws:', 'wss:', 'filesystem:'].includes(v), dir + ' must not allow a whole scheme: ' + v);
      if (v === 'data:') assert.equal(dir, 'img-src');
      if (v === 'file:') assert.equal(dir, 'frame-src');
    }
  }
  assert.deepEqual(csp['img-src'], ['data:']);
  assert.deepEqual(csp['frame-src'], ["'self'", 'file:']);
});

test('connect-src allows exactly the hosts the code fetches, plus self', () => {
  const hosts = new Set();
  for (const s of SOURCES) {
    const re = /https:\/\/([a-zA-Z0-9.-]+)/g;
    let m;
    while ((m = re.exec(s.text))) if (!NAVIGATION_ONLY.includes(m[1])) hosts.add('https://' + m[1]);
  }
  const allowed = csp['connect-src'] || [];
  assert.ok(allowed.includes("'self'"), "connect-src needs 'self' for /docs and /update on localhost");
  const expected = ["'self'"].concat([...hosts].sort());
  assert.deepEqual(allowed.slice().sort(), expected.sort(),
    'connect-src must list exactly the https hosts used in src/js (add navigation-only hosts to NAVIGATION_ONLY in this test)');
  assert.ok(allowed.includes('https://ops.epo.org'));
  assert.ok(allowed.includes('https://raw.githubusercontent.com'));
});

test('no other network channels than fetch (so connect-src is the whole story)', () => {
  const re = /\bXMLHttpRequest\b|\bnew WebSocket\b|\bnew EventSource\b|\bsendBeacon\s*\(|\bnew (Shared)?Worker\s*\(|\bimportScripts\s*\(/;
  const offenders = SOURCES.filter((s) => re.test(s.text)).map((s) => s.file);
  assert.deepEqual(offenders, [], 'a new network channel needs a CSP review');
});
