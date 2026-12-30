import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {ssim} from 'ssim.js';
import {preparePixels} from 'ssim.js/dist/pixels.js';

// Probe the private adapter explicitly. The public API never exposes scratch.
export const run = createRequire(import.meta.url)(`../../node/${process.platform}-${process.arch}.node`);

export function nativeGuards() {
  const work = new Float64Array(8 * (11 * 11 + 4));
  const overlap = new Uint8Array(work.buffer, 5, 484);
  const pixels = new Uint8Array(484);
  assert.throws(() => run(overlap, work, 11, 11, 1));
  assert.throws(() => run(pixels, work.subarray(1), 11, 11, 1));
  assert.throws(() => run(pixels, work, 11.1, 11, 1));
  assert.throws(() => run(pixels, work, 11, 11, 2));
  assert.throws(() => run(new Uint8Array(new SharedArrayBuffer(484)), work, 11, 11, 1));
  return {nativeRejections: 5};
}

export function verifyPlanes(a, b, defaults) {
  const pixels = preparePixels(a, defaults);
  const n = pixels.width * pixels.height, pitch = n + 4;
  const work = new Float64Array(8 * pitch);
  assert.equal(run(a.data, work, a.width, a.height, 1), 0);
  const cache = work.slice(0, 3 * pitch);
  for (let i = 0; i < n; i++) assert.equal(work[i], pixels.data[i]);
  run(b.data, work, b.width, b.height, 0);
  assert.deepEqual(work.subarray(0, 3 * pitch), cache, 'candidate changed the reference planes');
  return n;
}

export function safety(api) {
  const width = 12, height = 11, bytes = width * height * 4;
  const image = data => ({data, width, height});
  const original = image(Buffer.alloc(bytes + 2).subarray(1, -1));
  const other = image(new Uint8ClampedArray(bytes + 3).subarray(3).fill(255));
  const copy = image(Uint8Array.from(original.data));
  const expected = ssim(copy, other).mssim;
  const detached = new Uint8Array(bytes);
  structuredClone(detached.buffer, {transfer: [detached.buffer]});
  const fake = new Int8Array(bytes);
  Object.defineProperty(fake, Symbol.toStringTag, {value: 'Uint8Array'});
  const short = new Uint8Array(bytes - 1);
  Object.defineProperty(short, 'length', {value: bytes});
  const shared = new Uint8Array(new SharedArrayBuffer(bytes));
  Object.defineProperty(shared, 'buffer', {value: new ArrayBuffer(bytes)});
  const invalid = [
    null, undefined, {}, image(null), image({length: bytes}),
    image(new Uint8Array(bytes - 1)), image(new Uint8Array(bytes + 1)),
    image(new DataView(new ArrayBuffer(bytes))),
    image(new Uint16Array(bytes)), image(new Int8Array(bytes)), image(fake),
    image(detached), image(short), image(shared), image(new Uint8Array(new SharedArrayBuffer(bytes))),
    image(new Uint8Array(new ArrayBuffer(bytes, {maxByteLength: bytes * 2}))),
    ...[0, 10, -1, 11.5, '12', NaN, Infinity, 16385, 2 ** 32 + width, 2 ** 53].flatMap(n => [
      {...original, width: n}, {...original, height: n},
    ]),
    {width: 10, height: 12, data: new Uint8Array(480)},
    {width: 12, height: 10, data: new Uint8Array(480)},
  ];
  let rejections = 0;
  function reject(call, name) {
    assert.throws(call, name);
    rejections++;
  }
  const a = api.prepare(original);
  original.data.fill(255);
  for (const [i, bad] of invalid.entries()) {
    reject(() => api.prepare(bad), 'prepare #' + i);
    reject(() => a.compare(bad), 'compare #' + i);
    reject(() => api.ssim(copy, bad), 'ssim #' + i);
  }
  const transposed = {...copy, width: height, height: width};
  reject(() => a.compare(transposed), 'same byte count, different dimensions');
  reject(() => a.compareMany([copy, transposed, other]), 'invalid middle candidate');
  reject(() => a.compareMany(new Array(2)), 'sparse list');
  reject(() => a.compareMany(null), 'not a list');
  assert.deepEqual(a.compareMany([]), new Float64Array());
  // Keep a small cache alive while another allocation can grow Wasm memory.
  const large = {width: 512, height: 512, data: new Uint8Array(512 * 512 * 4)};
  const b = api.prepare(large);
  const scores = a.compareMany([other, copy, other, other]);
  assert.ok(scores instanceof Float64Array);
  assert.equal(scores.length, 4);
  assert.equal(scores[1], 1);
  for (const i of [0, 2, 3]) assert.ok(Math.abs(scores[i] - expected) <= 1e-10);
  scores.fill(NaN);
  assert.ok(Math.abs(a.compare(other) - expected) <= 1e-10);
  assert.equal(a.compare(copy), 1);
  a.dispose();
  reject(() => a.compare(copy), 'disposed compare');
  reject(() => a.compareMany([copy]), 'disposed compareMany');
  reject(() => a.compareMany([]), 'disposed empty batch');
  assert.equal(b.compare(large), 1);
  b.dispose();

  const c = api.prepare(copy);
  reject(() => c.compare({width, height, get data() {
    c.dispose();
    return other.data;
  }}), 'dispose during property access');
  return {rejections};
}

// Inject a tiny module with the same exports into a separate loader. Prepare
// succeeds exactly once per instance. If a trap were swallowed, or a poisoned
// instance were pooled on disposal, a later assertion would fail.
export async function wasmTrap() {
  const {default: binaryen} = await import('binaryen');
  const api = await import('../../wasm/index.js?trap');
  const mod = binaryen.parseText(`(module
    (memory (export "memory") 1)
    (func (export "__wasm_call_ctors"))
    (global $used (mut i32) (i32.const 0))
    (func (export "ssim_run") (param i32 i32 i32 i32 i32 i32 i32) (result f64)
      (if (global.get $used) (then (unreachable)))
      (global.set $used (i32.const 1))
      (f64.const 0)))`);
  try {
    await assert.rejects(api.init(new Uint8Array()), WebAssembly.CompileError);
    await api.init(mod.emitBinary());
    const image = {width: 11, height: 11, data: new Uint8Array(484)};
    for (let i = 0; i < 2; i++) {
      const ref = api.prepare(image);
      assert.throws(() => ref.compare(image), WebAssembly.RuntimeError);
      assert.throws(() => ref.compareMany([]));
      ref.dispose();
    }
    return {discardedTrappedInstances: 2};
  } finally {
    mod.dispose();
  }
}
