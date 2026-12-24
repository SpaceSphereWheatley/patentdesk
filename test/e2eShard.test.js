'use strict';
// scripts/e2e-shard.js splits the browser tests over the CI jobs. A file that
// is left out would never run, so every file must be in exactly one job.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { shardFiles, e2eFiles, SECONDS } = require('../scripts/e2e-shard');

test('every browser test file is in exactly one job, for any number of jobs', () => {
  const onDisk = fs.readdirSync(path.join(__dirname, 'e2e')).filter((f) => f.endsWith('.e2e.js')).sort();
  assert.deepStrictEqual(e2eFiles(), onDisk);
  for (const total of [1, 3, 8, 20]) {
    const all = [];
    for (let i = 1; i <= total; i++) all.push(...shardFiles(onDisk, i, total));
    assert.deepStrictEqual(all.sort(), onDisk, total + ' jobs');
  }
});

test('the heavy files are spread: the two heaviest are never in the same job', () => {
  const files = ['a.e2e.js', 'b.e2e.js', 'c.e2e.js', 'd.e2e.js'];
  const w = { 'a.e2e.js': 100, 'b.e2e.js': 90, 'c.e2e.js': 10, 'd.e2e.js': 10 };
  assert.deepStrictEqual(shardFiles(files, 1, 2, w), ['a.e2e.js', 'd.e2e.js']); // 100, then 100 + 10
  assert.deepStrictEqual(shardFiles(files, 2, 2, w), ['b.e2e.js', 'c.e2e.js']); // 90 + 10
});

test('the listed durations name files that exist', () => {
  for (const f of Object.keys(SECONDS)) assert.ok(e2eFiles().includes(f), f);
});

test('a job number outside the range is an error, never an empty list', () => {
  for (const [i, n] of [[0, 8], [9, 8], [NaN, 8], [1, 0], [1.5, 8]]) assert.throws(() => shardFiles(['a'], i, n));
});

test('the workflow starts all the jobs it splits over', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'lint.yml'), 'utf8');
  const jobs = /shard: \[([\d, ]+)\]/.exec(yml)[1].split(',').map(Number);
  const total = Number(/e2e-shard\.js \$\{\{ matrix\.shard \}\} (\d+)/.exec(yml)[1]);
  assert.deepStrictEqual(jobs, Array.from({ length: total }, (_, i) => i + 1));
});
