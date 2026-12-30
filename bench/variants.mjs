// Experimental sources are generated in .local only. Keep the public ABI
// and ordered Gaussian arithmetic identical across these comparisons.
export function variants(core) {
  function replace(source, start, end, text) {
    const a = source.indexOf(start), b = source.indexOf(end, a)
    if (a < 0 || b < a) throw Error('Kernel changed: ' + start)
    return source.slice(0, a) + text + source.slice(b)
  }
  const scalarY = replace(core, '                if col0 >= pad', '                while k < factor', '')
  const auto = scalarY
    .replace(/std\.simd\.f64x4\.load_slice\(a, (.*)\)(?= \* weights|$)/gm, 'a[$1]')
    .replace('v.store_slice(mut a, dst + i)', 'a[dst+i] = v')
    .replace('(p*q).store_slice(mut a, out+i)', 'a[out+i] = p*q')
    .replaceAll('i += 4', 'i += 1')
  // Use non-inlined scalar operations to fence LLVM vectorization for
  // the control. Its extra call overhead is part of this diagnostic.
  const fenced = auto.replace('priv fn luma(', '@inline(never)\npriv fn luma(')
    .replace('a[out+i] = p*q', 'a[out+i] = mul(p,q)')
    .replace('a[dst+i] = v', 'a[dst+i] = mul(v,1.0)')
    + '\n@inline(never)\npriv fn mul(a: f64, b: f64) -> f64 { a*b }\n'
  // The final mean can still be vectorized independently of the filter.
  const scalar = fenced.replace('total += top / bot', 'total += quotient(top,bot)')
    + '\n@inline(never)\npriv fn quotient(a: f64, b: f64) -> f64 { a/b }\n'
  const hybrid = core.slice(0, core.indexOf('// One-dimensional')) +
    auto.slice(auto.indexOf('// One-dimensional'))
  // Two mirrored copies of an 11-line ring keep each vertical read contiguous.
  const rows = core.replace('    blur(mut a, src, 7 * pitch, n - 10, 1)', `
    if n / stride >= 22 {
        let start = 7 * pitch
        for row in 0..(n / stride) {
            let slot = start + (row % 11) * stride
            blur(mut a, src + row * stride, slot, stride - 10, 1)
            for x in 0..(stride - 10) {
                a[slot + 11 * stride + x] = a[slot + x]
            }
            if row >= 10 {
                let out_row = row - 10
                blur(mut a, start + (out_row % 11) * stride, dst + out_row * stride, stride - 10, stride)
            }
        }
        return
    }
    blur(mut a, src, 7 * pitch, n - 10, 1)`)
  const allTaps = replace(core, '            v = v + (lo + hi) * weights[j]', '        }\n        v.store_slice',
    '            v = v + lo * weights[j] + hi * weights[j]\n')
  return {scalar, fenced, auto, scalarY, hybrid, rows, allTaps}
}
