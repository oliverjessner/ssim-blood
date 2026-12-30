import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {release} from 'node:os';
import {ssim} from 'ssim.js';

const flags = readFileSync('/proc/cpuinfo', 'utf8').match(/^flags\s*:\s*(.+)$/m)[1].split(' ');
const result = {platform: process.platform, arch: process.arch, kernel: release(),
  node: process.version, glibc: process.report.getReport().header.glibcVersionRuntime,
  avx2: flags.includes('avx2')};
assert.equal(result.platform, 'linux');
assert.equal(result.arch, 'x64');
const extra = existsSync('/bin/check-rust') && await import('./extended.mjs');

if (result.avx2) {
  const {safety, nativeGuards} = await import('./fixtures/safety.mjs');
  result.guards = nativeGuards();
  const images = [[11, 11], [13, 17], [385, 384], [641, 644], [901, 899], [1153, 1152]].map(
    ([width, height]) => {
      const pixels = n => {
        const data = Buffer.alloc(4 * width * height + n).subarray(n);
        for (let i = 0; i < data.length; i++) data[i] = (i * 73 ^ (i >> 7) * n) & 255;
        return {data, width, height};
      };
      const a = pixels(3), b = pixels(5);
      return {a, b, expected: ssim(a, b).mssim};
    });
  const api = await import('@oliverj/ssim-blood');
  const checks = images.map(({a, b, expected}) => {
    const actual = api.ssim(a, b);
    assert(Number.isFinite(actual) && Math.abs(actual - expected) <= 1e-10);
    return {width: a.width, height: a.height, actual, expected};
  });
  result.variants = [{opt: 's', ...safety(api), checks}];
  const image = (step, offset) => ({width: 11, height: 11,
    data: Uint8Array.from({length: 484}, (_, i) => step * i + offset)});
  const black = image(0, 0), white = image(0, 255), a = image(37, 11), b = image(23, 73);
  const pairs = [[black, white], [black, black], [a, b], [black, b]];
  const expected = pairs.map(([x, y]) => ssim(x, y).mssim);
  const node = JSON.parse(execFileSync(process.execPath, ['/bench/node-example.mjs']));
  result.consumers = {expected, node};
  if (extra) result.extra = await extra.extended(images, safety, pairs, result.consumers);
  for (const scores of Object.values(result.consumers)) {
    assert.equal(scores.length, 4);
    scores.forEach((v, i) => assert(Number.isFinite(v) && Math.abs(v - expected[i]) <= 1e-10));
  }
} else {
  await assert.rejects(import('@oliverj/ssim-blood'), /requires x86-64-v3/);
  result.rejectedWithoutAVX2 = true;
  if (extra) result.rustRefusal = extra.rejectRust();
}
console.log('SSIM-RESULT=' + JSON.stringify(result));
