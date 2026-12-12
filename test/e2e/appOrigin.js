'use strict';
// Serverer appen på http://127.0.0.1:9 uten en ekte server: Playwright svarer
// på forespørslene fra disk (context.route), så ingenting lytter på nettet.
//
// Hvorfor ikke file://: på en travel maskin mistet Chrome av og til hele
// localStorage fra forrige side ved page.reload() på file:// (målt: seed og
// innstilling borte, window.name intakt). Over http skjer ikke det.
// 127.0.0.1 er en sikker kontekst (Web Locks virker, som på file://), og appen
// slår bare på dokumentserveren for «localhost», så oppførselen er som før.
const fs = require('node:fs');
const path = require('node:path');

const ORIGIN = 'http://127.0.0.1:9';
const ROOT = path.resolve(__dirname, '..', '..');
const APP_FILE = process.env.E2E_APP_FILE ? path.resolve(process.env.E2E_APP_FILE) : path.join(ROOT, 'PatentDesk.html');
const APP_URL = ORIGIN + '/PatentDesk.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/markdown; charset=utf-8' };

// Kall én gang per context, før første page.goto(APP_URL).
function serveApp(ctx) {
  return ctx.route(ORIGIN + '/**', (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    const file = p === '/PatentDesk.html' ? APP_FILE : path.join(ROOT, path.normalize(p));
    if (!file.startsWith(ROOT + path.sep) && file !== APP_FILE) return route.fulfill({ status: 403, body: '' });
    fs.readFile(file, (err, body) => {
      if (err) route.fulfill({ status: 404, body: '' }).catch(() => {});
      else route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body }).catch(() => {});
    });
  });
}

module.exports = { APP_URL, ORIGIN, serveApp };
