import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

// Count static instruction sites, not executed instruction counts.
const tool = process.env.LLVM_OBJDUMP || 'llvm-objdump'
const objdump = (...args) => execFileSync(tool,args,{encoding:'utf8',maxBuffer:16<<20})
const result = {llvm:objdump('--version').trim().split('\n')[0]}
function describe(path, ops) {
  const asm = objdump('-d',path).split('\n')
  const sections = objdump('-h',path).split('\n')
  const sites = Object.fromEntries(ops.map(op=>{
    const lines = asm.filter(line=>line.split('\t')[1] === op)
    return [op,{count:lines.length,example:lines[0]?.trim()}]
  }))
  const file = readFileSync(path)
  return {bytes:file.length,sha256:createHash('sha256').update(file).digest('hex'),
    sections:sections.filter(s=>/^\s*\d+\s/.test(s)).map(s=>s.trim()),sites}
}
const neon = ['mul.4s','mla.4s','fmul.2d','fadd.2d']
const avx = ['vpmulld','vmulpd','vaddpd']
const simd = ['i32x4.mul','f64x2.mul','f64x2.add']
for (const [file, names] of [['../node/darwin-arm64.node',neon],['../node/linux-x64.node',avx],['../wasm/ssim.wasm',simd]]) {
  if (!existsSync(file)) continue
  const info = describe(file,names)
  result[file.split('/').pop()] = info
  for(const name of names.filter(n=>n!=='mla.4s')) assert(info.sites[name].count, file+' missing '+name)
}
for (const variant of ['scalar','auto','simd']) {
  const file = '../.local/matrix/workspaces/native-'+variant+'-3-off/test.node'
  if (existsSync(file)) result[variant] = describe(file,process.arch==='arm64'?neon:avx)
}
writeFileSync('../results/assembly.json',JSON.stringify(result,null,2)+'\n')
