import {suite} from './suite.mjs';
import {createWasm} from './wasm.mjs';
globalThis.run=async meta=>{
  const get=async url=>new Uint8Array(await (await fetch(url)).arrayBuffer());
  const wasm=await get('/ssim.wasm');
  const results=[];
  for(const x of meta.images) {
    const load=q=>get('/'+q.rgba);
    const ref=await load(x.original),variants=[];
    for(const v of x.variants)variants.push(await load(v));
    const lib=await createWasm(wasm,x.width,x.height);
    results.push(suite(x,ref,variants,lib));
  }
  return results;
};
