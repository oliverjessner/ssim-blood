import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {cpus, release} from 'node:os';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {suite} from './suite.mjs';
import {manifestPath, resultsDir} from './paths.mjs';

const hosts = ['node', 'browser', 'rust', 'blood'];
const requested = process.argv.slice(2);
const digest = data => createHash('sha256').update(data).digest('hex');
const prior = process.env.BENCH_PREVIOUS;

function artifacts(host, root = '..') {
  const dir = resolve(root, host === 'node' ? 'node' : 'wasm');
  const binary = host === 'node' ? process.platform + '-' + process.arch + '.node' : 'ssim.wasm';
  return Object.fromEntries(['index.js', 'api.js', binary].map(file =>
    [file, digest(readFileSync(resolve(dir, file)))]));
}

async function inNode(images, result) {
  const start = performance.now();
  const {ssim} = await import('ssim.js');
  const imported = performance.now();
  const blood = await import('../node/index.js');
  result.cold = {jsImportMs: imported - start, bloodImportMs: performance.now() - imported};
  const previous = prior && await import(pathToFileURL(resolve(prior, 'node/index.js')));
  result.version = process.version;
  for (const meta of images) {
    const data = [meta.original, ...meta.variants].map(entry => {
      const bytes = readFileSync('data/' + entry.rgba);
      if (digest(bytes) !== entry.rgbaSha256) throw Error('Hash mismatch: ' + entry.rgba);
      return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    });
    result.images.push(suite(meta, data, ssim, blood, result.process, false, previous));
  }
  result.memory = 'Node process.resourceUsage().maxRSS, KiB';
  result.peakKiB = process.resourceUsage().maxRSS;
}

async function measure(host, ordinal) {
  const manifest = readFileSync(manifestPath);
  const {images} = JSON.parse(manifest);
  const reference = JSON.parse(readFileSync('node_modules/ssim.js/package.json')).version;
  if (reference !== '5.0.1') throw Error('Unexpected reference version');
  const result = {host, process: ordinal, started: new Date().toISOString(),
    cpu: cpus()[0].model, platform: process.platform, arch: process.arch, kernel: release(),
    reference, manifestSha256: digest(manifest), artifactSha256: artifacts(host), images: []};
  if (prior) result.previousSha256 = artifacts(host, prior);
  if (host === 'node') await inNode(images, result);
  else await (await import('./browser.mjs')).inChromium(images, result);
  if (JSON.stringify(artifacts(host)) !== JSON.stringify(result.artifactSha256))
    throw Error('Package changed during measurement');
  if (prior && JSON.stringify(artifacts(host, prior)) !== JSON.stringify(result.previousSha256))
    throw Error('Previous package changed during measurement');
  const path = resultsDir + host + '-' + ordinal + '.json';
  writeFileSync(path + '.partial', JSON.stringify(result) + '\n');
  renameSync(path + '.partial', path);
  console.log('Saved', path);
}

if (requested[0] === '--worker') {
  await measure(requested[1], Number(requested[2]));
} else {
  if (requested.some(host => !hosts.includes(host))) throw Error('Expected node, browser, rust or blood');
  mkdirSync(resultsDir, {recursive: true});
  const run = (...args) => execFileSync(process.execPath, args, {stdio: 'inherit'});
  for (const host of requested.length ? requested : hosts) {
    if (host === 'rust' || host === 'blood') run(host + '.mjs');
    else for (let i = 1; i <= 3; i++) run('run.mjs', '--worker', host, String(i));
  }
}
