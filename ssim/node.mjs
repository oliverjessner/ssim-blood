import fs from 'node:fs';
import {cpus,release} from 'node:os';
import {createHash} from 'node:crypto';
import {suite} from './suite.mjs';
import {createNative} from './native.mjs';
const source='../ssim-data/';
const meta=JSON.parse(fs.readFileSync(source+'manifest.json'));
function load(x){
  const buf=fs.readFileSync(source+x.rgba);
  if(createHash('sha256').update(buf).digest('hex')!==x.rgbaSha256)throw Error(x.rgba);
  return new Uint8Array(buf.buffer,buf.byteOffset,buf.byteLength);
}
const results=meta.images.map(m=>suite(m,load(m.original),m.variants.map(load),createNative(m.width,m.height)));
fs.mkdirSync('results',{recursive:true});
fs.writeFileSync('results/node.json',JSON.stringify({platform:process.platform,cpu:cpus()[0].model,kernel:release(),node:process.version,results},null,2));
