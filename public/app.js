import { createRenderer } from './render.js';
import { createFlicker } from './flicker.js';
import { createCover } from './cover.js';
import { createDial } from './dial.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const TEXT = {
  en: { lead: 'A camera that recognizes people and glitches them.', feature: 'Features', safe: 'Privacy', credit: 'Credits', source: 'Source code', enter: 'Open in a new tab', iphone: 'iPhone app (App Store)', offer: 'There is an iPhone app', offerwhy: 'It is free, and your shots go straight to Photos.', getapp: 'Open the App Store', stay: 'Continue on the web', policy: 'Privacy policy',
    f1: 'Recognizes people and applies a glitch only to them', f2: 'Takes photos and videos, and saves them to the device', f3: 'Glitch strength adjustable from 0 to 100', f4: 'In videos, the sound breaks up at the same moments as the picture (sound recording can be turned off)', f5: 'Four color looks: None, Neon, Cold and Mono',
    p1: 'All processing happens on the device', p2: 'Pictures and sound are never sent anywhere', p3: 'No ads and no account', origin: '2021.04.11 Based on “An Experiment in Erasing People” (post on X)',
    amount: 'Effect', adjust: 'Effect', info: 'About and language', shut: 'Close', language: 'Language', retry: 'Try again', color: 'Color', flip: 'Switch camera', video: 'Video', photo: 'Photo', mode: 'Mode', sound: 'Record sound', shoot: 'Take photo', rec: 'Record', stop: 'Stop recording', last: 'Your shots', camera: 'Back to camera', today: 'Today', yesterday: 'Yesterday', play: 'Play or pause', mute: 'Sound', seek: 'Position', delphoto: 'Delete Photo', delvideo: 'Delete Video', first: 'The first time takes a little longer. After that it opens quickly.', nobody: 'Point it at people', where: 'Tap the thumbnail to save your shot', nomic: 'Microphone access was refused. Recording without sound.', discard: 'Delete', save: 'Save',
    looks: ['None', 'Neon', 'Cold', 'Mono'], loading: p => `Loading detector ${p}%`, warming: 'Starting detector', failed: 'The detector could not start.',
    denied: 'Camera access was refused. Allow it in the browser settings, then try again.', nocam: 'No camera was found.', norec: 'Recording is not supported in this browser.', gl: 'This browser does not support WebGL2.' },
  ja: { lead: '人を画像認識して、グリッチをかけるカメラ', feature: '機能', safe: 'プライバシー', credit: '制作', source: 'ソースコード', enter: '新しいタブで開く', iphone: 'iPhoneアプリ（App Store）', offer: 'iPhoneアプリ版があります', offerwhy: '無料で使えます。撮ったものは写真アプリに直接保存されます。', getapp: 'App Storeを開く', stay: 'Web版を使う', policy: 'プライバシーポリシー',
    f1: '人を認識し、その部分だけにグリッチをかける', f2: '写真とビデオを撮影し、端末に保存できる', f3: 'グリッチの強さを0から100で調整できる', f4: 'ビデオの音声にも、映像と同じ瞬間にノイズが入る（録音はオフにできる）', f5: '色味は、なし、ネオン、寒色、白黒の4種類から選べる',
    p1: '処理はすべて端末の中だけで行う', p2: '映像や音声を外部に送信しない', p3: '広告もアカウント登録もない', origin: '2021.04.11 人を消す実験(Xの投稿)をアプリ化したもの',
    amount: 'エフェクト', adjust: 'エフェクト', info: '概要と言語', shut: '閉じる', language: '言語', retry: 'もう一度試す', color: '色味', flip: 'カメラを切り替え', video: 'ビデオ', photo: '写真', mode: 'モード', sound: '音声を録音', shoot: '写真を撮る', rec: '録画', stop: '録画を停止', last: '撮ったもの', camera: 'カメラに戻る', today: '今日', yesterday: '昨日', play: '再生と一時停止', mute: '音', seek: '再生位置', delphoto: '写真を削除', delvideo: 'ビデオを削除', first: '初回は準備に少し時間がかかります。次からはすぐに開きます。', nobody: '人にカメラを向けてください', where: '保存はサムネイルから', nomic: 'マイクが使えないため、音声なしで録画します。', discard: '削除', save: '保存',
    looks: ['なし', 'ネオン', '寒色', '白黒'], loading: p => `検出モデルを読み込み中 ${p}%`, warming: '検出を準備中', failed: '検出を開始できませんでした。',
    denied: 'カメラの使用が許可されていません。ブラウザの設定で許可してから、もう一度お試しください。', nocam: 'カメラが見つかりません。', norec: 'このブラウザは録画に対応していません。', gl: 'このブラウザはWebGL2に対応していません。' },
};
let lang = 'en', note = null;
const say = (k, a) => { note = k && [k, a]; const v = k ? TEXT[lang][k] : ''; $('note').textContent = typeof v === 'function' ? v(a) : v; };

// ---- state
const S = { noise: .85, size: .45, amount: .5, look: 1, time: 0 };
const video = $('src'), view = $('view');
const flicker = createFlicker(), movie = () => document.body.classList.contains('movie');
let zoom = 1, sound = true, broken = false, retries = 0, lonely = 0;
let R, facing = 'environment', stream = null, running = false, still = null;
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
  if (cpu() && retries++) { broken = true; worker?.terminate(); clearTimeout(watchdog); return fail('failed'); }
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
    flicker.update(d.boxes, now);
    if (d.boxes.length) { lonely = now; if (note?.[0] === 'nobody') say(null); }
    else if (now - lonely > 3 && !note && !recorder) say('nobody');
    if (!live) { R.setFrame(cap); fresh = true; }
    window.__stats = { backend, ms: Math.round(latency), count: d.boxes.length, live };
    if (q.has('debug')) $('note').textContent = `${backend} ${Math.round(latency)}ms ${d.boxes.length} ${live ? 'live' : 'sync'}`;
  }
}

// ---- picture
let shape = 1; // width / height of the picture
const desk = matchMedia('(min-width:900px) and (min-height:500px) and (orientation:landscape)'); // a computer or a large tablet: the controls lie on the picture
function layout() { // 16:9 for photos and videos alike, so the view stays put when the mode changes
  if (recorder || $('bar').hidden) return;
  const W = innerWidth, H = innerHeight, tall = H >= W, bar = tall ? $('bar').offsetHeight : $('bar').offsetWidth, top = $('top').offsetHeight;
  const a = tall ? 9 / 16 : 16 / 9;
  let w, h, x, y;
  if (tall) {
    h = Math.min(H, W / a); w = W; x = 0;
    y = Math.min(top, H - h);
  } else if (desk.matches) { h = Math.min(H, W / a); w = h * a; x = (W - w) / 2; y = (H - h) / 2; $('bar').style.setProperty('--w', w + 'px'); $('bar').style.setProperty('--y', y + 'px'); }
  else { h = Math.min(H, (W - bar) / a); w = h * a; x = (W - bar - w) / 2; y = (H - h) / 2; }
  shape = w / h; Object.assign($('frame').style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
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
  const s = Math.max(cap.width / vw, cap.height / vh) * zoom, w = vw * s, h = vh * s, mirror = stream && facing === 'user';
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
  if (fresh) { S.time += dt / 1000 * (calmMotion.matches ? .3 : 1 + .6 * Math.max(0, S.amount * 2 - 1));
    const mw = Math.max(1, cap.width >> 2), mh = Math.max(1, cap.height >> 2);
    // Up to the middle of the dial the glitch comes more and more often (95% of the time at 50). From there on it also gets wilder.
    const v = S.amount, wild = Math.max(0, v * 2 - 1), share = v <= .5 ? v * 1.9 : Math.min(1, .95 + wild * .1);
    S.noise = .85 + .75 * wild;
    R.setMask(flicker.draw(t / 1000, share, mw, mh, calmMotion.matches, wild * .16), mw, mh); R.render(S);
    broken_?.port.postMessage(flicker.level * (.35 + .65 * v)); view.style.visibility = ''; }
  if (recorder) $('clock').textContent = new Date(performance.now() - recStart).toISOString().slice(14, 19);
}

function open() {
  cover?.close(); cover = null;
  try { R ||= createRenderer(view, touch || cpu() ? 1.2 : 1); } catch (e) { console.error(e); return fail('gl'); }
  store.set('glitch-running', '1'); clearTimeout(calm); calm = setTimeout(() => store.set('glitch-running', null), 30000);
  running = true; fresh = false; id++; awake(); latency = 0; live = false; flicker.reset(); view.style.visibility = 'hidden';
  video.className = stream && facing === 'user' ? 'mirror' : '';
  $('bar').hidden = $('top').hidden = false;
  layout(); say(null);
}
function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
async function camera() {
  if (!running) show('detector');
  if (broken || !worker) startDetector();
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    stop(); stream = s; zoom = 1; video.srcObject = s; await video.play();
    const eyes = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput').length;
    $('flip').classList.toggle('gone', eyes === 1);
    if (running) return open(); // only the lens or the side has changed
    begin();
  } catch (e) { console.error(e); fail(e.name === 'NotAllowedError' ? 'denied' : 'nocam'); }
}

// ---- loading: detector -> first detection, or an error with a way to try again. Nothing can be touched before the end.
let stage = null, trouble = null;
let cover = null;
try { cover = createCover($('cover')); } catch (e) { console.error(e); $('load').classList.add('plain'); }
function show(s) {
  stage = s; $('load').hidden = !s; paint();
  if (!s) { $('cover')?.remove(); $('load').classList.add('plain'); } // only for the first start
}
function paint() {
  if (!stage) return;
  const bad = stage === 'error'; $('retry').hidden = !bad || trouble === 'gl'; $('track').hidden = bad;
  if (bad) { $('hint').hidden = true; $('stage').textContent = TEXT[lang][trouble]; return; }
  const p = stage === 'detector' && detected < 1 ? Math.round(detected * 100) : null; // a number only where there is one
  const T = TEXT[lang];
  $('hint').hidden = stage !== 'detector'; $('stage').textContent = p === null ? T.warming : T.loading(p);
  $('track').className = p === null ? 'wait' : ''; $('track').firstElementChild.style.width = p === null ? '' : p + '%';
  p === null ? $('track').removeAttribute('aria-valuenow') : $('track').setAttribute('aria-valuenow', p);
}
function fail(k) { // the camera or the detector is not available
  running = false; stop(); say(null); tray(null); lock?.release().catch(() => {}); lock = null; $('bar').hidden = $('top').hidden = true;
  store.set('glitch-running', null); clearTimeout(calm); trouble = k; show('error');
}
function begin() {
  if (stage !== 'detector' || !ready || !(stream || still)) return;
  show('first'); open(); video.play().catch(() => {});
}

// ---- recording
let recorder = null, recStart = 0, shots = [], at = 0, starting = false, lock = null;
async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
function thumb() { const c = document.createElement('canvas'), n = 150, k = n / Math.min(view.width, view.height); c.width = c.height = n; c.getContext('2d').drawImage(view, (n - view.width * k) / 2, (n - view.height * k) / 2, view.width * k, view.height * k); return c.toDataURL('image/jpeg', .8); }
function result(blob) { // like a phone: the shot goes to the thumbnail and the camera stays open
  shots.push({ blob, url: URL.createObjectURL(blob), thumb: thumb(), movie: blob.type.startsWith('video'), time: new Date() });
  while (shots.length > 20) URL.revokeObjectURL(shots.shift().url);
  lastShot(); $('last').classList.remove('pop'); void $('last').offsetWidth; $('last').classList.add('pop');
  if (!store.get('glitch-saved')) { say('where'); setTimeout(() => note?.[0] === 'where' && say(null), 5000); }
}
function lastShot() { const s = shots.at(-1); $('last').style.backgroundImage = s ? `url(${s.thumb})` : ''; $('last').disabled = !s; }
function look(i, side = 0) { // the viewer; side: the shot slides in from there
  if (!shots.length) return close();
  at = Math.min(shots.length - 1, Math.max(0, i)); const s = shots[at], T = TEXT[lang], c = $('clip'), first = $('result').hidden;
  $('confirm').hidden = true; c.pause(); c.hidden = $('player').hidden = $('seek').hidden = !s.movie; $('shot').hidden = s.movie; $('result').hidden = false; running = false; video.pause();
  if (s.movie) { $('seek').value = 0; c.src = s.url; c.play().catch(() => { c.muted = true; c.play().catch(() => {}); }); } else $('shot').src = s.url;
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(s.time).setHours(0, 0, 0, 0)) / 864e5);
  $('day').textContent = days < 1 ? T.today : days < 2 ? T.yesterday : s.time.toLocaleDateString(lang, { month: 'long', day: 'numeric' });
  $('hour').textContent = s.time.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  $('strip').replaceChildren(...shots.map((o, k) => { const b = document.createElement('button'); b.type = 'button'; b.style.backgroundImage = `url(${o.thumb})`; b.setAttribute('aria-label', `${k + 1} / ${shots.length}`); b.setAttribute('aria-current', k === at); b.onclick = () => k !== at && look(k, Math.sign(k - at)); return b; }));
  const now = $('strip').children[at]; $('strip').scrollLeft = now.offsetLeft - ($('strip').clientWidth - now.offsetWidth) / 2;
  if (side && !first) $('stagebox').animate([{ transform: `translateX(${side * 60}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
}
function close() { $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); $('shot').removeAttribute('src'); $('result').hidden = true; running = true; lonely = performance.now() / 1000; video.play().catch(() => {}); }
{ // swipe sideways: next shot. Down: back to the camera. Tap: play or pause.
  const box = $('stagebox'), c = $('clip'); let a = null;
  const playing = () => { $('play').setAttribute('aria-pressed', !c.paused); $('mute').setAttribute('aria-pressed', !c.muted); };
  const toggle = () => { if (c.paused) c.play().catch(() => {}); else c.pause(); };
  box.onpointerdown = e => { a = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId); $('confirm').hidden = true; };
  box.onpointermove = e => { if (!a) return; const x = e.clientX - a[0], y = e.clientY - a[1]; box.style.transform = Math.abs(x) > Math.abs(y) ? `translateX(${x}px)` : y > 0 ? `translateY(${y}px) scale(${1 - Math.min(.3, y / 1200)})` : ''; };
  box.onpointerup = box.onpointercancel = e => {
    if (!a) return; const x = e.clientX - a[0], y = e.clientY - a[1]; a = null; box.style.transform = ''; if (e.type !== 'pointerup') return;
    if (Math.abs(x) < 6 && Math.abs(y) < 6) { if (shots[at]?.movie) toggle(); }
    else if (y > 90 && y > Math.abs(x)) close();
    else if (Math.abs(x) > 50 && shots[at - Math.sign(x)]) look(at - Math.sign(x), -Math.sign(x));
  };
  c.onplay = c.onpause = c.onvolumechange = playing; $('play').onclick = toggle; $('mute').onclick = () => { c.muted = !c.muted; };
  c.ontimeupdate = () => { if (c.duration > 0 && isFinite(c.duration)) { $('seek').value = c.currentTime / c.duration; $('seek').style.setProperty('--p', $('seek').value * 100 + '%'); } };
  $('seek').oninput = e => { if (isFinite(c.duration)) c.currentTime = e.target.value * c.duration; e.target.style.setProperty('--p', e.target.value * 100 + '%'); };
}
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
let audio = null, broken_ = null; // broken_: the node that breaks the sound while a recording runs
async function wreck(mic) { // the microphone through sound.js. Without AudioWorklet the plain sound is recorded.
  try {
    if (!audio.ready) { await audio.audioWorklet.addModule('./sound.js'); audio.ready = true; }
    await Promise.race([audio.resume(), new Promise(r => setTimeout(r, 800))]); if (audio.state !== 'running') throw new Error('audio ' + audio.state);
    const from = audio.createMediaStreamSource(mic), to = audio.createMediaStreamDestination();
    broken_ = new AudioWorkletNode(audio, 'glitch-sound', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
    from.connect(broken_).connect(to); return to.stream;
  } catch (e) { console.error(e); broken_ = null; return mic; }
}
async function startRecording() {
  let mic = null, heard = null;
  if (sound && stream) try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {} // must begin inside the tap
  if (sound && stream) try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { say('nomic'); setTimeout(() => note?.[0] === 'nomic' && say(null), 4000); }
  const type = [mic ? 'video/mp4;codecs=avc1.42E01E,mp4a.40.2' : 'video/mp4;codecs=avc1.42E01E', 'video/mp4', mic ? 'video/webm;codecs=vp9,opus' : 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type || !view.captureStream) { mic?.getTracks().forEach(t => t.stop()); return say('norec'); }
  if (mic) heard = await wreck(mic);
  const out = view.captureStream(30); heard?.getAudioTracks().forEach(t => out.addTrack(t));
  const parts = [], r = new MediaRecorder(out, { mimeType: type, videoBitsPerSecond: 14e6 }); // noise needs bits
  r.ondataavailable = e => e.data.size && parts.push(e.data);
  r.onstop = () => {
    out.getTracks().forEach(t => t.stop()); mic?.getTracks().forEach(t => t.stop()); broken_?.disconnect(); broken_ = null; audio?.suspend(); recorder = null; document.body.classList.remove('recording'); $('clock').hidden = true; shutter(); layout(); if (running) video.play().catch(() => {});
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
function discard() { // nothing brings a deleted shot back, so ask first, as Photos does
  const b = $('confirm'); if (b.hidden) { b.textContent = TEXT[lang][shots[at].movie ? 'delvideo' : 'delphoto']; b.hidden = false; } else b.hidden = true;
}
function erase() { URL.revokeObjectURL(shots[at].url); shots.splice(at, 1); lastShot(); look(at); }

// ---- controls
function setLang(l) {
  lang = l; document.documentElement.lang = l; [...$('lang').children].forEach(b => b.setAttribute('aria-checked', b.lang === l));
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = TEXT[l][e.dataset.t];
  for (const e of document.querySelectorAll('[data-a]')) e.setAttribute('aria-label', TEXT[l][e.dataset.a]);
  [...$('looks').children].forEach((b, i) => b.lastChild.textContent = TEXT[l].looks[i]);
  for (const e of document.querySelectorAll('.store')) e.href = `https://apps.apple.com/${l === 'ja' ? 'jp/app/glitch-camera-by-makobouzu' : 'app'}/id6852041090`; // without a country, each visitor gets their own store
  shutter();
  if (note) say(...note);
  paint();
}
const picked = store.get('glitch-look'); if (/^[0-3]$/.test(picked || '')) S.look = +picked; // Neon until another color is chosen
TEXT.en.looks.forEach((_, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === S.look);
  b.append(document.createElement('canvas'), document.createElement('span'));
  b.onclick = () => { S.look = i; store.set('glitch-look', i); [...$('looks').children].forEach((e, j) => e.setAttribute('aria-checked', i === j)); };
  $('looks').append(b);
});
[...$('lang').children].forEach(b => b.onclick = () => { setLang(b.lang); store.set('glitch-lang', b.lang); });
const info = on => { $('about').hidden = !on; $('info').setAttribute('aria-expanded', on); if (on) { tray(null); $('shut').focus({ preventScroll: true }); } };
$('info').onclick = () => info(true); $('shut').onclick = $('shade').onclick = () => info(false);
$('retry').onclick = camera;
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; stream?.getTracks().forEach(t => t.stop()); camera(); };
function shutter() { $('shutter').setAttribute('aria-label', TEXT[lang][recorder ? 'stop' : movie() ? 'rec' : 'shoot']); }
function setMode(m) { // 0 video, 1 photo
  if (recorder) return;
  document.body.classList.toggle('movie', !m); [...$('mode').children].forEach((b, i) => b.setAttribute('aria-checked', i === m)); shutter(); layout();
}
[...$('mode').children].forEach((b, i) => b.onclick = () => setMode(i));
$('shutter').onclick = () => movie() ? record() : photo();
// one tray at a time
function tray(name) {
  for (const [b, t] of [['color', 'looks'], ['adjust', 'panel']]) { const on = t === name && $(t).hidden; $(t).hidden = !on; $(b).setAttribute('aria-expanded', on); }
  if (!$('looks').hidden) swatches();
  if (!$('panel').hidden) dial.show();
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
if (typeof kept.level === 'number') S.amount = kept.level;
const percent = () => { $('value').textContent = Math.round(S.amount * 100); };
const dial = createDial($('amount'), { value: S.amount, still: calmMotion.matches, change: v => { kept.level = S.amount = v; percent(); store.set('glitch', JSON.stringify(kept)); } });
percent();
$('sound').setAttribute('aria-pressed', sound); $('sound').onclick = () => { sound = !sound; $('sound').setAttribute('aria-pressed', sound); };

// pinch or scroll to zoom
let zoomT; const setZoom = z => { zoom = Math.min(5, Math.max(1, z)); $('note').textContent = zoom.toFixed(1) + '×'; clearTimeout(zoomT); zoomT = setTimeout(() => note ? say(...note) : say(null), 900); };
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
$('last').onclick = () => look(shots.length - 1); $('close').onclick = close;
addEventListener('keydown', e => {
  if (!$('offer').hidden) { if (e.key === 'Escape') $('stay').click(); return; }
  if (!$('about').hidden) { if (e.key === 'Escape') info(false); return; }
  if (!$('result').hidden) { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (e.key === 'Escape') close(); else if (k && shots[at + k] && e.target.id !== 'seek') look(at + k, k); return; }
  if (e.code === 'Space' && running && !stage && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); $('shutter').click(); } });
$('save').onclick = save; $('discard').onclick = discard; $('confirm').onclick = erase;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (busy || (!ready && !broken))) watch(busy ? 6000 : 25000); // a sleeping phone may have lost the answer
  if (document.hidden) { watch(0); if (recorder) recorder.stop(); } else if (running && !stage) { if (stream?.getVideoTracks()[0]?.readyState === 'ended') return camera(); video.play().catch(() => {}); awake(); } });

// Inside another page (a portfolio) there is only a door: the camera needs a tab of its own.
const inside = window.top !== window;
if (!inside) { navigator.serviceWorker?.register('./sw.js').catch(() => {}); startDetector(); }
lastShot(); setMode(1); setLang(store.get('glitch-lang') === 'ja' ? 'ja' : 'en'); requestAnimationFrame(loop);

// Development only: ?test=1 runs on a still picture that exists in preview builds.
if (q.has('test')) { show('detector'); const i = new Image(); i.onload = () => { still = i; begin(); }; i.src = './test.jpg'; }
else if (inside) { document.body.classList.add('inside'); $('enter').hidden = false; $('track').hidden = $('hint').hidden = true; }
else if (/iPhone|iPod/.test(ua) && !navigator.standalone && !(Date.now() - store.get('glitch-offer') < 30 * 864e5)) { // the app exists for iPhone only. Asked before the camera is, and again after a month at the earliest
  $('offer').hidden = false; $('stay').onclick = () => { store.set('glitch-offer', Date.now()); $('offer').hidden = true; camera(); };
} else camera();
