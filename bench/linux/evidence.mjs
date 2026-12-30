import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const root = new URL('../../', import.meta.url);
const extended = process.argv[2] === 'extended';
const prefix = extended ? 'extended-' : '';
const guest = prefix + 'root/';
const packages = guest + 'bench/node_modules/@oliverj/';
const read = file => readFileSync(new URL('.local/linux/' + file, root));
const digest = file => createHash('sha256').update(read(file)).digest('hex');
function boot(cpu) {
  const log = read(prefix + cpu + '.log').toString();
  assert.match(log, /^SSIM-STATUS=0$/m);
  const result = JSON.parse(log.match(/^SSIM-RESULT=(.+)$/m)[1]);
  assert.equal(result.platform, 'linux');
  assert.equal(result.arch, 'x64');
  return {cpu, ...result};
}
const positive = boot('max');
const negative = boot('max,-avx2');
assert.equal(positive.avx2, true);
assert.equal(negative.avx2, false);
assert.equal(negative.rejectedWithoutAVX2, true);
const {opt, checks} = positive.variants[0];
assert.equal(opt, 's');
assert.equal(checks.length, 6);
const errors = checks.map(({actual, expected}) => Math.abs(actual - expected));
assert(errors.every(x => Number.isFinite(x) && x <= 1e-10));
const artifactSha256 = Object.fromEntries(['index.js', 'api.js', 'linux-x64.node'].map(name =>
  [name, digest(packages + 'ssim-blood/' + name)]));
artifactSha256['node.tgz'] = digest('node.tgz');
assert.equal(artifactSha256['linux-x64.node'], digest('opt-s/linux-x64.node'));
assert.equal(artifactSha256['linux-x64.node'], digest(guest + 'node/linux-x64.node'));
const assembly = read('opt-s/assembly.txt').toString();
const instructions = Object.fromEntries(['vpmulld', 'vaddpd', 'vmulpd'].map(name =>
  [name, assembly.split('\t' + name + '\t').length - 1]));
const dynamic = read('opt-s/dynamic.txt').toString();
const version = JSON.parse(read(guest + 'bench/node_modules/ssim.js/package.json')).version;
assert.equal(version, '5.0.1');
const data = {
  scope: 'Emulated Linux x64 Node-API smoke test only, without timings',
  emulator: execFileSync('qemu-system-x86_64', ['--version'], {encoding: 'utf8'}).split('\n')[0],
  reference: 'ssim.js@' + version,
  blood: '0.0.28', cpu: 'x86-64-v3', opt, lto: 'off',
  artifactSha256, addonBytes: read('opt-s/linux-x64.node').length,
  glibcImports: [...new Set(dynamic.match(/GLIBC_[\d.]+/g))],
  instructions, positive, negative, maxAbsError: Math.max(...errors),
  bitExact: checks.filter(c => Object.is(c.actual, c.expected)).length,
  nonFinite: errors.filter(x => !Number.isFinite(x)).length,
};
if (extended) {
  data.scope = 'Emulated Linux x64 Node-API, cross-built Blood and Rust consumers and Wasm in Node. No timings, guest Cargo, Tauri or browser execution.';
  data.rustc = read('cross/compiler.txt').toString().trim();
  assert.match(negative.rustRefusal, /UnsupportedCpu/);
  for (const name of ['ssim.wasm', 'api.js', 'index.js'])
    data.artifactSha256['wasm/' + name] = digest(packages + 'ssim-wasm/' + name);
  for (const name of ['bin/check-rust', 'bin/rust-example', 'bin/blood-example'])
    data.artifactSha256[name] = digest(guest + name);
  data.artifactSha256['wasm.tgz'] = digest('wasm.tgz');
  data.artifactSha256['ssim-blood.crate'] = digest('cross/ssim-blood.crate');
  data.artifactSha256['ssim.tar.gz'] = digest('cross/ssim.tar.gz');
  const rows = positive.extra.checks;
  assert.equal(rows.length, checks.length);
  data.additional = {};
  for (const key of ['rust', 'wasm']) {
    const errors = rows.map((row, i) => {
      assert.equal(row.expected, checks[i].expected);
      assert(Number.isFinite(row[key]));
      return Math.abs(row.expected - row[key]);
    });
    assert(Math.max(...errors) <= 1e-10);
    data.additional[key] = {bitExact: errors.filter(x => x === 0).length,
      maxAbsError: Math.max(...errors), nonFinite: 0};
  }
}
const consumers = positive.consumers;
data.parity = {};
for (const name of extended ? ['node', 'blood', 'rust', 'wasm'] : ['node']) {
  assert.equal(consumers[name].length, 4);
  const errors = consumers[name].map((v, i) => Math.abs(v - consumers.expected[i]));
  assert(errors.every(x => Number.isFinite(x) && x <= 1e-10));
  data.parity[name] = {bitExact: errors.filter(x => x === 0).length,
    maxAbsError: Math.max(...errors), nonFinite: 0};
}
const path = extended ? 'results/linux-extended.json' : 'results/linux.json';
mkdirSync(new URL('results/', root), {recursive: true});
writeFileSync(new URL(path, root), JSON.stringify(data, null, 2) + '\n');
