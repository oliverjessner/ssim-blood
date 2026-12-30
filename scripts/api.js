// Copied into each package during the build. Use the intrinsic getters so
// shadowed length/buffer properties or Symbol.toStringTag cannot fake a view.
const getter = (proto, name) => Object.getOwnPropertyDescriptor(proto, name)?.get
const typed = Object.getPrototypeOf(Uint8Array.prototype)
const kind = getter(typed, Symbol.toStringTag)
const length = getter(typed, 'length')
const buffer = getter(typed, 'buffer')
const bytes = getter(ArrayBuffer.prototype, 'byteLength')
const resizable = getter(ArrayBuffer.prototype, 'resizable')

function pixels(data, size) {
  const name = kind.call(data)
  if (name !== 'Uint8Array' && name !== 'Uint8ClampedArray') throw TypeError('RGBA8')
  const store = buffer.call(data)
  // The ArrayBuffer getter also rejects SharedArrayBuffer, across realms.
  if (!bytes.call(store) || resizable?.call(store) || length.call(data) !== size)
    throw RangeError('RGBA8 length or backing store')
  return data
}

function dimension(n) {
  return Number.isInteger(n) && n >= 11 && n <= 16384
}

// This scope captures dimensions and private workspace only.
function reference(width, height, size, session) {
  function active() {
    if (!session) throw Error('Disposed')
    return session
  }
  function compare({width: w, height: h, data}) {
    if (w !== width || h !== height) throw RangeError('Dimensions')
    const view = pixels(data, size)
    // All user-defined getters have run before checking the lifetime.
    const current = active()
    try {
      return current.run(view, 0)
    } catch (error) {
      session = null // never recycle a trapped instance
      throw error
    }
  }
  return {
    compare,
    compareMany(images) {
      if (!Array.isArray(images)) throw TypeError('Expected array')
      const n = images.length
      active()
      if (!Number.isSafeInteger(n) || n < 0) throw RangeError('Length')
      const values = new Float64Array(n)
      for (let i = 0; i < n; i++) values[i] = compare(images[i])
      return values
    },
    dispose() {
      session?.release()
      session = null
    }
  }
}

export function api(acquire) {
  function prepare({width: w, height: h, data}) {
    if (!dimension(w) || !dimension(h)) throw RangeError('Dimensions')
    const size = 4 * w * h
    pixels(data, size)
    const f = Math.max(1, Math.round(Math.min(w, h) / 256))
    const n = 8 * (Math.ceil(w / f) * Math.ceil(h / f) + 4)
    const session = acquire(w, h, size, n)
    if (session.run(data, 1) !== 0) throw Error('Prepare failed')
    return reference(w, h, size, session)
  }
  function ssim(a, b) {
    const ref = prepare(a)
    try { return ref.compare(b) } finally { ref.dispose() }
  }
  return {ssim, prepare}
}
