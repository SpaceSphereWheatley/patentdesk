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
  assert.match(ps1, /\$pagePath -notmatch '\\\.html\$'/, 'exactly .html, not .htm');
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

test('a mutex keeps two simultaneous launches from starting two servers', () => {
  assert.match(ps1, /New-Object System\.Threading\.Mutex\(\$false, 'Local\\PatentDeskServerStart'\)/);
  const wait = ps1.indexOf('.WaitOne(');
  const check = ps1.indexOf('$server = Get-Server');
  const release = ps1.lastIndexOf('.ReleaseMutex()');
  assert.ok(wait > 0 && wait < check, 'waits for the mutex before checking');
  assert.ok(release > ps1.indexOf('$candidate.Start()'), 'releases only once the listener is up');
  assert.doesNotMatch(ps1, /^\s*\$startLock\.ReleaseMutex\(\)/m, 'releases only a mutex it owns');
});

test('the server records its process ID, script version and script path in a state file outside OneDrive', () => {
  assert.match(ps1, /\$stateFile = Join-Path \$env:TEMP 'Start-Apper\.server'/);
  assert.match(ps1, /\$scriptStamp = .*LastWriteTimeUtc\.Ticks/);
  const fn = ps1.slice(ps1.indexOf('function Open-StateFile'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Open-StateFile')));
  assert.match(fn, /"\$PID`n\$scriptStamp`n\$PSCommandPath`n\$started"/);
  const first = ps1.indexOf('$stateStream = Open-StateFile');
  assert.ok(first > ps1.indexOf('$candidate.Start()'), 'written only once the listener is up');
  assert.ok(first < ps1.lastIndexOf('.ReleaseMutex()'), 'and before the next launch may look at it');
});

test('the server keeps the state file open so cleanup cannot delete it, and recreates it if it is missing', () => {
  const fn = ps1.slice(ps1.indexOf('function Open-StateFile'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Open-StateFile')));
  assert.match(fn, /\[System\.IO\.FileShare\]::Read\)/, 'others may read but not delete it');
  assert.doesNotMatch(fn, /Dispose|Close\(/, 'the stream stays open for the life of the server');
  const loop = ps1.slice(ps1.indexOf('while ($listener.IsListening) {'));
  assert.match(loop.slice(0, 200), /if \(-not \$stateStream\) \{ \$stateStream = Open-StateFile \}/);
});

test('a launch reads the state file while the server holds it open', () => {
  const fn = ps1.slice(ps1.indexOf('function Get-Server'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Get-Server')));
  assert.match(fn, /\[System\.IO\.FileShare\]::ReadWrite/);
});

test('a server started from another copy of the script is not attached to', () => {
  assert.match(ps1, /\$server -and \$server\.stamp -eq \$scriptStamp -and \$server\.path -eq \$PSCommandPath/);
});

test('a launch attaches to a running server of the same version without asking it anything', () => {
  assert.doesNotMatch(ps1, /__server|Get-RunningServer|WebRequest/, 'no HTTP check that a busy server could fail');
  const attach = ps1.indexOf('$server -and $server.stamp -eq $scriptStamp -and');
  assert.ok(attach > ps1.indexOf('.WaitOne('), 'checked while holding the mutex');
  const branch = ps1.slice(attach, ps1.indexOf('\n}', attach));
  assert.match(branch, /Open-App/);
  assert.match(branch, /exit/);
});

test('the recorded server only counts if that process is still this script', () => {
  const fn = ps1.slice(ps1.indexOf('function Get-Server'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Get-Server')));
  assert.match(fn, /Win32_Process -Filter "ProcessId = \$serverPid"/);
  assert.match(fn, /CommandLine -notlike '\*Start-Apper\.ps1\*'\) \{ return \$null \}/, 'a reused process ID is ignored');
});

test('only the old server is stopped, never another launcher that is waiting for the mutex', () => {
  assert.match(ps1, /Stop-Process -Id \$server\.pid/);
  assert.doesNotMatch(ps1, /CommandLine -like '\*Start-Apper\.ps1\*' \}/, 'no blanket kill of Start-Apper.ps1 processes');
  // Servers from before the rename have no state file; those are found by the old name.
  assert.match(ps1, /\$_\.CommandLine -like '\*Start-PatentDesk\.ps1\*'/);
  const kill = ps1.indexOf('Stop-Process');
  assert.ok(kill > ps1.indexOf('$server -and $server.stamp -eq $scriptStamp -and'), 'stopping comes after the attach check');
});

test("the shortcut Targets for the owner's folder fit Windows' 259-character limit", () => {
  const line = ps1.split('\r\n').find(l => l.includes('conhost.exe --headless'));
  assert.ok(line, 'example shortcut line at the top of the script');
  const target = line.replace(/^#\s+/, '').replace('<mappe>', 'C:\\Users\\mom\\OneDrive - Patentstyret\\Apper');
  for (const page of ['Patentdesk\\PatentDesk.html', 'Task manager\\arbeidsoversikt.html']) {
    const full = target.replace('Patentdesk\\PatentDesk.html', page);
    assert.ok(full.length <= 259, `${full.length} characters: ${full}`);
  }
});

test('a leftover state file (e.g. after a reboot) never points at a launcher', () => {
  const get = ps1.slice(ps1.indexOf('function Get-Server'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Get-Server')));
  const open = ps1.slice(ps1.indexOf('function Open-StateFile'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Open-StateFile')));
  assert.match(get, /if \(\$serverPid -eq \$PID\) \{ return \$null \}/, 'never this launcher itself');
  // The server records its own start time; the process behind the ID must have started then.
  assert.match(open, /\(Get-Process -Id \$PID\)\.StartTime\.ToUniversalTime\(\)\.Ticks/);
  assert.match(open, /"\$PID`n\$scriptStamp`n\$PSCommandPath`n\$started"/);
  assert.match(get, /\[Math\]::Abs\(\$proc\.CreationDate\.ToUniversalTime\(\)\.Ticks - \[long\]\$lines\[3\]\) -gt \[TimeSpan\]::TicksPerSecond/);
  assert.doesNotMatch(get, /GetLastWriteTimeUtc/, 'not the file time, which NTFS may not update while the file is open');
});

// ── An app that is already open is brought to the front ──────────────────────
// Up to the next function: the embedded C# has lines that are only «}».
const openWin = ps1.slice(ps1.indexOf('function Show-OpenWindow'), ps1.indexOf('function Open-App'));
const titleFn = ps1.slice(ps1.indexOf('function Test-AppTitle'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Test-AppTitle')));

test('Open-App first tries to bring an open window of the app to the front, and opens a new one only if none is found', () => {
  const fn = ps1.slice(ps1.indexOf('function Open-App'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Open-App')));
  assert.match(fn, /if \(Show-OpenWindow\) \{ return \}/);
  assert.ok(fn.indexOf('Show-OpenWindow') < fn.indexOf('Start-Process "msedge.exe" "--app=$url"'));
});

test('only visible Edge windows are considered', () => {
  assert.match(openWin, /Get-Process msedge/);
  assert.match(ps1, /IsWindowVisible\(h\)/);
});

test('a minimized window is restored and then brought to the front', () => {
  assert.match(ps1, /if \(IsIconic\(h\)\) ShowWindowAsync\(h, 9\);/);
  assert.match(ps1, /SetForegroundWindow\(h\)/);
});

test('if the window lookup fails, a new window is opened as before', () => {
  assert.match(openWin, /catch \{\s*return \$false\s*\}/);
});

test("the app is recognised by its page title: exact <title>, or a PatentDesk case title", () => {
  assert.match(ps1, /\[regex\]::Match\(\[System\.IO\.File\]::ReadAllText\(\$pagePath\), '\(\?is\)<title>\(\.\*\?\)<\/title>'\)/);
  assert.match(titleFn, /\$pageTitle -and \$title -eq \$pageTitle/);
  assert.match(titleFn, /\$isPatentDesk -and \$title\.EndsWith\(' — PatentDesk'\)/);
  assert.match(ps1, /\$isPatentDesk = \[System\.IO\.Path\]::GetFileName\(\$pagePath\) -eq 'PatentDesk\.html'/);
});

test("PatentDesk's window titles still match what the script looks for", () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  assert.match(read('src/index.html'), /<title>PatentDesk — Sakslogg<\/title>/);
  assert.match(read('src/js/12-case-render.js'), /document\.title = cas\.caseNumber .* \+ ' — PatentDesk';/);
  assert.match(read('src/js/14-case-events.js'), /document\.title = updated\.caseNumber .* \+ ' — PatentDesk';/);
  assert.match(read('src/js/18-events-routing-cases.js'), /document\.title = 'PatentDesk — Sakslogg'/);
});

test('only windows owned by an Edge process can match (an Explorer folder named like the app cannot)', () => {
  assert.match(openWin, /\$edge -contains \$w\.Pid -and \(Test-AppTitle \$w\.Title\)/);
});

test('no window search (and no C# compile) when Edge is not running', () => {
  const edgeCheck = openWin.indexOf('if ($edge.Count -eq 0) { return $false }');
  assert.ok(edgeCheck > 0 && edgeCheck < openWin.indexOf('Add-Type'), 'Edge check comes before Add-Type');
});

test('the whole window title is read, so long PatentDesk case titles still match', () => {
  assert.match(ps1, /GetWindowTextLength\(h\)/);
  assert.match(ps1, /new StringBuilder\(len \+ 1\)/);
});

test('restoring a minimized window does not wait for Edge, and a short Alt press lets the hidden launcher take focus', () => {
  assert.match(ps1, /if \(IsIconic\(h\)\) ShowWindowAsync\(h, 9\);/);
  assert.doesNotMatch(ps1, /ShowWindow\(h, 9\)/);
  const start = ps1.indexOf('public static bool Focus');
  const focus = ps1.slice(start, ps1.indexOf('\r\n    }\r\n', start));
  // Plain attempt first; the Alt press only if Windows refused, so Edge rarely sees a lone Alt.
  assert.match(focus, /if \(SetForegroundWindow\(h\)\) return true;/);
  const first = focus.indexOf('SetForegroundWindow(h)');
  assert.ok(first < focus.indexOf('keybd_event'), 'no Alt press before the plain attempt');
  assert.match(focus, /keybd_event\(0x12, 0, 0, UIntPtr\.Zero\);/);
  assert.match(focus, /keybd_event\(0x12, 0, 2, UIntPtr\.Zero\);/);
  assert.ok(focus.lastIndexOf('SetForegroundWindow(h)') > focus.indexOf('keybd_event'), 'tries again after the Alt press');
});
