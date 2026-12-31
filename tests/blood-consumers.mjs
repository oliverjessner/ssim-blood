// Build two independent applications from a frozen source distribution.
// The only Git remote is a temporary, local, bare repository.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {brotliCompressSync, gzipSync} from 'node:zlib'

const root = fileURLToPath(new URL('../', import.meta.url))
const tools = createRequire(join(root, 'bench/package.json'))
const {ssim} = tools('ssim.js')
const reference = tools('ssim.js/package.json').version
assert.equal(reference, '5.0.1')
const image = (step, offset) => ({
  width: 11, height: 11, data: Uint8Array.from({length: 484}, (_, i) => (step * i + offset) % 256)
})
const black = image(0, 0), white = image(0, 255), a = image(37, 11), b = image(23, 73)
const expected = [[black, white], [black, black], [a, b], [black, b]].map(([x, y]) => ssim(x, y).mssim)

const tmp = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'ssim-blood-consumer-')))
const pathApp = join(tmp, 'path')
const library = join(pathApp, 'rust/blood')
const gitApp = join(tmp, 'git')
const remote = join(tmp, 'fixture.git')
const blood = process.env.BLOOD || 'blood'
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0',
  BLOOD_PKG_CACHE: join(tmp, 'cache'), BLOOD_TOOLCHAIN_AUTO: '0', BLOOD_OFFLINE: '1'
}
const run = (cwd, tool, args, options = {}) =>
  execFileSync(tool, args, {cwd, env, encoding: 'utf8', ...options}).trim()
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const sources = ['LICENSE', 'api.blood', 'kernel.blood', 'package.blood', 'tests.blood']
const name = 'ssim-0.1.0'
const archive = join(root, '.local/packages', name + '.tar.gz')

// USTAR records use fixed file order, mode, owner and mtime independent of
// checkout metadata. No timestamps, build outputs or host paths are included.
function pack() {
  const source = join(root, 'rust/blood')
  const tar = () => execFileSync('python3', ['-c', `
import io, pathlib, sys, tarfile
with tarfile.open(fileobj=sys.stdout.buffer, mode="w|", format=tarfile.USTAR_FORMAT) as tar:
    for path in sys.argv[2:]:
        data = pathlib.Path(path).read_bytes()
        info = tarfile.TarInfo(sys.argv[1] + "/" + path)
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
`, name, ...sources], {cwd: source})
  const raw = tar()
  const compressed = gzipSync(raw)
  assert.deepEqual(compressed, gzipSync(tar()), 'Non-reproducible source archive')
  fs.mkdirSync(join(root, '.local/packages'), {recursive: true})
  fs.writeFileSync(archive, compressed)
  fs.mkdirSync(library, {recursive: true})
  run(library, 'tar', ['-xzf', archive, '--strip-components', '1'])
  assert.deepEqual(fs.readdirSync(library).sort(), sources)
  assert.deepEqual(fs.readFileSync(join(library, 'LICENSE')), fs.readFileSync(join(root, 'LICENSE')))
  const files = {}
  for (const file of sources) {
    const bytes = fs.readFileSync(join(library, file))
    assert.deepEqual(bytes, fs.readFileSync(join(source, file)))
    files[file] = {bytes: bytes.length, sha256: sha256(bytes)}
  }
  const manifest = fs.readFileSync(join(library, 'package.blood'), 'utf8')
  assert.match(manifest, /name:\s*"ssim"/)
  assert.match(manifest, /version:\s*"0\.1\.0"/)
  assert.match(manifest, /caps:\s*\[\s*\]/)
  assert.doesNotMatch(manifest, /\b(deps|test_deps|ffi|grants)\s*:/)
  return {file: name + '.tar.gz', sha256: sha256(compressed), files,
    sourceBytes: Object.values(files).reduce((n, file) => n + file.bytes, 0),
    tarBytes: raw.length, gzip: compressed.length, brotli: brotliCompressSync(raw).length,
    reproducible: true, dependencies: 0}
}

function fixture() {
  // Seed the bare fixture from the very files extracted above. No working
  // tree, user configuration, hooks or checkout history are required.
  run(tmp, 'git', ['init', '--bare', '--initial-branch=main', '--object-format=sha1', remote])
  const message = 'SSIM consumer fixture'
  const chunks = [Buffer.from('commit refs/heads/main\n' +
    'committer SSIM Tests <fixture@example.invalid> 946684800 +0000\n' +
    'data ' + message.length + '\n' + message + '\n')]
  for (const file of sources) {
    const data = fs.readFileSync(join(library, file))
    chunks.push(Buffer.from('M 100644 inline rust/blood/' + file + '\ndata ' + data.length + '\n'), data, Buffer.from('\n'))
  }
  chunks.push(Buffer.from('\ndone\n'))
  run(remote, 'git', ['fast-import', '--quiet'], {input: Buffer.concat(chunks)})
  const revision = run(remote, 'git', ['rev-parse', '--verify', 'refs/heads/main'])
  assert.match(revision, /^[0-9a-f]{40}$/)
  return revision
}

function consumer(cwd, revision) {
  const example = join(root, 'examples/blood')
  fs.mkdirSync(cwd, {recursive: true})
  fs.copyFileSync(join(example, 'main.blood'), join(cwd, 'main.blood'))
  let manifest = fs.readFileSync(join(example, 'package.blood'), 'utf8')
  if (revision) {
    manifest = manifest.replace(/\.Path\s*\{[^}]*\}/,
      `.Git { url: "${pathToFileURL(remote).href}", rev: "${revision}", path: "rust/blood" }`)
    assert(manifest.includes(revision))
  }
  fs.writeFileSync(join(cwd, 'package.blood'), manifest)
  if (revision) {
    // Populate the empty cache from file:// once, then remove the remote
    // from reach. All following checks must use the lockfile offline.
    const localFetch = {...env}
    delete localFetch.BLOOD_OFFLINE
    run(cwd, blood, ['pkg', 'lock'], {env: localFetch})
    assert(fs.readFileSync(join(cwd, 'package.lock'), 'utf8').includes(revision))
    fs.renameSync(remote, remote + '.offline')
  } else {
    fs.writeFileSync(join(pathApp, 'workspace.blood'), 'Workspace { members: ["rust/blood", "examples/blood"] }\n')
    run(pathApp, blood, ['pkg', 'lock', '--offline'])
    run(pathApp, blood, ['--frozen', 'test', 'ssim'])
  }
  const binary = join(cwd, 'example')
  run(cwd, blood, ['--frozen', 'check', '--all-errors'])
  run(cwd, blood, ['--frozen', 'build', 'consumer.main', '--release', '--opt', '3', '-o', binary])
  const scores = run(cwd, binary, []).split(/\s+/).map(Number)
  assert.equal(scores.length, expected.length)
  scores.forEach((v, i) => assert(Number.isFinite(v) && Math.abs(v - expected[i]) <= 1e-10,
    'Score ' + i + ': ' + v + ' vs ' + expected[i]))
  return scores
}

function verifyConsumers(packed) {
  const compiler = run(tmp, blood, ['--version'])
  assert.match(compiler, /^blood 0\.0\.28\b/)
  const revision = fixture()
  const scores = consumer(join(pathApp, 'examples/blood'))
  const gitScores = consumer(gitApp, revision)
  assert.deepEqual(scores, gitScores)
  assert.equal(sha256(fs.readFileSync(archive)), packed.sha256)
  const errors = [scores, gitScores].flatMap(xs => xs.map((v, i) => Math.abs(v - expected[i])))
  const result = {platform: process.platform, arch: process.arch, compiler, archive: packed,
    git: {protocol: 'file', revision, path: 'rust/blood', locked: true}, frozen: true,
    reference, expected, scores, gitScores, maxError: Math.max(...errors),
    bitIdentical: errors.filter(error => error === 0).length, total: errors.length}
  fs.mkdirSync(join(root, 'results'), {recursive: true})
  fs.writeFileSync(join(root, 'results/blood-consumers.json'), JSON.stringify(result, null, 2) + '\n')
  console.log(result)
}

try {
  const packed = pack()
  if (process.argv.includes('--pack-only')) console.log(archive, packed.sha256)
  else verifyConsumers(packed)
} finally {
  fs.rmSync(tmp, {recursive: true, force: true})
}
