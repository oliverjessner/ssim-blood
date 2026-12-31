import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {getOptions, ssim} from 'ssim.js';
import {preparePixels} from 'ssim.js/dist/pixels.js';
import * as node from '../node/index.js';
import * as wasm from '../wasm/index.js';
import {nativeGuards, run, safety, verifyPlanes, wasmTrap} from './fixtures/safety.mjs';
import {loadAuthors} from './fixtures/authors.mjs';
import {manifestPath, resultsDir} from './paths.mjs';

const {values: flags} = parseArgs({options: {
  authors: {type: 'boolean'}, synthetic: {type: 'boolean'}, 'js-only': {type: 'boolean'},
}});
const oracle = JSON.parse(fs.readFileSync('node_modules/ssim.js/package.json'));
assert.equal(oracle.version, '5.0.1');
const defaults = getOptions();
assert.deepEqual(defaults, {
  map: false, windowSize: 11, k1: 0.01, k2: 0.03, bitDepth: 8, maxSize: 256,
  ssim: 'gaussian', downsample: 'wang', rgb2grayVersion: 'matlab',
});
const tolerance = 1e-10;
const methods = {node, wasm};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => fs.readFileSync(path);
const binary = read('../wasm/ssim.wasm');
const bloodHost = '../.local/series-blood/series';
const result = {
  platform: process.platform, arch: process.arch, node: process.version,
  oracle: oracle.name + '@' + oracle.version, defaults, tolerance,
  wasmSha256: sha256(binary), vsSsimJs: {}, safety: {}, cases: [],
  nativeSha256: sha256(read(`../node/${process.platform}-${process.arch}.node`)),
};
if (!flags['js-only']) {
  execFileSync(process.execPath, ['blood.mjs', '--smoke'], {stdio:'inherit'});
  result.bloodHostSha256 = sha256(read(bloodHost));
}
const small = {width: 11, height: 11, data: new Uint8Array(484)};
assert.throws(() => wasm.prepare(small), 'must initialize before use');
await wasm.init(binary);
for (const [name, api] of Object.entries(methods)) result.safety[name] = safety(api);
Object.assign(result.safety.node, nativeGuards());
Object.assign(result.safety.wasm, await wasmTrap());
console.log('Safety checks passed', result.safety);

// Each 256x256 slab has F=1. Use the pinned reference's conversion routine
// directly so this test does not reimplement MATLAB rounding as an oracle.
function luminance() {
  const data = new Uint8Array(4 * 65536);
  const work = new Float64Array(8 * (65536 + 4));
  let mismatches = 0, nativeMismatches = 0;
  for (let r = 0; r < 256; r++) {
    for (let i = 0; i < 65536; i++) {
      data[i * 4] = r;
      data[i * 4 + 1] = i >> 8;
      data[i * 4 + 2] = i & 255;
    }
    const ref = preparePixels({data, width: 256, height: 256}, defaults);
    assert.equal(run(data, work, 256, 256, 1), 0);
    for (let i = 0; i < 65536; i++) {
      const y = (1253829 * r + 2462237 * (i >> 8) + 478238 * (i & 255) + 2097152) >> 22;
      if (ref.data[i] !== y) mismatches++;
      if (ref.data[i] !== work[i]) nativeMismatches++;
    }
  }
  return {rgbVectors: 256 ** 3, mismatches, nativeMismatches, downsampledPixelsVerified: 0};
}
result.luminance = luminance();
assert.equal(result.luminance.mismatches, 0);
assert.equal(result.luminance.nativeMismatches, 0);
console.log('Verified all RGB8 colors');

function record(stats, method, actual, expected) {
  const s = stats[method] ??= {checks: 0, bitExact: 0, nonFinite: 0, maxError: 0, failures: 0};
  s.checks++;
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) {
    s.nonFinite++;
    s.failures++;
    return;
  }
  const delta = Math.abs(actual - expected);
  s.maxError = Math.max(s.maxError, delta);
  if (Object.is(actual, expected)) s.bitExact++;
  if (delta > tolerance) s.failures++;
}

function nativeScores(a, candidates, rows) {
  const temp = fs.mkdtempSync(join(tmpdir(), 'ssim-check-'));
  try {
    const paths = [a, ...candidates].map(({file, data}, i) => {
      if (file) return file;
      const path = join(temp, i + '.rgba');
      fs.writeFileSync(path, data);
      return path;
    });
    const rust = JSON.parse(execFileSync('rust/target/release/check-rust',
      [String(a.width), String(a.height), ...paths]));
    const input = [[a.width, a.height, paths.length].join(' '), ...paths, 'verify', ''].join('\n');
    const blood = JSON.parse(execFileSync(bloodHost, [], {input}));
    assert.equal(blood.length, 3);
    for (const [name, values] of Object.entries({
      rust, 'blood.ssim':blood[0], 'blood.compare':blood[1], 'blood.compare_many':blood[2],
    })) {
      assert.equal(values.length, candidates.length);
      values.forEach((v, i) => { rows[i].scores[name] = v; });
    }
  } finally {
    fs.rmSync(temp, {recursive: true, force: true});
  }
}

function check(id, a, candidates, author) {
  const {width, height} = a;
  const factor = Math.max(1, Math.round(Math.min(width, height) / 256));
  const rows = candidates.map(b => ({
    id, width, height, factor, candidate: b.name, expected: ssim(a, b).mssim, scores: {},
  }));
  for (const [name, api] of Object.entries(methods)) {
    const ref = api.prepare(a);
    try {
      const many = ref.compareMany(candidates);
      assert.ok(many instanceof Float64Array);
      assert.equal(many.length, rows.length);
      for (let i = 0; i < candidates.length; i++) {
        const scores = rows[i].scores;
        scores[name + '.compareMany'] = many[i];
        scores[name + '.compare'] = ref.compare(candidates[i]);
        scores[name + '.ssim'] = api.ssim(a, candidates[i]);
      }
    } finally {
      ref.dispose();
    }
  }
  if (!flags['js-only']) nativeScores(a, candidates, rows);
  for (const row of rows) {
    for (const [method, value] of Object.entries(row.scores)) {
      record(result.vsSsimJs, method, value, row.expected);
      if (author) record(result.vsAuthors, method, value, author.score);
    }
    if (author) {
      row.author = author;
      record(result.vsAuthors, 'ssim.js', row.expected, author.score);
    }
    result.cases.push(row);
  }
}

// Include transition points, partial boxes at both edges, one-window cases,
// SIMD tails and both orientations. Exact input order is deterministic.
let seed = 20261230;
function next() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed >>> 24;
}
for (const [width, height] of [
  [11,11], [11,22], [12,13], [15,11], [25,32], [56,41], [383,387], [384,391],
  [407,512], [639,649], [640,705], [866,783], [895,901], [897,896], [1107,925],
  [1151,1157], [1152,1167], [1205,1277], [1411,1409],
]) {
  const n = width * height * 4;
  const a = new Uint8Array(n + 3).subarray(3);
  const b = new Uint8ClampedArray(n + 1).subarray(1);
  for (let i = 0; i < n; i++) { a[i] = next(); b[i] = next(); }
  const alpha = a.slice();
  for (let i = 3; i < n; i += 4) alpha[i] ^= 255;
  const img = (data, name) => ({data, width, height, name});
  const original = img(a, 'identity'), random = img(b, 'random');
  result.luminance.downsampledPixelsVerified += verifyPlanes(original, random, defaults);
  check('noise', original, [random, original, img(alpha, 'alpha')]);
  check('reverse', random, [original]);
  const white = img(new Uint8Array(n).fill(255), 'white');
  check('flat', white, [img(new Uint8Array(n), 'black'), white]);
}
const stripes = Uint8Array.from(small.data, (_, i) => (i & 4) ? 255 : 0);
const almostWhite = new Uint8Array(484).fill(255);
almostWhite.fill(254, 240, 243);
check('inverted', {...small, data: stripes}, [{...small, name: 'negative', data: stripes.map(x => 255 - x)}]);
check('low-variance', {...small, data: almostWhite}, [{...small, name: 'white', data: new Uint8Array(484).fill(255)}]);
console.log('Scored %d synthetic pairs', result.cases.length);

if (!flags.synthetic) {
  for (const {id, width, height, original, variants} of JSON.parse(read(manifestPath)).images) {
    console.log('Checking', id);
    function load(meta) {
      const file = 'data/' + meta.rgba;
      const data = read(file);
      assert.equal(sha256(data), meta.rgbaSha256, file);
      assert.equal(sha256(read('data/' + meta.file)), meta.sha256, meta.file);
      return {data, file, width, height, name: meta.file};
    }
    const a = load(original);
    check(id, a, [a, ...variants.map(load)]);
  }
}
if (flags.authors) {
  const {sources, full, decoded, pairs, load} = loadAuthors();
  console.log('Checking %d Waterloo pairs', pairs.length);
  result.authors = {sources, full, decoded, pairs: pairs.length};
  result.vsAuthors = {};
  for (const row of pairs) {
    const b = {...load(row.file), name: row.file};
    check(row.corpus, load(row.reference), [b], row);
  }
}

fs.mkdirSync(resultsDir, {recursive: true});
const suffix = (flags.synthetic ? '-synthetic' : '') + (flags['js-only'] ? '-js' : '');
fs.writeFileSync(resultsDir + 'validation' + suffix + '.json', JSON.stringify(result, null, 2) + '\n');
console.log(result.luminance, result.safety);
console.table(result.vsSsimJs);
if (result.vsAuthors) console.table(result.vsAuthors);
for (const stats of [result.vsSsimJs, result.vsAuthors ?? {}]) {
  for (const [method, s] of Object.entries(stats)) assert.equal(s.failures, 0, method);
}
