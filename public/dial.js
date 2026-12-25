// A ruler that slides under a fixed needle. The higher the value, the more of its marks are broken.
export function createDial(el, { value, change, still }) {
  const c = el.querySelector('canvas'), x = c.getContext('2d'), STEP = 9, N = 50; // 50 marks, 2% each
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  let v = value, from = null, raf = 0, w = 0, h = 0;
  function draw(t) {
    const d = Math.min(3, devicePixelRatio || 1); w = c.clientWidth; h = c.clientHeight;
    if (!w) return;
    if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
    const beat = still ? 0 : Math.floor(t / 110);
    for (let i = 0; i <= N; i++) {
      const px = w / 2 + (i - v * N) * STEP; if (px < -20 || px > w + 20) continue;
      const big = i % 5 === 0, len = big ? 20 : 12, y = (h - len) / 2, hot = i <= v * N + .01;
      x.globalAlpha = Math.max(0, 1 - Math.abs(px - w / 2) / (w / 2)) ** .6 * (hot ? 1 : .45);
      x.fillStyle = '#fff';
      if (hash(i, Math.floor(beat / 3 + hash(i, 9) * 5)) < v * .62) { // torn: slices of the mark slip sideways
        for (let k = 0; k < 4; k++) {
          const r = hash(i + k * 17, beat), s = (r - .5) * 16 * v * (r > .3 ? 1 : 0);
          x.fillRect(px - .75 + s, y - 3 + k * (len + 6) / 4, r > .82 ? 9 : 1.5, (len + 6) / 4 - (r > .6 ? 1.5 : 0));
        }
      } else x.fillRect(px - .75, y, 1.5, len);
    }
    x.globalAlpha = 1; x.fillStyle = '#ffd60a'; x.fillRect(w / 2 - 1, (h - 32) / 2, 2, 32);
  }
  const loop = t => { draw(t); raf = still || !el.offsetParent ? 0 : requestAnimationFrame(loop); };
  function set(n, tell) {
    v = Math.min(1, Math.max(0, n)); const p = Math.round(v * 100);
    el.setAttribute('aria-valuenow', p); if (tell) change(p / 100); if (!raf) draw(0);
  }
  el.onpointerdown = e => { from = [e.clientX, v]; el.setPointerCapture(e.pointerId); };
  el.onpointermove = e => { if (from) set(from[1] - (e.clientX - from[0]) / (STEP * N), true); };
  el.onpointerup = el.onpointercancel = e => {
    if (from && e.type === 'pointerup' && Math.abs(e.clientX - from[0]) < 4) set(v + (e.clientX - el.getBoundingClientRect().left - w / 2) / (STEP * N), true); // a tap goes to that mark
    from = null;
  };
  el.onkeydown = e => { const d = { ArrowRight: .02, ArrowUp: .02, ArrowLeft: -.02, ArrowDown: -.02, Home: -1, End: 1 }[e.key]; if (d) { e.preventDefault(); set(v + d, true); } };
  set(v);
  return { show() { cancelAnimationFrame(raf); raf = 0; loop(0); } };
}
