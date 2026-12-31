'use strict';
// Run with Node.js, ImageMagick 7 and curl. No npm dependencies.
// Optional offline input: place the pinned astronaut.png next to this file.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const hash = data => createHash('sha256').update(data).digest('hex');
const magick = (args, input) => execFileSync('magick', args, { input, maxBuffer: 32 << 20 });
process.chdir(__dirname);
if (process.argv.includes('--if-missing')) {
  const cached = fs.existsSync('data/manifest.json') ? 'data/manifest.json' : 'manifest.json';
  if (fs.existsSync(cached)) {
    const {images} = JSON.parse(fs.readFileSync(cached));
    if (images.every(image => [image.original, ...image.variants].every(entry => fs.existsSync(entry.rgba)))) {
      console.log('Reusing decoded fixtures');
      process.exit(0);
    }
  }
}
fs.mkdirSync('data', {recursive:true});
const source = 'https://raw.githubusercontent.com/scikit-image/scikit-image/v0.24.0/skimage/data/astronaut.png';
const photo = fs.existsSync('astronaut.png') ? fs.readFileSync('astronaut.png') :
  execFileSync('curl', ['-fsSL','--max-time','60',source],{maxBuffer:2<<20});
if (hash(photo) !== '88431cd9653ccd539741b555fb0a46b61558b301d4110412b5bc28b5e3ea6cb5')
  throw Error('Unexpected image bytes');
fs.writeFileSync('data/photo.png',photo);

// Deterministic RGB test chart representing a dashboard: edges, fine lines,
// solid fill, gradient, coloured bars, pattern and small high-contrast shapes.
// Direct rasterization avoids renderer and font dependencies.
const width=1920, height=1080;
function dashboard(){
  const p=Buffer.alloc(width*height*3);
  function rect(x,y,w,h,rgb){
    const fill=Buffer.from([rgb>>16,rgb>>8,rgb]);
    for(let n=y;n<y+h;n++)p.fill(fill,3*(n*width+x),3*(n*width+x+w));
  }
  rect(0,0,width,height,0xf2f5fc);
  rect(0,0,258,height,0x151930);
  rect(258,0,width-258,72,0xffffff);
  rect(258,72,width-258,1,0xc0c5d5);
  for(let i=0;i<11;i++){
    const y=30+58*i;
    if(i===2)rect(12,y-14,230,46,0x5049e3);
    rect(30,y,18,18,i===0?0x42dbb1:0xd9e1fa);
    rect(68,y+5,70+i*59%94,8,i===2?0xffffff:0x9ca9cd);
  }
  for(let i=0;i<4;i++){
    const x=292+i*400;
    rect(x,106,370,164,0xffffff);
    rect(x+18,125,94+i*22,9,0x99a6b8);
    for(let j=0;j<20;j++){
      const n=(j*31+i*131)%73+9;
      rect(x+18+17*j,253-n,13,n,[0x5154dc,0x168675,0xff7846,0xc6569a][i]);
    }
  }
  rect(292,300,1570,368,0xffffff);
  for(let j=0;j<7;j++)rect(310,330+j*50,1530,1,0xd8dcec);
  for(let i=0;i<1530;i++){
    const d=i*140/1530|0;
    rect(310+i,530,1,100,0x315fe1+d*0x010100);
    const y=330+Math.abs(i%160-80)+(i*47%13)+(i%401>>2);
    rect(310+i,y,1,534-y,0xe5f2fb);
    rect(310+i,y,1,3,0x1e57b0);
  }
  rect(292,698,1570,362,0xffffff);
  for(let row=0;row<8;row++){
    const y=720+41*row;
    rect(311,y+26,1523,1,0xccd2de);
    for(let col=0;col<6;col++){
      const x=320+col*254;
      for(let j=0;j<13;j++){
        const d=(row*71+col*53+j*137)%191;
        for(let l=0;l<5;l++) if(d>>l & 1)rect(x+j*10+l,y+(d+23*l)%6,1,6+d%7,0x132344);
      }
      rect(x+151,y,23+(19*row+col*37)%57,14,(row+col)%2?0x16b694:0xd3beff);
    }
  }
  magick(['-size',width+'x'+height,'-depth','8','rgb:-','-strip','-define','png:exclude-chunks=date,time','png24:data/ui.png'],p);
}
dashboard();

// Two more motifs. Odd edges force partial F=3 boxes. The dense 4K
// interference pattern stresses luminance conversion at F=8.
function raster(id,w,h,pixel) {
  const p=Buffer.alloc(w*h*3);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++){
    const rgb=pixel(x,y);
    for(let k=0;k<3;k++)p[i++]=rgb[k];
  }
  magick(['-size',w+'x'+h,'-depth','8','rgb:-','-strip','-define','png:exclude-chunks=date,time','png24:data/'+id+'.png'],p);
}
raster('tiles',911,641,(x,y)=>{
  const ink=((x>>4)^(y>>4))&1;
  return [ink?237:16,(x*137+y*41)&255,(x^y)&255];
});
raster('rings',3840,2160,(x,y)=>{
  const u=x-1920, v=y-1080;
  const band=((u*u+v*v)>>9)&255;
  return [band,(band+(x>>4))&255,255-band];
});

const versions=magick(['-version']).toString().split('\n')[0];
const codecs=magick(['-list','format']).toString().split('\n').filter(l=>/^\s*(JPEG|WEBP|PNG)\*/.test(l)).map(l=>l.trim());
const images=[{id:'photo',width:512,height:512,source,credit:'NASA Great Images, Eileen Collins. Public domain per scikit-image.',reference:'https://scikit-image.org/docs/0.24.x/api/skimage.data.html#skimage.data.astronaut'},{id:'ui',width,height,source:'Synthetic test pattern from dashboard()'}];
images.push({id:'tiles',width:911,height:641,source:'Synthetic checkerboard and RGB ramps in generate.cjs'},
            {id:'rings',width:3840,height:2160,source:'Synthetic zone plate in generate.cjs'});
const qualities=[95,85,75,65,50,35,25,15];
for(const image of images){
  const read=file=>{
    const rgba=file+'.rgba';
    magick([file,'-alpha','on','-depth','8','rgba:'+rgba]);
    const data=fs.readFileSync(rgba);
    if(data.length!==image.width*image.height*4)throw Error('Dimension mismatch: '+file);
    for(let i=3;i<data.length;i+=4) if(data[i]!==255)throw Error('Non-opaque pixel');
    return {file,rgba,bytes:fs.statSync(file).size,sha256:hash(fs.readFileSync(file)),rgbaSha256:hash(data)};
  };
  image.original=read('data/'+image.id+'.png');
  image.variants=[];
  for(const batch of [qualities,[98,90,80,70,60,45,30,20]])for(const codec of ['jpeg','webp'])for(const quality of batch){
    const file='data/'+image.id+'.'+quality+'.'+codec;
    const opts=codec==='jpeg'?['-sampling-factor','4:2:0']:['-define','webp:method=4','-define','webp:lossless=false'];
    magick([image.original.file,'-strip',...opts,'-quality',String(quality),file]);
    image.variants.push({codec,quality,options:['-strip',...opts,'-quality',String(quality)],...read(file)});
  }
  console.log(image.id,image.variants.length,'variants');
}
const manifest = JSON.stringify({versions,codecs,images},null,2)+'\n';
fs.writeFileSync('data/manifest.json', manifest);
if (process.env.SSIM_LOCAL_RESULTS !== '1') fs.writeFileSync('manifest.json', manifest);
