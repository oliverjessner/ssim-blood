import fs from 'node:fs';
import {build} from 'esbuild';
import {gzipSync,brotliCompressSync} from 'node:zlib';
const size=b=>({bytes:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
const esm=async path=>(await build({entryPoints:[path],target:'es2022',platform:'browser',format:'esm',minify:true,write:false,legalComments:'none',bundle:true})).outputFiles[0].contents;
const data={js:size(await esm('node_modules/ssim.js/dist/index.mjs')),glue:size(await esm('./wasm.mjs')),wasm:size(fs.readFileSync('ssim.wasm')),addonOnly:size(fs.readFileSync('ssim.node'))};
data.web=Object.fromEntries(Object.keys(data.js).map(k=>[k,data.glue[k]+data.wasm[k]]));
fs.mkdirSync('results',{recursive:true});
console.table(data);fs.writeFileSync('results/sizes.json',JSON.stringify(data,null,2));
