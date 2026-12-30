// Explicit test fixture download only. Never run this during install or import.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inflateSync} from 'node:zlib';

const cache = fileURLToPath(new URL('../../.local/authors/', import.meta.url));
const waterloo = 'https://ece.uwaterloo.ca/~z70wang/research/ssim/';
const samples = 'https://raw.githubusercontent.com/obartra/ssim/cd8c8b5c1f6f8ea81d2d214aab217609eb62f0ba/spec/samples/';
const indexSha256 = 'e96b0e9a8df9eb32dcb76016e896c742e168bd3c9b45b79d229a5a18ba6f0b2a';
const hash = data => createHash('sha256').update(data).digest('hex');

function fetchFile(file, url, expected) {
  const path = join(cache, file);
  if (!existsSync(path)) {
    const bytes = execFileSync('curl', ['-fsSL', '--retry', '2', '--max-time', '60', url],
      {maxBuffer: 4 << 20});
    if (expected) assert.equal(hash(bytes), expected, url);
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, bytes);
  }
  const bytes = readFileSync(path);
  if (expected) assert.equal(hash(bytes), expected, path);
  return bytes;
}

// Both pinned, little-endian v5 MAT files start with a zlib-compressed
// 1-by-N double vector. Read its samples directly, using ssim.js for the
// image-to-row mapping only. This is intentionally not a general MAT reader.
function scores(bytes, name, count) {
  assert.equal(bytes.readUInt32LE(128), 15);
  const matrix = inflateSync(bytes.subarray(136, 136 + bytes.readUInt32LE(132)));
  assert.equal(matrix.readUInt32LE(36), count);
  assert.equal(matrix.toString('ascii', 48, 48 + matrix.readUInt32LE(44)), name);
  const offset = 48 + Math.ceil(name.length / 8) * 8;
  assert.equal(matrix.readUInt32LE(offset), 9);
  assert.equal(matrix.readUInt32LE(offset + 4), count * 8);
  return Array.from({length: count}, (_, i) => matrix.readDoubleLE(offset + 8 + i * 8));
}

function download(full) {
  const index = JSON.parse(fetchFile('pairs.json', samples + 'reference/author-scores.json', indexSha256));
  const sources = {waterloo, samples, indexSha256, matSha256: {}};
  const pairs = [];
  for (const db of ['LIVE', 'IVC']) {
    const mat = db + '_SSIM_results.mat';
    const checksum = index.sourceFiles[(db === 'LIVE' ? 'generate/' : 'assets/ssim/') + mat];
    sources.matSha256[mat] = checksum;
    const rows = index.pairs.filter(p => p.corpus.startsWith(db));
    const vector = scores(fetchFile(db + '.mat', waterloo + mat, checksum),
      db === 'LIVE' ? 'LIVE_ssim_all' : 'IVC_ssim', rows.length);
    rows.forEach((p, i) => {
      assert.equal(vector[i], p.score, p.file);
      p.row = i + 1;
      p.score = vector[i];
    });
    for (const corpus of new Set(rows.map(p => p.corpus))) {
      const subset = rows.filter(p => p.corpus === corpus && (full || p.distorted));
      if (full) pairs.push(...subset);
      else pairs.push(subset[0], subset[subset.length >> 1], subset.at(-1));
    }
  }
  const images = {};
  for (const name of ['LIVE Images Database', 'Subjective quality assessment - IVC database']) {
    copyFileSync(new URL('../node_modules/ssim.js/LICENSES/' + name, import.meta.url), join(cache, name));
  }
  for (const path of new Set(pairs.flatMap(p => [p.reference, p.file]))) {
    images[path] = hash(fetchFile(path, samples + path));
  }
  writeFileSync(join(cache, 'sample.json'), JSON.stringify({sources, full, pairs, images}, null, 2));
  console.log('Cached %d image pairs in %s', pairs.length, cache);
}

export function loadAuthors() {
  const {sources, full, pairs, images} = JSON.parse(readFileSync(join(cache, 'sample.json')));
  const decoded = {};
  function load(path) {
    const file = join(cache, path);
    const input = readFileSync(file);
    assert.equal(hash(input), images[path], path);
    const out = execFileSync('magick', [file, '-format', '%w %h\n', '-write', 'info:-',
      '-alpha', 'on', '-depth', '8', 'rgba:-'], {timeout: 30000, maxBuffer: 8 << 20});
    const end = out.indexOf(10);
    const [width, height] = out.toString('ascii', 0, end).split(' ').map(Number);
    const data = out.subarray(end + 1);
    assert.equal(data.length, width * height * 4, path);
    decoded[path] = {width, height, sha256: images[path], rgbaSha256: hash(data)};
    return {width, height, data};
  }
  return {sources, full, pairs, load, decoded};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  download(process.argv.includes('--full'));
}
