// Run from bench/. Install the actual tarballs in isolated, offline consumers.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {join, resolve} from 'node:path'
import {tmpdir} from 'node:os'

const out = resolve('../.local/packages')
const local = process.platform + '-' + process.arch + '.node'
const targets = ['darwin-arm64.node', 'linux-x64.node']
const available = targets.filter(file => fs.existsSync('../node/' + file))
assert(available.includes(local))
if (process.argv.includes('--both')) assert.deepEqual(available, targets)
const temp = fs.mkdtempSync(join(tmpdir(), 'ssim-pack-'))
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const run = (bin, args, cwd) => execFileSync(bin, args, {cwd, encoding:'utf8'}).trim()
const offline = ['--offline', '--ignore-scripts', '--no-audit', '--no-fund']
const results = {npm:run('npm',['--version'],temp), nodeVersion:process.version, host:local}
fs.mkdirSync(out,{recursive:true})

function checkPackage(key, path, artifacts) {
  const cwd = join(temp,key)
  fs.mkdirSync(cwd)
  const [info] = JSON.parse(run('npm',['pack',...offline,'--json',resolve(path)],cwd))
  const file = join(cwd,info.filename)
  const files = info.files.map(f=>f.path).sort()
  if (artifacts) {
    assert.deepEqual(files,['README.md','LICENSE','THIRD-PARTY-NOTICES','package.json',
      'index.js','api.js','index.d.ts',...artifacts].sort())
    assert.equal(digest(join(path,'LICENSE')),digest('../LICENSE'))
    assert.equal(digest(join(path,'api.js')),digest('../scripts/api.js'))
    fs.copyFileSync(file, join(out,info.filename))
  }
  fs.writeFileSync(join(cwd,'package.json'),'{"private":true,"type":"module"}')
  run('npm',['install',...offline,'--save-exact','./'+info.filename],cwd)
  const root = join(cwd,'node_modules',info.name)
  const manifest = read(join(root,'package.json'))
  for (const field of ['dependencies','optionalDependencies','peerDependencies','bundledDependencies','bundleDependencies'])
    assert.equal(Object.keys(manifest[field] ?? {}).length,0)
  if (artifacts) {
    assert.equal(manifest.license,'MIT')
    assert(!manifest.scripts && !manifest.devDependencies)
    for (const f of files) assert.equal(digest(join(path,f)), digest(join(root,f)))
  }
  const lock = read(join(cwd,'package-lock.json'))
  assert.deepEqual(Object.keys(lock.packages).sort(), ['', 'node_modules/'+info.name])
  const installed = files.reduce((total,f)=>total+fs.statSync(join(root,f)).size,0)
  assert.equal(installed,info.unpackedSize)
  const sum = names => names.reduce((s,n)=>s+fs.statSync(join(root,n)).size,0)
  const data = {package:info.name,version:info.version,packed:info.size,installed,
    sha256:digest(file),files,dependencies:0}
  if (!artifacts) {
    data.esmCode = sum(['dist/index.mjs'])
  } else {
    const web = key === 'wasm'
    data.requiredBytes = Object.fromEntries(artifacts.map(f=>[f,sum(['api.js','index.js',f])]))
    data.artifacts = Object.fromEntries(artifacts.map(f=>[f,{bytes:sum([f]),sha256:digest(join(root,f))}]))
    const code = `
      import {ssim, prepare${web ? ', init' : ''}} from '${info.name}'
      ${web ? "import {readFileSync} from 'node:fs'; await init(readFileSync(new URL(import.meta.resolve('@oliverj/ssim-wasm/ssim.wasm'))))" : ''}
      const a = {width:11,height:11,data:new Uint8Array(485).subarray(1)}
      const b = {...a, data:new Uint8ClampedArray(484).fill(255)}
      const ref = prepare(a)
      const batch = ref.compareMany([a,b])
      if (!(batch instanceof Float64Array) || batch[0] !== 1 || batch[1] !== ssim(a,b)
          || Math.abs(ref.compare(b) - 1/10001) > 1e-10) throw Error('Score')
      ref.dispose()
    `
    fs.writeFileSync(join(cwd,'check.mjs'),code)
    run(process.execPath,['check.mjs'],cwd)
    const typecheck = `
      import {ssim, prepare, type Image${web ? ', init' : ''}} from '${info.name}'
      ${web ? 'await init(new Uint8Array(0))' : ''}
      const a: Image = {width:11,height:11,data:new Uint8ClampedArray(484)}
      const ref = prepare(a)
      const single: number = ssim(a,a) + ref.compare(a)
      const batch: Float64Array = ref.compareMany([a])
      // @ts-expect-error RGBA8 only
      ref.compare({...a, data:new Float32Array(484)})
      ref.dispose()
    `
    fs.writeFileSync(join(cwd,'check.mts'),typecheck)
    run(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--noEmit','--strict',
      '--target','es2022','--module','nodenext','check.mts'],cwd)
    data.smokeTest = true
    data.typesChecked = true
  }
  results[key] = data
}
try {
  checkPackage('reference','node_modules/ssim.js')
  checkPackage('node','../node',available)
  checkPackage('wasm','../wasm',['ssim.wasm'])
  for (const target of ['node','wasm']) {
    assert(results[target].packed < results.reference.packed)
    assert(results[target].installed < results.reference.installed)
  }
  fs.mkdirSync('../results',{recursive:true})
  fs.writeFileSync('../results/packages.json', JSON.stringify(results,null,2)+'\n')
  for (const {package:name, packed, installed, requiredBytes} of [results.reference,results.node,results.wasm])
    console.log(name, packed, installed, requiredBytes)
} finally { fs.rmSync(temp,{recursive:true,force:true}) }
