// Resolve both public exports of the installed package. The browser handles
// relative ESM imports beneath the loader's directory, without a bundler.
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'

const loader = import.meta.resolve('@oliverj/ssim-wasm')
const files = new Map([
  ['/', new URL('index.html', import.meta.url)],
  ['/main.mjs', new URL('main.mjs', import.meta.url)],
  ['/package/loader.mjs', new URL(loader)],
  ['/package/ssim.wasm', new URL(import.meta.resolve('@oliverj/ssim-wasm/ssim.wasm'))]
])

export async function serve() {
  const server = createServer((request, response) => {
    const path = request.url
    let file = files.get(path)
    if (!file && /^\/package\/[\w.-]+\.m?js$/.test(path)) {
      file = new URL(path.slice('/package/'.length), loader)
    }
    if (request.method !== 'GET' || !file) return response.writeHead(404).end()
    try {
      const bytes = readFileSync(file)
      const type = path === '/' ? 'text/html' : path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
      response.writeHead(200, {'Content-Type': type}).end(bytes)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject).listen(0, '127.0.0.1', resolve)
  })
  return server
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = await serve()
  console.log('http://127.0.0.1:' + server.address().port)
}
