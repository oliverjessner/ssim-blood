// Independent high-water probes. Reuse just one candidate image so codec
// fixtures do not dominate the memory comparison for different batch lengths.
import {readFileSync, writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {ssim} from 'ssim.js'

const meta = JSON.parse(readFileSync('data/manifest.json'))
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
  const before = process.resourceUsage().maxRSS
  const ref = api.prepare(original)
  try {
    const prepared = process.resourceUsage().maxRSS
    const values = ref.compareMany(inputs)
    const peak = process.resourceUsage().maxRSS
    console.log(JSON.stringify({host,id,count:inputs.length,before,prepared,peak,
      outputBytes:values.byteLength,scores:[...values]}))
  } finally { ref.dispose() }
} else {
  const rows = []
  for (const image of meta.images) {
    const expected = ssim(load(image,image.original),load(image,image.variants[1])).mssim
    for (const backend of ['node','wasm']) for(const n of [1,16]) {
      const row = JSON.parse(execFileSync(process.execPath,['storage.mjs',backend,image.id,String(n)]))
      assert.equal(row.outputBytes,n*8)
      assert.equal(row.scores.length,n)
      row.scores.forEach(score=>assert(Number.isFinite(score) && Math.abs(score-expected)<=1e-10))
      rows.push(row)
    }
  }
  writeFileSync('../results/storage.json', JSON.stringify({
    node:process.version,platform:process.platform,arch:process.arch,
    units:'Process high-water RSS (KiB). Separate Node processes, two distinct inputs each. Wasm runs in Node.',
    rows
  },null,2)+'\n')
}
