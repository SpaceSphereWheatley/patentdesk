'use strict';
// Fargepaletter (Innstillinger › Utseende). Standard er :root i
// src/css/01-base.css; de andre palettene er blokker
// :root[data-palette="id"] i src/css/01a-palettes.css.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions, extractFunctionSource } = require('./extractFunctions');

const SRC = path.join(__dirname, '..', 'src');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const { normalizePalette, readImportSettings, keysForDeleteAll, PALETTES: SANDBOX_PALETTES } = loadFunctions(
  ['normalizePalette', 'readImportSettings', 'keysForDeleteAll', 'isValidChecklistTemplate',
    'normalizeHomeDeadlineFilter', 'defaultHomeDeadlineFilter', 'normalizeWorkWindows',
    'migrateWorkWindowsToWorkdays', 'normalizeTypeBuffers', 'normalizeDeadlines'],
  { vars: ['PALETTES', 'DEADLINE_DEFAULTS', 'DEADLINE_MAX', 'HOME_DEADLINE_KINDS', 'HOME_DEADLINE_HORIZONS',
    'WORK_WINDOW_DEFAULTS', 'WORK_WINDOW_MAX', 'TYPE_BUFFER_DEFAULTS', 'TYPE_BUFFER_MAX',
    'DELETE_ALL_KEEP_KEYS', 'DELETE_ALL_FORGET_WITH_FOLDER'] }
);
// Lister fra sandkassen er fra en annen JS-kontekst; kopier for deepStrictEqual.
const PALETTES = Array.from(SANDBOX_PALETTES);

// ── CSS-lesing ──────────────────────────────────────

const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

function declarations(block) {
  const out = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/g;
  let m;
  while ((m = re.exec(block))) out[m[1]] = m[2].trim();
  return out;
}

function blockAfter(css, selectorStart) {
  const start = css.indexOf(selectorStart);
  assert.ok(start !== -1, 'fant ikke ' + selectorStart);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('\n}', open));
}

// Standard-paletten: «:root, .pal-prev[data-palette="standard"]».
function standardTokens() {
  return declarations(blockAfter(read('css/01a-palettes.css'), ':root, .pal-prev[data-palette="standard"]'));
}

// Alt som står på :root: de felles variablene i 01-base.css og Standard-fargene.
function rootTokens() {
  return Object.assign(declarations(blockAfter(read('css/01-base.css'), ':root {')), standardTokens());
}

function paletteBlocks() {
  const css = read('css/01a-palettes.css');
  const out = {};
  const re = /:root\[data-palette="([a-z]+)"\], \.pal-prev\[data-palette="\1"\]\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) out[m[1]] = declarations(m[2]);
  return out;
}

// Farger med en fast verdi i Standard. Skyggene er nøytrale og felles.
function literalColourTokens() {
  const std = standardTokens();
  return Object.keys(std).filter((k) => COLOUR_LITERAL.test(std[k]) && k.indexOf('--shadow') !== 0);
}

test('01-base.css har ingen faste farger utenom de nøytrale skyggene', () => {
  const base = declarations(blockAfter(read('css/01-base.css'), ':root {'));
  const hits = Object.keys(base).filter((k) => k.indexOf('--shadow') !== 0 && COLOUR_LITERAL.test(base[k]));
  assert.deepStrictEqual(hits, []);
});

// Full verdisett for en palett: :root, overstyrt av paletten.
function paletteValues(id) {
  const vals = Object.assign({}, rootTokens());
  if (id !== 'standard') Object.assign(vals, paletteBlocks()[id]);
  return vals;
}

function resolve(vals, name, depth) {
  const v = vals[name];
  if (v === undefined) throw new Error('mangler ' + name);
  const m = /^var\((--[a-z0-9-]+)\)$/.exec(v);
  if (m) {
    if ((depth || 0) > 10) throw new Error('sirkel i ' + name);
    return resolve(vals, m[1], (depth || 0) + 1);
  }
  return v;
}

function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  assert.ok(/^[0-9a-fA-F]{6}$/.test(h), 'ventet en heldekkende hex-farge, fikk ' + hex);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex) {
  const c = hexToRgb(hex).map((x) => {
    x /= 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// Tekst som skal leses, mot flaten den står på (WCAG AA, 4.5:1).
const TEXT_PAIRS = [
  ['--text', '--bg'], ['--text', '--surface'],
  ['--muted-text', '--bg'], ['--muted-text', '--surface'],
  ['--accent-text', '--bg'], ['--accent-text', '--surface'],
  ['--text-subtle', '--surface'],
  ['--on-primary', '--primary'], ['--on-danger', '--danger'],
  ['--accent-btn-text', '--accent'], ['--dp-sel-text', '--primary'],
  ['--drawer-text', '--drawer-bg'], ['--drawer-muted', '--drawer-bg'],
  ['--drawer-text', '--drawer-active-bg'], ['--drawer-logo', '--drawer-bg'],
  ['--s-ny-text', '--s-ny-bg'], ['--s-frist-text', '--s-frist-bg'],
  ['--s-videre-text', '--s-videre-bg'], ['--s-avsl-text', '--s-avsl-bg'],
  ['--s-oppdrag-text', '--s-oppdrag-bg'], ['--s-op-text', '--s-op-bg'],
  ['--badge-overdue-text', '--badge-overdue-bg'], ['--badge-urgent-text', '--badge-urgent-bg'],
  ['--badge-soon-text', '--badge-soon-bg'], ['--badge-ok-text', '--badge-ok-bg'],
  ['--notice-warn-text', '--notice-warn-bg'], ['--dup-tag-text', '--dup-tag-bg'],
  ['--text-on-ok', '--surface'], ['--text-on-no', '--surface'],
  ['--log-ny-text', '--surface'], ['--log-videre-text', '--surface'], ['--log-avsl-text', '--surface'],
  ['--tl-done-text', '--surface'],
  // Forløpssporet: hvit tekst på stegfargene og utfallsetikettene, etiketten over sporet
  ['--on-primary', '--trk-active'], ['--on-primary', '--trk-videre'], ['--on-primary', '--trk-caution'],
  ['--on-primary', '--trk-granted'], ['--on-primary', '--trk-refused'], ['--on-primary', '--trk-closed'],
  ['--trk-active', '--surface'], ['--trk-videre', '--surface'], ['--trk-wait-text', '--surface'],
  ['--trk-wait-text', '--trk-wait-a'], ['--trk-wait-text', '--trk-wait-b']
];

// ── Palettlista ─────────────────────────────────────

test('PALETTES: sju paletter, Standard først, med navn', () => {
  assert.deepStrictEqual(PALETTES.map((p) => p.id),
    ['standard', 'patentstyret', 'skifer', 'skog', 'sand', 'lavendel', 'noytral']);
  PALETTES.forEach((p) => {
    assert.ok(typeof p.name === 'string' && p.name, p.id + ' mangler navn');
    assert.ok(/^[a-z]+$/.test(p.id), p.id + ': id-en havner i et attributt og skal bare ha a–z');
  });
});

test('hver palett utenom Standard har en CSS-blokk, og ingen blokk er uten palett', () => {
  const ids = PALETTES.map((p) => p.id).filter((id) => id !== 'standard');
  assert.deepStrictEqual(Object.keys(paletteBlocks()).sort(), ids.slice().sort());
});

// ── Kriterium 8: komplette paletter ─────────────────

test('hver palett angir alle fargevariabler som har en fast verdi i :root', () => {
  const need = literalColourTokens();
  assert.ok(need.length > 40, 'fant for få fargevariabler — leses :root riktig?');
  const blocks = paletteBlocks();
  Object.keys(blocks).forEach((id) => {
    const missing = need.filter((k) => !(k in blocks[id]));
    assert.deepStrictEqual(missing, [], id + ' mangler variabler');
  });
});

test('ingen palett angir en variabel som ikke finnes i :root (skrivefeil)', () => {
  const root = rootTokens();
  const blocks = paletteBlocks();
  Object.keys(blocks).forEach((id) => {
    const unknown = Object.keys(blocks[id]).filter((k) => !(k in root));
    assert.deepStrictEqual(unknown, [], id + ' har ukjente variabler');
  });
});

// ── Kriterium 7: kontrast ───────────────────────────

test('all lesbar tekst har minst 4.5:1 kontrast i hver palett', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    TEXT_PAIRS.forEach(([fg, bg]) => {
      const r = contrast(resolve(vals, fg), resolve(vals, bg));
      if (r < 4.5) failures.push(p.id + ': ' + fg + ' mot ' + bg + ' = ' + r.toFixed(2));
    });
  });
  assert.deepStrictEqual(failures, []);
});

// Forløpssporet: hver status skal ha sin egen farge, så steget kan sees raskt.
// Avstand i RGB (0–441). Ny og Viderebehandling, og Fristarkiv mot fullført
// og ikke startet i minisporet, må ligge tydelig fra hverandre.
function rgbDistance(a, b) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return Math.sqrt(x.reduce((s, v, i) => s + Math.pow(v - y[i], 2), 0));
}
test('forløpssporet: statusfargene skiller seg tydelig fra hverandre i hver palett', () => {
  const PAIRS = [['--trk-active', '--trk-videre'], ['--trk-wait-mini', '--trk-done-mini'],
    ['--trk-wait-mini', '--trk-future-mini'], ['--trk-active', '--trk-done-mini'], ['--trk-videre', '--trk-done-mini']];
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    PAIRS.forEach(([a, b]) => {
      const d = rgbDistance(resolve(vals, a), resolve(vals, b));
      if (d < 60) failures.push(p.id + ': ' + a + ' mot ' + b + ' = ' + d.toFixed(0));
    });
  });
  assert.deepStrictEqual(failures, []);
});

// Tidslinjen (Arbeidsplan) bruker de samme statusfargene som forløpssporet og
// Saksflyt, så en status har samme farge på Hjem som i sakslistene (4.108.2).
test('tidslinjen har samme statusfarger som forløpssporet i hver palett', () => {
  const SAME = [['--tl-ny', '--trk-active'], ['--tl-fristarkiv', '--trk-wait-text'], ['--tl-videre', '--trk-videre']];
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    SAME.forEach(([tl, trk]) => {
      const a = resolve(vals, tl).toLowerCase(), b = resolve(vals, trk).toLowerCase();
      if (a !== b) failures.push(p.id + ': ' + tl + ' = ' + a + ', ' + trk + ' = ' + b);
    });
  });
  assert.deepStrictEqual(failures, []);
});

// Kravkart: «ikke funnet» er en tynn ring i --muted-text (--kk-ring). Grafikk skal ha minst 3:1.
test('ringen for «ikke funnet» i Kravkart har minst 3:1 mot flatene i hver palett', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    ['--surface', '--surface2', '--bg'].forEach((bg) => {
      const r = contrast(resolve(vals, '--muted-text'), resolve(vals, bg));
      if (r < 3) failures.push(p.id + ': --muted-text mot ' + bg + ' = ' + r.toFixed(2));
    });
  });
  assert.deepStrictEqual(failures, []);
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'css', '08-claimchart.css'), 'utf8'), /--kk-ring:\s*var\(--muted-text\)/);
});

test('Fristarkiv-etiketten i Standard er rettet til minst 4.5:1', () => {
  const vals = paletteValues('standard');
  assert.ok(contrast(resolve(vals, '--s-frist-text'), resolve(vals, '--s-frist-bg')) >= 4.5);
});

// Fargeavstand ΔE (CIE76 i CIELAB, D65). Rundt 2 er så vidt synlig; over 10 er
// fargene tydelig forskjellige ved et blikk.
function toLab(hex) {
  const c = hexToRgb(hex).map((x) => {
    x /= 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  const xyz = [
    (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047,
    c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722,
    (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883
  ];
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = xyz.map(f);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaE(a, b) {
  const x = toLab(a), y = toLab(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

test('deltaE: like farger gir 0, svart mot hvitt gir 100', () => {
  assert.strictEqual(deltaE('#123456', '#123456'), 0);
  assert.ok(Math.abs(deltaE('#000000', '#ffffff') - 100) < 0.01);
});

// Fristmerkene skilles på tekstfargen; bakgrunnene er bleke med vilje og
// ligger nær hverandre. Kravet er ΔE ≥ 12 mellom tekstfargene i hvert par.
const BADGE_MIN_DELTA_E = 12;
// Beleggsfargene er heldekkende fyll og skal skille seg klart: ΔE ≥ 30.
const BELEGG_MIN_DELTA_E = 30;

function pairsBelow(vals, names, min) {
  const out = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const d = deltaE(resolve(vals, names[i]), resolve(vals, names[j]));
      if (d < min) out.push(names[i] + ' mot ' + names[j] + ' = ΔE ' + d.toFixed(1));
    }
  }
  return out;
}

test('fristmerkene (forfalt, haster, snart, ok) er tydelig forskjellige i hver palett', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    // Standard har like «haster» og «snart» fra før og beholdes som i dag (eiers valg, v4.85.0)
    const kinds = p.id === 'standard' ? ['overdue', 'urgent', 'ok'] : ['overdue', 'urgent', 'soon', 'ok'];
    pairsBelow(vals, kinds.map((k) => '--badge-' + k + '-text'), BADGE_MIN_DELTA_E)
      .forEach((f) => failures.push(p.id + ': ' + f));
  });
  assert.deepStrictEqual(failures, []);
});

test('Standard: «haster» og «snart» er like, som før paletten kom', () => {
  const vals = paletteValues('standard');
  ['text', 'bg', 'border'].forEach((part) => {
    assert.strictEqual(resolve(vals, '--badge-urgent-' + part), resolve(vals, '--badge-soon-' + part), part);
  });
});

test('beleggsfargene (lav, middels, høy) er tydelig forskjellige i hver palett', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    pairsBelow(paletteValues(p.id), ['--belegg-low', '--belegg-mid', '--belegg-high'], BELEGG_MIN_DELTA_E)
      .forEach((f) => failures.push(p.id + ': ' + f));
  });
  assert.deepStrictEqual(failures, []);
});

// ── Kriterium 9: ingen farger utenom variablene ─────

// Svart og hvitt med gjennomsiktighet (skygger, striper) er nøytrale og tillatt.
const NEUTRAL = /rgba\(\s*(0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\s*,/g;

test('komponent-CSS bruker bare variabler for farger', () => {
  const files = fs.readdirSync(path.join(SRC, 'css')).filter((f) => !/^01/.test(f));
  const hits = [];
  files.forEach((f) => {
    read('css/' + f).split('\n').forEach((line, i) => {
      if (/^\s*--[a-z0-9-]+\s*:/.test(line)) return; // lokale variabler er greit
      const stripped = line.replace(NEUTRAL, '').replace(/\/\*.*?\*\//g, '');
      if (COLOUR_LITERAL.test(stripped)) hits.push(f + ':' + (i + 1) + ': ' + line.trim());
    });
  });
  assert.deepStrictEqual(hits, []);
});

// Unntak: stilarkene for forhåndsvisning av .md- og .docx-filer. De gjelder
// et eget dokument i en iframe som skal se ut som et hvitt ark, uansett palett.
const DOC_PREVIEW_JS = ['04b-markdown.js', '04c-docx.js'];

test('JS setter ingen faste farger (bruker var(--…))', () => {
  const files = fs.readdirSync(path.join(SRC, 'js')).filter((f) => DOC_PREVIEW_JS.indexOf(f) === -1);
  const hits = [];
  files.forEach((f) => {
    read('js/' + f).split('\n').forEach((line, i) => {
      const stripped = line.replace(NEUTRAL, '');
      if (/#[0-9a-fA-F]{6}\b|\brgba?\(\s*\d/.test(stripped)) hits.push(f + ':' + (i + 1) + ': ' + line.trim());
    });
  });
  assert.deepStrictEqual(hits, []);
});

test('markup i <body> har ingen faste farger (logoen bruker variabler)', () => {
  const html = read('index.html');
  const body = html.slice(html.indexOf('<body>'));
  const hits = body.split('\n').filter((l) => /#[0-9a-fA-F]{6}\b/.test(l));
  assert.deepStrictEqual(hits, []);
});

// ── Kriterium 3: normalisering og lagring ───────────

test('normalizePalette: kjente id-er beholdes, alt annet blir standard', () => {
  PALETTES.forEach((p) => assert.strictEqual(normalizePalette(p.id), p.id));
  [undefined, null, '', 'ukjent', 'Standard', 42, {}, 'skog"><script>'].forEach((v) => {
    assert.strictEqual(normalizePalette(v), 'standard', JSON.stringify(v));
  });
});

test('paletten settes i <head> før siden tegnes, og bare med gyldige tegn', () => {
  const html = read('index.html');
  const head = html.slice(0, html.indexOf('</head>'));
  const m = /<script>([\s\S]*?)<\/script>/.exec(head);
  assert.ok(m, 'mangler et lite skript i <head>');
  assert.match(m[1], /pt_palette/);
  assert.match(m[1], /data-palette/);
  assert.match(m[1], /\^\[a-z\]\+\$/, 'verdien skal sjekkes mot a–z før den settes');
});

// ── Kriterium 10: eksport og import ─────────────────

test('eksporten har med paletten', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');
  assert.match(extractFunctionSource(html, 'makeExportPayload'), /palette\s*:/);
});

test('readImportSettings: gyldig palett leses, ugyldig og manglende endrer ingenting', () => {
  assert.strictEqual(readImportSettings({ palette: 'skog' }).palette, 'skog');
  assert.strictEqual(readImportSettings({ palette: 'standard' }).palette, 'standard');
  assert.ok(!('palette' in readImportSettings({})), 'eldre fil uten palett');
  assert.ok(!('palette' in readImportSettings({ palette: 'finnes-ikke' })), 'ukjent palett');
  assert.ok(!('palette' in readImportSettings({ palette: 7 })), 'feil type');
});

// ── Kriterium 12: slett alle data ───────────────────

test('«Slett alle data» fjerner paletten (tilbake til Standard)', () => {
  assert.deepStrictEqual(Array.from(keysForDeleteAll(['pt_palette', 'pt_cases'], 'all')), ['pt_palette', 'pt_cases']);
  assert.deepStrictEqual(Array.from(keysForDeleteAll(['pt_palette'], 'file')), ['pt_palette']);
});

// Røde dager i tidslinjen: samme grønne familie som ferie (fri = ikke arbeid),
// skilt fra ferien med striper. Aldri varselsfargen.
test('røde dager følger feriegrønt (--color-ok) i alle paletter, med striper', () => {
  assert.strictEqual(standardTokens()['--tl-holiday'], 'var(--color-ok)');
  for (const [id, block] of Object.entries(paletteBlocks())) {
    assert.ok(!('--tl-holiday' in block), id + ' skal ikke overstyre --tl-holiday');
  }
  const css = read('css/07-timeline-rounds.css');
  const rule = css.slice(css.indexOf('.tl-holiday {'), css.indexOf('}', css.indexOf('.tl-holiday {')));
  assert.match(rule, /repeating-linear-gradient/);
  assert.match(rule, /var\(--tl-holiday\)/);
  const legend = css.slice(css.indexOf('.tl-legend-swatch-holiday'));
  assert.match(legend.slice(0, legend.indexOf('}')), /repeating-linear-gradient/);
});

// ── B: samme statusfarger i hele appen (4.109.0) ────
// Sporfargene (--trk-*) er fasiten. Statusmerkene (--s-*), diagrammet og loggen
// skal ha samme fargetone, så en status har én farge overalt.

function hueOf(hex) {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return null;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
function hueDiff(a, b) {
  const d = Math.abs(hueOf(a) - hueOf(b)) % 360;
  return d > 180 ? 360 - d : d;
}

test('statusmerkene har sporets fargetone (lik eller mørkere) i hver palett', () => {
  const SAME = [['--s-ny-text', '--trk-active'], ['--s-videre-text', '--trk-videre'], ['--s-frist-text', '--trk-wait-text']];
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    SAME.forEach(([s, trk]) => {
      const a = resolve(vals, s), b = resolve(vals, trk);
      if (hueDiff(a, b) > 2) failures.push(p.id + ': ' + s + ' ' + a + ' har annen fargetone enn ' + trk + ' ' + b);
      if (luminance(a) > luminance(b) + 1e-6) failures.push(p.id + ': ' + s + ' ' + a + ' er lysere enn ' + trk + ' ' + b);
    });
  });
  assert.deepStrictEqual(failures, []);
});

test('Fristarkiv-merket er sand (sporets ventefarger), ikke grått, i hver palett', () => {
  const SAME = [['--s-frist-text', '--trk-wait-text'], ['--s-frist-bg', '--trk-wait-a'], ['--s-frist-border', '--trk-wait-b']];
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    SAME.forEach(([s, trk]) => {
      const a = resolve(vals, s).toLowerCase(), b = resolve(vals, trk).toLowerCase();
      if (a !== b) failures.push(p.id + ': ' + s + ' = ' + a + ', ' + trk + ' = ' + b);
    });
  });
  assert.deepStrictEqual(failures, []);
});

test('Ny- og Videre-merket har bakgrunn og kant i samme fargetone som sporet', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    [['ny', '--trk-active'], ['videre', '--trk-videre']].forEach(([st, trk]) => {
      // Svært lyse toner får avrundingsfeil i fargetonen (8-bit hex), derfor ±8° for bg.
      [['bg', 8], ['border', 3]].forEach(([part, max]) => {
        const a = resolve(vals, '--s-' + st + '-' + part);
        if (hueDiff(a, resolve(vals, trk)) > max) failures.push(p.id + ': --s-' + st + '-' + part + ' ' + a);
      });
    });
  });
  assert.deepStrictEqual(failures, []);
});

test('diagrammet og loggen har nøyaktig sporets statusfarger i hver palett', () => {
  const SAME = [['--chart-ny', '--trk-active'], ['--chart-videre', '--trk-videre'],
    ['--log-ny-text', '--trk-active'], ['--log-videre-text', '--trk-videre']];
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    SAME.forEach(([x, trk]) => {
      const a = resolve(vals, x).toLowerCase(), b = resolve(vals, trk).toLowerCase();
      if (a !== b) failures.push(p.id + ': ' + x + ' = ' + a + ', ' + trk + ' = ' + b);
    });
  });
  assert.deepStrictEqual(failures, []);
});

test('Viderebehandling ligner ikke aksenten («I dag») i noen palett (ΔE ≥ 20)', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    const d = deltaE(resolve(vals, '--s-videre-text'), resolve(vals, '--accent'));
    if (d < 20) failures.push(p.id + ': ΔE ' + d.toFixed(1));
  });
  assert.deepStrictEqual(failures, []);
});

test('«faktisk frist» på tidslinjen skiller seg fra statusene og «I dag», og synes mot flaten', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    const due = resolve(vals, '--tl-actual-due');
    ['--accent', '--trk-active', '--trk-videre', '--trk-wait-text'].forEach((k) => {
      const d = deltaE(due, resolve(vals, k));
      if (d < 20) failures.push(p.id + ': --tl-actual-due mot ' + k + ' = ΔE ' + d.toFixed(1));
    });
    const c = contrast(due, resolve(vals, '--surface'));
    if (c < 3) failures.push(p.id + ': --tl-actual-due mot --surface = ' + c.toFixed(2));
  });
  assert.deepStrictEqual(failures, []);
});

test('Avsluttet er nøytral og skiller seg fra Fristarkiv i hver palett', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    const dt = deltaE(resolve(vals, '--s-avsl-text'), resolve(vals, '--s-frist-text'));
    const db = deltaE(resolve(vals, '--s-avsl-bg'), resolve(vals, '--s-frist-bg'));
    if (dt < 15) failures.push(p.id + ': tekst ΔE ' + dt.toFixed(1));
    if (db < 7) failures.push(p.id + ': bakgrunn ΔE ' + db.toFixed(1));
  });
  assert.deepStrictEqual(failures, []);
});

test('nøytrale elementer bruker ikke Fristarkiv-fargen (den er nå sand)', () => {
  const css = fs.readdirSync(path.join(SRC, 'css')).map((f) => read('css/' + f)).join('\n');
  const rule = (sel) => {
    const i = css.indexOf(sel + ' ');
    const j = css.indexOf(sel + '{');
    const at = i !== -1 ? i : j;
    assert.ok(at !== -1, 'fant ikke ' + sel);
    return css.slice(at, css.indexOf('}', at));
  };
  ['.log-badge.log-avsluttet', '.stat-st-badge.none', '.tl-bar.tl-bar-unassigned', '.tl-plan-ghost'].forEach((sel) => {
    assert.doesNotMatch(rule(sel), /--s-frist-/, sel);
  });
});

test('fyllet under diagramlinjen (--chart-fill) har samme farge som --chart-ny i hver palett', () => {
  const failures = [];
  PALETTES.forEach((p) => {
    const vals = paletteValues(p.id);
    const fill = resolve(vals, '--chart-fill');
    const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(fill);
    if (!m) { failures.push(p.id + ': --chart-fill er ikke rgba: ' + fill); return; }
    const ny = hexToRgb(resolve(vals, '--chart-ny'));
    if ([m[1], m[2], m[3]].map(Number).join(',') !== ny.join(',')) failures.push(p.id + ': ' + fill + ' mot ' + resolve(vals, '--chart-ny'));
    if (Number(m[4]) > 0.2) failures.push(p.id + ': --chart-fill er for sterk (' + m[4] + ')');
  });
  assert.deepStrictEqual(failures, []);
});
