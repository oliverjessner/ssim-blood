import {build, version} from 'esbuild'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {gzipSync, brotliCompressSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

assert.equal(version,'0.28.2')
const size = data => ({
  bytes:data.length, gzip:gzipSync(data).length, brotli:brotliCompressSync(data).length,
  sha256:createHash('sha256').update(data).digest('hex')
})
async function esm(file) {
  const bundle = await build({entryPoints:[file], platform:'browser', bundle:true,
    write:false, minify:true, format:'esm', target:'es2022', sourcemap:false, legalComments:'none'})
  return size(bundle.outputFiles[0].contents)
}
const reference = await esm('node_modules/ssim.js/dist/index.mjs')
const loader = await esm('../wasm/index.js')
const wasm = size(readFileSync('../wasm/ssim.wasm'))
const archive = {bytes:9231,gzip:4019,brotli:3525}
const total = {}
for (const k of Object.keys(archive)) {
  total[k] = loader[k] + wasm[k]
  assert(total[k] < reference[k] && total[k] < archive[k], 'Browser exceeds ' + k + ' budget')
}
assert.equal(reference.bytes, archive.bytes)
assert.equal(reference.brotli, archive.brotli)
if (process.version === 'v24.24.0' && process.versions.zlib === '1.4-02826db')
  assert.equal(reference.gzip, archive.gzip)
const result = {esbuild:version,node:process.version,zlib:process.versions.zlib,archive,reference,loader,wasm,total}
mkdirSync('../results',{recursive:true})
console.table({archive,reference,loader,wasm,total})
writeFileSync('../results/sizes-node'+process.versions.node.split('.')[0]+'.json', JSON.stringify(result,null,2)+'\n')
