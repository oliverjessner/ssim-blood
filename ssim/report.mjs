import fs from 'node:fs';
import assert from 'node:assert/strict';
const load=f=>JSON.parse(fs.readFileSync('results/'+f+'.json'));
const meta=JSON.parse(fs.readFileSync('../ssim-data/manifest.json'));
const stats=[['Node.js',load('node')],['Chromium',load('browser')]];
const sizes=load('sizes'),pack=load('pack'),valid=load('validation');
const fmt=(x,n=2)=>x.toFixed(n).replace('.',',');
const summary=[['host','original','variants','ssim_js_ms','blood_pairwise_ms','blood_prepared_ms','blood_p95_ms','speedup','saving_from_cache_pct']];
const scores=[['image','codec','quality','bytes','ssim_js','blood_native','blood_chromium','abs_error_native','abs_error_chromium']];
const out=['# SSIM-Benchmark · Ein Original, mehrere Kompressionsstufen','',
'Gemessen wurde die Zeit für die vollständige Serie einschließlich einmaliger Vorbereitung des Originals. Die Eingaben lagen bereits als RGBA8 vor. Angegeben ist der Median in Millisekunden.','',
'| Host | Motiv | Anzahl | ssim.js | Blood je Paar | Blood vorbereitet | Faktor |','|---|---|---:|---:|---:|---:|---:|'];
let maxError=valid.maxError;
for(const [host,r] of stats)for(const m of r.results){
  assert.equal(m.scores.length,16);
  for(const t of m.tests){
    const j=t.times.ssimJS,b=t.times.bloodPrepared,p=t.times.bloodPairwise;
    for(const z of Object.values(t.times)){
      assert.equal(z.samples_ms.length,21);
      assert.equal([...z.samples_ms].sort((a,b)=>a-b)[10],z.median_ms);
      assert.ok(z.samples_ms.every(x=>Number.isFinite(x)&&x>0));
    }
    const ratio=j.median_ms/b.median_ms;
    summary.push([host,m.id,t.count,j.median_ms,p?.median_ms??'',b.median_ms,b.p95_ms,ratio,p?100*(1-b.median_ms/p.median_ms):'']);
    out.push('| '+[host,m.id==='photo'?'Foto':'Full-HD-Grafik',t.count,fmt(j.median_ms),p?fmt(p.median_ms):'–',fmt(b.median_ms),fmt(ratio)+'×'].join(' | ')+' |');
  }
}
out.push('','Der Faktor ist der Quotient der Mediane ssim.js / Blood vorbereitet. Bei einem Bildpaar entsprechen sich die beiden Blood-Pfade. Bei acht Varianten wurden alle JPEGs verglichen, bei 16 kamen alle WebPs hinzu. Die einzelne Variante ist JPEG mit Qualität 85.','',
'## Ausgelieferte Bytes','',
'| Browser | Roh | gzip | Brotli |','|---|---:|---:|---:|',
...Object.entries({ 'ssim.js 5.0.1':sizes.js, 'Blood inklusive Loader':sizes.web }).map(([name,s])=>'| '+[name,s.bytes,s.gzip,s.brotli].join(' | ')+' |'),'',
'Die native Linux-x64-Datei allein hat '+sizes.addonOnly.bytes+' Byte. Die minimalen Testpakete aus npm pack belegen gepackt '+pack.node.tgz+' Byte für Node und '+pack.browser.tgz+' Byte fürs Web. Das vollständige Vergleichspaket hat '+pack.referenceRepacked.tgz+' Byte und enthält weitere Funktionen, Dokumentation und Quelltexte. Die Paketgrößen sind daher keine Aussage über den Größenunterschied bei identischem Lieferumfang.');
for(let i=0;i<2;i++){
  const n=stats[0][1].results[i],w=stats[1][1].results[i];
  const original=meta.images[i].original;
  const best=n.scores.filter(v=>v.js>=0.98).sort((a,b)=>a.bytes-b.bytes)[0];
  const verdict=!best||original.bytes<=best.bytes?'Das Original bleibt die kleinste geeignete Datei.':'Die kleinste geeignete Datei ist '+best.codec.toUpperCase()+' Q'+best.quality+' mit '+best.bytes+' Byte und SSIM '+fmt(best.js,6)+'.';
  out.push('','## '+(n.id==='photo'?'Foto':'Testgrafik')+' · '+n.width+' × '+n.height,'','Das Original hat '+original.bytes+' Byte. Für die beispielhafte Grenze SSIM ≥ 0,98 gilt folgende Auswahl. '+verdict,'','| Format | Qualität | Byte | SSIM |','|---|---:|---:|---:|');
  for(const [j,s] of n.scores.entries()){
    const b=w.scores[j];
    assert.equal(s.codec,b.codec);assert.equal(s.quality,b.quality);
    maxError=Math.max(maxError,Math.abs(s.js-s.blood),Math.abs(s.js-b.blood),Math.abs(s.js-b.js));
    scores.push([n.id,s.codec,s.quality,s.bytes,s.js,s.blood,b.blood,s.absError,b.absError]);
    out.push('| '+[s.codec.toUpperCase(),s.quality,s.bytes,fmt(s.js,8)].join(' | ')+' |');
  }
}
assert.ok(maxError<=1e-10);
out.push('','## Prüfungen und Grenzen','',
'Größte absolute Abweichung gegenüber ssim.js in den Prüfungen: '+maxError+'. Die Validierung umfasst 32 echte Kompressionsvarianten, '+valid.rustChecks+' Vergleiche im Rust-Testhost sowie '+valid.additionalPairs+' zusätzliche Testpaare für kleine Bilder, Randbehandlung, Transparenz und wiederholte Aufrufe. Die Prüfung aller 16.777.216 RGB8-Farbwerte ergab '+valid.lumaMismatches+' Abweichungen für die ganzzahlige Luminanzformel.','',
'Pro Fall liefen vier Aufwärmserien und 21 Messserien mit wechselnder Reihenfolge. Die Bibliotheken liefen nacheinander. Die Vorbereitung pro Original, die Auswertung und die Eingabekopien in Wasm sind enthalten. Ausgenommen sind einmaliger Modulstart, Anlegen der Arbeitsflächen, Lesen, Kodieren und Dekodieren. Diese Messung beschreibt den reinen SSIM-Schritt. Ein hoher SSIM-Wert garantiert keine visuell verlustfreie Darstellung.','',
'Die Umgebung war Linux x64 mit '+stats[0][1].cpu+', Node.js '+stats[0][1].node+', Chromium '+stats[1][1].chromium+' und Blood 0.0.28. Ein Testlauf je Host auf virtueller Hardware mit zwei Motiven. Für eine Veröffentlichung sind unabhängige Wiederholungen, weitere Motive und Tests auf Apple Silicon erforderlich.','');
for (const [file,rows] of [['timings',summary],['scores',scores]])fs.writeFileSync('results/'+file+'.csv',rows.map(r=>r.join(',')).join('\n')+'\n');
fs.writeFileSync('results/report.md',out.join('\n'));
