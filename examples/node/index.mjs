import {prepare, ssim} from '@oliverj/ssim-blood'

const image = data => ({data, width: 11, height: 11})
const black = image(Buffer.alloc(484))
const white = image(Buffer.alloc(484, 255))
const ramp = (step, offset) => image(Uint8Array.from(black.data, (_, i) => (step * i + offset) % 256))
const a = ramp(37, 11)
const b = ramp(23, 73)

const reference = prepare(black)
try {
  const batch = reference.compareMany([white, black])
  console.log(JSON.stringify([...batch, ssim(a, b), reference.compare(b)]))
} finally {
  reference.dispose()
}
