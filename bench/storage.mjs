// Independent high-water probes. Reuse just one candidate image so codec
// fixtures do not dominate the memory comparison for different batch lengths.
import {readFileSync, writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {ssim} from 'ssim.js'
import {counts} from './suite.mjs'

const meta = JSON.parse(readFileSync('data/manifest.json'))

// Instrument explicit storage only in these short-lived private workers.
// The timing processes use unmodified JS intrinsics.
function counters() {
  const empty = () => ({float64Arrays:0, bytes:0, wasmInstances:0, initialBytes:0, grows:0, growthBytes:0})
  let delta = empty()
  globalThis.Float64Array = new Proxy(Float64Array, {
    construct(target, args) {
      const array = Reflect.construct(target, args)
      delta.float64Arrays++
      delta.bytes += array.byteLength
      return array
    }
  })
  WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
    construct(target, args) {
      const instance = Reflect.construct(target, args)
      delta.wasmInstances++
      delta.initialBytes += instance.exports.memory.buffer.byteLength
      return instance
    }
  })
  const grow = WebAssembly.Memory.prototype.grow
  WebAssembly.Memory.prototype.grow = function(pages) {
    const previous = grow.call(this, pages)
    delta.grows++
    delta.growthBytes += pages * 65536
    return previous
  }
  return () => {
    const out = delta
    delta = empty()
    return out
  }
}
const [host, id, count] = process.argv.slice(2)
function load({width,height}, item) {
  const data = readFileSync('data/'+item.rgba)
  assert.equal(createHash('sha256').update(data).digest('hex'),item.rgbaSha256)
  return {data,width,height}
}
if (host) {
  const api = await import('../'+host+'/index.js')
  if (host === 'wasm') await api.init(readFileSync('../wasm/ssim.wasm'))
  const image = meta.images.find(x=>x.id===id)
  const original = load(image,image.original)
  const candidate = load(image,image.variants[1])
  const inputs = new Array(Number(count)).fill(candidate)
  const snapshot = counters()
  const before = process.resourceUsage().maxRSS
  const ref = api.prepare(original)
  const allocations = {prepare:snapshot()}
  try {
    const prepared = process.resourceUsage().maxRSS
    const single = ref.compare(candidate)
    allocations.compare = snapshot()
    const values = ref.compareMany(inputs)
    allocations.compareMany = snapshot()
    const peak = process.resourceUsage().maxRSS
    console.log(JSON.stringify({host,id,count:inputs.length,before,prepared,peak,
      outputBytes:values.byteLength,allocations,single,scores:[...values]}))
  } finally { ref.dispose() }
} else {
  const rows = []
  const plan = []
  for (const image of meta.images) {
    const expected = ssim(load(image,image.original),load(image,image.variants[1])).mssim
    plan.push([image.width,image.height,expected,resolve('data',image.original.rgba),
      resolve('data',image.variants[1].rgba)].join('\t'))
    for (const backend of ['node','wasm']) for(const n of counts) {
      const row = JSON.parse(execFileSync(process.execPath,['storage.mjs',backend,image.id,String(n)]))
      assert.equal(row.outputBytes,n*8)
      assert.equal(row.scores.length,n)
      assert(Math.abs(row.single-expected)<=1e-10)
      assert.equal(row.allocations.compareMany.bytes,n*8)
      row.scores.forEach(score=>assert(Number.isFinite(score) && Math.abs(score-expected)<=1e-10))
      rows.push(row)
    }
  }
  const raw = execFileSync('cargo',['test','--offline','--locked','--release','--manifest-path',
    'rust/Cargo.toml','--bin','series','--','--nocapture','--test-threads=1'],
    {encoding:'utf8',env:{...process.env,SSIM_STORAGE_CASES:plan.join('\n')}})
  const measured = [...raw.matchAll(/SSIM_ALLOC=(.+)/g)].map(match=>JSON.parse(match[1]))
  assert.equal(measured.length,meta.images.length*counts.length)
  const rust = measured.map(([count,prepare,compare,compareMany],i)=>{
    assert.equal(count, counts[i%counts.length])
    return {id:meta.images[Math.floor(i/counts.length)].id,count,prepare,compare,compareMany}
  })
  writeFileSync('../results/storage.json', JSON.stringify({
    node:process.version,platform:process.platform,arch:process.arch,
    units:'Process high-water RSS (KiB). Separate Node processes, two distinct inputs each. Wasm runs in Node.',
    allocations:'JS counts explicit Float64Array buffers and Wasm instance/growth bytes. Rust arrays are [allocation requests,requested bytes] on the calling thread. Excludes JS object counts and foreign runtime allocations.',
    rows,rust
  },null,2)+'\n')
}
