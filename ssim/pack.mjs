import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const cwd=fs.mkdtempSync(join(tmpdir(),'ssim-probe-'));
const root=resolve('results');
fs.mkdirSync(root,{recursive:true});
const run=(cmd,args)=>execFileSync(cmd,args,{cwd,encoding:'utf8'});
try{
  const result={};
  for(const [name,files] of Object.entries({node:['native.mjs','geometry.mjs','ssim.node'],browser:['wasm.mjs','geometry.mjs','ssim.wasm']})){
    const path=join(cwd,name);
    fs.mkdirSync(path);
    for(const f of files)fs.copyFileSync(f,join(path,f));
    const pkg={name:'ssim-blood-test-'+name,version:'0.0.1',type:'module',private:true,exports:'./'+files[0],files};
    fs.writeFileSync(join(path,'package.json'),JSON.stringify(pkg,null,2));
    const [info]=JSON.parse(run('npm',['pack','--ignore-scripts','--offline','--json',path]));
    result[name]={tgz:info.size,unpacked:info.unpackedSize,files:info.files.map(x=>x.path)};
    if(info.files.length!==files.length+1)throw Error('pack');
    const d=join(cwd,'project-'+name);
    fs.mkdirSync(d);
    fs.writeFileSync(join(d,'package.json'),'{"private":true}');
    run('npm',['install','--prefix',d,'--offline','--no-audit','--ignore-scripts','--no-fund',join(cwd,info.filename)]);
    const test=name==='node'?'m.createNative(11,11)':"await m.createWasm(fs.readFileSync(new URL('./node_modules/'+name+'/ssim.wasm',import.meta.url)),11,11)";
    const code="import fs from 'node:fs'; const name='"+pkg.name+"'; const m=await import(name);const f="+test+";const a=new Uint8Array(484);f.prepare(a);if(f.score(a)!==1)throw Error('score')";
    fs.writeFileSync(join(d,'try.mjs'),code);
    run(process.execPath,[join(d,'try.mjs')]);
  }
  const [ref]=JSON.parse(run('npm',['pack','--offline','--json','--ignore-scripts',resolve('node_modules/ssim.js')]));
  result.referenceRepacked={tgz:ref.size,unpacked:ref.unpackedSize,files:ref.files.length};
  fs.writeFileSync(join(root,'pack.json'),JSON.stringify(result,null,2));
  console.log(result);
} finally {fs.rmSync(cwd,{recursive:true,force:true})}
