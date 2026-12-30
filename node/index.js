import {createRequire} from 'node:module'
import {api} from './api.js'

const run = createRequire(import.meta.url)(`./${process.platform}-${process.arch}.node`)
let idle

export const {ssim, prepare} = api((width, height, size, n) => {
  const work = idle?.length === n ? idle : new Float64Array(n)
  idle = null
  return {
    run: (view, mode) => run(view, work, width, height, mode),
    release() {
      if (work.byteLength <= 16 * 1024 ** 2) idle = work
    }
  }
})
