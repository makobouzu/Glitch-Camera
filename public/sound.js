// The microphone, broken at the same moments as the picture. Runs as an AudioWorklet.
// The same kinds of damage as in the image: a held line, lost data, torn pieces, blocks, a dead signal.
export class SoundGlitch {
  constructor(rate) { this.rate = rate; this.N = Math.round(rate * 1.2); this.ring = new Float32Array(this.N); this.w = 0; this.level = 0; this.left = 0; this.kind = 0; this.gain = 0; this.hold = 0; this.held = 0; this.phase = 0; this.out = 0; }
  pick() { // the next piece, 40 to 260 ms
    const r = Math.random, L = this.level, ms = this.rate / 1000;
    this.left = Math.round((40 + 220 * r() * r()) * ms / (1 + .5 * Math.max(0, L - .6)));
    const k = r();
    this.kind = r() > .30 + .75 * L ? 0 : k < .40 ? 1 : k < .66 ? 2 : k < .84 ? 3 : k < .93 ? 4 : 5;
    this.grain = Math.round((this.kind === 1 ? 9 + 70 * r() * r() : 60 + 120 * r()) * ms); // 1: a held grain
    this.start = this.w - this.grain - 1; this.i = 0;
    this.step = 3 + Math.round((6 + 34 * L) * r()); this.bits = 2 + Math.round(4 * r());              // 2: too few samples, too few bits
    this.speed = [-1, .5, 2, -2][r() * 4 | 0]; this.pitch = 60 * 2 ** (r() * 5);
  }
  at(p) { const n = this.N, a = Math.floor(p), f = p - a, i = ((a % n) + n) % n; return this.ring[i] * (1 - f) + this.ring[(i + 1) % n] * f; }
  run(x) { // one sample in, one out
    this.ring[this.w % this.N] = x; this.w++;
    if (this.level > .02 && this.left <= 0) this.pick();
    let y = x; const on = this.level > .02 && this.kind > 0;
    if (on) {
      const g = this.grain, i = this.i++;
      if (this.kind === 1) y = this.at(this.start + i % g) * Math.min(1, (i % g) / 60, (g - i % g) / 60);
      else if (this.kind === 2) { if (this.hold-- <= 0) { this.hold = this.step; const q = 1 << this.bits; this.held = Math.round(x * q * 2.2) / q; } y = this.held; }
      else if (this.kind === 3) y = this.at(this.start + (this.speed < 0 ? g : 0) + (i * this.speed) % g) * Math.min(1, (i % g) / 90);
      else if (this.kind === 4) y = 0;                                                               // nothing at all
      else { this.phase += this.pitch / this.rate; y = ((this.phase % 1) < .5 ? .10 : -.10) + x * .35; } // a dead signal
      y += (Math.random() - .5) * .035 * this.level; if (Math.random() < .0006 * this.level) y += (Math.random() - .5) * .9;
    }
    this.left--;
    this.gain += ((on ? 1 : 0) - this.gain) * .02; // no hard click between whole and broken
    y = on ? x * (1 - this.gain) + y * this.gain : x;
    this.out += (y - this.out) * .85;
    return Math.max(-.92, Math.min(.92, this.out));
  }
}
if (typeof registerProcessor === 'function') registerProcessor('glitch-sound', class extends AudioWorkletProcessor {
  constructor() { super(); this.g = new SoundGlitch(sampleRate); this.port.onmessage = e => { const was = this.g.level; this.g.level = e.data; if (was <= .02 && e.data > .02) this.g.left = 0; }; }
  process([input], [output]) {
    const x = input[0], y = output[0];
    for (let i = 0; i < y.length; i++) y[i] = this.g.run(x ? x[i] : 0);
    for (let c = 1; c < output.length; c++) output[c].set(y);
    return true;
  }
});
