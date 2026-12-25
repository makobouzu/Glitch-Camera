import { createRenderer } from './render.js';
import { createFlicker } from './flicker.js';
import { createCover } from './cover.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const TEXT = {
  en: { lead: 'A camera that finds people and breaks only them. Everything else stays as it is.', how: 'YOLO draws a rectangle around each person. Inside it the picture breaks, holds, and comes back.', start: 'Open camera', pick: 'Use a video file',
    privacy: 'Everything is processed on this device. No image is sent anywhere.', amount: 'Glitch', adjust: 'Glitch amount', color: 'Color', flip: 'Switch camera', back: 'Back', video: 'Video', photo: 'Photo', mode: 'Mode', zoom: 'Zoom', sound: 'Record sound', shoot: 'Take photo', rec: 'Record', stop: 'Stop recording', last: 'Your shots', camera: 'Back to camera', prev: 'Previous', next: 'Next', first: 'The first time takes a little longer. After that it opens quickly.', nobody: 'Point it at people', where: 'Tap the thumbnail to save your shot', nomic: 'Microphone access was refused. Recording without sound.', choosing: 'Waiting for the video', opening: 'Loading video', discard: 'Delete', save: 'Save',
    looks: ['None', 'Neon', 'Cold', 'Amber', 'Green', 'Mono'], loading: p => `Loading detector ${p}%`, warming: 'Starting detector', failed: 'The detector could not start. Open the camera again to retry.',
    denied: 'Camera access was refused. Allow it in the browser settings, then try again.', nocam: 'No camera was found. You can use a video file instead.', badfile: 'This video could not be played.', norec: 'Recording is not supported in this browser.', gl: 'This browser does not support WebGL2.' },
  ja: { lead: '人を検出し、その部分だけを壊すカメラ。それ以外の風景はそのまま写る。', how: 'YOLOが人を四角く囲み、その内側の像だけが、壊れたり、元に戻ったりを繰り返す。', start: 'カメラを起動', pick: '動画ファイルを使う',
    privacy: '処理はすべてこの端末の中で行われ、映像が外部に送信されることはありません。', amount: 'かかり具合', adjust: 'グリッチのかかり具合', color: '色味', flip: 'カメラを切り替え', back: '戻る', video: 'ビデオ', photo: '写真', mode: 'モード', zoom: 'ズーム', sound: '音声を録音', shoot: '写真を撮る', rec: '録画', stop: '録画を停止', last: '撮ったもの', camera: 'カメラに戻る', prev: '前へ', next: '次へ', first: '初回は準備に少し時間がかかります。次からはすぐに開きます。', nobody: '人にカメラを向けてください', where: '保存はサムネイルから', nomic: 'マイクが使えないため、音声なしで録画します。', choosing: '動画の受け取りを待っています', opening: '動画を読み込み中', discard: '削除', save: '保存',
    looks: ['なし', 'ネオン', '寒色', '琥珀', '緑', '白黒'], loading: p => `検出モデルを読み込み中 ${p}%`, warming: '検出を準備中', failed: '検出を開始できませんでした。もう一度カメラを開いてください。',
    denied: 'カメラの使用が許可されていません。ブラウザの設定で許可してから、もう一度お試しください。', nocam: 'カメラが見つかりません。動画ファイルを使うこともできます。', badfile: 'この動画は再生できませんでした。', norec: 'このブラウザは録画に対応していません。', gl: 'このブラウザはWebGL2に対応していません。' },
};
let lang = 'en', note = null;
const say = (k, a) => { note = k && [k, a]; const v = k ? TEXT[lang][k] : ''; $('note').textContent = typeof v === 'function' ? v(a) : v; };

// ---- state
const S = { noise: .85, size: .45, amount: .6, look: 0, time: 0 };
const video = $('src'), view = $('view');
const flicker = createFlicker(), movie = () => document.body.classList.contains('movie');
let zoom = 1, sound = false, ultra = null, wide = false, broken = false, retries = 0, lonely = 0; // ultra: id of the 0.5x camera, wide: it is in use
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
function restart() { // the GPU hung or gave nonsense: begin again on the CPU. The CPU gets one more chance too.
  if (cpu() && retries++) { broken = true; worker?.terminate(); clearTimeout(watchdog); if (running || stage) leave(true); return say('failed'); }
  if (!cpu()) prefer = 'wasm';
  ready = busy = false; startDetector(); if (running && !stage) show('detector');
}
const watch = ms => { clearTimeout(watchdog); if (ms) watchdog = setTimeout(restart, cpu() ? ms * 2 : ms); };
function startDetector() {
  broken = false; detected = 0; worker?.terminate(); worker = new Worker('./detector.js', { type: 'module' });
  worker.onerror = restart; worker.onmessage = onDetector;
  worker.postMessage({ type: 'init', prefer });
}
function onDetector({ data: d }) {
  if (d.type === 'progress') { detected = d.p; paint(); if (d.p >= 1) watch(25000); }
  else if (d.type === 'ready') { watch(0); ready = true; backend = d.backend; fixed = d.fixed; begin(); }
  else if (d.type === 'error') { busy = false; console.error(d.message); restart(); }
  else {
    busy = false; watch(0);
    latency = latency ? latency * .85 + d.ms * .15 : d.ms;
    // Fast enough: show each frame with its own mask, so nobody slips out. Too slow: keep the picture live.
    if (live ? latency < 85 : latency > 120) live = !live;
    if (!R || d.id !== id) return;
    const now = performance.now() / 1000;
    if (stage === 'first') { show(null); lonely = now; retries = 0; flicker.reset(); }
    mark(flicker.update(d.boxes, now));
    if (d.boxes.length) { lonely = now; if (note?.[0] === 'nobody') say(null); }
    else if (now - lonely > 3 && !note && !recorder) say('nobody');
    if (!live) { R.setFrame(cap); fresh = true; }
    window.__stats = { backend, ms: Math.round(latency), count: d.boxes.length, live };
    if (q.has('debug')) $('note').textContent = `${backend} ${Math.round(latency)}ms ${d.boxes.length} ${live ? 'live' : 'sync'}`;
  }
}

// ---- picture
let shape = 1; // width / height of the picture
function layout() { // photo 4:3, video 16:9, as phones do; a file keeps its own shape
  if (recorder || $('bar').hidden) return;
  const W = innerWidth, H = innerHeight, tall = H >= W, bar = tall ? $('bar').offsetHeight : $('bar').offsetWidth, top = $('top').offsetHeight;
  const [vw, vh] = srcSize(), own = !stream && !still && vw, r = movie() ? 16 / 9 : 4 / 3, a = own ? vw / vh : tall ? 1 / r : r;
  let w, h, x, y;
  if (tall) {
    h = Math.min(H, W / a); w = own ? h * a : W; x = (W - w) / 2;
    y = own ? Math.max(0, Math.min((H - bar - h + top) / 2, H - h)) : movie() ? Math.min(top, H - h) : Math.max(0, Math.min(top, H - h - bar));
  } else { h = Math.min(H, (W - bar) / a); w = h * a; x = (W - bar - w) / 2; y = (H - h) / 2; }
  shape = w / h; Object.assign($('frame').style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
}
// a thin frame for a moment: this person has been found
function mark(boxes) {
  if (recorder) return;
  for (const [x, y, X, Y] of boxes) {
    const i = document.createElement('i'); Object.assign(i.style, { left: x * 100 + '%', top: y * 100 + '%', width: (X - x) * 100 + '%', height: (Y - y) * 100 + '%' });
    i.onanimationend = () => i.remove(); $('found').append(i);
  }
}
addEventListener('resize', layout);
const srcSize = () => still ? [still.naturalWidth, still.naturalHeight] : [video.videoWidth, video.videoHeight];
function fit() {
  if (recorder) return;
  const a = shape;
  const long = crashed ? 720 : touch || cpu() ? 960 : 1280;
  const w = Math.round((a >= 1 ? long : long * a) / 4) * 4, h = Math.round((a >= 1 ? long / a : long) / 4) * 4;
  if (cap.width === w && cap.height === h) return;
  cap.width = w; cap.height = h; id++; R.resize(w, h);
}
function grab() {
  const [vw, vh] = srcSize(); if (!vw) return false;
  const s = Math.max(cap.width / vw, cap.height / vh) * zoom, w = vw * s, h = vh * s, mirror = stream && !wide && facing === 'user';
  cx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? cap.width : 0, 0);
  cx.drawImage(still || video, (cap.width - w) / 2, (cap.height - h) / 2, w, h);
  return true;
}
function detect() {
  let w, h;
  if (fixed) [w, h] = fixed;
  else {
    const long = crashed ? 320 : cpu() ? 448 : 640, k = long / Math.max(cap.width, cap.height);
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
  if (fresh) { S.time += dt / 1000 * (calmMotion.matches ? .3 : 1);
    const mw = Math.max(1, cap.width >> 2), mh = Math.max(1, cap.height >> 2);
    R.setMask(flicker.draw(t / 1000, S.amount, mw, mh, calmMotion.matches), mw, mh); R.render(S); view.style.visibility = ''; }
  if (recorder) $('clock').textContent = new Date(performance.now() - recStart).toISOString().slice(14, 19);
}

function open() {
  cover?.close(); cover = null;
  try { R ||= createRenderer(view, touch || cpu() ? 1.2 : 1); } catch (e) { console.error(e); home(); return say('gl'); }
  store.set('glitch-running', '1'); clearTimeout(calm); calm = setTimeout(() => store.set('glitch-running', null), 30000);
  running = true; fresh = false; id++; awake(); latency = 0; live = false; flicker.reset(); view.style.visibility = 'hidden';
  video.className = stream && facing === 'user' ? 'mirror' : '';
  $('intro').hidden = true; $('bar').hidden = $('top').hidden = false;
  $('flip').classList.toggle('gone', !stream); $('sound').hidden = !stream; layout(); lenses(); say(null);
}
function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; if (srcUrl) URL.revokeObjectURL(srcUrl); srcUrl = null; video.removeAttribute('src'); video.srcObject = null; }
async function camera(lens) {
  if (broken || !worker) startDetector();
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(lens ? { deviceId: { exact: lens } } : { facingMode: facing }), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    stop(); stream = s; wide = !!lens; zoom = 1; video.srcObject = s; await video.play();
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    ultra = all.find(d => d.kind === 'videoinput' && /ultra.?wide|超広角/i.test(d.label))?.deviceId || null;
    if (running) return open(); // only the lens or the side has changed
    show('detector'); begin();
  } catch (e) { console.error(e); if (lens) return camera(); if (!stream && running) home(); say(e.name === 'NotAllowedError' ? 'denied' : 'nocam'); }
}

// ---- loading a video file: choosing -> video -> detector -> first detection. The camera starts at 'detector'; nothing can be touched before the end.
let stage = null, job = 0;
function show(s) { stage = s; $('load').hidden = !s; paint(); }
function paint() {
  if (!stage) return;
  const p = stage === 'detector' && detected < 1 ? Math.round(detected * 100) : null; // a number only where there is one
  const T = TEXT[lang];
  $('hint').hidden = stage !== 'detector'; $('stage').textContent = stage === 'choosing' ? T.choosing : stage === 'video' ? T.opening : p === null ? T.warming : T.loading(p);
  $('track').className = p === null ? 'wait' : ''; $('track').firstElementChild.style.width = p === null ? '' : p + '%';
  p === null ? $('track').removeAttribute('aria-valuenow') : $('track').setAttribute('aria-valuenow', p);
}
function pick() { show('choosing'); $('file').click(); }
function leave(all) { // back to the start screen
  const chosen = all === true || stage !== 'choosing'; job++; show(null);
  if (chosen) home();
}
function home() { running = false; stop(); say(null); lock?.release().catch(() => {}); lock = null; tray(null); $('bar').hidden = $('top').hidden = true; $('intro').hidden = false; store.set('glitch-running', null); clearTimeout(calm); cap.width = cap.height = 1; R?.resize(2, 2); showCover(); }
async function file(f) {
  if (!f) return show(null);
  const me = ++job;
  if (broken || !worker) startDetector();
  running = false; stop(); say(null); show('video'); srcUrl = URL.createObjectURL(f); video.src = srcUrl;
  try {
    await video.play(); // also makes phones decode the first frame
    if (me !== job) return;
    video.pause(); show('detector'); begin();
  } catch { if (me === job) { leave(); say('badfile'); } }
}
function begin() {
  if (stage !== 'detector' || !ready) return;
  show('first'); if (srcUrl) video.currentTime = 0; open(); video.play().catch(() => {});
}

// ---- recording
let recorder = null, recStart = 0, shots = [], at = 0, starting = false, lock = null;
async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
function thumb() { const c = document.createElement('canvas'), n = 150, k = n / Math.min(view.width, view.height); c.width = c.height = n; c.getContext('2d').drawImage(view, (n - view.width * k) / 2, (n - view.height * k) / 2, view.width * k, view.height * k); return c.toDataURL('image/jpeg', .8); }
function result(blob) { // like a phone: the shot goes to the thumbnail and the camera stays open
  shots.push({ blob, url: URL.createObjectURL(blob), thumb: thumb(), movie: blob.type.startsWith('video') });
  while (shots.length > 20) URL.revokeObjectURL(shots.shift().url);
  lastShot(); $('last').classList.remove('pop'); void $('last').offsetWidth; $('last').classList.add('pop');
  if (!store.get('glitch-saved')) { say('where'); setTimeout(() => note?.[0] === 'where' && say(null), 5000); }
}
function lastShot() { const s = shots.at(-1); $('last').style.backgroundImage = s ? `url(${s.thumb})` : ''; $('last').disabled = !s; }
function look(i) { // the viewer
  if (!shots.length) return close();
  at = Math.min(shots.length - 1, Math.max(0, i)); const s = shots[at];
  $('clip').pause(); $('clip').hidden = !s.movie; $('shot').hidden = s.movie; $('result').hidden = false; running = false; video.pause();
  if (s.movie) { $('clip').src = s.url; $('clip').play().catch(() => {}); } else $('shot').src = s.url;
  $('nth').textContent = `${at + 1} / ${shots.length}`; $('prev').classList.toggle('gone', !at); $('next').classList.toggle('gone', at === shots.length - 1);
}
function close() { $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); $('shot').removeAttribute('src'); $('result').hidden = true; running = true; lonely = performance.now() / 1000; video.play().catch(() => {}); }
function photo() {
  if (!fresh) return;
  $('blink').classList.remove('go'); void $('blink').offsetWidth; $('blink').classList.add('go');
  view.toBlob(b => b && result(b), 'image/jpeg', .95);
}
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
    out.getTracks().forEach(t => t.stop()); recorder = null; video.loop = true; video.onended = null; document.body.classList.remove('recording'); $('clock').hidden = true; shutter(); layout(); if (running) video.play().catch(() => {});
    if (!parts.length) return;
    result(new Blob(parts, { type: type.split(';')[0] }));
  };
  tray(null); say(note?.[0] === 'nomic' ? 'nomic' : null);
  recStart = performance.now(); recorder = r; r.start(1000); document.body.classList.add('recording'); $('clock').textContent = '00:00'; $('clock').hidden = false; shutter();
}
async function save() {
  const { blob, url } = shots[at]; store.set('glitch-saved', '1');
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const name = `glitch_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${{ 'image/jpeg': 'jpg', 'video/mp4': 'mp4' }[blob.type] || 'webm'}`;
  const f = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
}
function discard() { URL.revokeObjectURL(shots[at].url); shots.splice(at, 1); lastShot(); look(at); }

// ---- controls
function setLang(l) {
  lang = l; document.documentElement.lang = l; $('lang').textContent = l === 'en' ? '日本語' : 'English';
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = TEXT[l][e.dataset.t];
  for (const e of document.querySelectorAll('[data-a]')) e.setAttribute('aria-label', TEXT[l][e.dataset.a]);
  [...$('looks').children].forEach((b, i) => b.lastChild.textContent = TEXT[l].looks[i]);
  shutter();
  if (note) say(...note);
  paint();
}
TEXT.en.looks.forEach((_, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === S.look);
  b.append(document.createElement('canvas'), document.createElement('span'));
  b.onclick = () => { S.look = i; $('color').classList.toggle('set', i > 0); [...$('looks').children].forEach((e, j) => e.setAttribute('aria-checked', i === j)); };
  $('looks').append(b);
});
$('lang').onclick = () => setLang(lang === 'en' ? 'ja' : 'en');
$('start').onclick = () => camera();
$('pick').onclick = pick; $('back').onclick = leave; $('file').oncancel = () => show(null);
$('file').onchange = e => { file(e.target.files[0]); e.target.value = ''; };
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; stream?.getTracks().forEach(t => t.stop()); camera(); };
function shutter() { $('shutter').setAttribute('aria-label', TEXT[lang][recorder ? 'stop' : movie() ? 'rec' : 'shoot']); }
function setMode(m) { // 0 video, 1 photo
  if (recorder) return;
  document.body.classList.toggle('movie', !m); [...$('mode').children].forEach((b, i) => b.setAttribute('aria-checked', i === m)); shutter(); layout();
}
[...$('mode').children].forEach((b, i) => b.onclick = () => setMode(i));
$('shutter').onclick = () => movie() ? record() : photo();
// one tray at a time; the zoom buttons make room for it
function tray(name) {
  for (const [b, t] of [['color', 'looks'], ['adjust', 'panel']]) { const on = t === name && $(t).hidden; $(t).hidden = !on; $(b).setAttribute('aria-expanded', on); }
  $('zoom').hidden = !$('looks').hidden || !$('panel').hidden;
  if (!$('looks').hidden) swatches();
}
$('color').onclick = () => tray('looks'); $('adjust').onclick = () => tray('panel');
function swatches() { // what the camera sees right now, in every color
  if (!fresh) return;
  [...$('looks').children].forEach((b, i) => {
    const c = b.firstChild, n = c.width = c.height = 120, k = n / Math.min(view.width, view.height); R.render({ ...S, look: i });
    c.getContext('2d').drawImage(view, (n - view.width * k) / 2, (n - view.height * k) / 2, view.width * k, view.height * k);
  });
  R.render(S);
}
// settings are kept for the next visit on this device
let kept = {}; try { kept = JSON.parse(store.get('glitch')) || {}; } catch {}
const amount = v => { S.amount = v; $('amount').value = v; $('value').textContent = Math.round(v * 100) + '%'; };
amount(typeof kept.amount === 'number' ? kept.amount : S.amount);
$('amount').oninput = e => { amount(kept.amount = +e.target.value); store.set('glitch', JSON.stringify(kept)); };
$('sound').onclick = () => { sound = !sound; $('sound').setAttribute('aria-pressed', sound); };
$('home').onclick = home;
// zoom: buttons, pinch or scroll
const factor = () => zoom * (wide ? .5 : 1);
function lenses() {
  const steps = ultra && facing === 'environment' ? [.5, 1, 2, 3] : [1, 2, 3], now = factor(), on = steps.findLastIndex(z => now >= z - .01);
  $('zoom').replaceChildren(...steps.map((z, i) => {
    const b = document.createElement('button'), f = i === on ? now : z; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === on);
    b.textContent = (f < 1 ? f.toFixed(1).slice(1) : String(+f.toFixed(1))) + (i === on ? '×' : '');
    b.onclick = async () => { if (z < 1 !== wide) { stream?.getTracks().forEach(t => t.stop()); await camera(z < 1 ? ultra : undefined); } setZoom(z / (wide ? .5 : 1)); };
    return b;
  }));
}
const setZoom = z => { zoom = Math.min(wide ? 10 : 5, Math.max(1, z)); lenses(); };
const fingers = new Map(); let grip = 0, from = null;
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
view.onpointerdown = e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); from = fingers.size === 1 ? [e.clientX, e.clientY] : null; if (fingers.size === 2) grip = spread() / zoom; };
view.onpointermove = e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) setZoom(spread() / grip); };
view.onpointerup = e => { // swipe sideways: photo / video. Up: glitch settings. Down or tap: close them.
  if (from && !recorder) {
    const x = e.clientX - from[0], y = e.clientY - from[1], open = !$('looks').hidden || !$('panel').hidden;
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) setMode(x < 0 ? 1 : 0);
    else if (y < -50 && $('panel').hidden) tray('panel');
    else if (open && y > -10) tray(null);
  }
  from = null; fingers.delete(e.pointerId);
};
view.onpointercancel = view.onpointerleave = e => { from = null; fingers.delete(e.pointerId); };
view.onwheel = e => setZoom(zoom * Math.exp(-e.deltaY / 500));
$('last').onclick = () => look(shots.length - 1); $('close').onclick = close; $('prev').onclick = () => look(at - 1); $('next').onclick = () => look(at + 1);
let sx0 = null; $('shot').onpointerdown = e => { sx0 = e.clientX; e.preventDefault(); }; $('shot').onpointerup = e => { const d = e.clientX - sx0; if (Math.abs(d) > 40) look(at + (d < 0 ? 1 : -1)); };
addEventListener('keydown', e => { if (e.code === 'Space' && running && !stage && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); $('shutter').click(); } });
$('save').onclick = save; $('discard').onclick = discard;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (busy || (!ready && !broken))) watch(busy ? 6000 : 25000); // a sleeping phone may have lost the answer
  if (document.hidden) { watch(0); if (recorder) recorder.stop(); } else if (running && !stage) { video.play().catch(() => {}); awake(); } });
navigator.serviceWorker?.register('./sw.js').catch(() => {});

let cover = null;
function showCover() {
  if (cover) return;
  const c = $('cover').cloneNode(); $('cover').replaceWith(c); // a closed WebGL canvas cannot be used again
  try { cover = createCover(c); } catch (e) { console.error(e); $('intro').classList.add('plain'); if (e.message === 'WebGL2') { say('gl'); $('start').disabled = $('pick').disabled = true; } }
}
$('more').onclick = () => { const h = $('about').hidden = !$('about').hidden; $('more').setAttribute('aria-expanded', !h); };
startDetector(); lastShot(); setMode(1); setLang('en'); showCover(); requestAnimationFrame(loop);

// Development only: ?test=1 runs on a still picture that exists in preview builds.
if (q.has('test')) { const i = new Image(); i.onload = () => { still = i; show('detector'); begin(); }; i.src = './test.jpg'; }
