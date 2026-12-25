// Puts the YOLO model and ONNX Runtime next to the page, so nothing loads from other sites at run time.
import { mkdir, writeFile, readdir, copyFile, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const MODEL = 'https://github.com/nomi30701/yolo-seg-onnxruntime-web/raw/main/public/models/yolo11n-seg.onnx';
const MODEL_SHA256 = '46ceeed3b338d1f803eb9841d41def3341d0daa48d8c2120cb5fce1ed22b6011';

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
await get(MODEL, 'public/model/yolo11n-seg.onnx', MODEL_SHA256);

const dist = 'node_modules/onnxruntime-web/dist/';
for (const f of await readdir(dist)) {
  if (f === 'ort.webgpu.min.mjs' || /^ort-wasm-simd-threaded.*\.(mjs|wasm)$/.test(f)) {
    await copyFile(dist + f, 'public/ort/' + f);
    console.log(f, (await stat(dist + f)).size);
  }
}
// AGPL-3.0: visitors can download exactly the source this page was built from.
if (!existsSync('LICENSE')) await get('https://raw.githubusercontent.com/ultralytics/ultralytics/v8.3.0/LICENSE', 'LICENSE');
if (!(await readFile('LICENSE', 'utf8')).includes('GNU AFFERO GENERAL PUBLIC LICENSE')) throw new Error('LICENSE is not the AGPL');
const code = ['app.js', 'detector.js', 'render.js', 'cover.js', 'cover.jpg', 'sw.js', 'index.html', 'style.css', 'icon.png', 'manifest.webmanifest'].map(f => 'public/' + f);
execFileSync('tar', ['czf', 'public/source.tar.gz', 'LICENSE', 'README.md', 'package.json', 'build.mjs', 'vercel.json', ...code]);

if (process.env.VERCEL_ENV !== 'production')
  await get('https://github.com/ultralytics/assets/releases/download/v0.0.0/bus.jpg', 'public/test.jpg').catch(e => console.log('no test image', e.message));
