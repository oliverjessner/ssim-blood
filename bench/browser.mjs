import {execFileSync} from 'node:child_process';
import {createReadStream, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {resolve} from 'node:path';

const prior = process.env.BENCH_PREVIOUS;

async function bundle(entry) {
  const result = await build({entryPoints: [entry], bundle: true, minify: true,
    format: 'esm', target: 'es2022', write: false, legalComments: 'none'});
  return result.outputFiles[0].contents;
}

// Stream only manifest-listed files over loopback. Passing a whole UHD fixture
// set over CDP as JSON or base64 would add hundreds of MB to the memory trace.
async function serve(images) {
  const files = new Map([['/ssim.wasm', '../wasm/ssim.wasm'], ['/suite.mjs', 'suite.mjs']]);
  for (const image of images) {
    for (const entry of [image.original, ...image.variants])
      files.set('/' + entry.rgba, 'data/' + entry.rgba);
  }
  const scripts = new Map([
    ['/blood.mjs', await bundle('../wasm/index.js')],
    ['/js.mjs', await bundle('node_modules/ssim.js/dist/index.mjs')]
  ]);
  if (prior) {
    files.set('/previous.wasm', resolve(prior, 'wasm/ssim.wasm'));
    scripts.set('/previous.mjs', await bundle(resolve(prior, 'wasm/index.js')));
  }
  const server = createServer((request, response) => {
    const url = request.url;
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    response.setHeader('Cache-Control', 'no-store');
    if (url === '/') {
      response.setHeader('Content-Type', 'text/html');
      return response.end('<!doctype html><title>Local SSIM measurement</title>');
    }
    response.setHeader('Content-Type', url.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream');
    if (scripts.has(url)) return response.end(scripts.get(url));
    if (!files.has(url)) return response.writeHead(404).end();
    const file = files.get(url);
    response.setHeader('Content-Length', statSync(file).size);
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  });
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return server;
}

// Chromium can also have a spare renderer. Track the largest single renderer
// RSS, never the automation process or a sum with shared pages counted twice.
async function monitor(browser, result) {
  const cdp = await browser.newBrowserCDPSession();
  const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
  const pids = processInfo.filter(p => p.type === 'renderer').map(p => p.id);
  result.memory = 'Largest Chromium renderer RSS sampled every 250 ms, KiB';
  result.peakKiB = null;
  const sample = () => {
    if (!pids.length) return;
    try {
      const rss = execFileSync('ps', ['-o', 'rss=', '-p', pids.join(',')],
        {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
      const largest = Math.max(...rss.trim().split(/\s+/).map(Number));
      if (largest > 0) result.peakKiB = Math.max(result.peakKiB ?? 0, largest);
    } catch { /* Leave unavailable RSS null on restricted systems. */ }
  };
  sample();
  return setInterval(sample, 250);
}

export async function inChromium(images, result) {
  const server = await serve(images);
  let browser, sampler;
  try {
    browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined});
    result.version = browser.version();
    const page = await browser.newPage();
    page.on('console', message => {
      if (message.type() === 'log') console.log(message.text());
    });
    await page.goto('http://127.0.0.1:' + server.address().port);
    sampler = await monitor(browser, result);
    result.cold = await page.evaluate(async () => {
      globalThis.get = async file => {
        const response = await fetch('/' + file);
        if (!response.ok) throw Error('Could not fetch ' + file);
        return response.arrayBuffer();
      };
      globalThis.suite = (await import('/suite.mjs')).suite;
      const start = performance.now();
      globalThis.ssim = (await import('/js.mjs')).ssim;
      const imported = performance.now();
      globalThis.blood = await import('/blood.mjs');
      const loaded = performance.now();
      const bytes = await get('ssim.wasm');
      const fetched = performance.now();
      await blood.init(bytes);
      return {jsImportMs: imported - start, bloodImportMs: loaded - imported,
        wasmFetchMs: fetched - loaded, initMs: performance.now() - fetched};
    });
    if (prior) await page.evaluate(async () => {
      globalThis.previous = await import('/previous.mjs');
      await previous.init(await get('previous.wasm'));
    });
    for (const image of images) {
      result.images.push(await page.evaluate(async ([meta, ordinal]) => {
        const data = [];
        for (const entry of [meta.original, ...meta.variants]) {
          const bytes = await get(entry.rgba);
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
          const hex = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
          if (hex !== entry.rgbaSha256) throw Error('Hash mismatch: ' + entry.rgba);
          data.push(new Uint8Array(bytes));
        }
        return suite(meta, data, ssim, blood, ordinal, true, globalThis.previous);
      }, [image, result.process]));
    }
  } finally {
    clearInterval(sampler);
    await browser?.close();
    server.close();
  }
}
