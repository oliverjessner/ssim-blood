import {api} from './api.js'

let compiled, pending, idle

// Supply the shipped module as bytes. No implicit network request.
export async function init(bytes) {
  if (!compiled) {
    try {
      compiled = await (pending ??= WebAssembly.compile(bytes))
    } finally { pending = null }
  }
}

function create() {
  const exports = new WebAssembly.Instance(compiled).exports
  exports.__wasm_call_ctors()
  // The allocation-free kernel never calls the Blood heap. Reserve new
  // pages after all initial memory (runtime, constants and shadow stack).
  return {exports, work: exports.memory.buffer.byteLength}
}

export const {ssim, prepare} = api((w, h, size, n) => {
  if (!compiled) throw Error('Call init first')
  const slot = idle || create()
  idle = null
  const {exports: {memory, ssim_run}, work} = slot
  const input = work + n * 8
  const extra = input + size - memory.buffer.byteLength
  if (extra > 0) memory.grow(Math.ceil(extra / 65536))
  return {
    run(view, mode) {
      new Uint8Array(memory.buffer, input, size).set(view)
      const score = ssim_run(input, size, work, n, w, h, mode)
      if (!Number.isFinite(score) || score < -2 || score > 2) throw Error('SSIM failed')
      return score
    },
    release() {
      if (memory.buffer.byteLength <= 64 * 1024 ** 2) idle = slot
    }
  }
})
