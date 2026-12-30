import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cpSync, mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {ssim} from 'ssim.js';
import {nativeSeries} from './rust.mjs';

// Keep the measurement executable independent from the product workspace,
// Rust's build script, the FFI adapter, and all JS bindings.
const cwd = resolve('../.local/series-blood');
const compiler = process.env.BLOOD || 'blood';
const env = {...process.env, BLOOD_OFFLINE: '1',
  BLOOD_CPU: process.arch === 'arm64' ? 'apple-m1' : 'x86-64-v3'};
const version = execFileSync(compiler, ['--version'], {encoding:'utf8', env}).trim();
assert.match(version, /^blood 0\.0\.28( |$)/);
mkdirSync(cwd, {recursive:true});
cpSync('../rust/blood', join(cwd,'ssim'), {recursive:true});
cpSync('blood', join(cwd,'host'), {recursive:true});
writeFileSync(join(cwd, 'workspace.blood'), 'Workspace { members: ["ssim", "host"] }\n');
const probe = process.argv.includes('--calls');
const exe = join(cwd, probe ? 'calls' : 'series');
execFileSync(compiler, ['check', '--all-errors'], {cwd, env, stdio:'inherit'});
execFileSync(compiler, ['build', probe ? 'series.calls.main' : 'series.main', '--release', '--opt', 's', '--offline', '-o', exe],
  {cwd, env, stdio:'inherit'});

if (probe) {
  console.log('Built', exe);
} else if (process.argv.includes('--smoke')) {
  const pixels = n => ({width:13, height:11, data:Uint8Array.from({length:13*11*4}, (_, i) => i * n)});
  const a = pixels(15), b = pixels(9);
  writeFileSync(join(cwd,'a.rgba'), a.data);
  writeFileSync(join(cwd,'b.rgba'), b.data);
  const input = ['13 11 3', 'a.rgba', 'b.rgba', 'a.rgba', 'prepared 1 0', 'pairwise 0 1',
    'begin-hot', 'hot 0', 'end-hot', 'prepare', 'end',
    '13 11 2', 'a.rgba', 'b.rgba', 'verify', ''].join('\n');
  const rows = execFileSync(exe, [], {cwd, input, encoding:'utf8'}).trim().split('\n').map(s => JSON.parse(s));
  const expected = ssim(a, b).mssim;
  assert.equal(rows.length, 6);
  assert.equal(rows[5].length, 3);
  for (const [actual, oracle] of [[rows[0][5], [expected,1,1]], [rows[1][1],[1,expected]],
    [rows[2][1],[expected,1]], [rows[3][1],[expected]], [[rows[4][1]],[1]],
    ...rows[5].map(scores => [scores, [expected]])]) {
    assert.equal(actual.length, oracle.length);
    actual.forEach((score, i) => assert(Math.abs(score - oracle[i]) <= 1e-10));
  }
  console.log('Standalone Blood smoke passed');
} else {
  nativeSeries('blood', exe, version, 1_000_000); // now_ns() to milliseconds
}
