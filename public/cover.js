// The cover: a frame of the artist's own video "人を消す実験" (2021), with the camera's glitch running on the people in it.
import { createRenderer } from './render.js';

const IMAGE = 'cover.jpg', FOCUS = [.70, .5]; // the point that stays in view on narrow screens
const PEOPLE = [[.612, .40, .692, .865], [.684, .385, .770, .955], [.764, .40, .850, .87], [.512, .47, .546, .59]]; // x0 y0 x1 y1

export function createCover(canvas) {
  const R = createRenderer(canvas), still = matchMedia('(prefers-reduced-motion:reduce)');
  let W = 0, H = 0, place = null, last = -1e9, beat = -1, time = 3, on = true;

  function title(x) {
    const tall = H > W, room = tall ? W * .90 : W * .47, left = tall ? W * .05 : W * .045;
    x.fillStyle = '#f5f5f5'; x.font = '700 100px "Helvetica Neue", Helvetica, Arial, sans-serif';
    // two plain lines, each set to the full width
    let y = tall ? H * .085 : H * .24;
    for (const word of ['Glitch', 'Camera']) {
      const m = x.measureText(word), k = Math.min(room / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft), H * (tall ? .17 : .30) / 74);
      x.save(); x.translate(left, y + 73 * k); x.scale(k, k); x.fillText(word, m.actualBoundingBoxLeft, 0); x.restore(); y += 73 * k + (tall ? H * .018 : H * .035);
    }
  }
  function size() {
    const k = Math.min(devicePixelRatio || 1, 2, 1200 / Math.max(innerWidth, innerHeight));
    const w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (w === W && h === H) return;
    W = w; H = h; const iw = image.naturalWidth, ih = image.naturalHeight, s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    place = [Math.min(0, Math.max(w - dw, w * (w > h ? .62 : .5) - dw * FOCUS[0])), Math.min(0, Math.max(h - dh, h * .5 - dh * FOCUS[1])), dw, dh];
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h;
    x.drawImage(image, ...place); x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, 0, w, h);
    title(x); R.resize(w, h); R.setFrame(c); beat = -1;
  }
  // rectangles as the detector would give them, twitching a little; one more strays over the title
  function find() {
    const w = W >> 1, h = H >> 1, m = new Uint8Array(w * h), a = W / H, j = n => (Math.random() - .5) * n;
    const put = (cx, cy, hx, hy) => {
      const x0 = Math.max(0, Math.round((cx - hx) * w)), x1 = Math.min(w, Math.round((cx + hx) * w));
      for (let y = Math.max(0, Math.round((cy - hy) * h)); y < Math.min(h, (cy + hy) * h); y++) if (x1 > x0) m.fill(255, y * w + x0, y * w + x1);
    };
    const [px, py, dw, dh] = place;
    for (const [x0, y0, x1, y1] of PEOPLE) put((px + (x0 + x1) / 2 * dw) / W + j(.005), (py + (y0 + y1) / 2 * dh) / H + j(.005), ((x1 - x0) / 2 + j(.006)) * dw / W, ((y1 - y0) / 2 + j(.01)) * dh / H);
    const n = Math.floor(beat / 9), r = k => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    if (r(1) > .25) a > 1 ? put(.08 + .38 * r(2), .3 + .28 * r(3), .035, .13) : put(.12 + .76 * r(2), .12 + .16 * r(3), .075, .05);
    R.setMask(m, w, h);
  }
  function draw(t) {
    if (!on) return;
    requestAnimationFrame(draw);
    if (t - last < 40 || (still.matches && beat >= 0 && W === Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2, 1200 / Math.max(innerWidth, innerHeight))))) return;
    time += Math.min(.1, (t - last) / 1000); last = t;
    try { size(); } catch (e) { console.error(e); on = false; canvas.closest('main').classList.add('plain'); return; } // the title alone, in type
    const b = Math.floor(time * 4); if (b !== beat) { beat = b; find(); }
    R.render({ time, noise: .8, size: .5, mix: 1, look: 0, bars: false, mask: false });
  }
  const image = new Image(); image.onload = () => requestAnimationFrame(draw); image.onerror = () => { on = false; canvas.closest('main').classList.add('plain'); }; image.src = IMAGE;
  return { play(v) { if (v && !on && image.naturalWidth) { on = true; requestAnimationFrame(draw); } else on = v; } };
}
