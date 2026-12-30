// Identical synchronous timing loop in Node and Chromium. Run a whole series
// before validating any result. Never materialize or copy RGBA inside the harness
// timer. Copies performed by the public library are part of the measurement.
const now = () => performance.now();
const warmups = 5;
const samples = 10;
export const counts = [1, 2, 4, 8, 16, 32];

export function checkVariants(variants) {
  if (variants.length !== 32 || variants[1].codec !== 'jpeg' || variants[1].quality !== 85 ||
      variants.filter(v => v.codec === 'jpeg').length !== 16 ||
      variants.filter(v => v.codec === 'webp').length !== 16 ||
      new Set(variants.map(v => v.codec + ':' + v.quality)).size !== 32)
    throw Error('Expected 16 distinct qualities per codec with JPEG Q85 at index 1');
}

export function randomOrder(seed) {
  return values => {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed * (i + 1) / 4294967296);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
}

function check(actual, expected) {
  if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > 1e-10)
    throw Error('Invalid score ' + actual + ', expected ' + expected);
}

// Isolate raw storage reservation from public prepare() with a private probe.
// Reservation is lazy on some operating systems. It excludes first page writes.
function reservation(width, height, browser) {
  const f = Math.max(1, Math.round(Math.min(width, height) / 256));
  const workspaceBytes = 64 * (Math.ceil(width / f) * Math.ceil(height / f) + 4);
  const inputBytes = browser ? width * height * 4 : 0;
  const pages = Math.ceil((workspaceBytes + inputBytes) / 65536);
  const memory = browser && new WebAssembly.Memory({initial: 0});
  const t = now();
  const size = browser ? (memory.grow(pages), memory.buffer.byteLength)
    : new Float64Array(workspaceBytes / 8).byteLength;
  const reserveMs = now() - t;
  if (size < workspaceBytes + inputBytes) throw Error('Workspace allocation failed');
  return {workspaceBytes, inputBytes, reserveMs};
}

// Legacy Weber uses different defaults. Only compare repeated Weber calls to
// one another. Keep these out of the Gaussian timings and pass/fail metrics.
function weberProbe(ssim, original, candidate) {
  const run = () => ssim(original, candidate, {ssim: 'weber'}).mssim;
  const score = run();
  const ms = [];
  for (let n = -warmups; n < samples; n++) {
    const t = now();
    const value = run();
    const elapsed = now() - t;
    check(value, score);
    if (n >= 0) ms.push(elapsed);
  }
  return {candidate: 1, score, ms};
}

export function suite(meta, data, ssim, blood, ordinal, browser, previous) {
  const {id, width, height, variants} = meta;
  checkVariants(variants);
  const [original, ...items] = data.map(data => ({data, width, height}));
  const candidates = [...items, original];
  const expected = candidates.map(item => ssim(original, item).mssim);
  const seed = (0x1234abcd ^ ordinal ^ width ^ (height << 16)) >>> 0;
  const shuffle = randomOrder(seed);
  // An extra independent RNG inserts the old implementation without changing
  // any candidate order or the relative order of the three primary methods.
  const position = randomOrder(seed ^ 0x5ca1ab1e);
  const result = {id, width, height, seed, ...reservation(width, height, browser)};
  const start = now();
  const initial = blood.prepare(original);
  result.firstPrepareMs = now() - start;
  try {
    const t = now();
    const first = initial.compare(items[1]);
    result.firstCompareMs = now() - t;
    check(first, expected[1]);
    result.scores = Array.from(initial.compareMany(candidates), (blood, i) => {
      check(blood, expected[i]);
      return {js: expected[i], blood};
    });
    if (result.scores.length !== candidates.length) throw Error('Missing scores');
  } finally {
    initial.dispose();
  }

  function record(round, key, start, scores) {
    round.ms[key] = now() - start;
    if (!(scores instanceof Float64Array) || scores.length !== round.seq.length)
      throw Error('Expected a Float64Array with one result per input');
    for (let i = 0; i < scores.length; i++) check(scores[i], expected[round.seq[i]]);
    round.scores[key] = [...scores];
  }
  result.groups = [];
  for (const count of counts) {
    const indices = count === 1 ? [1] : Array.from({length: count}, (_, i) => i);
    const group = {count, warmup: [], rounds: []};
    for (let n = -warmups; n < samples; n++) {
      const seq = shuffle(indices);
      const selected = seq.map(i => items[i]);
      const order = shuffle(['js', 'pairwise', 'prepared']);
      if (previous && (id === 'photo' || id === 'ui'))
        order.splice(position([0, 1, 2, 3])[0], 0, 'previous');
      const round = {seq, order, ms: {}, scores: {}};
      for (const key of order) {
        const t = now();
        let out;
        if (key === 'prepared' || key === 'previous') {
          const ref = (key === 'previous' ? previous : blood).prepare(original);
          try { out = ref.compareMany(selected); } finally { ref.dispose(); }
        } else {
          out = new Float64Array(count);
          if (key === 'js') {
            for (let i = 0; i < count; i++) out[i] = ssim(original, selected[i]).mssim;
          } else {
            for (let i = 0; i < count; i++) out[i] = blood.ssim(original, selected[i]);
          }
        }
        record(round, key, t, out);
      }
      (n < 0 ? group.warmup : group.rounds).push(round);
    }
    // Measure hot throughput separately. Do not retain a second prepared
    // reference (and its workspace) during the randomized comparison.
    const ref = blood.prepare(original);
    try {
      for (const round of [...group.warmup, ...group.rounds]) {
        const selected = round.seq.map(i => items[i]);
        const t = now();
        const scores = ref.compareMany(selected);
        record(round, 'hot', t, scores);
      }
    } finally { ref.dispose(); }
    result.groups.push(group);
    console.log(id, count, 'variants, finished process', ordinal);
  }

  result.prepareMs = [];
  for (let n = -warmups; n < samples; n++) {
    const t = now();
    const ref = blood.prepare(original);
    const elapsed = now() - t;
    try { check(ref.compare(items[1]), expected[1]); } finally { ref.dispose(); }
    if (n >= 0) result.prepareMs.push(elapsed);
  }
  result.weber = weberProbe(ssim, original, items[1]);
  return result;
}
