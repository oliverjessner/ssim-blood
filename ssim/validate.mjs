import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createNative} from './native.mjs';
import {createWasm} from './wasm.mjs';
import {ssim} from 'ssim.js';
const source='../ssim-data/';
const meta=JSON.parse(fs.readFileSync(source+'manifest.json'));
const wasm=fs.readFileSync('ssim.wasm');
const js=(width,height,a,b)=>ssim({width,height,data:a},{width,height,data:b}).mssim;
let maxError=0,pairs=0,rustChecks=0;
function close(x,y) {
  assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=1e-10,'values '+x+' vs '+y);
  maxError=Math.max(maxError,Math.abs(x-y));
}
for(const m of meta.images) {
  const paths=[m.original,...m.variants].map(q=>source+q.rgba);
  const a=fs.readFileSync(paths[0]);
  const v=JSON.parse(execFileSync('./check-rust',[String(m.width),String(m.height),...paths],{encoding:'utf8'}));
  assert.equal(v.length,m.variants.length);
  v.forEach((s,i)=>{close(s,js(m.width,m.height,a,fs.readFileSync(paths[i+1])));rustChecks++});
}
let seed=20261230;
function next(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>24}
const sizes=[[11,11],[11,22],[12,13],[15,11],[25,32],[56,41],[383,387],[384,391],[407,512],[639,649],[640,705],[866,783],[1107,925],[1205,1277]];
for(const [w,h] of sizes){
  const n=w*h*4;
  const a=new Uint8Array(n+3).subarray(3);
  const b=new Uint8ClampedArray(n+1).subarray(1);
  const zero=new Uint8Array(n);
  const white=new Uint8Array(n).fill(255);
  for(let i=0;i<n;i++){a[i]=next();b[i]=next()}
  const alpha=a.slice();
  for(let i=3;i<n;i+=4)alpha[i]=255-a[i];
  const libs=[createNative(w,h),await createWasm(wasm,w,h)];
  for(const lib of libs)assert.throws(()=>lib.score(a));
  for (const [x,y] of [[a,b],[a,a],[b,a],[a,alpha],[zero,white],[white,white]]) {
    const expected=js(w,h,x,y);
    for(const lib of libs){lib.prepare(x);close(lib.score(y),expected);close(lib.score(y),expected)}
    pairs++;
  }
  for(const lib of libs)assert.throws(()=>lib.prepare(a.subarray(1)));
}
let mismatches=0;
for(let r=0;r<256;r++)for(let g=0;g<256;g++)for(let b=0;b<256;b++){
  const ref=Math.round(0.298936021293775*r+0.587043074451121*g+0.114020904255103*b);
  const y=(r*1253829+g*2462237+b*478238+2097152)>>>22;
  if(y!==ref)mismatches++;
}
assert.equal(mismatches,0);
const data={rgbVectors:256**3,lumaMismatches:mismatches,additionalPairs:pairs,checksAgainstExtraPairs:pairs*4,rustChecks,maxError};
fs.mkdirSync('results',{recursive:true});
fs.writeFileSync('results/validation.json',JSON.stringify(data,null,2));
console.log(data);
