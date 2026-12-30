import {init, prepare, ssim} from '@oliverj/ssim-wasm'

const response = await fetch('/package/ssim.wasm')
if (!response.ok) throw Error('Cannot read local Wasm asset')
await init(await response.arrayBuffer())

const image = data => ({data, width: 11, height: 11})
const black = image(new Uint8ClampedArray(484))
const white = image(new Uint8ClampedArray(484).fill(255))
const ramp = (step, offset) => image(Uint8Array.from(black.data, (_, i) => (step * i + offset) % 256))
const a = ramp(37, 11)
const b = ramp(23, 73)

const reference = prepare(black)
try {
  const batch = reference.compareMany([white, black])
  const scores = [...batch, ssim(a, b), reference.compare(b)]
  document.querySelector('output').textContent = JSON.stringify(scores)
} finally {
  reference.dispose()
}
