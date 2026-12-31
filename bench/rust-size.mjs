// Check the unpacked crate offline. Both stripped hosts compile the same source.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {brotliCompressSync, gzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = mkdtempSync(resolve(tmpdir(), 'ssim-rust-'));
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, {
  encoding: 'utf8', cwd, stdio: ['ignore', 'pipe', 'inherit'],
  env: {...process.env, CARGO_NET_OFFLINE: 'true', BLOOD_OFFLINE: '1'}
}).trim();
const size = path => statSync(path).size;
function compressed(path) {
  const contents = readFileSync(path);
  return {gzip: gzipSync(contents).length, brotli: brotliCompressSync(contents).length};
}
try {
  const name = 'ssim-blood-0.1.0';
  const unpacked = resolve(dir, name);
  const target = resolve(dir, 'target');
  const archive = resolve(root, 'rust/target/package', name + '.crate');
  run('cargo', ['package', '--manifest-path', 'rust/Cargo.toml', '--target-dir', 'rust/target',
    '--offline', '--allow-dirty']);
  const files = run('tar', ['-tzf', archive]).split('\n').map(path => {
    assert(path.startsWith(name + '/'));
    return path.slice(name.length + 1);
  }).sort();
  const required = ['Cargo.toml', 'Cargo.toml.orig', 'Cargo.lock', 'LICENSE', 'README.md', 'build.rs',
    'workspace.blood', 'blood/kernel.blood', 'blood/api.blood', 'blood/tests.blood',
    'blood/package.blood', 'ffi/package.blood', 'ffi/adapter.blood', 'src/lib.rs', 'tests/api.rs'];
  assert.deepEqual(files.filter(path => path !== '.cargo_vcs_info.json'), required.sort());
  run('tar', ['-xzf', archive, '-C', dir]);
  assert.deepEqual(readFileSync(resolve(unpacked, 'LICENSE')), readFileSync(resolve(root, 'LICENSE')));
  assert.match(readFileSync(resolve(unpacked, 'Cargo.toml'), 'utf8'), /^license = "MIT"$/m);
  const tree = run('cargo', ['tree', '--offline', '--locked', '--target', 'all',
    '--edges', 'all', '--format', '{p}'], unpacked);
  assert.match(tree, /^ssim-blood v0\.1\.0 \([^\n]*\)$/);
  run('cargo', ['test', '--offline', '--locked', '--release', '--target-dir', target], unpacked);
  run('cargo', ['build', '--offline', '--locked', '--release', '--target-dir', target], unpacked);

  const flags = ['--edition=2021', '-Copt-level=3', '-Cstrip=symbols', '-Ccodegen-units=1'];
  const source = resolve(root, 'bench/rust/size.rs');
  const base = resolve(dir, 'base');
  const host = resolve(dir, 'host');
  run('rustc', [...flags, source, '-o', base]);
  run('rustc', [...flags, source, '--cfg', 'with_ssim', '--extern',
    'ssim_blood=' + resolve(target, 'release/libssim_blood.rlib'), '-o', host]);
  assert.equal(Number(run(base, [])), 255);
  const score = Number(run(host, []));
  assert(Math.abs(score - 0.0001 / 1.0001) <= 1e-10);
  const result = {
    rustc: run('rustc', ['--version']), platform: process.platform, arch: process.arch,
    crateBytes: size(archive), files, tree: tree.replace(/ \(.*\)$/, ' (<unpacked>)'),
    flags, baseBytes: size(base), hostBytes: size(host), deltaBytes: size(host) - size(base), score,
    compressed: {base: compressed(base), host: compressed(host)}
  };
  mkdirSync(resolve(root, 'results'), {recursive: true});
  writeFileSync(resolve(root, 'results/rust-size.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(result);
} finally {
  rmSync(dir, {recursive: true, force: true});
}
