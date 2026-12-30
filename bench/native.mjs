// Explicit, serial supplement to the main benchmark. Run with node bench/native.mjs.
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {cpus, release} from 'node:os';
import {fileURLToPath} from 'node:url';
import {ssim} from 'ssim.js';
import {randomOrder} from './suite.mjs';
import {variants} from './variants.mjs';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const digest = data => createHash('sha256').update(data).digest('hex');
const manifest = readFileSync('data/manifest.json');
const {images} = JSON.parse(manifest);
const reference = JSON.parse(readFileSync('node_modules/ssim.js/package.json')).version;
assert.equal(reference, '5.0.1');
const mac = process.platform === 'darwin';
const cpu = mac ? 'apple-m1' : 'x86-64-v3';
const experiment = process.argv[2] || '';
assert(['', 'speed', 'hybrid'].includes(experiment));
const suffix = experiment ? '-' + experiment : '';
let dir = 'rust';
if (experiment) {
  // Use isolated copies. Neither the published source nor its target directory
  // is modified by this private alternative compiler/kernel comparison.
  const tree = '../.local/rust' + suffix;
  dir = tree + '/bench/rust';
  for (const [source, files] of [['../rust', ['Cargo.toml','core','src','README.md','build.rs']],
    ['rust', ['Cargo.toml','Cargo.lock','src']]]) {
    const dst = source === 'rust' ? dir : tree + '/rust';
    mkdirSync(dst,{recursive:true});
    for (const file of files) cpSync(source + '/' + file, dst + '/' + file,{recursive:true});
  }
  const build = tree + '/rust/build.rs';
  const original = readFileSync(build,'utf8');
  const fast = original.replace('"--opt", "s"', '"--opt", "3"');
  assert.notEqual(fast,original);
  writeFileSync(build,fast);
  if (experiment === 'hybrid') {
    const path = tree + '/rust/core/kernel.blood';
    writeFileSync(path,variants(readFileSync(path,'utf8')).hybrid);
  }
}
const exe = dir + '/target/release/native';
execFileSync('cargo', ['rustc', '--release', '--locked', '--offline', '--bin', 'native',
  '--manifest-path', dir + '/Cargo.toml', '--target-dir', dir + '/target', '--', '-Ctarget-cpu=' + cpu],
  {stdio: 'inherit'});
const data = {cpu: cpus()[0].model, platform: process.platform, arch: process.arch, kernel: release(),
  rustc: execFileSync('rustc', ['--version'], {encoding: 'utf8'}).trim(), targetCpu: cpu,
  manifestSha256: digest(manifest), binarySha256: digest(readFileSync(exe)), reference,
  experiment:experiment || 'shipped', started: new Date().toISOString(), cases: [], summary: []};

const counts = [1, 2, 4, 8, 16];
function run({width, height, files, expected}, ordinal) {
  const seed = (0x1234abcd ^ ordinal ^ width ^ (height << 16)) >>> 0;
  const shuffle = randomOrder(seed);
  const rounds = [], input = [];
  for (const count of counts) {
    const indices = count === 1 ? [1] : Array.from({length: count}, (_, i) => i);
    for (let i = -5; i < 10; i++) {
      const seq = shuffle(indices), order = shuffle(['rust', 'blood']);
      rounds.push({count, warmup: i < 0, seq, order, ms: {}, scores: {}});
      for (const key of order) input.push(key + ' ' + seq.join(' '));
    }
  }
  const timeArgs = mac ? ['-l'] : ['-f', '%M maximum resident set size'];
  const child = spawnSync('/usr/bin/time', [...timeArgs, exe, String(width), String(height), ...files], {
    input: input.join('\n') + '\n', encoding: 'utf8', env: {...process.env, LC_ALL: 'C'}
  });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, child.stderr);
  const peak = child.stderr.match(/(\d+)\s+maximum resident set size/);
  assert(peak, child.stderr);
  const rows = child.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(rows.length, input.length);
  for (const r of rounds) for (const method of r.order) {
    const [ms, scores] = rows.shift();
    assert(Number.isFinite(ms) && ms > 0 && scores.length === r.count);
    scores.forEach((v, i) => assert(Number.isFinite(v) && Math.abs(v - expected[r.seq[i]]) <= 1e-10,
      method + ' mismatch: ' + v + ' vs ' + expected[r.seq[i]]));
    r.ms[method] = ms;
    r.scores[method] = scores;
  }
  return {ordinal, seed, peakKiB: Number(peak[1]) / (mac ? 1024 : 1), rounds};
}

const mean = xs => xs.reduce((a, b) => a + b) / xs.length;
const median = xs => {
  const values = [...xs].sort((a, b) => a - b);
  return (values[14] + values[15]) / 2;
};
function summarize(id, runs, count) {
  const groups = runs.map(run => run.rounds.filter(r => !r.warmup && r.count === count));
  const stats = method => {
    const ts = groups.flat().map(r => r.ms[method]).sort((a, b) => a - b);
    assert.equal(ts.length, 30);
    const p50 = median(ts);
    return {p50, p95: ts[28], mad: median(ts.map(t => Math.abs(t - p50))), rate: count * 1000 / p50};
  };
  // Three independent processes. Average log ratios within each process,
  // then use Student's t with two degrees of freedom across process means.
  const logs = groups.map(group => mean(group.map(r => Math.log(r.ms.rust / r.ms.blood))));
  const center = mean(logs);
  const delta = 4.302652729911275 * Math.sqrt(logs.reduce((s, x) => s + (x - center) ** 2, 0) / 6);
  const low = Math.exp(center - delta), high = Math.exp(center + delta);
  const faster = low > 1 ? 'Blood' : high < 1 ? 'Rust' : 'inconclusive';
  return {id, count, rust: stats('rust'), blood: stats('blood'), ratio: Math.exp(center), low, high, faster};
}

const report = ['# Supplementary Rust comparison' + (experiment ? ' · experimental ' + experiment : ''), '',
  'The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N JPEG then WebP entries in manifest order and shuffle their order per round.', '',
  data.cpu + ' · ' + data.rustc + ' · ' + cpu + '. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.', '',
  '| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |',
  '|---|---:|---:|---:|---:|---|'];
for (const id of ['photo', 'ui']) {
  const {width, height, original, variants} = images.find(image => image.id === id);
  assert(variants.length === 16 && variants[1].codec === 'jpeg' && variants[1].quality === 85);
  const read = item => {
    const data = readFileSync('data/' + item.rgba);
    assert.equal(digest(data), item.rgbaSha256);
    return {width, height, data};
  };
  const src = read(original);
  const expected = variants.map(item => ssim(src, read(item)).mssim);
  const files = [original, ...variants].map(item => 'data/' + item.rgba);
  const runs = [1, 2, 3].map(ordinal => run({width, height, files, expected}, ordinal));
  data.cases.push({id, width, height, files, expected, runs});
  for (const count of counts) {
    const s = summarize(id, runs, count);
    data.summary.push(s);
    const [a, b, ratio, lo, hi] = [s.rust.p50, s.blood.p50, s.ratio, s.low, s.high].map(v => v.toFixed(3));
    report.push('| ' + [id, count, a, b, ratio + ' [' + lo + ', ' + hi + ']', s.faster].join(' | ') + ' |');
  }
}
for (const [key, label] of [['rust', 'Rust'], ['blood', 'Blood']]) {
  const errors = data.cases.flatMap(({expected, runs}) => runs.flatMap(({rounds}) =>
    rounds.flatMap(({seq, scores}) => scores[key].map((v, i) => Math.abs(v - expected[seq[i]])))));
  report.push('', label + ' matched ' + errors.filter(x => x === 0).length + ' of ' + errors.length +
    ' scores exactly including warm-ups. Maximum absolute error was ' + Math.max(...errors) +
    '. No non-finite scores occurred.');
}
mkdirSync('../results', {recursive: true});
writeFileSync('../results/native' + suffix + '.json', JSON.stringify(data) + '\n');
writeFileSync('../results/native' + suffix + '.md', report.join('\n').replace('(native.json)', '(native'+suffix+'.json)') + '\n');
console.log(report.join('\n'));
