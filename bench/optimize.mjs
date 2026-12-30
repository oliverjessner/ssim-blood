// Private build tool only. Strip the unused allocator exports before DCE.
// Preserve all traps, the FFI wrapper, the constructor and IEEE operations.
import binaryen from 'binaryen'
import fs from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export function optimize(bytes) {
  const m = binaryen.readBinary(bytes)
  try {
    m.setFeatures(binaryen.Features.All)
    for (const name of ['blood_alloc', 'blood_free', '__blood_last_trap_ptr']) m.removeExport(name)
    binaryen.setOptimizeLevel(2)
    binaryen.setShrinkLevel(2)
    m.optimize()
    if (!m.validate()) throw Error('Invalid wasm')
    const out = m.emitBinary()
    const module = new WebAssembly.Module(out)
    if (WebAssembly.Module.imports(module).length ||
        WebAssembly.Module.exports(module).map(e => e.name).sort().join() !== '__wasm_call_ctors,memory,ssim_run')
      throw Error('Unexpected Blood ABI')
    return out
  } finally { m.dispose() }
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  fs.writeFileSync(process.argv[3], optimize(fs.readFileSync(process.argv[2])))
