import { createRenderer } from './render.js';
import { createCover } from './cover.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const TEXT = {
  en: { lead: 'A camera that finds people and breaks only them. Everything else stays as it is.', how: 'YOLO draws a rectangle around each person. Inside it the picture is replaced by torn and stretched pieces of the surroundings.', start: 'Open camera', pick: 'Use a video file',
    privacy: 'Everything is processed on this device. No image is sent anywhere.', type: 'Type', mix: 'Opacity', noise: 'Glitch', size: 'Block size', speed: 'Speed', mask: 'Show mask', file: 'Video file', adjust: 'Adjust', flip: 'Flip', back: 'Back', photo: 'Photo', sound: 'Sound', nomic: 'Microphone access was refused. Recording without sound.', choosing: 'Waiting for the video', opening: 'Loading video', discard: 'Discard', save: 'Save',
    looks: ['None', 'Neon', 'Cold', 'Amber', 'Green', 'Mono'], loading: p => `Loading detector ${p}%`, warming: 'Starting detector', failed: 'The detector could not start. Reload the page to try again.',
    denied: 'Camera access was refused. Allow it in the browser settings, then try again.', nocam: 'No camera was found. You can use a video file instead.', badfile: 'This video could not be played.', norec: 'Recording is not supported in this browser.', gl: 'This browser does not support WebGL2.' },
  ja: { lead: '人を検出し、その部分だけを壊すカメラ。それ以外の風景はそのまま写る。', how: 'YOLOが人を四角く囲み、その内側の像が、引き伸ばされ、ずれた周囲の風景の断片に置き換わる。', start: 'カメラを起動', pick: '動画ファイルを使う',
    privacy: '処理はすべてこの端末の中で行われ、映像が外部に送信されることはありません。', type: '種類', mix: '濃さ', noise: '激しさ', size: '粗さ', speed: '速さ', mask: 'マスク表示', file: '動画ファイル', adjust: '調整', flip: '切替', back: '戻る', photo: '写真', sound: '音声', nomic: 'マイクが使えないため、音声なしで録画します。', choosing: '動画の受け取りを待っています', opening: '動画を読み込み中', discard: '破棄', save: '保存',
    looks: ['なし', 'ネオン', '寒色', '琥珀', '緑', '白黒'], loading: p => `検出モデルを読み込み中 ${p}%`, warming: '検出を準備中', failed: '検出を開始できませんでした。ページを再読み込みしてください。',
    denied: 'カメラの使用が許可されていません。ブラウザの設定で許可してから、もう一度お試しください。', nocam: 'カメラが見つかりません。動画ファイルを使うこともできます。', badfile: 'この動画は再生できませんでした。', norec: 'このブラウザは録画に対応していません。', gl: 'このブラウザはWebGL2に対応していません。' },
};
let lang = 'en', note = null;
const say = (k, a) => { note = k && [k, a]; const v = k ? TEXT[lang][k] : ''; $('note').textContent = typeof v === 'function' ? v(a) : v; };

// ---- state
const S = { type: 0, mix: 1, noise: .75, size: .45, speed: 1, look: 0, bars: false, mask: false, time: 0 };
const video = $('src'), view = $('view');
let zoom = 1, sound = false;
let R, facing = 'environment', stream = null, running = false, still = null, srcUrl = null;
let ready = false, backend = '', fixed = null, busy = false, latency = 0, live = false, id = 0;
const cap = document.createElement('canvas'), cx = cap.getContext('2d', { alpha: false });
const small = document.createElement('canvas'), sx = small.getContext('2d', { willReadFrequently: true, alpha: false });

// ---- detector
// Safari needs the small detector (see build.mjs). If the last visit ended in a crash, every size goes down a step.
const store = { get: k => { try { return localStorage.getItem(k); } catch {} }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const touch = matchMedia('(pointer:coarse)').matches, ua = navigator.userAgent;
const safari = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) || (/Safari/.test(ua) && !/Chrom|Android|Edg/.test(ua));
const crashed = store.get('glitch-running') === '1'; store.set('glitch-running', null);
addEventListener('pagehide', () => store.set('glitch-running', null));
let worker, prefer = q.get('backend') || (safari ? 'safari' : crashed ? 'wasm' : 'gpu'), watchdog = 0, detected = 0;
const cpu = () => prefer === 'wasm' || prefer === 'safari';
function restart() { // the GPU hung or gave nonsense: begin again on the CPU
  if (cpu()) return say('failed');
  prefer = 'wasm'; ready = busy = false; startDetector();
}
const watch = ms => { clearTimeout(watchdog); if (ms && !cpu()) watchdog = setTimeout(restart, ms); };
function startDetector() {
  detected = 0; worker?.terminate(); worker = new Worker('./detector.js', { type: 'module' });
  worker.onerror = () => say('failed'); worker.onmessage = onDetector;
  worker.postMessage({ type: 'init', prefer });
}
function onDetector({ data: d }) {
  if (d.type === 'progress') { detected = d.p; paint(); if (!ready) d.p < 1 ? say('loading', Math.round(d.p * 100)) : (say('warming'), watch(25000)); }
  else if (d.type === 'ready') { watch(0); ready = true; backend = d.backend; fixed = d.fixed; if (note && /loading|warming/.test(note[0])) say(null); begin(); }
  else if (d.type === 'error') { busy = false; console.error(d.message); if (!cpu()) restart(); else if (!ready) { if (stage) leave(); say('failed'); } }
  else {
    busy = false; watch(0);
    latency = latency ? latency * .85 + d.ms * .15 : d.ms;
    // Fast enough: show each frame with its own mask, so nobody slips out. Too slow: keep the picture live.
    if (live ? latency < 85 : latency > 120) live = !live;
    if (!R || d.id !== id) return;
    R.setMask(d.mask, d.mw, d.mh);
    if (stage === 'first') show(null);
    if (!live) { R.setFrame(cap); fresh = true; }
    window.__stats = { backend, ms: Math.round(latency), count: d.count, live };
    if (q.has('debug')) $('note').textContent = `${backend} ${Math.round(latency)}ms ${d.count} ${live ? 'live' : 'sync'}`;
  }
}

// ---- picture
const srcSize = () => still ? [still.naturalWidth, still.naturalHeight] : [video.videoWidth, video.videoHeight];
function fit() {
  if (recorder) return;
  const [vw, vh] = srcSize();
  // The camera fills the screen; a file keeps its own shape.
  const a = stream || !vw ? innerWidth / innerHeight : vw / vh;
  const long = crashed ? 720 : touch || cpu() ? 960 : 1280;
  const w = Math.round((a >= 1 ? long : long * a) / 4) * 4, h = Math.round((a >= 1 ? long / a : long) / 4) * 4;
  if (cap.width === w && cap.height === h) return;
  cap.width = w; cap.height = h; id++; R.resize(w, h);
}
function grab() {
  const [vw, vh] = srcSize(); if (!vw) return false;
  const s = Math.max(cap.width / vw, cap.height / vh) * zoom, w = vw * s, h = vh * s, mirror = stream && facing === 'user';
  cx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? cap.width : 0, 0);
  cx.drawImage(still || video, (cap.width - w) / 2, (cap.height - h) / 2, w, h);
  return true;
}
function detect() {
  let w, h;
  if (fixed) [w, h] = fixed;
  else {
    const long = crashed ? 320 : prefer === 'safari' ? 384 : cpu() ? 448 : 640, k = long / Math.max(cap.width, cap.height);
    w = Math.max(32, Math.round(cap.width * k / 32) * 32); h = Math.max(32, Math.round(cap.height * k / 32) * 32);
  }
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  sx.drawImage(cap, 0, 0, w, h);
  const px = sx.getImageData(0, 0, w, h).data.buffer;
  busy = true; watch(6000); worker.postMessage({ type: 'run', id, w, h, px }, [px]);
}
let last = 0, fresh = false, calm = 0;
const calmMotion = matchMedia('(prefers-reduced-motion:reduce)'); // slower for people who asked their device for less motion
function loop(t) {
  requestAnimationFrame(loop);
  if (!running || t - last < 30) return;
  const dt = Math.min(100, t - last); last = t; fit();
  if (still || video.readyState >= 2) {
    // Until the detector is ready (or when it is slow) the plain camera keeps running.
    if (!ready || live) { if (grab()) { R.setFrame(cap); fresh = true; if (ready && !busy) detect(); } }
    else if (ready && !busy && grab()) detect();
  }
  if (fresh) { S.time += dt / 1000 * S.speed * (calmMotion.matches ? .3 : 1); R.render(S); view.style.visibility = ''; }
  if (recorder) $('clock').textContent = new Date(performance.now() - recStart).toISOString().slice(14, 19);
}

function open() {
  cover?.close(); cover = null;
  try { R ||= createRenderer(view, touch || cpu() ? 1.2 : 1); } catch (e) { console.error(e); home(); return say('gl'); }
  store.set('glitch-running', '1'); clearTimeout(calm); calm = setTimeout(() => store.set('glitch-running', null), 30000);
  running = true; fresh = false; zoom = 1; id++; awake(); latency = 0; live = false; R.setMask(new Uint8Array(1), 1, 1); view.style.visibility = 'hidden';
  view.className = stream ? 'cover' : '';
  video.className = stream ? (facing === 'user' ? 'cover mirror' : 'cover') : '';
  $('intro').hidden = true; $('bar').hidden = false; $('flip').style.visibility = stream ? '' : 'hidden';
  if (!ready && !note) say('warming'); else if (ready) say(null);
}
function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (srcUrl) URL.revokeObjectURL(srcUrl); srcUrl = null; video.removeAttribute('src'); video.srcObject = null; }
async function camera() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    stop(); stream = s; video.srcObject = s; await video.play(); open();
  } catch (e) { say(e.name === 'NotAllowedError' ? 'denied' : 'nocam'); }
}

// ---- loading a video file: choosing -> video -> detector -> first erased frame
let stage = null, job = 0;
function show(s) { stage = s; $('load').hidden = !s; paint(); }
function paint() {
  if (!stage) return;
  const p = stage === 'detector' && detected < 1 ? Math.round(detected * 100) : null; // a number only where there is one
  const T = TEXT[lang];
  $('stage').textContent = stage === 'choosing' ? T.choosing : stage === 'video' ? T.opening : p === null ? T.warming : T.loading(p);
  $('track').className = p === null ? 'wait' : ''; $('track').firstElementChild.style.width = p === null ? '' : p + '%';
  p === null ? $('track').removeAttribute('aria-valuenow') : $('track').setAttribute('aria-valuenow', p);
}
function pick() { show('choosing'); $('file').click(); }
function leave() { // back to the start screen, or to the camera if nothing was chosen
  const chosen = stage !== 'choosing'; job++; show(null);
  if (chosen) home();
}
function home() { running = false; stop(); say(null); lock?.release().catch(() => {}); lock = null; $('bar').hidden = $('panel').hidden = true; $('intro').hidden = false; store.set('glitch-running', null); clearTimeout(calm); cap.width = cap.height = 1; R?.resize(2, 2); showCover(); }
async function file(f) {
  if (!f) return show(null);
  const me = ++job;
  running = false; stop(); say(null); show('video'); srcUrl = URL.createObjectURL(f); video.src = srcUrl;
  try {
    await video.play(); // also makes phones decode the first frame
    if (me !== job) return;
    video.pause(); show('detector'); begin();
  } catch { if (me === job) { leave(); say('badfile'); } }
}
function begin() {
  if (stage !== 'detector' || !ready) return;
  show('first'); video.currentTime = 0; open(); video.play().catch(() => {});
}

// ---- recording
let recorder = null, recStart = 0, blob = null, clipUrl = null, starting = false, lock = null;
async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
function result(b) {
  blob = b; clipUrl = URL.createObjectURL(b); running = false; video.pause();
  const movie = b.type.startsWith('video'); $('clip').hidden = !movie; $('shot').hidden = movie; $('result').hidden = false;
  if (movie) { $('clip').src = clipUrl; $('clip').play().catch(() => {}); } else $('shot').src = clipUrl;
}
function photo() { if (fresh) view.toBlob(b => b && result(b), 'image/jpeg', .95); }
async function record() {
  if (recorder) return recorder.stop();
  if (starting || !fresh) return;
  starting = true; try { await startRecording(); } finally { starting = false; }
}
async function startRecording() {
  let mic = null;
  if (sound && stream) try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { say('nomic'); setTimeout(() => note?.[0] === 'nomic' && say(null), 4000); }
  const type = [mic ? 'video/mp4;codecs=avc1.42E01E,mp4a.40.2' : 'video/mp4;codecs=avc1.42E01E', 'video/mp4', mic ? 'video/webm;codecs=vp9,opus' : 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type || !view.captureStream) { mic?.getTracks().forEach(t => t.stop()); return say('norec'); }
  const out = view.captureStream(30); mic?.getAudioTracks().forEach(t => out.addTrack(t));
  if (srcUrl) { video.loop = false; video.currentTime = 0; video.onended = () => recorder?.stop(); video.play().catch(() => {}); } // a file is recorded once, from start to end
  const parts = [], r = new MediaRecorder(out, { mimeType: type, videoBitsPerSecond: 14e6 }); // noise needs bits
  r.ondataavailable = e => e.data.size && parts.push(e.data);
  r.onstop = () => {
    out.getTracks().forEach(t => t.stop()); recorder = null; video.loop = true; video.onended = null; document.body.classList.remove('recording'); $('clock').hidden = true;
    if (!parts.length) return;
    result(new Blob(parts, { type: type.split(';')[0] }));
  };
  $('panel').hidden = true; $('adjust').setAttribute('aria-expanded', false);
  recStart = performance.now(); recorder = r; r.start(1000); document.body.classList.add('recording'); $('clock').hidden = false;
}
async function save() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const name = `glitch_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${{ 'image/jpeg': 'jpg', 'video/mp4': 'mp4' }[blob.type] || 'webm'}`;
  const f = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = clipUrl; a.download = name; a.click();
}
function discard() { $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); $('shot').removeAttribute('src'); URL.revokeObjectURL(clipUrl); blob = null; $('result').hidden = true; running = true; video.play().catch(() => {}); }

// ---- controls
function setLang(l) {
  lang = l; document.documentElement.lang = l; $('lang').textContent = l === 'en' ? '日本語' : 'English';
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = TEXT[l][e.dataset.t];
  [...$('looks').children].forEach((b, i) => b.textContent = TEXT[l].looks[i]);
  if (note) say(...note);
  paint();
}
TEXT.en.looks.forEach((_, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === S.look);
  b.onclick = () => { S.look = i; [...$('looks').children].forEach((e, j) => e.setAttribute('aria-checked', i === j)); };
  $('looks').append(b);
});
$('lang').onclick = () => setLang(lang === 'en' ? 'ja' : 'en');
$('start').onclick = camera;
$('pick').onclick = $('pick2').onclick = pick; $('back').onclick = leave; $('file').oncancel = () => show(null);
$('file').onchange = e => { file(e.target.files[0]); e.target.value = ''; };
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; stream?.getTracks().forEach(t => t.stop()); camera(); };
$('adjust').onclick = () => { const h = $('panel').hidden = !$('panel').hidden; $('adjust').setAttribute('aria-expanded', !h); };
// slider positions are kept for the next visit on this device
let kept = {}; try { kept = JSON.parse(localStorage.getItem('erase')) || {}; } catch {}
for (const k of ['mix', 'noise', 'size', 'speed']) {
  if (typeof kept[k] === 'number') $(k).value = kept[k];
  S[k] = +$(k).value;
  $(k).oninput = e => { kept[k] = S[k] = +e.target.value; try { localStorage.setItem('erase', JSON.stringify(kept)); } catch {} };
}
const types = [...document.querySelectorAll('#type button')];
const setType = n => { S.type = n; types.forEach((b, i) => b.setAttribute('aria-checked', i === n)); };
types.forEach((b, i) => b.onclick = () => { setType(kept.type = i); store.set('erase', JSON.stringify(kept)); });
setType([0, 1, 2].includes(kept.type) ? kept.type : 0);
for (const k of ['bars', 'mask']) $(k).onclick = () => { S[k] = !S[k]; $(k).setAttribute('aria-pressed', S[k]); };
$('sound').onclick = () => { sound = !sound; $('sound').setAttribute('aria-pressed', sound); };
$('home').onclick = home; $('photo').onclick = photo;
// pinch (or scroll) to zoom
const fingers = new Map(); let grip = 0;
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
let zoomT; const setZoom = z => { zoom = Math.min(5, Math.max(1, z)); $('note').textContent = zoom.toFixed(1) + '×'; clearTimeout(zoomT); zoomT = setTimeout(() => note ? say(...note) : say(null), 900); };
view.onpointerdown = e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) grip = spread() / zoom; };
view.onpointermove = e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) setZoom(spread() / grip); };
view.onpointerup = view.onpointercancel = view.onpointerleave = e => fingers.delete(e.pointerId);
view.onwheel = e => setZoom(zoom * Math.exp(-e.deltaY / 500));
$('rec').onclick = record; $('save').onclick = save; $('discard').onclick = discard;
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (recorder) recorder.stop(); } else if (running) { video.play().catch(() => {}); awake(); } });
navigator.serviceWorker?.register('./sw.js').catch(() => {});

let cover = null;
function showCover() {
  if (cover) return;
  const c = $('cover').cloneNode(); $('cover').replaceWith(c); // a closed WebGL canvas cannot be used again
  try { cover = createCover(c); } catch (e) { console.error(e); $('intro').classList.add('plain'); if (e.message === 'WebGL2') { say('gl'); $('start').disabled = $('pick').disabled = true; } }
}
$('more').onclick = () => { const h = $('about').hidden = !$('about').hidden; $('more').setAttribute('aria-expanded', !h); };
startDetector(); setLang('en'); showCover(); requestAnimationFrame(loop);

// Development only: ?test=1 runs on a still picture that exists in preview builds.
if (q.has('test')) { const i = new Image(); i.onload = () => { still = i; open(); }; i.src = './test.jpg'; }
