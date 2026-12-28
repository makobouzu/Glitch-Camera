// Puts the YOLO model and ONNX Runtime next to the page, so nothing loads from other sites at run time.
import { mkdir, writeFile, readdir, copyFile, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const MODEL = 'https://github.com/nomi30701/yolo-object-detection-onnxruntime-web/raw/main/public/models/yolo11n-detect.onnx';
const MODEL_SHA256 = 'f5fcf896be5ce290b0484ee8fc205f9c1a4b44a90c469ff37a6041a340b97c2c';

async function get(url, path, sha) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const b = Buffer.from(await r.arrayBuffer());
  const h = createHash('sha256').update(b).digest('hex');
  console.log(path, b.length, h);
  if (sha && sha !== h) throw new Error('checksum mismatch: ' + path);
  await writeFile(path, b);
}

await mkdir('public/model', { recursive: true });
await mkdir('public/ort', { recursive: true });
await get(MODEL, 'public/model/yolo11n.onnx', MODEL_SHA256);

const dist = 'node_modules/onnxruntime-web/dist/';
for (const f of await readdir(dist)) {
  if (/^ort\.(webgpu|wasm)\.min\.mjs$/.test(f) || /^ort-wasm-simd-threaded(\.asyncify)?\.(mjs|wasm)$/.test(f)) {
    await copyFile(dist + f, 'public/ort/' + f);
    console.log(f, (await stat(dist + f)).size);
  }
}
// Safari runs out of memory compiling newer ONNX Runtime builds (WebKit bug 304810, onnxruntime issue 26827), so it gets an older, plain one.
await mkdir('public/ort-safari', { recursive: true });
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) await copyFile('node_modules/ort-safari/dist/' + f, 'public/ort-safari/' + f);

// AGPL-3.0: visitors can download exactly the source this page was built from.
if (!existsSync('LICENSE')) await get('https://raw.githubusercontent.com/ultralytics/ultralytics/v8.3.0/LICENSE', 'LICENSE');
if (!(await readFile('LICENSE', 'utf8')).includes('GNU AFFERO GENERAL PUBLIC LICENSE')) throw new Error('LICENSE is not the AGPL');
const code = ['app.js', 'detector.js', 'flicker.js', 'sound.js', 'dial.js', 'cover.js', 'render.js', 'sw.js', 'index.html', 'style.css', 'icon.png', 'icon-192.png', 'icon-maskable.png', 'apple-touch-icon.png', 'favicon-32.png', 'favicon-96.png', 'favicon.ico', 'og.jpg', 'privacy.html', 'privacy.css', 'manifest.webmanifest'].map(f => 'public/' + f);
execFileSync('tar', ['czf', 'public/source.tar.gz', 'LICENSE', 'README.md', 'package.json', 'build.mjs', 'vercel.json', ...code]);

// Preview builds only: check.html runs the detector on a photo without needing a camera or WebGL.
if (process.env.VERCEL_ENV !== 'production') {
  await writeFile('public/check.html', '<!DOCTYPE html><meta charset=utf-8><title>check</title><p id=t>loading</p><canvas id=c></canvas><script type=module src=check.js></script>');
  await writeFile('public/check.js', `const t=document.getElementById('t'),c=document.getElementById('c'),x=c.getContext('2d'),i=new Image();i.src='test.jpg';await i.decode();c.width=288;c.height=384;x.drawImage(i,0,0,288,384);
const im=x.getImageData(0,0,288,384);let n=0,info='';const w=new Worker('detector.js',{type:'module'});w.onerror=e=>t.textContent='worker error '+e.message;
w.onmessage=({data:d})=>{if(d.type==='progress'){t.textContent='loading '+d.p;return}if(d.type==='error'){t.textContent='error '+d.message;return}if(d.type==='ready')info=d.backend+' '+d.version+' fixed='+d.fixed;
if(d.type==='boxes'&&++n===8){t.textContent=info+' people '+d.boxes.length+' ms '+Math.round(d.ms)+' DONE';x.fillStyle='rgba(255,0,0,.4)';for(const b of d.boxes)x.fillRect(b[0]*288,b[1]*384,(b[2]-b[0])*288,(b[3]-b[1])*384);return}
const px=im.data.slice().buffer;w.postMessage({type:'run',id:n,w:288,h:384,px},[px])};w.postMessage({type:'init',prefer:new URLSearchParams(location.search).get('backend')||'safari'});`);
  await get('https://github.com/ultralytics/assets/releases/download/v0.0.0/bus.jpg', 'public/test.jpg').catch(e => console.log('no test image', e.message));
}
