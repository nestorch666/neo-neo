// MUNDO 2 · JEFE 3 — EL COREÓGRAFO Σ  (examen final de LA RED: ¿dominas el corte?)
// El director de la simulación: los enemigos no eran caos, alguien los coordinaba. Usa a los enemigos como marionetas
// atadas con hilos. Si tu dash cruza un hilo UNIDO AL JEFE, lo desprogramas (aturdido 1 s, ×1,5 de daño y -3 % de vida).
//   Fase 1 · Enseñar (100-66 %):  Formación en línea (muro de Dardos con un hueco) · Lanzamiento (Detonador
//                                  lanzado a tu posición, y luego queda al descubierto) · Coraza (2 Bastiones orbitan atados: -50 % de daño).
//   Fase 2 · Combinar (66-33 %):  + Escudo prestado (un Nexo atado: -50 %) · + Coro (4 cantantes disparan abanicos a la vez).
//   Fase 3 · Examen (33-0 %):     La Red (ata a todos los enemigos: cada hilo -2 % de daño, máx. -30 %; un dash que cruza varios los corta)
//                                  · Ovación (3 formaciones escalonadas con hueco).
//   Última página (<8 %): ¡TELÓN! Se purga la arena y queda indefenso 3 s.
import { TAU, rand, clamp, polyPath, glowStroke } from './utils.js';
import { newId, drawBossSpawn, KAMI_R, HILO_COLOR } from './enemies.js';

const COLOR = '#e3d4ff';   // lavanda clara: cuerpo del jefe (no se confunde con los hilos plata ni con el azul del Cartógrafo)
const DANGER = '#ff4d6d';
const SAFE = '#7dff5a';    // hueco / zona segura (como en el Cartógrafo)

export const CHORE = {
  hp: 6000, r: 54,
  cutStun: 1.0, cutDmgPct: 0.03, cutCd: 4,
  throwTele: 0.8, throwWait: 1.2,
  lineTele: 0.9, lineSpeed: 280, lineStep: 140,
  shieldR: 125, shieldMult: 0.5, nexoMult: 0.5, shieldHpMult: 0.4, shieldLife: 12, // Coraza y Nexo prestado: -50 % de daño, frágiles y duran 12 s
  redMax: 12, redPer: 0.02, redCap: 0.25,
  choirTele: 0.7,
  curtainAt: 0.08, curtainStun: 3,
  idle: [3.2, 2.6, 2.2],
};

export class Choreographer {
  constructor(x, y, level = 1) {
    this.id = newId();
    this.isBoss = true; this.noLinkRage = true;
    this.type = 'boss';
    this.name = 'EL COREÓGRAFO Σ';
    this.barColor = 'linear-gradient(90deg, #8f6bff, #f2eaff)';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = CHORE.r; this.level = level;
    this.maxHp = this.hp = CHORE.hp;
    this.color = COLOR;
    this.def = { xp: 120, score: 10000, dmg: 28, mass: 40, big: true };
    this.xp = 120; this.score = 10000 * level;
    this.angle = 0; this.eye = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0; this.vuln = 1;
    this.stunT = 0; this.cutCd = 0; this.curtain = false;
    this.state = 'idle'; this.stateT = 0; this.atkT = 2.6; this.atkIdx = 0; this.lastPhase = 1;
    this.pending = []; this.lines = []; this.choir = null;
    this.shields = []; this.nexo = null; this.redN = 0; this.redT = 0;
    this.tp = [x, y]; this.spawnPts = [];
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }
  get phase() { const f = this.hp / this.maxHp; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }

  // ---------------------------------------------------------------- lógica
  computeVuln() {
    if (this.stunT > 0) return 1.5; // desprogramado: ventana de castigo
    let v = this.state === 'throwWait' ? 1.5 : 1;
    if (this.shields.some((t) => !t.dead && t.tether)) v *= CHORE.shieldMult;
    if (this.nexo && !this.nexo.dead && this.nexo.tether) v *= CHORE.nexoMult;
    if (this.phase === 3 && !this.curtain) v *= 1 - Math.min(CHORE.redCap, this.redN * CHORE.redPer);
    return v;
  }

  // Un dash que cruza un hilo unido al jefe lo desprograma
  onCut(L, g) {
    if (this.cutCd > 0 || this.curtain) return;
    this.cutCd = CHORE.cutCd; this.stunT = CHORE.cutStun;
    g.damageEnemy(this, this.maxHp * CHORE.cutDmgPct, { color: HILO_COLOR, ult: true });
    if (!g.demo) {
      g.fx.ring(this.x, this.y, { radius: 200, color: HILO_COLOR, width: 4, life: 0.4 });
      g.fx.text(this.x, this.y - this.r - 24, '¡DESPROGRAMADO!', { color: '#ffffff', size: 15, crit: true, life: 1.1 });
    }
  }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 4; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    this.cutCd -= dt;
    this.stunT = Math.max(0, this.stunT - dt);
    const ph = this.phase, p = g.player;
    if (ph > this.lastPhase) this.onPhase(ph, g);
    this.angle += dt * (0.8 + ph * 0.2);
    if (!this.curtain && this.hp < this.maxHp * CHORE.curtainAt) this.startCurtain(g);
    this.redN = this.countRed(g);
    this.vuln = this.computeVuln();
    this.updatePending(dt, g);
    this.updateChoir(dt, g);
    if (ph === 3 && !this.curtain) this.updateRed(dt, g);

    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    this.eye = Math.atan2(dy, dx);
    let tx = 0, ty = 0;
    if (this.stunT <= 0) {
      this.stateT -= dt;
      switch (this.state) {
        case 'idle': {
          const want = d > 440 ? 1 : d < 300 ? -0.6 : 0.1;
          const s = 55 + ph * 10;
          tx = (dx / d) * s * want + (-dy / d) * s * 0.5; ty = (dy / d) * s * want + (dx / d) * s * 0.5;
          this.atkT -= dt;
          if (this.atkT <= 0) this.chooseAttack(g);
          break;
        }
        case 'throwTele':
          if (this.stateT > 0.3) this.tp = [p.x, p.y]; // fija el punto justo antes de lanzar
          if (this.stateT <= 0) {
            const k = g.spawnEnemy('kamikaze', clamp(this.tp[0], 40, g.arena.w - 40), clamp(this.tp[1], 40, g.arena.h - 40), { instant: true });
            k.fuse(false);
            g.fx.ring(k.x, k.y, { radius: KAMI_R, color: '#ffd27a', width: 3, life: 0.4 });
            g.audio.explode(0.4);
            this.state = 'throwWait'; this.stateT = CHORE.throwWait; // queda al descubierto
          }
          break;
        case 'throwWait':
          if (this.stateT <= 0) { this.state = 'idle'; this.atkT = CHORE.idle[ph - 1]; }
          break;
        case 'shieldTele':
          if (this.stateT <= 0) this.spawnShields(g);
          break;
        case 'nexoTele':
          if (this.stateT <= 0) this.spawnNexo(g);
          break;
        default: break;
      }
    }
    const a = 260 * dt * 4;
    this.vx += clamp(tx - this.vx, -a, a); this.vy += clamp(ty - this.vy, -a, a);
    if (this.state.endsWith('Tele') || this.stunT > 0) { this.vx *= Math.exp(-6 * dt); this.vy *= Math.exp(-6 * dt); }
    this.x = clamp(this.x + this.vx * dt, this.r, g.arena.w - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, g.arena.h - this.r);
  }

  onPhase(ph, g) {
    this.lastPhase = ph;
    if (g.demo) return;
    if (ph === 2) g.ui.banner('ACTO II', 'EL NEXO LE PRESTA SU ESCUDO · EL CORO CANTA A LA VEZ', 'warn');
    else if (ph === 3) g.ui.banner('ACTO III · LA RED', 'ATA A TODOS LOS ENEMIGOS · CORTA SUS HILOS CON EL DASH', 'warn');
  }

  // ¡TELÓN! (última página): se limpia la arena y queda indefenso
  startCurtain(g) {
    this.curtain = true;
    g.purgeForBoss();
    this.pending = []; this.lines = []; this.choir = null; this.shields = []; this.nexo = null;
    this.state = 'idle'; this.atkT = 6;
    this.stunT = CHORE.curtainStun;
    g.bossLullT = Math.max(g.bossLullT || 0, 4);
    if (!g.demo) g.ui.banner('¡TELÓN!', 'SE ACABÓ LA FUNCIÓN · ¡REMÁTALO!', 'gold');
  }

  // ---------------------------------------------------------------- ataques
  chooseAttack(g) {
    const ph = this.phase;
    this.lines = this.lines.map((l) => l.filter((e) => !e.dead)).filter((l) => l.length);
    const busy = this.pending.length || this.choir || this.lines.length; // nunca dos grandes a la vez
    if (busy) { this.atkT = 0.6; return; }
    const pool = ph === 1 ? ['line', 'throw', 'shield'] : ph === 2 ? ['line', 'choir', 'nexo', 'throw', 'shield'] : ['ovation', 'choir', 'throw', 'line'];
    for (let i = 0; i < pool.length; i++) {
      const a = pool[this.atkIdx++ % pool.length];
      if (a === 'shield' && this.shields.some((t) => !t.dead)) continue;
      if (a === 'nexo' && this.nexo && !this.nexo.dead) continue;
      this.startAttack(a, g);
      return;
    }
    this.atkT = 1;
  }

  startAttack(a, g) {
    const p = g.player;
    this.atkT = CHORE.idle[this.phase - 1];
    g.audio.telegraph();
    if (a === 'line') this.queueLine(g, CHORE.lineTele, Math.random() < 0.5 ? 1 : -1);
    else if (a === 'ovation') { const s = Math.random() < 0.5 ? 1 : -1; for (let i = 0; i < 3; i++) this.queueLine(g, 1.2 + i * 1.3, i % 2 ? -s : s); this.atkT += 3; }
    else if (a === 'choir') {
      const base = rand(TAU), singers = [];
      for (let k = 0; k < 4; k++) {
        const ang = base + (k * TAU) / 4;
        singers.push({ x: clamp(p.x + Math.cos(ang) * 420, 60, g.arena.w - 60), y: clamp(p.y + Math.sin(ang) * 420, 60, g.arena.h - 60), aim: 0 });
      }
      this.choir = { t: CHORE.choirTele, singers, fired: false };
    } else if (a === 'throw') { this.state = 'throwTele'; this.stateT = CHORE.throwTele; this.tp = [p.x, p.y]; }
    else if (a === 'shield') {
      this.state = 'shieldTele'; this.stateT = 0.8;
      this.spawnPts = [0, 1].map((i) => [this.x + Math.cos(i * Math.PI) * CHORE.shieldR, this.y + Math.sin(i * Math.PI) * CHORE.shieldR]);
    } else if (a === 'nexo') {
      this.state = 'nexoTele'; this.stateT = 0.8;
      const ang = this.eye + Math.PI + rand(-0.5, 0.5);
      this.spawnPts = [[clamp(this.x + Math.cos(ang) * 380, 60, g.arena.w - 60), clamp(this.y + Math.sin(ang) * 380, 60, g.arena.h - 60)]];
    }
  }

  // Formación en línea: columna de Dardos atados que cruza la arena con UN hueco (siluetas y hueco verde en el aviso)
  queueLine(g, delay, dir) {
    const ys = [];
    for (let y = (dir > 0 ? 90 : 160); y < g.arena.h - 60; y += CHORE.lineStep) ys.push(y);
    const gi = Math.floor(rand(1, ys.length - 1));
    this.pending.push({ t: delay, tele: delay, dir, ys, gi });
  }

  updatePending(dt, g) {
    for (const f of this.pending) f.t -= dt;
    const ready = this.pending.filter((f) => f.t <= 0);
    if (!ready.length) return;
    this.pending = this.pending.filter((f) => f.t > 0);
    for (const f of ready) {
      const x0 = f.dir > 0 ? 40 : g.arena.w - 40, list = [];
      f.ys.forEach((y, i) => {
        if (i === f.gi) { list.push(null); return; }
        const e = g.spawnEnemy('fast', x0, y, { instant: true });
        e.puppet = { kind: 'line', vx: f.dir * CHORE.lineSpeed, vy: 0 };
        list.push(e);
      });
      for (let i = 0; i + 1 < list.length; i++) { // hilo entre vecinos (no a través del hueco)
        if (list[i] && list[i + 1]) g.links.push({ a: list[i], b: list[i + 1], noTension: true, fence: true });
      }
      this.lines.push(list.filter(Boolean));
    }
    g.audio.explode(0.3);
  }

  updateChoir(dt, g) {
    const c = this.choir;
    if (!c) return;
    c.t -= dt;
    const p = g.player;
    if (!c.fired) {
      if (c.t > 0.3) for (const s of c.singers) s.aim = Math.atan2(p.y - s.y, p.x - s.x); // se bloquean 0,3 s antes
      if (c.t <= 0) {
        c.fired = true; c.t = 0.6;
        for (const s of c.singers) {
          for (let k = -2; k <= 2; k++) g.enemyBullet(s.x, s.y, s.aim + k * 0.22, 330, DANGER, 6, 12);
          g.fx.ring(s.x, s.y, { radius: 60, color: COLOR, width: 3, life: 0.3 });
        }
        g.audio.bossShot();
      }
    } else if (c.t <= 0) this.choir = null;
  }

  spawnShields(g) {
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI;
      const t = g.spawnEnemy('tank', this.x + Math.cos(a) * CHORE.shieldR, this.y + Math.sin(a) * CHORE.shieldR, { instant: true });
      t.puppet = { kind: 'orbit', boss: this, r: CHORE.shieldR, a, w: 1.1 };
      t.hp = t.maxHp = t.maxHp * CHORE.shieldHpMult; t.expire = CHORE.shieldLife; // frágil y temporal: una Coraza es una ventana, no un muro
      const L = { a: this, b: t, noTension: true, maxLen: 700, onEnd: () => { t.tether = null; } };
      t.tether = L; g.links.push(L);
      this.shields.push(t);
    }
    this.state = 'idle';
  }

  spawnNexo(g) {
    const [x, y] = this.spawnPts[0];
    const n = g.spawnEnemy('support', x, y);
    n.expire = CHORE.shieldLife; // se marcha solo pasado un rato
    const L = { a: this, b: n, noTension: true, maxLen: 1100, onEnd: () => { n.tether = null; } };
    n.tether = L; g.links.push(L);
    this.nexo = n;
    this.state = 'idle';
  }

  // La Red (fase 3): ata a los enemigos vivos; cada hilo le quita 2 % de daño recibido (máx. 30 %)
  countRed(g) {
    let n = 0;
    for (const l of g.links) if (l.bossRed && !l.a.dead && !l.b.dead) n++;
    return n;
  }

  updateRed(dt, g) {
    this.redT -= dt;
    if (this.redT > 0) return;
    this.redT = 0.5;
    if (this.redN >= CHORE.redMax) return;
    const c = [];
    for (const e of g.enemies) {
      if (e === this || e.isBoss || e.isModule || !e.active || e.bossRed || e.stunT > 0) continue;
      c.push([(e.x - this.x) ** 2 + (e.y - this.y) ** 2, e]);
    }
    c.sort((p, q) => p[0] - q[0]);
    for (const [, e] of c.slice(0, 2)) {
      e.bossRed = true;
      g.links.push({ a: this, b: e, noTension: true, maxLen: 1100, bossRed: true, onEnd: () => { e.bossRed = false; } });
    }
  }

  // ---------------------------------------------------------------- dibujo
  drawTelegraph(c, t, g) {
    const blink = 0.5 + 0.5 * Math.sin(t * 32);
    // formaciones en línea: chevrones en el borde y el hueco en verde
    for (const f of this.pending) {
      const k = 1 - f.t / f.tele, x0 = f.dir > 0 ? 40 : 2400 - 40;
      f.ys.forEach((y, i) => {
        const gap = i === f.gi;
        c.globalAlpha = gap ? 0.35 + 0.4 * blink : 0.25 + 0.6 * k;
        c.strokeStyle = gap ? SAFE : DANGER; c.lineWidth = gap ? 3 : 2;
        c.beginPath();
        c.moveTo(x0 + f.dir * 6, y - 14); c.lineTo(x0 + f.dir * 26, y); c.lineTo(x0 + f.dir * 6, y + 14);
        c.stroke();
        if (gap) { // carril verde por donde pasar
          c.setLineDash([14, 14]); c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + f.dir * 2000, y); c.globalAlpha = 0.2; c.stroke(); c.setLineDash([]);
        }
      });
    }
    // coro: líneas de mira de los cantantes
    const ch = this.choir;
    if (ch) {
      for (const s of ch.singers) {
        const locked = !ch.fired && ch.t < 0.3;
        c.globalAlpha = ch.fired ? 0.4 * (ch.t / 0.6) : locked ? (Math.sin(t * 60) > 0 ? 0.95 : 0.45) : 0.15 + 0.4 * (1 - ch.t / CHORE.choirTele);
        polyPath(c, s.x, s.y, 14, 6, t);
        glowStroke(c, COLOR, 2, 0.3);
        if (!ch.fired) {
          c.beginPath(); c.moveTo(s.x, s.y);
          for (const k of [-0.44, 0.44]) c.lineTo(s.x + Math.cos(s.aim + k) * 700, s.y + Math.sin(s.aim + k) * 700), c.moveTo(s.x, s.y);
          c.strokeStyle = locked ? '#ffd0d8' : DANGER; c.lineWidth = 1; c.stroke();
        }
      }
    }
    // lanzamiento: hilo al punto de caída y su radio
    if (this.state === 'throwTele') {
      const k = 1 - this.stateT / CHORE.throwTele;
      c.globalAlpha = 0.3 + 0.5 * k;
      c.beginPath(); c.moveTo(this.x, this.y); c.lineTo(this.tp[0], this.tp[1]);
      c.setLineDash([6, 8]); c.strokeStyle = HILO_COLOR; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
      c.beginPath(); c.arc(this.tp[0], this.tp[1], KAMI_R * (0.4 + 0.6 * k), 0, TAU);
      glowStroke(c, '#ff7a00', 2);
    }
    // coraza / nexo: dónde van a aparecer
    if (this.state === 'shieldTele' || this.state === 'nexoTele') {
      const k = 1 - this.stateT / 0.8;
      for (const [x, y] of this.spawnPts) {
        c.globalAlpha = 0.4 + 0.5 * blink;
        c.beginPath(); c.arc(x, y, 12 + (1 - k) * 40, 0, TAU);
        glowStroke(c, HILO_COLOR, 2);
      }
    }
    c.globalAlpha = 1;
  }

  draw(c, t, g) {
    const { x, y } = this;
    const sc = drawBossSpawn(c, this, COLOR);
    this.drawTelegraph(c, t);
    const r = this.r * sc;
    const flash = this.hitFlash > 0.45 || (this.dying > 0 && Math.sin(t * 50) > 0);
    const stun = this.stunT > 0;
    const col = flash ? '#ffffff' : stun ? '#9aa6c9' : this.phase === 3 ? '#ffffff' : this.color;

    // batutas: dos parejas girando en sentidos opuestos
    for (let i = 0; i < 4; i++) {
      const dir = i < 2 ? 1 : -1;
      const a = this.angle * dir * 1.3 + (i % 2) * Math.PI + (i < 2 ? 0 : Math.PI / 2);
      const len = r + 58 + (i < 2 ? 0 : 14);
      c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.globalAlpha = 0.9; glowStroke(c, col, 1.6, 0.25); c.globalAlpha = 1;
      c.beginPath(); c.arc(x + Math.cos(a) * len, y + Math.sin(a) * len, 3, 0, TAU); c.fillStyle = '#ff2bd6'; c.fill();
    }
    // cuerpo
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    c.globalAlpha = 0.16; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 3.5);
    polyPath(c, x, y, r * 0.62, 4, -this.angle * 1.4);
    glowStroke(c, flash ? '#fff' : '#b9a4ff', 1.8);
    c.beginPath(); c.arc(x, y, r * 0.16, 0, TAU); c.fillStyle = '#fff'; c.fill();
    // burbuja si está protegido (Coraza o Nexo)
    if (this.vuln < 1 && !stun) {
      c.beginPath(); c.arc(x, y, r * 1.35, 0, TAU);
      c.globalAlpha = 0.6; glowStroke(c, HILO_COLOR, 1.6, 0.3); c.globalAlpha = 1;
    }
    if (stun) { // desprogramado: anillo blanco giratorio
      c.beginPath(); c.arc(x, y, r * 1.5, t * 6, t * 6 + TAU * 0.7);
      glowStroke(c, '#ffffff', 2.4, 0.3);
    }
    if (this.redN > 0) { // contador de la Red
      c.font = '700 13px Orbitron, sans-serif'; c.textAlign = 'center'; c.fillStyle = HILO_COLOR; c.globalAlpha = 0.9;
      c.fillText(`RED ${this.redN} · -${Math.round(Math.min(CHORE.redCap, this.redN * CHORE.redPer) * 100)}%`, x, y - r - 24);
      c.globalAlpha = 1;
    }
  }
}

export function buildChoreographer(x, y, lvl) {
  const b = new Choreographer(x, y, lvl);
  return { members: [b], name: b.name };
}
