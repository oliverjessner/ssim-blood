// Measure only the public Rust API inside the child. No FFI through Node.
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync, renameSync} from 'node:fs';
import {cpus, release} from 'node:os';
import {ssim} from 'ssim.js';
import {randomOrder} from './suite.mjs';

const manifest = readFileSync('data/manifest.json');
const reference = JSON.parse(readFileSync('node_modules/ssim.js/package.json')).version;
if (reference !== '5.0.1') throw Error('Unexpected reference version');
const hash = data => createHash('sha256').update(data).digest('hex');
const version = execFileSync('rustc', ['--version'], {encoding: 'utf8'}).trim();
const exe = 'rust/target/release/series';
execFileSync('cargo', ['build', '--manifest-path', 'rust/Cargo.toml', '--release', '--offline',
  '--bin', 'series', '--target-dir', 'rust/target'], {stdio: 'inherit'});
mkdirSync('../results', {recursive: true});

function expectedScores({id, width, height, variants, original}) {
  if (variants.length !== 16 || variants[1].codec !== 'jpeg' || variants[1].quality !== 85)
    throw Error('Expected JPEG Q85 at index 1 and 16 variants');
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
    throw Error('Invalid Rust score ' + actual + ', expected ' + expected);
}

function planImage({id, width, height, files, expected}, ordinal, commands, consume) {
  const seed = (0x1234abcd ^ ordinal ^ width ^ (height << 16)) >>> 0;
  const shuffle = randomOrder(seed);
  const image = {id, width, height, seed, groups: [], prepareMs: []};
  commands.push(width + ' ' + height, ...files);
  consume.push(([workspaceBytes, reserveMs, firstPrepareMs, firstCompareMs, first, scores]) => {
    check(first, expected[1]);
    if (scores.length !== expected.length) throw Error('Incomplete Rust scores');
    Object.assign(image, {workspaceBytes, reserveMs, firstPrepareMs, firstCompareMs});
    image.scores = scores.map((blood, i) => {
      check(blood, expected[i]);
      return {js: expected[i], blood};
    });
  });
  const measure = (key, round) => {
    commands.push(key + ' ' + round.seq.join(' '));
    consume.push(([ms, scores]) => {
      if (scores.length !== round.seq.length || !(ms > 0)) throw Error('Incomplete Rust series');
      scores.forEach((v, i) => check(v, expected[round.seq[i]]));
      round.ms[key] = ms;
      round.scores[key] = scores;
    });
  };
  for (const count of [1, 2, 4, 8, 16]) {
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
      if (n >= 0) image.prepareMs.push(elapsed);
    });
  }
  commands.push('end');
  return image;
}

const inputs = JSON.parse(manifest).images.map(expectedScores);
for (let ordinal = 1; ordinal <= 3; ordinal++) {
  const commands = [], consume = [];
  const started = new Date().toISOString();
  const images = inputs.map(item => planImage(item, ordinal, commands, consume));
  const start = performance.now();
  execFileSync(exe, [], {input: ''});
  const cold = {emptyProcessMs: performance.now() - start};
  const mac = process.platform === 'darwin';
  const timing = mac ? ['-l'] : ['-f', '%M maximum resident set size'];
  const child = spawnSync('/usr/bin/time', [...timing, exe], {
    input: commands.join('\n') + '\n', encoding: 'utf8', env: {...process.env, LC_ALL: 'C'}
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw Error(child.stderr || 'Rust host failed');
  const peak = child.stderr.match(/(\d+)\s+maximum resident set size/);
  if (!peak) throw Error('Cannot read peak memory: ' + child.stderr);
  const peakKiB = Number(peak[1]) / (mac ? 1024 : 1);
  const rows = child.stdout.trim().split('\n');
  if (rows.length !== consume.length) throw Error('Incomplete measurement output');
  rows.forEach((row, i) => consume[i](JSON.parse(row)));
  const report = {host: 'rust', process: ordinal, started, cpu: cpus()[0].model,
    platform: process.platform, arch: process.arch, kernel: release(), version,
    reference, manifestSha256: hash(manifest), artifactSha256: {series: hash(readFileSync(exe))},
    cold, peakKiB,
    memory: '/usr/bin/time child high-water RSS in KiB including decoded images', images};
  const file = '../results/rust-' + ordinal + '.json';
  writeFileSync(file + '.partial', JSON.stringify(report) + '\n');
  renameSync(file + '.partial', file);
  console.log('Saved', file);
}
