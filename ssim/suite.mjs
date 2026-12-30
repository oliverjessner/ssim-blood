import {ssim} from 'ssim.js';
const eps=1e-10;
const median=v=>[...v].sort((a,b)=>a-b)[v.length>>1];
const check=(v,r)=>{if(!Number.isFinite(v)||!Number.isFinite(r)||Math.abs(v-r)>eps)throw Error('SSIM mismatch: '+[v,r])};
function summary(xs){
  const m=median(xs);
  return {median_ms:m,mad_ms:median(xs.map(x=>Math.abs(x-m))),p95_ms:[...xs].sort((a,b)=>a-b)[Math.ceil(.95*xs.length)-1],samples_ms:xs};
}
export function suite(meta,original,variants,lib) {
  const {width,height,id}=meta;
  const asImage=data=>({data,width,height});
  const ref=asImage(original);
  const items=variants.map(asImage);
  const js=i=>ssim(ref,items[i]).mssim;
  const expected=items.map((_,i)=>js(i));
  lib.prepare(original);
  const values=variants.map(x=>lib.score(x));
  const scores=values.map((v,i)=>{
    const {codec,quality,bytes}=meta.variants[i];
    check(v,expected[i]);
    return {codec,quality,bytes,blood:v,js:expected[i],absError:Math.abs(v-expected[i])};
  });
  const result={id,width,height,scores,tests:[]};
  const indices=items.map((_,i)=>i);
  const groups=[[1],indices.filter(i=>meta.variants[i].codec==='jpeg'),indices];
  let seed=1;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed}
  function shuffle(xs){
    for(let i=xs.length-1;i>0;i--){const j=random()%(i+1);[xs[i],xs[j]]=[xs[j],xs[i]]}
    return xs;
  }
  for(const g of groups){
    const labels=g.length>1?['ssimJS','bloodPairwise','bloodPrepared']:['ssimJS','bloodPrepared'];
    const raw=Object.fromEntries(labels.map(k=>[k,[]]));
    const out=new Float64Array(variants.length);
    const order=[];
    for(let round=-4;round<21;round++){
      const seq=shuffle([...g]);
      const run=shuffle([...labels]);
      if(round>=0)order.push({seq,run});
      for(const name of run){
        const start=performance.now();
        if(name==='ssimJS'){
          for(const i of seq)out[i]=js(i);
        } else if(name==='bloodPairwise'){
          for(const i of seq){lib.prepare(original);out[i]=lib.score(variants[i])}
        } else {
          lib.prepare(original);
          for(const i of seq)out[i]=lib.score(variants[i]);
        }
        const ms=performance.now()-start;
        for(const i of seq)check(out[i],expected[i]);
        if(round>=0)raw[name].push(ms);
      }
    }
    const times=Object.fromEntries(labels.map(name=>[name,summary(raw[name])]));
    result.tests.push({count:g.length,indices:g,order,times});
    console.log(id,g.length,labels.map(k=>k+'='+times[k].median_ms.toFixed(3)).join(' '));
  }
  return result;
}
