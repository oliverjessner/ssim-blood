// Exercise the examples in fresh projects outside the repository. Tooling
// and the reference implementation are confined to the private bench tree.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const local = join(root, '.local')
const browsers = join(local, 'consumer-browsers')
if (fs.existsSync(browsers)) process.env.PLAYWRIGHT_BROWSERS_PATH ??= browsers
const tools = createRequire(join(root, 'bench/package.json'))
const {chromium, firefox, webkit} = tools('playwright')
const {ssim} = tools('ssim.js')
const oracle = tools('ssim.js/package.json').version
assert.equal(oracle, '5.0.1')
const json = path => JSON.parse(fs.readFileSync(path))
const report = join(root, 'results/packages.json')
const archives = fs.existsSync(report) ? json(report) : {}
const project = fs.mkdtempSync(join(tmpdir(), 'ssim-js-consumers-'))
const tolerance = 1e-10
const image = (step, offset) => ({
  width: 11, height: 11, data: Uint8Array.from({length: 484}, (_, i) => (step * i + offset) % 256)
})
const black = image(0, 0), white = image(0, 255), a = image(37, 11), b = image(23, 73)
const expected = [[black, white], [black, black], [a, b], [black, b]].map(([x, y]) => ssim(x, y).mssim)
const result = {
  platform: process.platform, arch: process.arch, playwright: tools('playwright/package.json').version,
  oracle: 'ssim.js@' + oracle, expected, tolerance, packages: {}, browsers: {}
}

function install(example, key) {
  const cwd = join(project, example)
  const src = join(root, 'examples', example)
  const name = key === 'node' ? '@oliverj/ssim-blood' : '@oliverj/ssim-wasm'
  const prefix = name.slice(1).replace('/', '-') + '-'
  const candidates = fs.readdirSync(join(local, 'packages'))
    .filter(f => f.startsWith(prefix) && f.endsWith('.tgz'))
  if (!archives[key]) assert.equal(candidates.length, 1, 'Expected one tarball for ' + name)
  const file = archives[key] ? prefix + archives[key].version + '.tgz' : candidates[0]
  const tarball = join(local, 'packages', file)
  const sha256 = createHash('sha256').update(fs.readFileSync(tarball)).digest('hex')
  if (archives[key]) assert.equal(sha256, archives[key].sha256)
  fs.mkdirSync(cwd)
  for (const f of fs.readdirSync(src)) {
    if (f === 'package.json' || /\.(mjs|html)$/.test(f)) fs.copyFileSync(join(src, f), join(cwd, f))
  }
  execFileSync('npm', ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund',
    '--cache', join(cwd, '.cache'), tarball], {cwd})
  const {packages} = json(join(cwd, 'package-lock.json'))
  assert.deepEqual(Object.keys(packages).sort(), ['', 'node_modules/' + name])
  assert.equal(file, prefix + packages['node_modules/' + name].version + '.tgz')
  result.packages[key] = {file, sha256, offline: true, scripts: false, transitiveDependencies: 0}
  return cwd
}

function verify(scores) {
  assert.equal(scores.length, expected.length)
  const errors = scores.map((value, i) => {
    assert.ok(Number.isFinite(value) && Math.abs(value - expected[i]) <= tolerance)
    return Math.abs(value - expected[i])
  })
  return {scores, maxError: Math.max(...errors), bitExact: scores.filter((v, i) => Object.is(v, expected[i])).length}
}

// This function runs unmodified in both the temporary Node consumer and
// each browser. It may only reference globals available to those runtimes.
async function probe(specifier) {
  const {ssim, prepare} = await import(specifier)
  const data = new Uint8Array(487).subarray(3)
  const source = {width: 11, height: 11, data}
  const copy = {...source, data: data.slice()}
  const candidate = {...source, data: new Uint8ClampedArray(485).subarray(1).fill(255)}
  const alpha = {...source, data: data.map((_, i) => i % 4 === 3 ? 255 : 0)}
  const ref = prepare(source)
  data.fill(255)
  const large = {width: 901, height: 903, data: new Uint8Array(901 * 903 * 4).fill(73)}
  const largeScore = ssim(large, large)
  const batch = ref.compareMany([candidate, alpha, copy, candidate])
  if (!(batch instanceof Float64Array) || batch.length !== 4 || batch[0] !== ref.compare(candidate)
      || batch[1] !== 1 || batch[2] !== 1 || batch[3] !== batch[0] || largeScore !== 1)
    throw Error('Invalid batch or modified reference')
  let rejected = 0
  for (const bad of [{...copy, width: 10}, {...copy, data: data.subarray(1)}, {...copy, data: new Int8Array(484)}]) {
    try { ref.compare(bad) } catch { rejected++ }
  }
  ref.dispose()
  ref.dispose()
  try { ref.compare(copy) } catch { rejected++ }
  try { ref.compareMany([]) } catch { rejected++ }
  if (rejected !== 5) throw Error('Invalid or disposed input accepted')
  return {batch: [...batch], largeScore, rejected}
}

function checkNode(cwd) {
  const run = args => JSON.parse(execFileSync(process.execPath, args, {cwd}))
  const scores = run(['index.mjs'])
  const checks = run(['--input-type=module', '--eval',
    `console.log(JSON.stringify(await (${probe})('@oliverj/ssim-blood')))`])
  assert.equal(checks.batch[0], scores[0])
  return {version: process.version, ...verify(scores), checks}
}

async function checkBrowser(type, origin) {
  const executablePath = process.env[type.name().toUpperCase() + '_PATH']
  const browser = await type.launch({executablePath, timeout: 30000})
  try {
    const context = await browser.newContext({serviceWorkers: 'block'})
    const requests = [], blocked = [], errors = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) {
        blocked.push(url.href)
        return route.abort()
      }
      requests.push(url.pathname)
      return route.continue()
    })
    await context.routeWebSocket('**/*', socket => {
      blocked.push(socket.url())
      return socket.close()
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin)
    await page.waitForFunction(() => document.querySelector('output').textContent.length > 0)
    const scores = JSON.parse(await page.locator('output').textContent())
    assert.equal(requests.filter(path => path === '/package/ssim.wasm').length, 1)
    // The complete public API must keep working after loss of connectivity.
    const initialRequests = requests.length
    await context.setOffline(true)
    const checks = await page.evaluate(probe, '@oliverj/ssim-wasm')
    assert.equal(checks.batch[0], scores[0])
    assert.equal(requests.length, initialRequests)
    assert.deepEqual(blocked, [])
    assert.deepEqual(errors, [])
    return {version: browser.version(), customExecutable: Boolean(executablePath), ...verify(scores), checks,
      loopbackRequests: requests, externalRequests: blocked.length, offlineProbe: true}
  } finally {
    await browser.close()
  }
}

let server
try {
  result.node = checkNode(install('node', 'node'))
  const site = install('browser', 'wasm')
  const {serve} = await import(pathToFileURL(join(site, 'serve.mjs')))
  server = await serve()
  const origin = 'http://127.0.0.1:' + server.address().port
  for (const [name, type] of Object.entries({chromium, firefox, webkit})) {
    console.log('Checking', name)
    result.browsers[name] = await checkBrowser(type, origin)
  }
  fs.writeFileSync(join(root, 'results/js-consumers.json'), JSON.stringify(result, null, 2) + '\n')
  console.table(Object.fromEntries(Object.entries({node: result.node, ...result.browsers})
    .map(([name, {version, maxError, bitExact}]) => [name, {version, maxError, bitExact}])))
} finally {
  server?.close()
  fs.rmSync(project, {recursive: true, force: true})
}
