// Diagnostic only. Compare the public hot JS calls with the same prepared
// kernels through their lowest JS-callable interfaces in Node. Direct Node
// still includes Node-API and its native guards. The Wasm copy path creates
// a view and copies all 484 bytes on each call. The resident path starts with
// the same candidate in linear memory. Neither direct path is a public API.
// Times are block means per call. Subtract paired observations before taking
// percentiles. Signed differences include JIT and measurement noise.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {cpus, release} from 'node:os'
import {fileURLToPath} from 'node:url'
import {ssim} from 'ssim.js'
import {randomOrder} from './suite.mjs'

const require = createRequire(import.meta.url)
const reference = require('ssim.js/package.json').version
assert.equal(reference, '5.0.1')
const binary = 'node/' + process.platform + '-' + process.arch + '.node'
const asset = path => readFileSync(new URL('../' + path, import.meta.url))
const hashes = () => Object.fromEntries([
  'node/index.js', 'node/api.js', binary, 'wasm/index.js', 'wasm/api.js', 'wasm/ssim.wasm'
].map(path => [path, createHash('sha256').update(asset(path)).digest('hex')]))
const artifacts = hashes()
const width = 11, height = 11, bytes = 4 * width * height
const ramp = (step, offset) => ({width, height,
  data: Uint8Array.from({length: bytes}, (_, i) => (step * i + offset) % 256)})
const original = ramp(37, 11), candidate = ramp(23, 73)
const expected = ssim(original, candidate).mssim
assert(Number.isFinite(expected))
const calls = 8192, warmups = 5, samples = 10, tolerance = 1e-10

async function worker(ordinal) {
  const node = await import('../node/index.js')
  const native = require('../' + binary)
  const wasm = await import('../wasm/index.js')
  const moduleBytes = asset('wasm/ssim.wasm')
  await wasm.init(moduleBytes)
  const {instance} = await WebAssembly.instantiate(moduleBytes)
  const {memory, ssim_run, __wasm_call_ctors} = instance.exports
  __wasm_call_ctors()

  // F=1. Match the private adapter layout in the two loaders.
  const words = 8 * (width * height + 4)
  const work = new Float64Array(words)
  assert.equal(native(original.data, work, width, height, 1), 0)
  const workspace = memory.buffer.byteLength
  const input = workspace + work.byteLength
  memory.grow(Math.ceil((work.byteLength + bytes) / 65536))
  const resident = new Uint8Array(memory.buffer, input, bytes)
  resident.set(original.data)
  assert.equal(ssim_run(input, bytes, workspace, words, width, height, 1), 0)
  resident.set(candidate.data)

  const nodeRef = node.prepare(original), wasmRef = wasm.prepare(original)
  const methods = {
    nodePublic: () => nodeRef.compare(candidate),
    nodeNative: () => native(candidate.data, work, width, height, 0),
    wasmPublic: () => wasmRef.compare(candidate),
    wasmCopy: () => {
      new Uint8Array(memory.buffer, input, bytes).set(candidate.data)
      return ssim_run(input, bytes, workspace, words, width, height, 0)
    },
    wasmResident: () => ssim_run(input, bytes, workspace, words, width, height, 0)
  }
  const seed = (0x003c07e1 ^ ordinal) >>> 0
  const shuffle = randomOrder(seed)
  const output = new Float64Array(calls)
  const result = {ordinal, seed, artifacts, warmup: [], rounds: [], total: 0, bitExact: 0, maxError: 0}
  try {
    for (let i = -warmups; i < samples; i++) {
      const order = shuffle(Object.keys(methods))
      const round = {order, elapsedNs: {}, scores: {}}
      for (const key of order) {
        const measure = methods[key]
        const start = process.hrtime.bigint()
        for (let j = 0; j < calls; j++) output[j] = measure()
        round.elapsedNs[key] = Number(process.hrtime.bigint() - start)
        // All calls use identical pixels. Retain one score per block after
        // verifying every element, including the warm-ups, outside the timer.
        for (const score of output) {
          const error = Math.abs(score - expected)
          if (!Number.isFinite(score) || error > tolerance || !Object.is(score, output[0]))
            throw Error(key + ' produced a divergent score: ' + score)
          result.maxError = Math.max(result.maxError, error)
          result.bitExact += Number(Object.is(score, expected))
          result.total++
        }
        round.scores[key] = output[0]
      }
      const rows = i < 0 ? result.warmup : result.rounds
      rows.push(round)
    }
    assert.deepEqual(resident, candidate.data)
    assert.deepEqual(hashes(), artifacts)
    return result
  } finally {
    nodeRef.dispose()
    wasmRef.dispose()
  }
}

function summary(values) {
  const ordered = values.toSorted((a, b) => a - b)
  const n = ordered.length
  assert.equal(n, 3 * samples)
  assert(ordered.every(Number.isFinite))
  return {p50: (ordered[n / 2 - 1] + ordered[n / 2]) / 2, p95: ordered[Math.ceil(0.95 * n) - 1]}
}

// Private guard-cost probes. Blood has no foreign boundary. Both Rust
// measurements still cross the static ABI and check the same trap record.
function nativeBlocks(exe) {
  return [1, 2, 3].map(ordinal => {
    const shuffle = randomOrder(7153 + ordinal)
    const order = Array.from({length: warmups + samples}, () => shuffle(['0', '1']))
    const input = Buffer.concat([original.data, candidate.data, Buffer.from(order.flat().join(''))])
    const rows = execFileSync(exe, [], {input, encoding:'utf8'}).trim().split('\n')
    assert.equal(rows.length, order.length * 2)
    const observations = order.map(methods => {
      const ns = {}
      for (const method of methods) {
        const [elapsed, score] = JSON.parse(rows.shift())
        assert(elapsed > 0 && Math.abs(score - expected) <= tolerance)
        ns[method === '1' ? 'public' : 'raw'] = elapsed / calls
      }
      return ns
    })
    return {warmup:observations.slice(0, warmups), rounds:observations.slice(warmups)}
  })
}

if (process.argv[2] === '--worker') {
  process.stdout.write(JSON.stringify(await worker(Number(process.argv[3]))))
} else {
  const script = fileURLToPath(import.meta.url)
  const blocks = [1, 2, 3].map(ordinal => {
    const data = execFileSync(process.execPath, [script, '--worker', String(ordinal)])
    const block = JSON.parse(data)
    assert.deepEqual(block.artifacts, artifacts)
    assert.equal(block.total, calls * (warmups + samples) * 5)
    return block
  })
  const rows = blocks.flatMap(block => block.rounds)
  const perCallNs = Object.fromEntries(Object.keys(rows[0].elapsedNs).map(key =>
    [key, summary(rows.map(row => row.elapsedNs[key] / calls))]))
  const pairedDeltaNs = {}
  for (const [left, right] of [
    ['nodePublic', 'nodeNative'], ['wasmPublic', 'wasmCopy'],
    ['wasmCopy', 'wasmResident'], ['wasmPublic', 'wasmResident']
  ]) {
    pairedDeltaNs[left + ' - ' + right] = summary(rows.map(row =>
      (row.elapsedNs[left] - row.elapsedNs[right]) / calls))
  }
  process.chdir(fileURLToPath(new URL('.', import.meta.url)))
  execFileSync(process.execPath, ['blood.mjs', '--calls'], {stdio:'inherit'})
  execFileSync('cargo', ['build', '--manifest-path', 'rust/Cargo.toml', '--release',
    '--locked', '--offline', '--bin', 'calls'], {stdio:'inherit'})
  const native = {}
  for (const [name, exe] of [['blood','../.local/series-blood/calls'], ['rust','rust/target/release/calls']]) {
    const batches = nativeBlocks(exe)
    const rows = batches.flatMap(batch => batch.rounds)
    native[name] = {observationsNs:batches, verified:3 * (warmups + samples) * 2 * calls,
      public:summary(rows.map(row => row.public)), raw:summary(rows.map(row => row.raw)),
      pairedDeltaNs:summary(rows.map(row => row.public - row.raw))}
  }
  const result = {native, node: process.version, cpu: cpus()[0].model, platform: process.platform,
    arch: process.arch, kernel: release(), reference, expected, tolerance, width, height,
    warmups, samples, callsPerBlock: calls, perCallNs, pairedDeltaNs,
    total: blocks.reduce((sum, b) => sum + b.total, 0),
    bitExact: blocks.reduce((sum, b) => sum + b.bitExact, 0),
    maxError: Math.max(...blocks.map(b => b.maxError)), blocks}
  mkdirSync(new URL('../results/', import.meta.url), {recursive: true})
  writeFileSync(new URL('../results/bindings.json', import.meta.url), JSON.stringify(result, null, 2) + '\n')
  console.table(perCallNs)
  console.table(pairedDeltaNs)
}
