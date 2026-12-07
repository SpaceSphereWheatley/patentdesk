'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// PowerShell-serveren kan ikke kjøres i CI. Disse testene leser skriptet som tekst
// og sjekker at sikkerhetsvaktene til «Installer» (/update/*) er på plass, så en
// senere endring ikke fjerner dem uten at noe feiler.
const ps1 = fs.readFileSync(path.join(__dirname, '..', 'Start-Apper.ps1'), 'utf8');
const updateBranch = ps1.slice(ps1.indexOf("$segments[0] -eq 'update'"), ps1.indexOf("$segments[0] -eq 'docs' -and -not $fromPatentDesk"));
const installFn = ps1.slice(ps1.indexOf('function Install-Update'), ps1.indexOf('while ($listener.IsListening)'));

test('/update er første rute og krever nøyaktig Sec-Fetch-Site: same-origin (ikke adressefeltet)', () => {
  assert.ok(updateBranch.length > 0, 'update-grenen finnes, foran /docs');
  assert.ok(ps1.indexOf("$segments[0] -eq 'update'") < ps1.indexOf("$segments[0] -eq 'docs'"), 'før de andre rutene');
  assert.match(updateBranch, /\$fetchSite -ne 'same-origin'/);
  assert.doesNotMatch(updateBranch, /fromPatentDesk/, '«none» (adressefeltet) slipper ikke inn');
  assert.match(updateBranch, /403/);
});

test('/update/apply krever POST og /update/ping krever GET', () => {
  assert.match(updateBranch, /\$segments\[1\] -eq 'apply' -and \$context\.Request\.HttpMethod -eq 'POST'/);
  assert.match(updateBranch, /\$segments\[1\] -eq 'ping' -and \$context\.Request\.HttpMethod -eq 'GET'/);
});

test('Install-Update: størrelsesgrense 5 MB mot ContentLength64, og ingen kropp uten lengde', () => {
  assert.match(ps1, /\$maxUpdateBytes = 5MB/);
  assert.match(installFn, /ContentLength64/);
  assert.match(installFn, /-gt \$maxUpdateBytes/);
  assert.match(installFn, /411/);
  assert.match(installFn, /413/);
});

test('Install-Update: samme DOCTYPE- og APP_VERSION-kontroll som appen', () => {
  assert.match(installFn, /\^\\s\*<!DOCTYPE html>/);
  assert.match(installFn, /var\\s\+APP_VERSION\\s\*=\\s\*'\(v\\d\+\\\.\\d\+\\\.\\d\+\)'/);
});

test('Install-Update: skriver til midlertidig fil og bytter med File.Replace, gammel som PatentDesk.previous.html', () => {
  assert.match(installFn, /PatentDesk\.html\.new/);
  assert.match(installFn, /PatentDesk\.previous\.html/);
  assert.match(installFn, /\[System\.IO\.File\]::Replace\(\$temp, \$target, \$backup\)/);
  assert.match(installFn, /WriteAllBytes\(\$temp/);
});

test('Install-Update: feil midt i byttet gjenoppretter gammel fil før den midlertidige slettes', () => {
  const catchBlock = installFn.slice(installFn.indexOf('} catch {', installFn.indexOf('Replace(')));
  const restore = catchBlock.indexOf('Move($backup, $target)');
  const cleanup = catchBlock.indexOf('Remove-Item -LiteralPath $temp');
  assert.ok(restore > -1, 'backup flyttes tilbake når PatentDesk.html mangler');
  assert.ok(cleanup > restore, 'sletting av temp kommer etter gjenopprettingen');
  assert.match(catchBlock, /Test-Path -LiteralPath \$target/);
});

test('Install-Update: nekter en eldre versjon enn den installerte', () => {
  assert.match(installFn, /\[version\]/);
  assert.match(installFn, /409/);
});

test('PatentDesk.previous.html serveres ikke (kjører ikke gammel kode mot dagens data)', () => {
  const appRoute = ps1.slice(ps1.indexOf('$path = Resolve-Inside $appFolder $segments'));
  assert.match(appRoute.slice(0, 400), /GetFileName\(\$path\) -ieq 'PatentDesk\.previous\.html'\) \{ \$path = \$null \}/);
});

test('Install-Update finner PatentDesk.html selv: ved siden av skriptet, ellers i nøyaktig én undermappe', () => {
  const findFn = ps1.slice(ps1.indexOf('function Find-PatentDeskFile'), ps1.indexOf('\r\n}\r\n', ps1.indexOf('function Find-PatentDeskFile')));
  assert.match(findFn, /Join-Path \$appFolder 'PatentDesk\.html'/);
  assert.match(findFn, /Get-ChildItem -LiteralPath \$appFolder -Directory/);
  assert.match(findFn, /\$found\.Count -eq 1/, 'flere kopier: ingen gjetning');
  assert.match(installFn, /\$target = Find-PatentDeskFile/);
  assert.match(installFn, /if \(-not \$target\) \{ return @\{ status = 500; body = @\{ ok = \$false; error = 'notfound' \} \} \}/);
});

test('Install-Update: midlertidig fil og sikkerhetskopi ligger i samme mappe som PatentDesk.html (File.Replace krever det)', () => {
  assert.match(installFn, /\$folder = Split-Path -Parent \$target/);
  assert.match(installFn, /\$temp = Join-Path \$folder 'PatentDesk\.html\.new'/);
  assert.match(installFn, /\$backup = Join-Path \$folder 'PatentDesk\.previous\.html'/);
  assert.doesNotMatch(installFn, /Join-Path \$appFolder 'PatentDesk\.html'/, 'ikke lenger fast i skriptets mappe');
});
