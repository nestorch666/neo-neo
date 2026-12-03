// Sintetizador procedural con Web Audio API — cero archivos de audio externos
import { storage, rand } from './utils.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];

export class Synth {
  constructor() {
    this.ctx = null;
    this.muted = storage.get('neon.muted', false);
    this.silent = false; // se usa en el modo demo del menú
    this.vol = 0.55;
    this.last = {};
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = (this.ctx = new AC());
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.vol;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5;
        comp.attack.value = 0.003; comp.release.value = 0.2;
        this.master.connect(comp);
        comp.connect(ctx.destination);

        // Bus de eco para fanfarrias y efectos grandes
        this.fxBus = ctx.createGain(); this.fxBus.gain.value = 0.28;
        const delay = ctx.createDelay(1); delay.delayTime.value = 0.14;
        const fb = ctx.createGain(); fb.gain.value = 0.32;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
        this.fxBus.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(this.master);

        // Buffer de ruido blanco reutilizable
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) {
      console.warn('Audio no disponible:', e);
    }
  }

  get ok() { return !!this.ctx && this.ctx.state === 'running' && !this.muted && !this.silent; }

  setMuted(m) {
    this.muted = m;
    storage.set('neon.muted', m);
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, 0.02);
  }
  toggle() { this.setMuted(!this.muted); return this.muted; }

  throttle(name, ms) {
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < ms) return false;
    this.last[name] = now;
    return true;
  }

  // ---- Primitivas ----
  osc({ type = 'sine', f0 = 440, f1 = null, dur = 0.1, vol = 0.2, attack = 0.003, when = 0, detune = 0, send = 0 }) {
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    if (send) { const s = c.createGain(); s.gain.value = send; g.connect(s); s.connect(this.fxBus); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.3, type = 'lowpass', f0 = 2000, f1 = 100, q = 1, when = 0, send = 0 }) {
    const c = this.ctx, t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    if (send) { const sg = c.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(this.fxBus); }
    s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.05);
  }

  // ---- Efectos del juego ----
  shoot(pitch = 1) {
    if (!this.ok || !this.throttle('shoot' + pitch, 45)) return;
    const f = (1050 + rand(-120, 260)) * pitch;
    this.osc({ type: 'square', f0: f, f1: f * 0.22, dur: 0.09, vol: 0.045 });
    this.osc({ type: 'triangle', f0: f * 0.5, f1: f * 0.15, dur: 0.07, vol: 0.05 });
  }

  enemyShoot() {
    if (!this.ok || !this.throttle('eshoot', 70)) return;
    this.osc({ type: 'sawtooth', f0: 620, f1: 180, dur: 0.14, vol: 0.035 });
  }

  bossShot() {
    if (!this.ok || !this.throttle('bshot', 90)) return;
    this.osc({ type: 'sawtooth', f0: 300, f1: 70, dur: 0.25, vol: 0.09 });
    this.noise({ dur: 0.18, vol: 0.12, type: 'bandpass', f0: 1800, f1: 300, q: 2 });
  }

  hit() {
    if (!this.ok || !this.throttle('hit', 35)) return;
    this.noise({ dur: 0.05, vol: 0.07, type: 'highpass', f0: 3500, f1: 1500 });
    this.osc({ type: 'square', f0: rand(240, 320), f1: 90, dur: 0.05, vol: 0.03 });
  }

  explode(size = 0.5) {
    if (!this.ok || !this.throttle('boom', 28)) return;
    const s = Math.min(size, 2);
    this.noise({ dur: 0.25 + s * 0.45, vol: 0.22 + s * 0.15, type: 'lowpass', f0: 1400 + s * 1800, f1: 60 });
    this.osc({ type: 'sine', f0: 150 + rand(30), f1: 32, dur: 0.28 + s * 0.4, vol: 0.32 + s * 0.12 });
    if (s > 0.8) this.osc({ type: 'sawtooth', f0: 90, f1: 28, dur: 0.6 + s * 0.3, vol: 0.12, send: 0.5 });
  }

  dash() {
    if (!this.ok) return;
    this.noise({ dur: 0.28, vol: 0.28, type: 'bandpass', f0: 300, f1: 4200, q: 3 });
    this.osc({ type: 'sawtooth', f0: 140, f1: 680, dur: 0.16, vol: 0.06 });
    this.osc({ type: 'sine', f0: 900, f1: 1800, dur: 0.12, vol: 0.04, when: 0.03 });
  }

  pickup(step = 0) {
    if (!this.ok || !this.throttle('pick', 22)) return;
    const n = PENTA[step % PENTA.length]; // escala pentatónica ascendente al encadenar recogidas
    const f = 740 * Math.pow(2, n / 12);
    this.osc({ type: 'sine', f0: f, f1: f * 1.02, dur: 0.08, vol: 0.07 });
    this.osc({ type: 'triangle', f0: f * 2, dur: 0.05, vol: 0.025 });
  }

  heal() {
    if (!this.ok) return;
    [523, 784, 1046].forEach((f, i) => this.osc({ type: 'sine', f0: f, dur: 0.18, vol: 0.08, when: i * 0.05, send: 0.4 }));
  }

  levelUp() {
    if (!this.ok) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    notes.forEach((f, i) => {
      this.osc({ type: 'square', f0: f, dur: 0.16, vol: 0.05, when: i * 0.065, send: 0.5 });
      this.osc({ type: 'triangle', f0: f / 2, dur: 0.18, vol: 0.07, when: i * 0.065 });
    });
    [1046.5, 1318.5, 1568, 2093].forEach((f) => this.osc({ type: 'sawtooth', f0: f, dur: 0.7, vol: 0.025, attack: 0.02, when: 0.4, send: 0.6, detune: rand(-8, 8) }));
    this.noise({ dur: 0.6, vol: 0.06, type: 'highpass', f0: 5000, f1: 9000, when: 0.38 });
  }

  select() {
    if (!this.ok) return;
    this.osc({ type: 'square', f0: 660, f1: 1320, dur: 0.12, vol: 0.06, send: 0.3 });
    this.osc({ type: 'sine', f0: 1320, dur: 0.2, vol: 0.06, when: 0.06, send: 0.4 });
  }

  ui() {
    if (!this.ok || !this.throttle('ui', 60)) return;
    this.osc({ type: 'sine', f0: 880, f1: 1200, dur: 0.06, vol: 0.05 });
  }

  zap() {
    if (!this.ok || !this.throttle('zap', 60)) return;
    for (let i = 0; i < 4; i++) this.osc({ type: 'square', f0: rand(300, 1600), f1: rand(80, 400), dur: 0.05, vol: 0.035, when: i * 0.02 });
    this.noise({ dur: 0.12, vol: 0.08, type: 'highpass', f0: 4000, f1: 2000 });
  }

  missile() {
    if (!this.ok || !this.throttle('missile', 120)) return;
    this.noise({ dur: 0.35, vol: 0.12, type: 'bandpass', f0: 600, f1: 2600, q: 1.5 });
    this.osc({ type: 'sawtooth', f0: 180, f1: 540, dur: 0.25, vol: 0.05 });
  }

  nova() {
    if (!this.ok) return;
    this.osc({ type: 'sine', f0: 95, f1: 40, dur: 0.4, vol: 0.3 });
    this.osc({ type: 'sawtooth', f0: 400, f1: 1600, dur: 0.22, vol: 0.05, send: 0.4 });
    this.noise({ dur: 0.3, vol: 0.12, type: 'bandpass', f0: 3200, f1: 400, q: 2 });
  }

  pop() {
    if (!this.ok || !this.throttle('pop', 45)) return;
    this.noise({ dur: 0.14, vol: 0.12, type: 'lowpass', f0: 2200, f1: 120 });
    this.osc({ type: 'sine', f0: 170, f1: 50, dur: 0.12, vol: 0.12 });
  }

  bounce() {
    if (!this.ok || !this.throttle('bounce', 50)) return;
    this.osc({ type: 'triangle', f0: 1700, f1: 2700, dur: 0.06, vol: 0.045 });
  }

  laserCharge() {
    if (!this.ok || !this.throttle('lcharge', 250)) return;
    this.osc({ type: 'sine', f0: 300, f1: 1500, dur: 1.45, vol: 0.035, attack: 0.3 });
    this.osc({ type: 'square', f0: 150, f1: 750, dur: 1.45, vol: 0.012, attack: 0.3 });
  }

  laserFire() {
    if (!this.ok || !this.throttle('lfire', 60)) return;
    this.osc({ type: 'sawtooth', f0: 2400, f1: 180, dur: 0.25, vol: 0.09, send: 0.4 });
    this.noise({ dur: 0.25, vol: 0.18, type: 'highpass', f0: 6000, f1: 1200 });
  }

  fuse() {
    if (!this.ok || !this.throttle('fuse', 60)) return;
    this.osc({ type: 'square', f0: 1320, dur: 0.05, vol: 0.04 });
  }

  phaseOut() {
    if (!this.ok || !this.throttle('phase', 120)) return;
    this.osc({ type: 'sine', f0: 900, f1: 120, dur: 0.5, vol: 0.06 });
    this.osc({ type: 'triangle', f0: 1800, f1: 240, dur: 0.5, vol: 0.03, detune: 15 });
  }

  phaseIn() {
    if (!this.ok || !this.throttle('phasein', 80)) return;
    this.osc({ type: 'sine', f0: 150, f1: 1400, dur: 0.18, vol: 0.07 });
    this.noise({ dur: 0.15, vol: 0.1, type: 'bandpass', f0: 3000, f1: 800, q: 3 });
  }

  fury() {
    if (!this.ok) return;
    for (let i = 0; i < 4; i++) this.osc({ type: 'sawtooth', f0: 220 * (1 + i * 0.5), f1: 440 * (1 + i * 0.5), dur: 0.35, vol: 0.06, when: i * 0.08, send: 0.5 });
    this.noise({ dur: 0.6, vol: 0.2, type: 'lowpass', f0: 1800, f1: 100 });
  }

  hurt() {
    if (!this.ok) return;
    this.osc({ type: 'sawtooth', f0: 320, f1: 50, dur: 0.35, vol: 0.18 });
    this.noise({ dur: 0.3, vol: 0.25, type: 'lowpass', f0: 2500, f1: 200 });
  }

  combo(level) {
    if (!this.ok) return;
    const f = 660 * Math.pow(2, Math.min(level, 12) / 12);
    this.osc({ type: 'square', f0: f, dur: 0.08, vol: 0.04, send: 0.4 });
    this.osc({ type: 'square', f0: f * 1.5, dur: 0.12, vol: 0.04, when: 0.07, send: 0.4 });
  }

  telegraph() {
    if (!this.ok) return;
    this.osc({ type: 'sawtooth', f0: 220, f1: 880, dur: 0.5, vol: 0.05, attack: 0.05 });
    this.osc({ type: 'sine', f0: 110, f1: 440, dur: 0.5, vol: 0.08, attack: 0.05 });
  }

  bossWarn() {
    if (!this.ok) return;
    for (let i = 0; i < 3; i++) {
      this.osc({ type: 'sawtooth', f0: 110, dur: 0.45, vol: 0.12, attack: 0.02, when: i * 0.6, send: 0.4 });
      this.osc({ type: 'sawtooth', f0: 116.5, dur: 0.45, vol: 0.12, attack: 0.02, when: i * 0.6 });
      this.osc({ type: 'square', f0: 880, f1: 660, dur: 0.3, vol: 0.03, when: i * 0.6 });
    }
  }

  bossDie() {
    if (!this.ok) return;
    this.noise({ dur: 2.2, vol: 0.5, type: 'lowpass', f0: 4000, f1: 40, send: 0.5 });
    this.osc({ type: 'sine', f0: 120, f1: 20, dur: 2, vol: 0.5 });
    this.osc({ type: 'sawtooth', f0: 240, f1: 30, dur: 1.6, vol: 0.12, send: 0.5 });
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.osc({ type: 'square', f0: f, dur: 0.5, vol: 0.05, when: 0.8 + i * 0.12, send: 0.6 }));
  }

  gameOver() {
    if (!this.ok) return;
    this.noise({ dur: 1.4, vol: 0.4, type: 'lowpass', f0: 3000, f1: 40 });
    [392, 349.2, 311.1, 261.6].forEach((f, i) => this.osc({ type: 'sawtooth', f0: f, f1: f * 0.97, dur: 0.4, vol: 0.06, when: 0.3 + i * 0.22, send: 0.5 }));
    this.osc({ type: 'sine', f0: 90, f1: 25, dur: 1.5, vol: 0.4 });
  }
}
