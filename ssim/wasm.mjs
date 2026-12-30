import {dims} from './geometry.mjs';
export async function createWasm(binary,w,h) {
  const {instance:{exports:e}}=await WebAssembly.instantiate(binary);
  e.__wasm_call_ctors?.();
  const [len,n]=dims(w,h);
  const input=e.blood_alloc(len,16)>>>0;
  const work=e.blood_alloc(n*8,16)>>>0;
  if(!input||!work)throw RangeError('Memory');
  const buffer=new Uint8Array(e.memory.buffer,input,len);
  let ready=false;
  function run(a,prep){
    if((!(a instanceof Uint8Array)&&!(a instanceof Uint8ClampedArray))||a.length!==len||(!prep&&!ready))throw RangeError('Input');
    buffer.set(a);
    const v=e.ssim_run(input,len,work,n,w,h,prep);
    if(!Number.isFinite(v)||v < -2)throw Error('SSIM failed');
    ready=true;
    return v;
  }
  return {prepare:a=>run(a,1),score:a=>run(a,0)};
}
