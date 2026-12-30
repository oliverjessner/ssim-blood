// Aggregate only results from independent installs. Recheck the archive
// identities so a stale consumer report cannot certify a different build.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {brotliCompressSync, gunzipSync, gzipSync} from 'node:zlib'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const read = name => JSON.parse(readFileSync('results/' + name + '.json'))
const js = read('js-consumers')
const blood = read('blood-consumers')
const rust = read('rust-consumers')
const crate = read('rust-size')
const pkg = read('packages')
const paths = {
  path: blood.scores, git: blood.gitScores, node: js.node.scores,
  chromium: js.browsers.chromium.scores, firefox: js.browsers.firefox.scores,
  webkit: js.browsers.webkit.scores, rust: rust.rust, tauri: rust.tauri
}
if (rust.desktopScores) paths.wry = rust.desktopScores
assert.equal(js.oracle, 'ssim.js@5.0.1')
assert.deepEqual(js.expected, rust.expected)
assert.deepEqual(js.expected, blood.expected)
for (const result of [js, rust, blood, crate]) {
  assert.equal(result.arch, process.arch)
  assert.equal(result.platform, process.platform)
}
assert.equal(js.expected.length, 4)
assert.equal(blood.archive.dependencies, 0)
assert.equal(rust.externalRustDependencies, 0)
assert(rust.desktopBuild && blood.frozen && blood.git.locked)
for (const browser of Object.values(js.browsers)) {
  assert.equal(browser.externalRequests, 0)
  assert(browser.offlineProbe)
}
const errors = {}
for (const [target, values] of Object.entries(paths)) {
  assert.equal(values.length, js.expected.length)
  const delta = values.map((value, i) => {
    assert(Number.isFinite(value))
    return Math.abs(value - js.expected[i])
  })
  errors[target] = Math.max(...delta)
  assert(errors[target] <= 1e-10, target + ' exceeded tolerance')
}
const sha = data => createHash('sha256').update(data).digest('hex')
const compression = data => ({
  bytes: data.length, gzip: gzipSync(data).length, brotli: brotliCompressSync(data).length
})
const archives = {}
function archive(key, path, digest, limit) {
  const packed = readFileSync(path)
  assert.equal(sha(packed), digest, 'Different archive for ' + key)
  assert(packed.length <= limit, key + ' archive budget exceeded')
  archives[key] = {sha256: digest, limit, packed: packed.length, tar: compression(gunzipSync(packed))}
}
archive('blood', '.local/packages/' + blood.archive.file, blood.archive.sha256, 6144)
archive('rust', 'rust/target/package/' + rust.crate, rust.crateSha256, 12288)
assert.equal(crate.crateBytes, archives.rust.packed)
assert(crate.deltaBytes > 0 && crate.deltaBytes <= 65536, 'Stripped Rust host budget exceeded')
const binaries = {}
for (const target of ['node', 'wasm']) {
  const installed = js.packages[target]
  const entry = pkg[target]
  assert.equal(entry.sha256, installed.sha256)
  assert.equal(entry.dependencies, 0)
  assert.equal(installed.transitiveDependencies, 0)
  assert(entry.smokeTest && entry.typesChecked && installed.offline && !installed.scripts)
  archive(target, '.local/packages/' + installed.file, installed.sha256, target === 'node' ? 49152 : 8192)
  assert.equal(archives[target].packed, entry.packed)
  for (const [file, info] of Object.entries(entry.artifacts)) {
    const bytes = readFileSync(target + '/' + file)
    assert.equal(sha(bytes), info.sha256)
    const limit = {'ssim.wasm': 4096, 'linux-x64.node': 40960, 'darwin-arm64.node': 65536}[file]
    assert(bytes.length <= limit, file + ' budget exceeded')
    binaries[file] = {limit, ...compression(bytes)}
  }
}
const result = {
  oracle: js.oracle, tolerance: 1e-10, fixture: '11x11 RGBA8 black, white and two byte ramps',
  expected: js.expected, paths, errors, maxError: Math.max(...Object.values(errors)),
  archives, binaries, node: process.version, zlib: process.versions.zlib
}
writeFileSync('results/parity.json', JSON.stringify(result, null, 2) + '\n')
console.table(errors)
console.table(binaries)
