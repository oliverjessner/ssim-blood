import {createRequire} from 'node:module';
import {dims} from './geometry.mjs';
const exec=createRequire(import.meta.url)('./ssim.node');
export function createNative(w,h) {
  const [len,n]=dims(w,h);
  const work=new Float64Array(n);
  let ready=false;
  function run(a,prep) {
    if(a.length!==len||(!prep&&!ready)) throw RangeError('Input');
    const v=exec(a,work,w,h,prep);
    ready=true;
    return v;
  }
  return {prepare:a=>run(a,1),score:a=>run(a,0)};
}
