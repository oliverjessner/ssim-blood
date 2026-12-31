// Shared private plan for Rust and standalone Blood. Only the child measures
// the public library calls. The parent checks every score against ssim.js.
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, renameSync, rmSync} from 'node:fs';
import {cpus, release, tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ssim} from 'ssim.js';
import {checkVariants, counts, randomOrder} from './suite.mjs';
import {manifestPath, resultsDir} from './paths.mjs';

const reference = JSON.parse(readFileSync('node_modules/ssim.js/package.json')).version;
if (reference !== '5.0.1') throw Error('Unexpected reference version');
const hash = data => createHash('sha256').update(data).digest('hex');

function expectedScores({id, width, height, variants, original}) {
  checkVariants(variants);
  const files = [original, ...variants].map(item => 'data/' + item.rgba);
  const read = item => {
    const data = readFileSync('data/' + item.rgba);
    if (hash(data) !== item.rgbaSha256) throw Error('Hash mismatch: ' + item.rgba);
    return {width, height, data};
  };
  const src = read(original);
  const expected = [...variants, original].map(item => ssim(src, read(item)).mssim);
  return {id, width, height, files, expected};
}

function check(actual, expected) {
  if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > 1e-10)
    throw Error('Invalid native score ' + actual + ', expected ' + expected);
}

function planImage({id, width, height, files, expected}, ordinal, commands, consume, unit) {
  const seed = (0x1234abcd ^ ordinal ^ width ^ (height << 16)) >>> 0;
  const shuffle = randomOrder(seed);
  const image = {id, width, height, seed, groups: [], prepareMs: []};
  commands.push([width, height, files.length].join(' '), ...files);
  consume.push(([workspaceBytes, reserve, prepare, compare, first, scores, prepAlloc, compareAlloc]) => {
    check(first, expected[1]);
    if (scores.length !== expected.length) throw Error('Incomplete native scores');
    Object.assign(image, {workspaceBytes, reserveMs:reserve/unit,
      firstPrepareMs:prepare/unit, firstCompareMs:compare/unit});
    if (prepAlloc) image.allocations = {prepare:prepAlloc, compare:compareAlloc};
    image.scores = scores.map((blood, i) => {
      check(blood, expected[i]);
      return {js: expected[i], blood};
    });
  });
  const measure = (key, round) => {
    commands.push(key + ' ' + round.seq.join(' '));
    consume.push(([elapsed, scores, allocations]) => {
      const ms = elapsed / unit;
      if (scores.length !== round.seq.length || !(ms > 0)) throw Error('Incomplete native series');
      scores.forEach((v, i) => check(v, expected[round.seq[i]]));
      round.ms[key] = ms;
      round.scores[key] = scores;
      if (allocations) (round.allocations ??= {})[key] = allocations;
    });
  };
  for (const count of counts) {
    const group = {count, warmup: [], rounds: []};
    const indices = count === 1 ? [1] : Array.from({length: count}, (_, i) => i);
    for (let n = -5; n < 10; n++) {
      const seq = shuffle(indices);
      // Consume the same RNG steps as the JS harness, without timing JS here.
      const order = shuffle(['js', 'pairwise', 'prepared']).filter(key => key !== 'js');
      const round = {seq, order, ms: {}, scores: {}};
      for (const key of order) measure(key, round);
      (n < 0 ? group.warmup : group.rounds).push(round);
    }
    commands.push('begin-hot');
    for (const round of [...group.warmup, ...group.rounds]) measure('hot', round);
    commands.push('end-hot');
    image.groups.push(group);
  }
  for (let n = -5; n < 10; n++) {
    commands.push('prepare');
    consume.push(([elapsed, score]) => {
      check(score, expected[1]);
      if (n >= 0) image.prepareMs.push(elapsed / unit);
    });
  }
  commands.push('end');
  return image;
}

export function nativeSeries(host, exe, version, unit = 1, source = {}) {
  mkdirSync(resultsDir, {recursive: true});
  const manifest = readFileSync(manifestPath);
  const hashes = {...source, manifestSha256: hash(manifest), artifactSha256: {series: hash(readFileSync(exe))}};
  const inputs = JSON.parse(manifest).images.map(expectedScores);
  for (let ordinal = 1; ordinal <= 3; ordinal++)
    measure(inputs, host, exe, version, unit, ordinal, hashes);
}

function measure(inputs, host, exe, version, unit, ordinal, hashes) {
  const commands = [], consume = [];
  const started = new Date().toISOString();
  const images = inputs.map(item => planImage(item, ordinal, commands, consume, unit));
  const start = performance.now();
  execFileSync(exe, [], {input: ''});
  const cold = {emptyProcessMs: performance.now() - start};
  const mac = process.platform === 'darwin';
  const timing = mac ? ['-l'] : ['-f', '%M maximum resident set size'];
  const child = spawnSync('/usr/bin/time', [...timing, exe], {
    input: commands.join('\n') + '\n', encoding: 'utf8', maxBuffer: 8 << 20,
    env: {...process.env, LC_ALL: 'C'}
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw Error(child.stderr || 'Native host failed');
  const peak = child.stderr.match(/(\d+)\s+maximum resident set size/);
  if (!peak) throw Error('Cannot read peak memory: ' + child.stderr);
  const peakKiB = Number(peak[1]) / (mac ? 1024 : 1);
  if (!(peakKiB > 0)) throw Error('Invalid peak RSS');
  if (hash(readFileSync(exe)) !== hashes.artifactSha256.series)
    throw Error('Native benchmark executable changed during the run');
  const rows = child.stdout.trim().split('\n');
  if (rows.length !== consume.length) throw Error('Incomplete measurement output');
  rows.forEach((row, i) => consume[i](JSON.parse(row)));
  const report = {host, process: ordinal, started, cpu: cpus()[0].model,
    platform: process.platform, arch: process.arch, kernel: release(), version,
    reference, ...hashes,
    cold, peakKiB,
    memory: '/usr/bin/time child high-water RSS in KiB including decoded images', images};
  const file = resultsDir + host + '-' + ordinal + '.json';
  writeFileSync(file + '.partial', JSON.stringify(report) + '\n');
  renameSync(file + '.partial', file);
  console.log('Saved', file);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const version = execFileSync('rustc', ['--version'], {encoding: 'utf8'}).trim();
  const driverSha256 = hash(readFileSync('rust/src/bin/series.rs'));
  const build = dir => {
    execFileSync('cargo', ['build', '--manifest-path', join(dir,'Cargo.toml'), '--release', '--offline',
      '--locked', '--bin', 'series', '--target-dir', join(dir,'target')], {stdio: 'inherit'});
    return join(dir,'target/release/series');
  };
  if (!process.argv.includes('--previous-only')) {
    nativeSeries('rust', build('rust'), version, 1, {driverSha256});
  }
  if (process.env.BENCH_PREVIOUS || process.argv.includes('--previous-only')) {
    // The historical driver hard-coded 17 input files. Keep the product
    // unchanged and use the exact same variable-length driver and rustc.
    const revision = 'd7a2a549f98e74f5a93553804ad50bb3cc285761';
    const tmp = mkdtempSync(join(tmpdir(), 'ssim-prior-'));
    try {
      const source = execFileSync('git', ['archive', revision, 'rust/'], {cwd:'..'});
      execFileSync('tar', ['-xf', '-', '-C', tmp], {input:source});
      const dir = join(tmp,'bench/rust');
      for (const file of ['Cargo.toml','Cargo.lock','src/bin/series.rs']) cpSync('rust/'+file, join(dir,file));
      nativeSeries('rust-before', build(dir), version, 1, {revision, driverSha256, sourceSha256:hash(source)});
    } finally { rmSync(tmp,{recursive:true,force:true}); }
  }
}
