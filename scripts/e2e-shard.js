'use strict';
// Splits the browser tests over the parallel CI jobs, heaviest file first into
// the job with the least to do. Prints the files for one job:
//   node scripts/e2e-shard.js <job 1..n> <n>
const fs = require('node:fs');
const path = require('node:path');

// Seconds in CI for the heavy files; the rest count as DEFAULT_SECONDS. Only
// the balance depends on these, so they need no upkeep unless a job gets slow.
const SECONDS = {
  'caseTabRow.e2e.js': 101, 'docPanes.e2e.js': 73, 'bigTimeline.e2e.js': 67,
  'dataSafety.e2e.js': 40, 'folderSync.e2e.js': 33, 'claimsTableLayout.e2e.js': 31,
  'claimChart.e2e.js': 30, 'bigTimelineBelegg.e2e.js': 28, 'caseMorph.e2e.js': 24,
  'uxPolish.e2e.js': 24, 'markdown.e2e.js': 24, 'palettes.e2e.js': 21,
  'claimsNotesPolish.e2e.js': 19, 'claimMapping2b.e2e.js': 19
};
const DEFAULT_SECONDS = 6;
const DIR = path.join(__dirname, '..', 'test', 'e2e');

function e2eFiles() {
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.e2e.js')).sort();
}

function shardFiles(files, index, total, seconds) {
  if (!Number.isInteger(index) || !Number.isInteger(total) || index < 1 || index > total) {
    throw new Error('Usage: e2e-shard.js <job 1..n> <n>');
  }
  const cost = (f) => (seconds || SECONDS)[f] || DEFAULT_SECONDS;
  const jobs = Array.from({ length: total }, () => ({ sum: 0, files: [] }));
  files.slice().sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1)).forEach((f) => {
    const job = jobs.reduce((min, j) => (j.sum < min.sum ? j : min));
    job.sum += cost(f);
    job.files.push(f);
  });
  return jobs[index - 1].files;
}

module.exports = { shardFiles, e2eFiles, SECONDS };

if (require.main === module) {
  const files = shardFiles(e2eFiles(), Number(process.argv[2]), Number(process.argv[3]));
  if (!files.length) throw new Error('No browser tests for this job');
  console.log(files.map((f) => 'test/e2e/' + f).join('\n'));
}
