// Sistema de partículas y efectos: chispas con física, ondas expansivas,
// destellos, rayos, estelas fantasma y números flotantes.
import { TAU, rand, glowStroke, shipPath } from './utils.js';

const MAX_SPARKS = 1600;
const MAX_TEXTS = 90;

export class FX {
  constructor() { this.clear(); }

  clear() {
    this.sparks = []; this.rings = []; this.texts = [];
    this.ghosts = []; this.bolts = []; this.flashes = []; this.beams = [];
  }

  // Rayo recto instantáneo (láser del francotirador)
  beam(x1, y1, x2, y2, color = '#ff3355', width = 6, life = 0.3) {
    this.beams.push({ x1, y1, x2, y2, color, width, life, max: life });
  }

  spark(x, y, o = {}) {
    const count = o.count ?? 8, speed = o.speed ?? 260, life = o.life ?? 0.5;
    const spread = o.spread ?? TAU, base = o.angle ?? 0;
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= MAX_SPARKS) return;
      const a = spread >= TAU ? rand(TAU) : base + rand(-spread / 2, spread / 2);
      const s = speed * rand(0.25, 1);
      const l = life * rand(0.6, 1.25);
      this.sparks.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: l, max: l, color: o.color || '#fff', w: o.size ?? 2,
        drag: o.drag ?? 3.2, grav: o.gravity ?? 0,
      });
    }
  }

  ring(x, y, o = {}) {
    const life = o.life ?? 0.45;
    this.rings.push({ x, y, r0: o.r0 ?? 4, r1: o.radius ?? 90, life, max: life, color: o.color || '#fff', w: o.width ?? 4 });
  }

  flash(x, y, r, color = '#fff', life = 0.18) {
    this.flashes.push({ x, y, r, color, life, max: life });
  }

  text(x, y, str, o = {}) {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    const life = o.life ?? 0.75;
    this.texts.push({
      x, y, str: String(str), color: o.color || '#fff', size: o.size ?? 14,
      life, max: life, vx: rand(-25, 25), vy: o.vy ?? -70, crit: !!o.crit,
    });
  }

  ghost(x, y, angle, color = '#00f0ff', scale = 1, shape = 'vanguard') {
    this.ghosts.push({ x, y, angle, color, scale, shape, life: 0.32, max: 0.32 });
  }

  bolt(x1, y1, x2, y2, color = '#b388ff', life = 0.18) {
    const pts = [];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const seg = Math.max(3, Math.floor(len / 22));
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const off = i === 0 || i === seg ? 0 : rand(-14, 14);
      pts.push(x1 + dx * t + nx * off, y1 + dy * t + ny * off);
    }
    this.bolts.push({ pts, color, life, max: life });
  }

  // Explosión compuesta: destello + onda + chispas de color + chispas blancas
  explosion(x, y, color, size = 1) {
    this.flash(x, y, 30 + size * 50, color, 0.16 + size * 0.05);
    this.ring(x, y, { radius: 50 + size * 110, color, width: 3 + size * 3, life: 0.35 + size * 0.15 });
    if (size > 0.9) this.ring(x, y, { radius: 90 + size * 160, color: '#ffffff', width: 2, life: 0.55 });
    this.spark(x, y, { count: Math.round(12 + size * 26), speed: 220 + size * 320, color, life: 0.5 + size * 0.3, size: 2 + size });
    this.spark(x, y, { count: Math.round(5 + size * 8), speed: 380 + size * 300, color: '#ffffff', life: 0.3, size: 1.5 });
  }

  update(dt, arena) {
    // Chispas: arrastre, gravedad opcional y rebote contra las paredes de la arena
    let w = 0;
    const sp = this.sparks;
    for (let i = 0; i < sp.length; i++) {
      const p = sp[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (arena) {
        if (p.x < 0) { p.x = 0; p.vx = -p.vx * 0.6; }
        else if (p.x > arena.w) { p.x = arena.w; p.vx = -p.vx * 0.6; }
        if (p.y < 0) { p.y = 0; p.vy = -p.vy * 0.6; }
        else if (p.y > arena.h) { p.y = arena.h; p.vy = -p.vy * 0.6; }
      }
      sp[w++] = p;
    }
    sp.length = w;

    const age = (arr) => {
      let j = 0;
      for (let i = 0; i < arr.length; i++) { const e = arr[i]; e.life -= dt; if (e.life > 0) arr[j++] = e; }
      arr.length = j;
    };
    age(this.rings); age(this.flashes); age(this.ghosts); age(this.bolts); age(this.beams);

    let j = 0;
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) continue;
      t.x += t.vx * dt; t.y += t.vy * dt; t.vy *= Math.exp(-3 * dt);
      this.texts[j++] = t;
    }
    this.texts.length = j;
  }

  // Se llama con globalCompositeOperation = 'lighter'
  draw(c) {
    for (const f of this.flashes) {
      const k = f.life / f.max;
      const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (1.3 - k * 0.3));
      g.addColorStop(0, 'rgba(255,255,255,' + (0.9 * k) + ')');
      g.addColorStop(0.35, f.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = k;
      c.fillStyle = g;
      c.beginPath(); c.arc(f.x, f.y, f.r * 1.3, 0, TAU); c.fill();
    }

    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const e = 1 - Math.pow(1 - k, 3);
      c.globalAlpha = 1 - k;
      c.beginPath(); c.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU);
      glowStroke(c, r.color, Math.max(0.5, r.w * (1 - k)), 0.3);
    }

    c.lineCap = 'round';
    for (const p of this.sparks) {
      c.globalAlpha = Math.min(1, (p.life / p.max) * 1.4);
      c.strokeStyle = p.color;
      c.lineWidth = p.w;
      c.beginPath();
      c.moveTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
      c.lineTo(p.x, p.y);
      c.stroke();
    }

    for (const b of this.bolts) {
      const k = b.life / b.max;
      c.globalAlpha = k;
      c.beginPath();
      c.moveTo(b.pts[0], b.pts[1]);
      for (let i = 2; i < b.pts.length; i += 2) c.lineTo(b.pts[i], b.pts[i + 1]);
      glowStroke(c, b.color, 3, 0.35);
      c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke();
    }

    for (const b of this.beams) {
      const k = b.life / b.max;
      c.globalAlpha = k;
      c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2);
      glowStroke(c, b.color, 1 + b.width * k, 0.4);
      c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, b.width * 0.35 * k); c.stroke();
    }

    for (const g of this.ghosts) {
      c.globalAlpha = (g.life / g.max) * 0.55;
      shipPath(c, g.x, g.y, g.angle, g.scale * (0.9 + 0.3 * (1 - g.life / g.max)), g.shape);
      glowStroke(c, g.color, 2, 0.35);
    }

    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const t of this.texts) {
      const k = 1 - t.life / t.max;
      const pop = k < 0.15 ? 1 + (0.15 - k) / 0.15 * (t.crit ? 1.2 : 0.6) : 1;
      c.globalAlpha = Math.min(1, (t.life / t.max) * 2);
      c.font = `900 ${Math.round(t.size * pop)}px Orbitron, sans-serif`;
      c.fillStyle = t.color;
      c.fillText(t.str, t.x, t.y);
    }
    c.globalAlpha = 1;
  }
}
