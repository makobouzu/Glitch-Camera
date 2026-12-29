// The glitch comes and goes. Every person has a clock of their own; between "clear" and "broken" the rectangle stutters in strips.
export function createFlicker() {
  let people = [], map = new Uint8Array(0), near = new Float32Array(0), W = 0, H = 0;
  const rnd = (a, b) => a + (b - a) * Math.random(), mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const gap = (a, b) => { const [x, y] = mid(a), [u, v] = mid(b), s = Math.max(.04, (a[2] - a[0] + a[3] - a[1] + b[2] - b[0] + b[3] - b[1]) / 4); return Math.hypot(x - u, y - v) / s; };
  // The detector often puts several rectangles on one person (whole body, upper body). They become one, with one clock.
  function merge(boxes) {
    const out = [];
    for (let b of [...boxes].sort((a, c) => (c[2] - c[0]) * (c[3] - c[1]) - (a[2] - a[0]) * (a[3] - a[1]))) {
      const i = out.findIndex(o => {
        const w = Math.min(b[2], o[2]) - Math.max(b[0], o[0]), h = Math.min(b[3], o[3]) - Math.max(b[1], o[1]);
        return w > 0 && h > 0 && w * h > .6 * (b[2] - b[0]) * (b[3] - b[1]);
      });
      if (i < 0) out.push(b); else { const o = out[i]; out[i] = [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])]; }
    }
    return out;
  }
  const number = () => { let n; do n = 1 + Math.random() * 254 | 0; while (people.some(p => p.n === n)); return n; };
  // Around a rectangle each point belongs to the person nearest to it
  function claim(n, b, dx, dy, shape) {
    const x0 = Math.max(0, Math.floor((b[0] - dx) * W)), x1 = Math.min(W, Math.ceil((b[2] + dx) * W)), y0 = Math.max(0, Math.floor(b[1] * H) - 1), y1 = Math.min(H, Math.ceil((b[3] + dy) * H));
    for (let y = y0; y < y1; y++) for (let x = x0, v = (y + .5) / H, e = Math.max(0, b[1] - v, v - b[3]); x < x1; x++) {
      const u = (x + .5) / W, d = e + Math.max(0, b[0] - u, u - b[2]) * shape, i = y * W + x;
      if (d < near[i]) { near[i] = d; map[i * 2 + 1] = n; }
    }
  }
  function fill(n, b) {
    const x0 = Math.max(0, Math.round(b[0] * W)), x1 = Math.min(W, Math.round(b[2] * W)), y1 = Math.min(H, Math.max(Math.round(b[3] * H), Math.round(b[1] * H) + 1));
    for (let y = Math.max(0, Math.round(b[1] * H)); y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 2; map[i] = 255; map[i + 1] = n; }
  }
  function strips(b, cover) { // uneven strips; each one is there or not
    const out = [], h = b[3] - b[1], w = b[2] - b[0];
    for (let y = b[1]; y < b[3];) {
      const e = Math.min(b[3], y + h * rnd(.02, .16) + .004);
      if (Math.random() < cover) { const d = Math.random() < .3 ? rnd(-.12, .12) * w : 0; out.push([b[0] + d, y, b[2] + d, e]); }
      y = e;
    }
    return out;
  }
  return {
    level: 0, // 0..1: how broken the picture is right now; the sound follows it
    reset() { people = []; },
    // boxes: 0..1, y downwards.
    update(boxes, t) {
      const left = [...people];
      for (const b of merge(boxes)) {
        let best = -1, d = .9;
        left.forEach((p, i) => { const g = gap(p.b, b); if (g < d) { d = g; best = i; } });
        if (best >= 0) { const [p] = left.splice(best, 1); p.b = b; p.seen = t; }
        else { const p = { b, n: number(), seen: t, on: true, from: t, to: t + rnd(.9, 1.8), tick: 0, cover: 1 }; people.push(p); } // whoever appears is glitched at once
      }
      people = people.filter(p => t - p.seen < 2); // whoever comes back soon goes on where they were, instead of starting glitched again
    },
    // amount 0: nobody is glitched. 1: always. Between: that share of the time, coming and going.
    // grow: how far the rectangle reaches beyond the person. shape, noise: of the picture, for how far torn rows and drips can leave it.
    // Returns two bytes a point: glitched or not, and the number of the person it belongs to.
    draw(t, amount, w, h, still, grow = 0, shape = 1, noise = 1) {
      if (w !== W || h !== H) { W = w; H = h; map = new Uint8Array(w * h * 2); near = new Float32Array(w * h); } else map.fill(0);
      near.fill(9);
      const shown = [];
      this.level = 0; if (amount < .015) return map;
      for (const p of people) {
        if (t - p.seen > .35) continue; // one missed frame is not a disappearance
        const gx = (p.b[2] - p.b[0]) * grow, gy = (p.b[3] - p.b[1]) * grow * .6, big = [p.b[0] - gx, p.b[1] - gy, p.b[2] + gx, p.b[3] + gy];
        if (amount > .985) { shown.push([p.n, big, [big]]); this.level = 1; continue; }
        if (t >= p.to || p.to - t > 6 * Math.max(.2, p.on ? amount : 1 - amount)) { // the second case: the slider was moved
          p.on = !p.on; p.from = t;
          p.to = t + Math.max(.12, 3.4 * (p.on ? amount : 1 - amount) * rnd(.4, 1.6));
        }
        if (t >= p.tick) {
          p.tick = t + (still ? .4 : rnd(.05, .13));
          const edge = Math.min(t - p.from, p.to - t) < .28;
          p.cover = p.on ? (edge && !still ? [.15, .35, .6, 1][Math.random() * 4 | 0] : Math.random() < .1 ? .65 : 1) : Math.random() < .07 ? .12 : 0;
          p.seed = p.cover > 0 && p.cover < 1 ? strips([0, 0, 1, 1], p.cover) : null;
        }
        this.level = Math.max(this.level, p.cover);
        if (p.cover === 1) shown.push([p.n, big, [big]]);
        else if (p.cover) { const [x, y, X, Y] = big; shown.push([p.n, big, (p.seed || []).map(s => [x + s[0] * (X - x), y + s[1] * (Y - y), x + s[2] * (X - x), y + s[3] * (Y - y)])]); }
      }
      const area = b => (b[2] - b[0]) * (b[3] - b[1]);
      shown.sort((a, b) => area(b[1]) - area(a[1])); // the small, far ones on top, or a large one would swallow them
      for (const [n, b] of shown) claim(n, b, .15 * noise / shape + .02, .16 * noise + .02, shape);
      for (const [n, , r] of shown) for (const b of r) fill(n, b);
      return map;
    },
  };
}
