import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {counts as lengths} from './suite.mjs';
import {manifestPath, resultsDir} from './paths.mjs';

const replay = process.argv.includes('--previous');
const smallWasm = process.argv.includes('--wasm-z');
const archive = resultsDir + 'previous/';
const root = replay ? archive : smallWasm ? resultsDir + 'wasm-z/' : resultsDir;
const save = (name, data) => writeFileSync(root + name, data + '\n');
const csv = (name, rows) => save(name + '.csv', rows.map(row => row.join(',')).join('\n'));
const manifest = readFileSync(replay ? archive + 'manifest.json' : manifestPath);
const sha = createHash('sha256').update(manifest).digest('hex');
const {images} = JSON.parse(manifest);
const counts = replay ? lengths.slice(0, -1) : lengths;
const selected = smallWasm ? ['browser'] : process.argv.slice(2).filter(host => host !== '--previous');
const hosts = selected.length ? selected : ['node', 'browser', 'rust', ...(replay ? [] : ['blood'])];
const methods = ['pairwise', 'prepared', 'hot'];
const ordered = xs => [...xs].sort((a, b) => a - b);
const median = xs => {
  const sorted = ordered(xs);
  return (sorted[Math.floor((xs.length - 1) / 2)] + sorted[Math.floor(xs.length / 2)]) / 2;
};
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const fmt = x => x == null ? '—' : x.toFixed(3);
const table = columns => '| ' + columns.join(' | ') + ' |';
const interval = ci => ci ? fmt(ci.ratio) + ' [' + fmt(ci.low) + ', ' + fmt(ci.high) + ']' : '—';

function summary(xs, count) {
  assert.equal(xs.length, 30);
  assert(xs.every(x => Number.isFinite(x) && x > 0));
  const p50 = median(xs);
  return {p50, p95: ordered(xs)[Math.ceil(xs.length * 0.95) - 1],
    mad: median(xs.map(x => Math.abs(x - p50))), rate: count * 1000 / p50};
}

// Each fresh process is one independent block. Estimate the geometric mean of
// the paired ratios; avoid treating adjacent rounds as independent replicates.
function paired(groups, numerator, denominator) {
  const blocks = groups.map(group =>
    mean(group.rounds.map(({ms}) => Math.log(ms[numerator] / ms[denominator]))));
  assert.equal(blocks.length, 3);
  const center = mean(blocks);
  const variance = blocks.reduce((sum, x) => sum + (x - center) ** 2, 0) / 2;
  const delta = 4.302652729911275 * Math.sqrt(variance / 3); // t(0.975, df=2)
  const low = Math.exp(center - delta), high = Math.exp(center + delta);
  return {ratio: Math.exp(center), low, high,
    verdict: low > 1 ? denominator : high < 1 ? numerator : 'inconclusive'};
}

function readRuns(host, dir = root, signature = sha) {
  const runs = [1, 2, 3].map(ordinal => {
    const data = JSON.parse(readFileSync(dir + host + '-' + ordinal + '.json'));
    assert.equal(data.host, host);
    assert.equal(data.process, ordinal);
    assert.equal(data.manifestSha256, signature, 'Fixture manifest changed');
    assert.equal(data.reference, '5.0.1');
    assert.equal(data.images.length, images.length);
    return data;
  });
  for (const key of ['cpu', 'platform', 'arch', 'version', 'reference'])
    assert(runs.every(r => r[key] === runs[0][key]), 'Mixed runs for ' + key);
  for (const run of runs) assert.deepEqual(run.artifactSha256, runs[0].artifactSha256, 'Mixed builds');
  for (const run of runs) assert.deepEqual(run.previousSha256, runs[0].previousSha256, 'Mixed prior builds');
  return runs;
}

function checkGroup(group, count, scores, names, verification) {
  assert.equal(group.count, count);
  assert.equal(group.rounds.length, 10);
  assert.equal(group.warmup.length, 5);
  for (const row of [...group.warmup, ...group.rounds]) {
    assert.deepEqual(ordered(row.seq), count === 1 ? [1] : Array.from({length: count}, (_, i) => i));
    assert.deepEqual([...row.order].sort(), names.filter(x => x !== 'hot').sort());
    for (const name of names) {
      assert(Number.isFinite(row.ms[name]) && row.ms[name] > 0);
      assert.equal(row.scores[name].length, count);
      for (const [j, value] of row.scores[name].entries()) {
        const expected = scores[row.seq[j]].js;
        const delta = Math.abs(value - expected);
        assert(Number.isFinite(value) && delta <= 1e-10);
        if (name !== 'js' && name !== 'previous') {
          verification.total++;
          if (Object.is(value, expected)) verification.exact++;
          verification.worst = Math.max(verification.worst, delta);
        }
      }
    }
  }
}

const timings = [['host', 'image', 'count', 'method', 'samples', 'p50_ms', 'p95_ms', 'mad_ms', 'variants_per_second']];
const ratios = [['host', 'image', 'count', 'numerator', 'denominator', 'geometric_mean', 'ci95_low', 'ci95_high', 'faster']];
const scores = [['host', 'image', 'codec', 'quality', 'bytes', 'ssim_js', 'blood', 'abs_error']];
const setup = [['host', 'process', 'image', 'workspace_bytes', 'input_copy_bytes', 'reserve_ms',
  'first_prepare_ms', 'first_compare_ms', 'repeat_prepare_p50_ms', 'host_peak_kib']];
const report = ['# Bulk comparison timings', '',
  'Each row covers one original and the indicated number of already decoded variants. Times are median milliseconds for the whole series. The prepared path includes one preparation per series. Hot throughput uses an existing reference. Browser times include copies into Wasm.', '',
  'See [timings](timings.csv) for p50, empirical p95, median absolute deviation and variants per second, [paired ratios](ratios.csv) for all comparisons, [setup](setup.csv) for storage and first calls, and [scores](scores.csv) for every file.', ''];
const thresholds = [];
const weber = [];
const canonical = new Map();
const oldManifest = !replay && existsSync(archive + 'manifest.json') && readFileSync(archive + 'manifest.json');
const oldImages = oldManifest && JSON.parse(oldManifest).images;
const history = [['host', 'image', 'count', 'method', 'previous_p50_ms', 'current_p50_ms', 'previous_over_current']];
const headToHead = [];
const requests = [['image', 'count', 'operation', 'samples', 'min_calls', 'max_calls', 'min_bytes', 'max_bytes']];
function allocationRange(id, count, operation, samples) {
  for (const pair of samples)
    assert(pair?.length === 2 && pair.every(n => Number.isSafeInteger(n) && n >= 0));
  const calls = samples.map(a => a[0]);
  const bytes = samples.map(a => a[1]);
  requests.push([id, count, operation, samples.length,
    Math.min(...calls), Math.max(...calls), Math.min(...bytes), Math.max(...bytes)]);
}
for (const host of hosts) {
  const runs = readRuns(host);
  const info = runs[0];
  const native = host === 'rust' || host === 'blood';
  const oldRuns = oldManifest && host !== 'blood' &&
    readRuns(host, archive, createHash('sha256').update(oldManifest).digest('hex'));
  if (info.previousSha256 && oldRuns && info.platform === oldRuns[0].platform && info.arch === oldRuns[0].arch)
    assert.deepEqual(info.previousSha256, oldRuns[0].artifactSha256, 'Unexpected previous implementation');
  report.push('## ' + host, '', [info.version, info.cpu, info.platform, info.arch, info.kernel].filter(Boolean).join(' · '), '');
  if (info.cold?.emptyProcessMs != null) {
    report.push('Launching a fresh, empty benchmark process took a median ' +
      fmt(median(runs.map(r => r.cold.emptyProcessMs))) + ' ms.', '');
  } else if (info.cold?.bloodImportMs != null) {
    const cold = key => fmt(median(runs.map(r => r.cold[key])));
    report.push('Median cold imports across three launches took ' + cold('jsImportMs') +
      ' ms for ssim.js and ' + cold('bloodImportMs') + ' ms for Blood.' +
      (host === 'browser' ? ' Fetching the Wasm bytes over loopback took ' + cold('wasmFetchMs') +
      ' ms and initialization took ' + cold('initMs') + ' ms.' : ''), '');
  }
  report.push('Peak RSS by process in KiB (' + (info.memory ?? 'host') + ') ' +
    runs.map(r => r.peakKiB ?? 'unavailable').join(' / ') + '. Values include fixtures and runtime overhead.', '',
    '| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |',
    '|---|---:|---:|---:|---:|---:|---:|---:|');
  let exact = 0, checks = 0, worst = 0;
  const verification = {total: 0, exact: 0, worst: 0};
  const crossovers = [];
  for (const [index, meta] of images.entries()) {
    const rows = runs.map(run => run.images[index]);
    const {id} = meta;
    const names = native ? [...methods] : ['js', ...methods];
    if (info.previousSha256 && (id === 'photo' || id === 'ui')) names.push('previous');
    const older = oldRuns && oldImages[index];
    const comparable = older && older.id === id && older.width === meta.width && older.height === meta.height &&
      older.original.rgbaSha256 === meta.original.rgbaSha256 &&
      older.variants.every((v, i) => v.rgbaSha256 === meta.variants[i].rgbaSha256) &&
      ['platform', 'arch', 'cpu', 'version'].every(key => info[key] === oldRuns[0][key]);
    const entries = [...meta.variants, meta.original];
    for (const [p, image] of rows.entries()) {
      assert.equal(image.id, id);
      assert.equal(image.width, meta.width);
      assert.equal(image.height, meta.height);
      assert.equal(image.scores.length, entries.length);
      for (const [i, {js, blood}] of image.scores.entries()) {
        const error = Math.abs(js - blood);
        assert(Number.isFinite(js) && Number.isFinite(blood) && error <= 1e-10);
        const key = entries[i].file;
        if (!canonical.has(key)) canonical.set(key, js);
        assert(Math.abs(canonical.get(key) - js) <= 1e-10, 'Reference score changed');
        checks++;
        if (Object.is(js, blood)) exact++;
        worst = Math.max(worst, error);
        if (p === 0) {
          const {codec, quality, bytes} = entries[i];
          scores.push([host, id, codec ?? 'original', quality ?? '', bytes, js, blood, error]);
        }
      }
      setup.push([host, p + 1, id, image.workspaceBytes, image.inputBytes ?? 0,
        image.reserveMs, image.firstPrepareMs, image.firstCompareMs,
        image.prepareMs?.length ? median(image.prepareMs) : '', runs[p].peakKiB]);
    }
    if (host === hosts[0]) {
      const eligible = entries.map((entry, i) => ({...entry, score: rows[0].scores[i].js}))
        .filter(entry => entry.score >= 0.98).sort((a, b) => a.bytes - b.bytes);
      const best = eligible[0];
      thresholds.push(table([id, best.codec ? best.codec + ' Q' + best.quality : 'original',
        best.bytes, best.score.toFixed(9)]));
    }
    if (rows[0].weber) {
      const stats = summary(rows.flatMap(r => r.weber.ms), 1);
      weber.push(table([host, id, rows[0].weber.score.toFixed(9), fmt(stats.p50), fmt(stats.p95)]));
    }
    if (host === 'blood') {
      allocationRange(id, 1, 'first_prepare', rows.map(row => row.allocations.prepare));
      allocationRange(id, 1, 'first_compare', rows.map(row => row.allocations.compare));
    }

    const cacheWins = [];
    for (const [g, count] of counts.entries()) {
      const groups = rows.map(r => r.groups[g]);
      groups.forEach((group, i) => checkGroup(group, count, rows[i].scores, names, verification));
      const stats = {};
      for (const name of names) {
        const xs = groups.flatMap(group => group.rounds.map(row => row.ms[name]));
        const s = stats[name] = summary(xs, count);
        timings.push([host, id, count, name, xs.length, s.p50, s.p95, s.mad, s.rate]);
        if (host === 'blood')
          allocationRange(id, count, name, groups.flatMap(group => group.rounds.map(r => r.allocations[name])));
        if (comparable && count <= older.variants.length && name !== 'previous') {
          const previous = oldRuns.map(run => run.images[index].groups[g]);
          const old = summary(previous.flatMap(group => group.rounds.map(r => r.ms[name])), count);
          history.push([host, id, count, name, old.p50, s.p50, old.p50 / s.p50]);
        }
      }
      function compare(a, b) {
        const ci = paired(groups, a, b);
        ratios.push([host, id, count, a, b, ci.ratio, ci.low, ci.high, ci.verdict]);
        return ci;
      }
      const cache = compare('pairwise', 'prepared');
      const js = stats.js && compare('js', 'prepared');
      if (stats.js) compare('js', 'pairwise');
      if (stats.previous) {
        const ratio = compare('previous', 'prepared');
        headToHead.push(table([host, id, count, fmt(stats.previous.p50), fmt(stats.prepared.p50),
          interval(ratio), ratio.verdict === 'prepared' ? 'current' : ratio.verdict]));
      }
      cacheWins.push(cache.low > 1);
      report.push(table([id, count, fmt(stats.js?.p50), fmt(stats.pairwise.p50),
        fmt(stats.prepared.p50), fmt(stats.hot.rate), interval(js), interval(cache)]));
    }
    const crossover = counts.find((count, i) => count > 1 && cacheWins.slice(i).every(Boolean));
    crossovers.push(id + ' ' + (crossover ?? 'inconclusive'));
  }
  report.push('', 'First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — ' + crossovers.join(', ') + '.', '',
    'Across the three independent score checks per file, ' + exact + '/' + checks +
    ' were bit-identical to ssim.js. Maximum absolute error was ' + worst + ' with zero invalid numbers.', '',
    'In the timed Blood paths, including warm-ups and hot comparisons, ' + verification.exact + '/' +
    verification.total + ' scores were bit-identical. Maximum absolute error was ' + verification.worst +
    ' with zero invalid numbers.', '');
}

if (requests.length > 1) {
  csv('blood-allocations', requests);
  report.push('The [standalone Blood heap counters](blood-allocations.csv) report allocation requests and cumulative bytes per operation on the calling thread. They include the result vector. The Blood workspace column uses the first preparation’s observed allocation bytes, including runtime overhead. The independent reservation probe creates a zero-filled Float64 vector of that size.', '');
}

if (headToHead.length) report.push('## Previous and current packages', '',
  'Both prepared paths ran on the same buffers in each randomized round. Each includes preparation, comparison and disposal. The previous loader and binary hashes are recorded in the raw results.', '',
  '| Host | Image | N | Previous ms | Current ms | Previous / current [95% CI] | Faster |',
  '|---|---|---:|---:|---:|---:|---|', ...headToHead, '');
if (history.length > 1) {
  csv('historical', history);
  report.push('The [historical comparison](historical.csv) covers earlier three-process medians for identical decoded inputs, host CPU and runtime version through 16 variants. Separate sessions are descriptive only. The earlier implementation had no standalone Blood integration.', '');
}

if (!replay && hosts.includes('rust') && existsSync(root + 'rust-before-1.json')) {
  const before = readRuns('rust-before');
  const current = readRuns('rust');
  for (const key of ['cpu', 'arch', 'platform','version']) assert.equal(before[0][key], current[0][key]);
  for (const run of before) {
    assert.equal(run.revision, 'd7a2a549f98e74f5a93553804ad50bb3cc285761');
    assert.equal(run.driverSha256, createHash('sha256').update(readFileSync('rust/src/bin/series.rs')).digest('hex'));
  }
  const rows = [['image', 'count', 'method', 'previous_p50_ms', 'previous_p95_ms',
    'previous_mad_ms', 'previous_variants_per_second', 'current_p50_ms', 'previous_over_current']];
  const verified = {total:0, exact:0, worst:0};
  for (const [i, image] of images.entries()) for (const [g, count] of counts.entries()) {
    const groups = before.map(r => r.images[i].groups[g]);
    groups.forEach((group, j) => checkGroup(group, count, current[j].images[i].scores, methods, verified));
    for (const method of methods) {
      const old = summary(groups.flatMap(group => group.rounds.map(r => r.ms[method])), count);
      const next = summary(current.flatMap(r => r.images[i].groups[g].rounds.map(row => row.ms[method])), count);
      rows.push([image.id, count, method, old.p50, old.p95, old.mad, old.rate, next.p50, old.p50 / next.p50]);
    }
  }
  csv('rust-before', rows);
  report.push('The [previous Rust library](rust-before.csv) from ' + before[0].revision +
    ' was rebuilt for 32 candidates with the same driver and ' + current[0].version +
    '. These are separate runs. Peak RSS for the earlier implementation was ' +
    before.map(r => r.peakKiB).join(' / ') + ' KiB. Maximum absolute error was ' + verified.worst + '.', '');
}

report.push('## Smallest tested file at SSIM ≥ 0.98', '',
  '| Image | File | Bytes | Gaussian SSIM |', '|---|---|---:|---:|', ...thresholds, '',
  'Selection includes the original and uses the default ssim.js score before rounding. A high score cannot guarantee visually lossless output.', '');
if (weber.length) report.push('## Separate Weber probe', '',
  'The legacy Weber profile uses different defaults. These JPEG Q85 results are excluded from Gaussian validation and speed comparisons.', '',
  '| Host | Image | Weber SSIM | p50 ms | p95 ms |', '|---|---|---:|---:|---:|', ...weber, '');
report.push('## Method', '',
  'Three fresh processes ran sequentially per host, each with five warm-up rounds and ten measured rounds per case. The single candidate is JPEG Q85. Larger groups take the first N manifest variants. Each round randomizes the main methods and uses one shared candidate permutation. Hot throughput is a separate measurement. Every score is checked within 1e-10 of the public default ssim.js 5.0.1 result.', '',
  'Ratios are geometric means of paired series times. The 95% Student t intervals use the three process means of log ratios as independent observations (two degrees of freedom). An interval touching 1 is inconclusive. These per-comparison intervals assume approximately normal process means. Three processes give limited precision. No intervals compare different hosts.', '',
  'Cold imports use fresh processes with no attempt to evict the filesystem cache. Browser imports include transfer over loopback. The setup table separates raw storage reservation from first preparation at each size and repeated preparations. The reservation probe uses a new Float64Array, a separate Wasm memory with page growth or the Rust Workspace constructor. Page commitment may be lazy.', '',
  'Peak RSS covers a whole process across all cases and includes decoded images. Renderer RSS samples can miss short spikes. The main series exclude codec work, file I/O, fixture transfer and process launch.');
csv('timings', timings);
csv('ratios', ratios);
csv('scores', scores);
csv('setup', setup);
save('benchmark.md', report.join('\n'));
