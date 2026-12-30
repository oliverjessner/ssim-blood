// Run from bench/ after matrix.mjs --compile. This isolated release screen
// changes only the Wasm bytes, keeping the complete public ESM loader fixed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {cpus, release} from 'node:os';
import {resolve} from 'node:path';
import {gzipSync, brotliCompressSync} from 'node:zlib';
import {build, version} from 'esbuild';
import {chromium} from 'playwright';
import {ssim} from 'ssim.js';
import {checkVariants, counts, randomOrder} from './suite.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
const size = data => ({bytes:data.length, gzip:gzipSync(data).length,
  brotli:brotliCompressSync(data).length, sha256:sha(data)});
async function bundle(entry) {
  const result = await build({entryPoints:[entry], platform:'browser', bundle:true,
    format:'esm', target:'es2022', write:false, minify:true, legalComments:'none', sourcemap:false});
  return result.outputFiles[0].contents;
}

const oracle = JSON.parse(readFileSync('node_modules/ssim.js/package.json')).version;
assert.equal(oracle, '5.0.1');
assert.equal(version, '0.28.2');
const manifest = readFileSync('data/manifest.json');
const loader = await bundle('../wasm/index.js');
const reference = size(await bundle('node_modules/ssim.js/dist/index.mjs'));
const files = new Map([['/', Buffer.from('<!doctype html><title>Wasm options</title>')]]);
const data = {cpu:cpus()[0].model, platform:process.platform, arch:process.arch, kernel:release(),
  node:process.version, zlib:process.versions.zlib, esbuild:version, oracle, reference,
  loader:size(loader), manifestSha256:sha(manifest), builds:{}, images:[], processes:[], summary:[]};
const paths = new Map(['3','s','z'].map(opt =>
  [opt, '../.local/matrix/workspaces/wasm-simd-' + opt + '-full/test.wasm']));
if (process.env.BENCH_PREVIOUS)
  paths.set('previous', resolve(process.env.BENCH_PREVIOUS, 'wasm/ssim.wasm'));

for (const [label, path] of paths) {
  const bytes = readFileSync(path);
  const wasm = size(bytes);
  const total = Object.fromEntries(['bytes','gzip','brotli'].map(key => [key, wasm[key] + data.loader[key]]));
  data.builds[label] = {wasm, total, belowReference:Object.keys(total).every(key => total[key] < reference[key])};
  // Distinct module URLs keep the loader's compilation and idle slot private.
  files.set('/' + label + '.mjs', loader);
  files.set('/' + label + '.wasm', bytes);
}

for (const id of ['photo', 'ui']) {
  const {width, height, original, variants} = JSON.parse(manifest).images.find(m => m.id === id);
  checkVariants(variants);
  const inputs = [original, ...variants].map(({rgba, rgbaSha256}) => {
    const bytes = readFileSync('data/' + rgba);
    assert.equal(sha(bytes), rgbaSha256);
    files.set('/' + rgba, bytes);
    return {rgba, rgbaSha256};
  });
  const image = entry => ({data:files.get('/' + entry.rgba), width, height});
  const expected = variants.map(v => ssim(image(original), image(v)).mssim);
  assert(expected.every(Number.isFinite));
  data.images.push({id, width, height, inputs, expected});
}

function plan({width, height}, ordinal) {
  const seed = (0x1234abcd ^ ordinal ^ width ^ (height << 16)) >>> 0;
  const shuffle = randomOrder(seed), order = randomOrder(seed ^ 0x713157ca);
  const rounds = [];
  // Advance the candidate RNG exactly as in suite.mjs, including the draws
  // at smaller N. Use a separate RNG for the release options themselves.
  for (const n of counts) for (let i = -5; i < 10; i++) {
    const seq = shuffle(Array.from({length:n}, (_, j) => j));
    shuffle(['js','pairwise','prepared']);
    if (n === 32) rounds.push({warmup:i < 0, seq, order:order([...paths.keys()])});
  }
  return rounds;
}

const server = createServer((request, response) => {
  const path = request.url;
  if (!files.has(path)) return response.writeHead(404).end();
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  response.setHeader('Content-Type', path === '/' ? 'text/html' :
    path.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream');
  response.end(files.get(path));
});

async function run(ordinal) {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    const processData = {ordinal, chromium:browser.version(), started:new Date().toISOString(), images:[]};
    await page.evaluate(async builds => {
      globalThis.bytes = async (file, hash) => {
        const response = await fetch('/' + file);
        if (!response.ok) throw Error(file);
        const buffer = await response.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
        if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== hash)
          throw Error('Wrong bytes for ' + file);
        return new Uint8Array(buffer);
      };
      globalThis.apis = {};
      for (const [name, {wasm}] of Object.entries(builds)) {
        const api = await import('/' + name + '.mjs');
        await api.init(await bytes(name + '.wasm', wasm.sha256));
        apis[name] = api;
      }
    }, data.builds);
    for (const image of data.images) {
      const rounds = await page.evaluate(async ({image, plan}) => {
        const {width, height, expected} = image;
        const all = [];
        for (const {rgba, rgbaSha256} of image.inputs)
          all.push({width, height, data:await bytes(rgba, rgbaSha256)});
        const [original, ...items] = all;
        for (const round of plan) {
          const candidates = round.seq.map(i => items[i]);
          round.ms = {};
          round.scores = {};
          for (const name of round.order) {
            const api = apis[name];
            const start = performance.now();
            const ref = api.prepare(original);
            let values;
            try { values = ref.compareMany(candidates); } finally { ref.dispose(); }
            const ms = performance.now() - start;
            if (!(ms > 0) || !(values instanceof Float64Array) || values.length !== 32)
              throw Error('Invalid measurement for ' + name);
            for (let i = 0; i < values.length; i++) {
              const error = Math.abs(values[i] - expected[round.seq[i]]);
              if (!Number.isFinite(error) || error > 1e-10) throw Error('Score mismatch for ' + name);
            }
            round.ms[name] = ms;
            round.scores[name] = [...values];
          }
        }
        return plan;
      }, {image, plan:plan(image, ordinal)});
      processData.images.push({id:image.id, rounds});
      console.log('Chromium', ordinal, image.id, 'finished');
    }
    return processData;
  } finally { await browser.close(); }
}

await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
try {
  for (const ordinal of [1,2,3]) data.processes.push(await run(ordinal));
} finally { server.close(); }

const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const sorted = xs => [...xs].sort((a,b) => a - b);
const median = xs => (xs[14] + xs[15]) / 2;
function ratio(groups, a, b) {
  const logs = groups.map(rounds => mean(rounds.map(r => Math.log(r.ms[a] / r.ms[b]))));
  const center = mean(logs);
  const margin = 4.302652729911275 * Math.sqrt(logs.reduce((sum,x) => sum + (x-center)**2, 0) / 6);
  const low = Math.exp(center - margin), high = Math.exp(center + margin);
  return {ratio:Math.exp(center), low, high, faster:low > 1 ? b : high < 1 ? a : 'inconclusive'};
}

const report = ['# Chromium Wasm release comparison', '',
  data.cpu + ' · Chromium ' + data.processes[0].chromium + ' · ' + data.node + ' · zlib ' + data.zlib, '',
  'Each row measures 32 real JPEG and WebP variants, including preparation, input copies and disposal. All options use one byte-identical public ESM loader with independent module state. Three fresh Chromium processes each ran five warm-ups and ten measured rounds in randomized order on shared candidate permutations.', '',
  'The size triples give raw, gzip and Brotli bytes. Totals add separately compressed loader and Wasm bytes. Current builds use SIMD and full LTO. The previous binary, when present, runs with the same current loader.', '',
  '| Build | Wasm bytes | Total bytes | Below ssim.js on all three |',
  '|---|---:|---:|---|'];
const triple = s => [s.bytes, s.gzip, s.brotli].join(' / ');
for (const [label, b] of Object.entries(data.builds))
  report.push('| ' + [label, triple(b.wasm), triple(b.total), b.belowReference ? 'yes' : 'no'].join(' | ') + ' |');
report.push('', 'The complete ssim.js reference measures ' + triple(reference) + ' bytes. The common loader measures ' +
  triple(data.loader) + ' bytes.', '',
  '| Image | Build | p50 ms | p95 ms | MAD ms | Variants/s | z / build [95% CI] | Previous / build [95% CI] | Bit-exact scores | Max error |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
const fmt = x => x.toFixed(3);
const interval = ci => ci ? fmt(ci.ratio) + ' [' + fmt(ci.low) + ', ' + fmt(ci.high) + ']' : '—';
for (const [i, image] of data.images.entries()) {
  const rounds = data.processes.map(p => p.images[i].rounds);
  const groups = rounds.map(group => group.filter(r => !r.warmup));
  for (const label of paths.keys()) {
    const times = sorted(groups.flat().map(r => r.ms[label]));
    assert.equal(times.length, 30);
    const p50 = median(times);
    const errors = rounds.flat().flatMap(r => r.scores[label].map((x, j) => Math.abs(x - image.expected[r.seq[j]])));
    assert.equal(errors.length, 45 * 32);
    assert(errors.every(x => Number.isFinite(x) && x <= 1e-10));
    const row = {id:image.id, label, p50, p95:times[28],
      mad:median(sorted(times.map(t => Math.abs(t-p50)))), rate:32000/p50,
      vsZ:label === 'z' ? null : ratio(groups, 'z', label),
      vsPrevious:paths.has('previous') && label !== 'previous' ? ratio(groups, 'previous', label) : null,
      checks:errors.length, exact:errors.filter(x => x === 0).length,
      maxError:Math.max(...errors), nonFinite:0};
    data.summary.push(row);
    report.push('| ' + [image.id, label, fmt(p50), fmt(row.p95), fmt(row.mad), fmt(row.rate),
      interval(row.vsZ), interval(row.vsPrevious), row.exact + '/' + row.checks, row.maxError].join(' | ') + ' |');
  }
}
report.push('', 'Ratios are geometric means of paired series times. Each 95% interval uses Student’s t with two degrees of freedom over three process means of log ratios. An interval spanning 1 is inconclusive. The comparison is exploratory, without multiplicity adjustment. Every output, including warm-ups, was checked against Node ssim.js 5.0.1 within 1e-10. No invalid scores occurred. See the [raw records](wasm-options.json).');
mkdirSync('../results', {recursive:true});
writeFileSync('../results/wasm-options.json', JSON.stringify(data) + '\n');
writeFileSync('../results/wasm-options.md', report.join('\n') + '\n');
console.log(report.join('\n'));
