// Worker: YOLO11n. In: RGBA pixels. Out: one 8-bit mask with a filled rectangle for every detected person.

const CONF = 0.22, IOU = 0.6, MAX = 60;
let ort, session, model, backend, tensorBuf;

async function download(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('model ' + r.status);
  const total = +r.headers.get('content-length') || 12e6, parts = [];
  let n = 0;
  for (const rd = r.body.getReader(); ;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); n += value.length;
    postMessage({ type: 'progress', p: Math.min(1, n / total) });
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function open(ep) {
  session = await ort.InferenceSession.create(model, { executionProviders: [ep], graphOptimizationLevel: 'all', enableMemPattern: false });
  backend = ep;
  const s = session.inputMetadata?.[0]?.shape;
  const fixed = s && typeof s[2] === 'number' && s[2] > 0 ? [s[3], s[2]] : null;
  const size = fixed || [320, 320];
  await infer(new Uint8ClampedArray(size[0] * size[1] * 4), ...size); // warm-up, and proof that the backend works
  return fixed;
}

// prefer: 'safari' = small, single-threaded; 'wasm' = CPU; otherwise the GPU. A failure is reported and the page starts a fresh worker.
async function init(prefer) {
  if (prefer !== 'safari' && prefer !== 'wasm' && !(await navigator.gpu?.requestAdapter().catch(() => null))) prefer = 'wasm';
  const cpu = prefer === 'safari' || prefer === 'wasm', dir = prefer === 'safari' ? './ort-safari/' : './ort/';
  ort = await import(dir + (cpu ? 'ort.wasm.min.mjs' : 'ort.webgpu.min.mjs'));
  ort.env.wasm.wasmPaths = new URL(dir, import.meta.url).href;
  ort.env.wasm.numThreads = prefer !== 'safari' && self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  ort.env.logLevel = 'error';
  model = await download('./model/yolo11n.onnx');
  const fixed = await open(cpu ? 'wasm' : 'webgpu');
  model = null;
  postMessage({ type: 'ready', backend, fixed, version: ort.env.versions?.web });
}

async function infer(px, w, h) {
  const n = w * h;
  if (tensorBuf?.length !== n * 3) tensorBuf = new Float32Array(n * 3);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    tensorBuf[i] = px[j] / 255; tensorBuf[i + n] = px[j + 1] / 255; tensorBuf[i + 2 * n] = px[j + 2] / 255;
  }
  const input = new ort.Tensor('float32', tensorBuf, [1, 3, h, w]);
  const res = await session.run({ [session.inputNames[0]]: input });
  const outs = Object.values(res);
  const det = outs.find(o => o.dims.length === 3);
  const D = det.data, N = det.dims[2];

  // Some GPU drivers return garbage instead of failing; scores must be probabilities.
  for (let i = 4 * N; i < 5 * N; i += 7) if (!(D[i] >= -0.01 && D[i] <= 1.01)) throw new Error('invalid output');

  let c = [];
  for (let i = 0; i < N; i++) if (D[4 * N + i] > CONF) c.push(i); // class 0 = person
  c.sort((a, b) => D[4 * N + b] - D[4 * N + a]);
  const box = i => { const x = D[i], y = D[N + i], a = D[2 * N + i] / 2, b = D[3 * N + i] / 2; return [x - a, y - b, x + a, y + b]; };
  const keep = [];
  for (const i of c.slice(0, 600)) {
    const b = box(i), area = (b[2] - b[0]) * (b[3] - b[1]);
    if (keep.every(k => {
      const w = Math.min(b[2], k.b[2]) - Math.max(b[0], k.b[0]), h = Math.min(b[3], k.b[3]) - Math.max(b[1], k.b[1]);
      const x = w > 0 && h > 0 ? w * h : 0;
      return x / (area + k.area - x) < IOU;
    })) keep.push({ i, b, area });
    if (keep.length >= MAX) break;
  }

  const mask = new Uint8Array(w * h);
  for (const { b } of keep) {
    const px = (b[2] - b[0]) * .03, py = (b[3] - b[1]) * .02;
    const x0 = Math.max(0, Math.round(b[0] - px)), x1 = Math.min(w, Math.round(b[2] + px));
    const y0 = Math.max(0, Math.round(b[1] - py)), y1 = Math.min(h, Math.round(b[3] + py));
    for (let y = y0; y < y1; y++) mask.fill(255, y * w + x0, y * w + x1);
  }
  for (const o of outs) o.dispose?.();
  return { mask, mw: w, mh: h, count: keep.length };
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') return await init(data.prefer);
    const t = performance.now(), r = await infer(new Uint8ClampedArray(data.px), data.w, data.h);
    postMessage({ type: 'mask', id: data.id, ms: performance.now() - t, ...r }, [r.mask.buffer]);
  } catch (e) { postMessage({ type: 'error', id: data.id, message: String(e?.message || e) }); }
};
