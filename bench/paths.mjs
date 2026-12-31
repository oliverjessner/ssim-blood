import {existsSync} from 'node:fs'

// Keep npm runs separate from the checked-in measurements and their inputs.
const local = process.env.SSIM_LOCAL_RESULTS === '1'
export const resultsDir = local ? '../.local/results/' : '../results/'
export const manifestPath = local && existsSync('data/data/manifest.json')
  ? 'data/data/manifest.json' : 'data/manifest.json'
