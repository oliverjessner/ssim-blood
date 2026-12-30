import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';

export async function extended(images, safety) {
  const wasm = await import('/wasm/index.js');
  await wasm.init(readFileSync('/wasm/ssim.wasm'));
  const checks = images.map(({a, b, expected}) => {
    const {width, height} = a;
    writeFileSync('/tmp/a', a.data);
    writeFileSync('/tmp/b', b.data);
    // The existing private host also asserts exact equality between ssim,
    // compare and compare_many for each candidate.
    const [rust, identity] = JSON.parse(execFileSync('/bin/check-rust',
      [String(width), String(height), '/tmp/a', '/tmp/b', '/tmp/a']));
    const score = wasm.ssim(a, b);
    assert.equal(identity, 1);
    for (const n of [rust, score]) assert(Number.isFinite(n) && Math.abs(n - expected) <= 1e-10);
    return {width, height, expected, rust, wasm: score};
  });
  return {checks, wasm: safety(wasm)};
}

export function rejectRust() {
  writeFileSync('/tmp/rgba', Buffer.alloc(484));
  const child = spawnSync('/bin/check-rust', ['11', '11', '/tmp/rgba', '/tmp/rgba'], {encoding: 'utf8'});
  assert.equal(child.status, 1);
  assert.match(child.stderr, /UnsupportedCpu/);
  return child.stderr.trim();
}
