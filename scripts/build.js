#!/usr/bin/env node
'use strict';
// Builds PatentDesk.html from src/.
//
// src/index.html is the page. Each line of the exact form
//   <!-- @include css/xx.css -->
// is replaced by that file's contents, byte for byte. Nothing else changes:
// no minifying, no wrapping, no imports. Every file under src/css, src/js
// and src/vendor must be included exactly once.
//
// One line of the exact form
//   <!-- @changelog -->
// (at most once) becomes `var CHANGELOG_EMBEDDED = "…";`: the newest
// CHANGELOG_VERSIONS versions of ../CHANGELOG.md as a JS string, for the
// «Endringslogg» popup. Editing those versions in CHANGELOG.md therefore
// needs a rebuild, like any change to src/.
//
//   node scripts/build.js            write PatentDesk.html
//   node scripts/build.js --check    exit 1 if PatentDesk.html is out of date

const fs = require('fs');
const path = require('path');

const INCLUDE_LINE = /^<!-- @include (.*) -->\n/gm;
const VALID_PATH = /^(css|js|vendor)\/[\w.-]+$/;
const PART_DIRS = ['css', 'js', 'vendor'];
const CHANGELOG_LINE = '<!-- @changelog -->';
const CHANGELOG_VERSIONS = 25;

// The newest n version sections of a Keep a Changelog file, from the first
// `## [x.y.z]` heading; the intro and [Unreleased] are left out.
function changelogExcerpt(md, n) {
  const text = md.replace(/\r\n?/g, '\n');
  const starts = [...text.matchAll(/^## \[\d+\.\d+\.\d+\]/gm)].map((m) => m.index);
  if (!starts.length) return '';
  const end = starts.length > n ? starts[n] : text.length;
  return text.slice(starts[0], end).replace(/\s+$/, '') + '\n';
}

// A JS statement that is safe inside <script>: no '<' (so no </script>) and
// no U+2028/2029 line breaks in the string literal.
function changelogStatement(md) {
  const lit = JSON.stringify(changelogExcerpt(md, CHANGELOG_VERSIONS))
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return 'var CHANGELOG_EMBEDDED = ' + lit + ';\n';
}

function build(srcDir) {
  const template = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
  const included = new Set();

  // Anything that looks like an include but isn't exactly one would be
  // silently shipped as a comment, so refuse it.
  template.split('\n').forEach((line, i, all) => {
    const exact = /^<!-- @include .* -->$/.test(line) && i < all.length - 1;
    if (line.includes('@include') && !exact) {
      throw new Error('malformed include line ' + (i + 1) + ': ' + JSON.stringify(line));
    }
    if (line.includes('@changelog') && (line !== CHANGELOG_LINE || i === all.length - 1)) {
      throw new Error('malformed @changelog line ' + (i + 1) + ': ' + JSON.stringify(line));
    }
  });
  const changelogLines = template.split('\n').filter((l) => l === CHANGELOG_LINE).length;
  if (changelogLines > 1) throw new Error('@changelog used more than once');

  const out = template.replace(INCLUDE_LINE, (line, rel) => {
    if (!VALID_PATH.test(rel)) throw new Error('invalid include path: ' + rel);
    if (included.has(rel)) throw new Error('included twice: ' + rel);
    included.add(rel);
    const body = fs.readFileSync(path.join(srcDir, rel), 'utf8');
    if (!body.endsWith('\n')) throw new Error('must end with a newline: ' + rel);
    if (body.includes('\uFFFD')) throw new Error('invalid UTF-8 (save the file as UTF-8): ' + rel);
    if (body.includes('\uFEFF')) throw new Error('byte-order mark (save as UTF-8 without BOM): ' + rel);
    return body;
  });

  let page = out;
  if (changelogLines === 1) {
    const md = fs.readFileSync(path.join(srcDir, '..', 'CHANGELOG.md'), 'utf8');
    page = out.replace(CHANGELOG_LINE + '\n', () => changelogStatement(md));
  }

  const orphans = [];
  for (const dir of PART_DIRS) {
    const abs = path.join(srcDir, dir);
    if (!fs.existsSync(abs)) continue;
    for (const name of fs.readdirSync(abs)) {
      if (!included.has(dir + '/' + name)) orphans.push(dir + '/' + name);
    }
  }
  if (orphans.length) throw new Error('not included in src/index.html: ' + orphans.join(', '));
  return page;
}

// Included files in build order, e.g. for the code map.
function includedFiles(srcDir) {
  const template = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
  return [...template.matchAll(INCLUDE_LINE)].map(m => m[1]);
}

module.exports = { build, includedFiles, changelogExcerpt };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const target = path.join(root, 'PatentDesk.html');
  const html = build(path.join(root, 'src'));
  if (process.argv.includes('--check')) {
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    if (current !== html) {
      console.error('PatentDesk.html is out of date. Edit src/ and run `npm run build`.');
      process.exit(1);
    }
    console.log('PatentDesk.html is up to date.');
  } else {
    fs.writeFileSync(target, html);
    console.log('Built PatentDesk.html (' + html.split('\n').length + ' lines).');
  }
}
