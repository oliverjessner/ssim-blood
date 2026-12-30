// Run from bench/. Compile everything first, then time serially in shuffled
// pairs. This exploratory screen is separate from the public API benchmark.
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import fs from 'node:fs'
import {brotliCompressSync, gzipSync} from 'node:zlib'
import {ssim} from 'ssim.js'
import {optimize} from './optimize.mjs'
import {variants} from './variants.mjs'
import {randomOrder} from './suite.mjs'

const root = resolve('..'), folder = resolve('../.local/matrix/workspaces')
const source = fs.readFileSync('../rust/blood/kernel.blood', 'utf8')
const blood = process.env.BLOOD || 'blood'
const version = execFileSync(blood, ['--version'], {encoding:'utf8'}).trim()
if (!version.startsWith('blood 0.0.28 ')) throw Error(version)
const cases = []
for (const target of ['native','wasm']) {
  // Blood 0.0.28 rejects --lto off on release WebAssembly builds.
  for (const opt of ['3','s','z']) for (const lto of target === 'wasm' ? ['thin','full'] : ['off','thin','full'])
    cases.push({target, name:'simd', opt, lto})
}
const alternatives = variants(source)
for (const name of Object.keys(alternatives)) cases.push({target:'native', name, opt:'3', lto:'off'})
const require = createRequire(import.meta.url)
const save = () => fs.writeFileSync('../results/matrix.json', JSON.stringify({
  version, platform:process.platform, arch:process.arch, node:process.version, cases
}, null, 2)+'\n')
for (const item of cases) {
  const {name, opt, lto, target} = item
  const native = target === 'native'
  const id = [target,name,opt,lto].join('-')
  const cwd = resolve(folder, id)
  fs.mkdirSync(cwd, {recursive:true})
  const src = alternatives[name] ?? source
  const sources = ['workspace.blood','blood/api.blood','blood/package.blood','ffi/package.blood','ffi/adapter.blood']
    .map(file => [file, fs.readFileSync('../rust/'+file, 'utf8')])
  sources.push(['blood/kernel.blood',src])
  const same = sources.every(([file, text]) => fs.existsSync(cwd+'/'+file) && fs.readFileSync(cwd+'/'+file,'utf8') === text)
  for (const dir of ['blood','ffi']) fs.mkdirSync(cwd+'/'+dir,{recursive:true})
  for (const [file, text] of sources) fs.writeFileSync(cwd+'/'+file,text)
  const file = cwd+(native ? '/test.node' : '/test.wasm')
  if (!same || !process.argv.includes('--reuse') || !fs.existsSync(file)) {
    const args = ['build','ssimb','--offline','--release','--opt',opt,'--lto',lto]
    if (native) args.push('--emit','staticlib','--emit-header','ssim.h','-o','libssim.a')
    else args.push('--target','wasm32-unknown-unknown','--emit','cdylib','-o','raw.wasm')
    try {
      const env = {...process.env}
      if (native) env.BLOOD_CPU = process.arch === 'arm64' ? 'apple-m1' : 'x86-64-v3'
      else delete env.BLOOD_CPU
      execFileSync(blood,args,{cwd,env,stdio:'pipe'})
      if (native) execFileSync('bash',['scripts/link.sh',cwd,file],{cwd:root,stdio:'pipe'})
      else {
        const raw = fs.readFileSync(cwd+'/raw.wasm')
        fs.writeFileSync(file, optimize(raw))
        item.untrimmedBytes = raw.length
      }
    } catch (e) {
      console.error(id,String(e.stderr||e).slice(-600))
      item.error = String(e.stderr||e).replaceAll(root,'<repo>').replaceAll(process.env.HOME,'~').slice(-650)
      continue
    }
  }
  const binary = fs.readFileSync(file)
  if (!native) item.untrimmedBytes = fs.statSync(cwd+'/raw.wasm').size
  item.bytes = binary.length
  item.gzip = gzipSync(binary).length
  item.brotli = brotliCompressSync(binary).length
  item.trials = []
  if (native) {
    const run = require(file)
    item.setup = (w,h,n) => {
      const work = new Float64Array(n)
      return (data,mode) => run(data,work,w,h,mode)
    }
  } else {
    const api = await import('../wasm/index.js?'+id)
    await api.init(binary)
    item.setup = (width,height) => {
      let ref
      return (data,mode) => {
        if (mode === 0) return ref.compare({width,height,data})
        ref?.dispose()
        ref = api.prepare({width,height,data})
        return 0
      }
    }
  }
  console.log(id, item.bytes, item.brotli)
}
if (process.argv.includes('--compile')) process.exit(0)
const shuffle = randomOrder(703)
const active = cases.filter(c=>c.setup)
const images = JSON.parse(fs.readFileSync('data/manifest.json')).images
const small = Uint8Array.from({length: 291*233*4}, (_,i) => i*29+(i>>7))
for (const {width:w, height:h, original, variants} of [{width:291,height:233},...images]) {
  const a = original ? fs.readFileSync('data/'+original.rgba) : small
  const b = variants ? fs.readFileSync('data/'+variants[1].rgba) : small.map(x=>255-x)
  const f = Math.max(1,Math.round(Math.min(w,h)/256))
  const n = 8*(Math.ceil(w/f)*Math.ceil(h/f)+4)
  const expected = ssim({width:w,height:h,data:a},{width:w,height:h,data:b}).mssim
  const trial = new Map(active.map(item=>{
    const row = {w,h,f,expected,samples:[],bitExact:0,maxError:0}
    item.trials.push(row)
    return [item,{run:item.setup(w,h,n),row}]
  }))
  for(let i=-5;i<10;i++) for(const item of shuffle(active)) {
    const {run,row} = trial.get(item)
    const t = performance.now()
    const prep = run(a,1)
    const mid = performance.now()
    const score = run(b,0)
    const end = performance.now()
    const error = Math.abs(score-expected)
    if(prep!==0 || !Number.isFinite(error) || error>1e-10) throw Error([item.name,w,h,score,expected])
    if (Object.is(score,expected)) row.bitExact++
    row.maxError = Math.max(row.maxError,error)
    if(i>=0) row.samples.push([mid-t,end-mid,score])
  }
  save()
  console.log('Validated and timed F='+f)
}
if(cases.some(c=>c.error)) process.exitCode = 1
