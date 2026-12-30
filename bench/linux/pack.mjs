// Stage an actual offline npm installation for the diskless x64 guest.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import {join, resolve} from 'node:path'

const kind = process.argv[2]
assert(['node', 'wasm'].includes(kind))
const work = resolve('.local/linux')
const guest = kind === 'node' ? 'root' : 'extended-root'
const temp = fs.mkdtempSync(join(work, 'install-'))
const npm = (...args) => execFileSync('npm', [...args, '--ignore-scripts', '--no-fund',
  '--no-audit', '--offline', '--cache', join(work, 'npm-cache')], {cwd: temp, encoding: 'utf8'})
try {
  const src = join(temp, 'src')
  fs.mkdirSync(src)
  const {name, files} = JSON.parse(fs.readFileSync(join(kind, 'package.json')))
  for (const file of [...files, 'README.md', 'package.json']) {
    let path = join(kind, file)
    if (file === 'linux-x64.node') path = join(work, 'opt-s', file)
    if (file === 'api.js') path = 'scripts/api.js'
    if (file === 'darwin-arm64.node' && !fs.existsSync(path)) continue
    fs.copyFileSync(path, join(src, file))
  }
  const [info] = JSON.parse(npm('pack', '--json', src))
  const archive = join(temp, info.filename)
  fs.writeFileSync(join(temp, 'package.json'), '{"private":true}')
  npm('install', '--os=linux', '--cpu=x64', archive)
  const {packages} = JSON.parse(fs.readFileSync(join(temp, 'package-lock.json')))
  assert.deepEqual(Object.keys(packages).sort(), ['', 'node_modules/' + name])
  const installed = join(temp, 'node_modules', name)
  const dest = join(work, guest, 'bench/node_modules', name)
  fs.cpSync(installed, dest, {recursive: true})
  for (const {path} of info.files)
    assert.deepEqual(fs.readFileSync(join(dest, path)), fs.readFileSync(join(src, path)))
  fs.copyFileSync(archive, join(work, kind + '.tgz'))
} finally {
  fs.rmSync(temp, {recursive: true, force: true})
}
