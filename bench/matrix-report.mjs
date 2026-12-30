import {readFileSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const root = '../results/'
const info = JSON.parse(readFileSync(root+'matrix.json'))
const asm = JSON.parse(readFileSync(root+'assembly.json'))
const meta = name => asm[name].sites
const columns = [1,2,3,4,8]
const lines = ['# Build experiments','',
  info.version+' · '+info.platform+' '+info.arch+' · Node '+info.node+'.',
  '',
  'The table shows median milliseconds for one preparation and one comparison. Each cell has five warm-ups followed by ten measured trials, shuffled between builds. These short probes guide build selection. Use the [multi-process results](benchmark.md) for speed claims. Native trials call the adapter with preallocated storage. Wasm trials use the loader in Node, including copies. Bytes count the addon or optimized Wasm module only. See [raw trials](matrix.json).','',
  '| Target | Kernel | Opt | LTO | Bytes | F=1 | F=2 | F=3 | F=4 | F=8 | Exact / 75 | Max error |',
  '|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|']
const table = values => '| '+values.join(' | ')+' |'
for (const item of info.cases) {
  assert(!item.error)
  const times = columns.map(f => {
    const row = item.trials.find(t=>t.f===f)
    assert.equal(row.samples.length,10)
    const xs = row.samples.map(([prep,run,score])=>{
      assert(Math.abs(score-row.expected)<=1e-10 && prep>0 && run>0)
      return prep+run
    }).sort((a,b)=>a-b)
    return ((xs[4]+xs[5])/2).toFixed(3)
  })
  const exact = item.trials.reduce((sum,t)=>sum+t.bitExact,0)
  const max = Math.max(...item.trials.map(t=>t.maxError))
  lines.push(table([item.target,item.name,item.opt,item.lto,item.bytes,...times,exact,max.toExponential(2)]))
}
lines.push('', '## Interpretation', '',
  '- F=1 uses a 291 × 233 inverted synthetic pair. F=2, 3, 4 and 8 use the photo, tiles, UI and rings at JPEG Q85.',
  '- The shipped simd kernel uses eight separate padded Float64 planes. It processes complete four-pixel spans with integer SIMD and falls back at reflected edges and tails. Gaussian passes exploit symmetry and retain center-first addition order.',
  '- scalar uses non-inlined helper calls to inhibit vectorization. Their call overhead is included. fenced leaves the final reduction open to LLVM. auto removes all explicit SIMD and allows the compiler to vectorize. scalarY keeps the explicit Gaussian lanes but removes SIMD luminance. hybrid combines SIMD luminance and compiler-managed filtering.',
  '- rows substitutes two mirrored copies of an 11-line ring for the full horizontal temporary, keeping the same allocation to isolate access costs. allTaps multiplies each tap individually, changing rounding. These variants are generated only by the private harness.',
  '- Blood rejects LTO off for Wasm release builds. The smallest Wasm choice is z with full LTO. We ship s with full LTO after the [Chromium comparison](wasm-options.md). Native macOS uses s with ThinLTO. Linux and the Rust static archive use s without linker LTO. See [instructions and binary sections](assembly.json).', '',
  '## Static SIMD instruction sites', '',
  '| File or experiment | Instructions and counts |', '|---|---|')
for (const name of Object.keys(asm).filter(n=>n!=='llvm')) {
  const ops = Object.entries(meta(name)).map(([op,site])=>op+' × '+site.count)
  lines.push(table([name,ops.join(', ')]))
}
lines.push('', 'These are selected static sites from llvm-objdump, not runtime counters. Only the shipped Wasm module and the two native addons enter the package checks.')
writeFileSync(root+'matrix.md',lines.join('\n')+'\n')
