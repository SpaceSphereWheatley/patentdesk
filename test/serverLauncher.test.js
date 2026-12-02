'use strict';
// Start-Apper.ps1 as one shared server for several HTML apps: it serves its own
// folder and the subfolders, and a launch attaches to a running server instead
// of restarting it.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(root, 'Start-Apper.ps1'));
const ps1 = raw.toString('utf8');

test('the script is Start-Apper.ps1, saved as UTF-8 with BOM and CRLF for Windows PowerShell 5.1', () => {
  assert.ok(!fs.existsSync(path.join(root, 'Start-PatentDesk.ps1')), 'the old name is gone');
  assert.deepStrictEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'BOM, so æøå are read correctly');
  assert.ok(!/[^\r]\n/.test(ps1), 'every line ends in CRLF');
});

test('takes the page to open as a parameter, PatentDesk by default', () => {
  const firstCode = ps1.split('\n').find(l => l.trim() && !l.trim().startsWith('#') && !l.startsWith('﻿#'));
  assert.match(firstCode, /^param\(/, 'param() must be the first statement');
  assert.match(ps1, /\[string\]\$Page\s*=\s*'PatentDesk\.html'/);
});

test('-Page is a path inside the script folder, resolved with Resolve-Inside, and must be an existing .html file', () => {
  const resolve = ps1.indexOf('function Resolve-Inside');
  const use = ps1.indexOf('Resolve-Inside $appFolder $pageParts');
  assert.ok(resolve > 0 && use > resolve, 'Resolve-Inside is defined before the page is resolved');
  assert.ok(ps1.indexOf('function Split-PathParts') < use, 'Split-PathParts is defined before use');
  assert.match(ps1, /\$pageParts = Split-PathParts \$Page/);
  assert.match(ps1, /\$pagePath -notmatch '\\\.html\?\$'/);
  assert.match(ps1, /Test-Path -LiteralPath \$pagePath -PathType Leaf/);
});

test('the address keeps the subfolder, each part URL-encoded (a space becomes %20)', () => {
  assert.match(ps1, /\[System\.Uri\]::EscapeDataString\(\$_\)/);
  assert.match(ps1, /\$url = "http:\/\/localhost:\$port\/\$urlPath"/);
});

test('an invalid -Page shows an error and opens nothing, instead of silently opening PatentDesk', () => {
  assert.match(ps1, /function Show-Error/);
  assert.match(ps1, /System\.Windows\.Forms\.MessageBox\]::Show/);
  const check = ps1.indexOf('$pagePath -notmatch');
  const branch = ps1.slice(check, ps1.indexOf('\n}', check));
  assert.match(branch, /Show-Error/);
  assert.match(branch, /exit/);
  assert.doesNotMatch(ps1, /\$pageName = 'PatentDesk\.html'/, 'no silent fallback');
});

test('opens each app in its own Edge app window', () => {
  assert.match(ps1, /Start-Process "msedge\.exe" "--app=\$url"/);
  assert.doesNotMatch(ps1, /Start-Process "msedge\.exe" \$url/);
});

test('no list of outside pages any more: only the script folder and its subfolders are served', () => {
  assert.doesNotMatch(ps1, /pages\.txt|Find-ExtraPage|Get-ExtraPages/);
});

test('answers /__server with an id and the script version stamp', () => {
  assert.match(ps1, /\$segments\[0\] -eq '__server'/);
  assert.match(ps1, /Send-Json \$response @\{ app = 'patentdesk-server'; script = \$scriptStamp \}/);
  assert.match(ps1, /\$scriptStamp = .*LastWriteTimeUtc\.Ticks/);
});

test('attaches to a running server of the same version without restarting it', () => {
  const attach = ps1.indexOf("$running.app -eq 'patentdesk-server' -and $running.script -eq $scriptStamp");
  const kill = ps1.indexOf('Stop-Process');
  assert.ok(attach > 0, 'checks the running server');
  assert.ok(kill > attach, 'stopping an old server comes after the attach check');
  const branch = ps1.slice(attach, ps1.indexOf('\n}', attach));
  assert.match(branch, /Open-App/);
  assert.match(branch, /exit/);
});

test('replaces an old server started under either name (Start-Apper.ps1 or the old Start-PatentDesk.ps1)', () => {
  assert.match(ps1, /CommandLine -like '\*Start-Apper\.ps1\*' -or \$_\.CommandLine -like '\*Start-PatentDesk\.ps1\*'/);
});

test('the check bypasses any system proxy and times out quickly', () => {
  assert.match(ps1, /\.Proxy = \$null/);
  assert.match(ps1, /\.Timeout = \d{3,4}\b/);
});

test('a mutex keeps two simultaneous launches from starting two servers', () => {
  assert.match(ps1, /New-Object System\.Threading\.Mutex\(\$false, 'Local\\PatentDeskServerStart'\)/);
  const wait = ps1.indexOf('.WaitOne(');
  const check = ps1.indexOf('Get-RunningServer', ps1.indexOf('function Get-RunningServer') + 30);
  const release = ps1.lastIndexOf('.ReleaseMutex()');
  assert.ok(wait > 0 && wait < check, 'waits for the mutex before checking');
  assert.ok(release > ps1.indexOf('$candidate.Start()'), 'releases only once the listener is up');
  assert.doesNotMatch(ps1, /^\s*\$startLock\.ReleaseMutex\(\)/m, 'releases only a mutex it owns');
});
