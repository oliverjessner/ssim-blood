import {chromium} from 'playwright'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Use the same public asset and minified ESM surface as the payload check.
const loader = (await build({entryPoints:['../wasm/index.js'], bundle:true, minify:true,
  write:false, target:'es2022', format:'esm', legalComments:'none'})).outputFiles[0].text
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined})
try {
  const page = await browser.newPage()
  const result = await page.evaluate(async ({loader, wasm}) => {
    const url = URL.createObjectURL(new Blob([loader], {type:'text/javascript'}))
    const {init, prepare, ssim} = await import(url)
    URL.revokeObjectURL(url)
    const bytes = Uint8Array.from(atob(wasm), c => c.charCodeAt(0))
    await Promise.all([init(bytes), init(bytes)])
    const image = (w, c) => ({width:w, height:w, data:new Uint8ClampedArray(4*w*w+1).subarray(1).fill(c)})
    const dark = image(11, 0), light = image(11, 255)
    const ref = prepare(dark)
    const batch = ref.compareMany([dark, light, dark])
    ref.dispose()
    let rejected = false
    try { ref.compare(dark) } catch { rejected = true }
    const large = image(901, 77)
    return {scores:[...batch], typed:batch instanceof Float64Array, rejected,
      afterGrowth:ssim(large, large)}
  }, {loader, wasm:readFileSync('../wasm/ssim.wasm').toString('base64')})
  assert(result.typed && result.rejected && result.afterGrowth === 1)
  assert(result.scores[0] === 1 && result.scores[2] === 1 && Math.abs(result.scores[1] - 1/10001) <= 1e-10)
  console.log(browser.version(), result)
} finally { await browser.close() }
