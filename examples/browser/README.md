# Offline browser consumer

From this directory use Node.js 22.14 or newer to serve the installed
package on a random loopback port.

```sh
npm install --offline --ignore-scripts --no-audit --no-fund ../../.local/packages/oliverj-ssim-wasm-0.1.0.tgz
npm start
```

Open the printed local URL in a browser with ES modules, import maps and
WebAssembly SIMD128. Stop the example with Ctrl+C. The server uses the
package exports to locate the ESM entry and the Wasm asset. No registry,
CDN, build tool or framework is needed. The installed package itself makes
no network requests. This example fetches its own local asset once.

The four 11 × 11 scores compare black with white, black with itself, two
byte ramps with one another, then black with the second ramp. All comparisons
run synchronously after initialization.
