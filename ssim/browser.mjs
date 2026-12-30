import {chromium} from 'playwright';
import fs from 'node:fs';
import {build} from 'esbuild';
const src='../ssim-data/';
const meta=JSON.parse(fs.readFileSync(src+'manifest.json'));
const local=new Map([['/ssim.wasm','ssim.wasm']]);
for(const m of meta.images)for(const e of [m.original,...m.variants])local.set('/'+e.rgba,src+e.rgba);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
try {
  const page=await browser.newPage();
  page.on('console',m=>console.log(m.text()));
  await page.route('**/*',r=>{
    const p=new URL(r.request().url()).pathname;
    if(p==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Bench</title>'});
    if(!local.has(p))return r.abort();
    return r.fulfill({path:local.get(p),contentType:'application/octet-stream'});
  });
  await page.goto('http://bench.test/');
  const js=(await build({entryPoints:['browser-entry.mjs'],bundle:true,format:'iife',target:'es2022',write:false,minify:true})).outputFiles[0].text;
  await page.addScriptTag({content:js});
  const results=await page.evaluate(m=>globalThis.run(m),meta);
  fs.mkdirSync('results',{recursive:true});
  fs.writeFileSync('results/browser.json',JSON.stringify({chromium:browser.version(),results},null,2));
}finally{await browser.close()}
