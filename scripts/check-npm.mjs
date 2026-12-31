import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

const targets = process.argv.slice(2)
if (!targets.length) {
  console.error('The repository root is private. Preview both libraries with npm run publish:check.')
  console.error('To publish one library, use npm run publish:node or npm run publish:wasm.')
  process.exit(1)
}

// npm silently omits missing generated files, even when listed in package.json.
const packages = {
  node: ['@oliverj/ssim-blood', 'darwin-arm64.node', 'linux-x64.node'],
  wasm: ['@oliverj/ssim-wasm', 'ssim.wasm']
}
const license = readFileSync('LICENSE', 'utf8')
for (const target of targets) {
  const [name, ...binaries] = packages[target]
  const [archive] = JSON.parse(execFileSync('npm', [
    'pack', './' + target, '--dry-run', '--json', '--ignore-scripts', '--offline'
  ], {encoding: 'utf8'}))
  if (archive.name !== name) throw Error(`Expected ${name}, got ${archive.name}`)
  for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES', 'index.js', 'index.d.ts', 'api.js', ...binaries]) {
    if (!archive.files.some(entry => entry.path === file && entry.size > 0)) {
      throw Error(`${name} is missing ${file}. Check the package contents before publishing.`)
    }
  }
  const manifest = JSON.parse(readFileSync(target + '/package.json'))
  if (manifest.license !== 'MIT' || readFileSync(target + '/LICENSE', 'utf8') !== license) {
    throw Error(`${name} must include the project's MIT license.`)
  }
  const notices = readFileSync(target + '/THIRD-PARTY-NOTICES', 'utf8')
  if (!notices.includes('Copyright (c) 2026 Anomaly') || !notices.includes('Permission is hereby granted')) {
    throw Error(`${name} must include the Blood copyright and license.`)
  }
  if (!readFileSync(target + '/api.js').equals(readFileSync('scripts/api.js'))) {
    throw Error(`${target}/api.js is stale. Run npm run build before publishing.`)
  }
}
