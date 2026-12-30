// Run independent clients outside the checkout against the actual crate archive.
// Reuse dependency builds, but force Cargo to resolve the library from the
// unpacked package in a fresh directory on every test.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {basename, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(new URL('../bench/package.json', import.meta.url))
const {ssim} = require('ssim.js')
const reference = JSON.parse(readFileSync(join(root, 'bench/node_modules/ssim.js/package.json'))).version
assert.equal(reference, '5.0.1')
const archive = join(root, 'rust/target/package/ssim-blood-0.1.0.crate')
const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const image = value => ({width: 11, height: 11,
  data: Uint8Array.from({length: 11 * 11 * 4}, (_, i) => value(i))})
const black = image(() => 0)
const white = image(() => 255)
const ramp1 = image(i => i * 37 + 11)
const ramp2 = image(i => i * 23 + 73)
const expected = [[black, white], [black, black], [ramp1, ramp2], [black, ramp2]]
  .map(([a, b]) => ssim(a, b).mssim)

const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ssim-consumers-')))
const library = join(tmp, 'rust')
let desktopScores
function verify(scores, name) {
  assert.equal(scores.length, expected.length)
  scores.forEach((v, i) => assert(Number.isFinite(v) && Math.abs(v - expected[i]) <= 1e-10,
    name + ' score ' + i + ' differs from ssim.js'))
}

function consumer(name) {
  const source = join(root, 'examples', name)
  const cwd = join(tmp, 'examples', name)
  cpSync(source, cwd, {recursive: true, filter: path => !['target', 'gen'].includes(basename(path))})
  const cargo = (...args) => execFileSync('cargo', [args[0], '--locked', '--offline', ...args.slice(1)], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
    env: {...process.env, CARGO_TARGET_DIR: join(source, 'target'), BLOOD_OFFLINE: '1'}
  }).trim()
  const tree = cargo('tree', '--prefix', 'none', '--format', '{p}', '--edges', 'normal,build,dev').split('\n')
  assert(tree.includes('ssim-blood v0.1.0 (' + library + ')'), 'wrong library source')
  if (name === 'rust') assert.equal(tree.length, 2, 'unexpected dependency')
  const scores = JSON.parse(cargo('run', '--quiet'))
  verify(scores, name)
  if (name === 'tauri') {
    assert(tree.includes('tauri v2.13.1'))
    cargo('build', '--features', 'desktop', '--quiet')
    if (process.env.SSIM_DESKTOP_SMOKE === '1') {
      const binary = join(source, 'target/debug/ssim-tauri-example')
      const stdout = execFileSync(binary, [], {cwd, encoding: 'utf8', timeout: 30000, killSignal: 'SIGKILL'})
      const response = stdout.match(/^SSIM-DESKTOP=(.+)$/m)
      assert(response, 'missing webview response')
      desktopScores = JSON.parse(response[1])
      verify(desktopScores, 'WRY')
    }
  }
  return scores
}

try {
  const crateSha256 = sha256(archive)
  mkdirSync(library)
  execFileSync('tar', ['-xzf', archive, '--strip-components', '1', '-C', library])
  const rust = consumer('rust')
  const tauri = consumer('tauri')
  assert.equal(sha256(archive), crateSha256, 'crate changed during verification')
  const errors = [rust, tauri, desktopScores ?? []]
    .flatMap(scores => scores.map((value, i) => Math.abs(value - expected[i])))
  const result = {platform: process.platform, arch: process.arch,
    rustc: execFileSync('rustc', ['--version'], {encoding: 'utf8'}).trim(),
    crate: basename(archive), crateSha256, externalRustDependencies: 0,
    tauriVersion: '2.13.1', desktopBuild: true, invocation: 'compare_batch via Tauri test IPC',
    reference, expected, rust, tauri, desktopScores, maxError: Math.max(...errors),
    bitIdentical: errors.filter(error => error === 0).length, total: errors.length}
  mkdirSync(join(root, 'results'), {recursive: true})
  writeFileSync(join(root, 'results/rust-consumers.json'), JSON.stringify(result, null, 2) + '\n')
  console.log(result)
} finally {
  rmSync(tmp, {recursive: true, force: true})
}
