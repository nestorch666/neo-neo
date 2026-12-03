// Enemigos: 9 tipos con comportamientos distintos + jefes (Hipernúcleo Ω y Gemelos Binarios)
import { TAU, rand, clamp, angleDiff, polyPath, glowStroke } from './utils.js';

export const KAMI_R = 120;    // radio de explosión del Detonador
export const SUPPORT_R = 170; // radio del aura del Nexo
export const VORTEX_R = 280;  // radio del campo gravitacional

export const ENEMY_TYPES = {
  // Dardo: rápido, zigzaguea hacia el jugador
  fast:     { name: 'Dardo',     hp: 12,  speed: 245, accel: 950, r: 11, color: '#ff2bd6', sides: 3, xp: 1, score: 10, dmg: 10, mass: 0.7 },
  // Bastión: lento, enorme, mucha vida
  tank:     { name: 'Bastión',   hp: 150, speed: 72,  accel: 220, r: 28, color: '#ff9100', sides: 4, xp: 6, score: 60, dmg: 25, mass: 5, big: true },
  // Vigía: mantiene la distancia, carga y dispara
  shooter:  { name: 'Vigía',     hp: 28,  speed: 135, accel: 520, r: 15, color: '#39ff14', sides: 6, xp: 3, score: 30, dmg: 10, mass: 1 },
  // Fractal: al morir se parte en dos versiones menores (hasta 2 generaciones)
  splitter: { name: 'Fractal',   hp: 46,  speed: 105, accel: 420, r: 22, color: '#00e5ff', sides: 5, xp: 2, score: 20, dmg: 15, mass: 1.6 },
  // --- Nuevos (se desbloquean uno por oleada) ---
  sniper:   { name: 'Francotirador Láser', hp: 30,  speed: 150, accel: 520, r: 14, color: '#ff3355', sides: 3, xp: 4, score: 40, dmg: 10, mass: 1 },
  kamikaze: { name: 'Detonador Inestable', hp: 16,  speed: 265, accel: 900, r: 12, color: '#ff7a00', sides: 8, xp: 2, score: 25, dmg: 0,  mass: 0.8 },
  support:  { name: 'Nexo de Escudo',      hp: 70,  speed: 95,  accel: 320, r: 18, color: '#00ffc8', sides: 6, xp: 5, score: 50, dmg: 8,  mass: 2 },
  phase:    { name: 'Espectro de Fase',    hp: 34,  speed: 165, accel: 600, r: 14, color: '#c77dff', sides: 4, xp: 4, score: 40, dmg: 18, mass: 1 },
  vortex:   { name: 'Pozo Gravitacional',  hp: 240, speed: 42,  accel: 120, r: 24, color: '#9d4dff', sides: 0, xp: 8, score: 80, dmg: 20, mass: 8, big: true },
};

// Texto de presentación cuando aparece un enemigo nuevo
export const NEW_INFO = {
  sniper:   ['FRANCOTIRADOR LÁSER', 'ESQUIVA SU RAYO CON EL DASH'],
  kamikaze: ['DETONADOR INESTABLE', 'SU EXPLOSIÓN TAMBIÉN DESTRUYE ENEMIGOS'],
  support:  ['NEXO DE ESCUDO', 'PROTEGE Y REPARA A SUS ALIADOS: ELIMÍNALO PRIMERO'],
  phase:    ['ESPECTRO DE FASE', 'SE TELETRANSPORTA DELANTE DE TI'],
  vortex:   ['POZO GRAVITACIONAL', 'ATRAE TU NAVE Y CURVA TUS DISPAROS'],
};

let nextId = 1;

// Dibuja un polígono a partir de puntos locales rotados
function rotPoly(c, x, y, a, pts, s = 1) {
  const co = Math.cos(a), si = Math.sin(a);
  c.beginPath();
  pts.forEach(([px, py], i) => {
    const X = x + (px * co - py * si) * s, Y = y + (px * si + py * co) * s;
    if (i) c.lineTo(X, Y); else c.moveTo(X, Y);
  });
  c.closePath();
}

export class Enemy {
  constructor(type, x, y, opts = {}) {
    const t = ENEMY_TYPES[type];
    this.id = nextId++;
    this.type = type;
    this.def = t;
    this.isBoss = false;
    this.x = x; this.y = y;
    this.vx = opts.vx || 0; this.vy = opts.vy || 0;
    this.gen = opts.gen || 0;
    const genScale = Math.pow(0.64, this.gen);
    this.r = t.r * genScale;
    this.maxHp = this.hp = t.hp * (opts.hpMult || 1) * Math.pow(0.45, this.gen);
    this.speed = t.speed * (opts.speedMult || 1) * (1 + this.gen * 0.3);
    this.xp = this.gen ? 1 : t.xp;
    this.score = Math.round(t.score * genScale);
    this.color = t.color;
    this.angle = rand(TAU);
    this.spin = rand(-2.5, 2.5);
    this.hitFlash = 0;
    this.spawnT = this.spawnMax = opts.instant ? 0 : 0.65;
    this.dead = false;
    this.fireT = rand(1.2, 2.6);
    this.charge = 0;
    this.wobble = rand(TAU);
    this.orbCd = 0;
    // estado de los tipos nuevos
    this.state = 'move';
    this.stateT = rand(1.5, 3);
    this.aimAng = 0;
    this.fused = false; this.fuseT = 0; this.byPlayer = false; this.beep = 0;
    this.phased = false; this.dest = null;
    this.shield = false; this.links = null;
  }

  // Un enemigo "activo" puede recibir y causar daño
  get active() { return this.spawnT <= 0 && !this.dead && !this.fused && !this.phased; }

  // Detonador: inicia la cuenta regresiva
  fuse(byPlayer) {
    if (this.fused || this.dead) return;
    this.fused = true;
    this.fuseT = 1;
    this.byPlayer = byPlayer;
    this.beep = 0;
    this.hitFlash = 1;
  }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; return; }
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;

    const p = g.player;
    const dx = p.x - this.x, dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    let tx = 0, ty = 0, steer = true;

    switch (this.type) {
      case 'fast': {
        this.wobble += dt * 7;
        const w = Math.sin(this.wobble) * 0.65;
        tx = (nx - ny * w) * this.speed;
        ty = (ny + nx * w) * this.speed;
        this.angle = Math.atan2(this.vy, this.vx);
        break;
      }
      case 'tank': {
        tx = nx * this.speed; ty = ny * this.speed;
        this.angle += dt * 0.7;
        break;
      }
      case 'shooter': {
        const range = 360;
        this.angle = Math.atan2(dy, dx);
        const s = d > range ? 1 : d < range * 0.62 ? -1 : 0;
        this.wobble += dt * 0.9;
        const strafe = Math.sin(this.wobble) * 0.85;
        tx = (nx * s - ny * strafe) * this.speed;
        ty = (ny * s + nx * strafe) * this.speed;
        if (d < 720 && p.alive) {
          this.fireT -= dt;
          this.charge = this.fireT < 0.5 ? 1 - this.fireT / 0.5 : 0; // telegrafía el disparo
          if (this.fireT <= 0) {
            this.fireT = rand(1.7, 2.5);
            this.charge = 0;
            const a = this.angle;
            g.enemyBullet(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r, a, 330, '#7dff5a', 6, 10);
            g.fx.spark(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r, { count: 5, angle: a, spread: 0.7, speed: 250, color: '#7dff5a', life: 0.2 });
            this.vx -= nx * 80; this.vy -= ny * 80; // retroceso
            g.audio.enemyShoot();
          }
        }
        break;
      }
      case 'splitter': {
        tx = nx * this.speed; ty = ny * this.speed;
        this.angle += this.spin * dt;
        break;
      }

      // ---- Francotirador Láser: se queda lejos, apunta 1.5 s y dispara un rayo instantáneo
      case 'sniper': {
        const range = 540;
        if (this.state === 'move') {
          this.angle = Math.atan2(dy, dx);
          const s = d > range + 60 ? 1 : d < range - 80 ? -1 : 0;
          this.wobble += dt * 0.6;
          const strafe = Math.sin(this.wobble) * 0.6;
          tx = (nx * s - ny * strafe) * this.speed;
          ty = (ny * s + nx * strafe) * this.speed;
          this.stateT -= dt;
          if (this.stateT <= 0 && d < range + 300 && p.alive) {
            this.state = 'aim'; this.stateT = 1.5; this.aimAng = this.angle;
            g.audio.laserCharge();
          }
        } else {
          this.stateT -= dt;
          // sigue al jugador con algo de retraso y se bloquea en los últimos 0.35 s
          if (this.stateT > 0.35) this.aimAng += angleDiff(this.aimAng, Math.atan2(dy, dx)) * (1 - Math.exp(-dt * 6));
          this.angle = this.aimAng;
          if (this.stateT <= 0) {
            g.sniperFire(this);
            this.state = 'move'; this.stateT = rand(2.6, 3.6);
          }
        }
        break;
      }

      // ---- Detonador Inestable: corre hacia ti y explota tras 1 s
      case 'kamikaze': {
        this.angle += dt * 6;
        if (this.fused) {
          steer = false;
          const k = Math.exp(-5 * dt);
          this.vx *= k; this.vy *= k;
          this.fuseT -= dt;
          this.beep -= dt;
          if (this.beep <= 0) { this.beep = 0.07 + this.fuseT * 0.18; g.audio.fuse(); }
          if (this.fuseT <= 0) g.detonate(this);
        } else {
          tx = nx * this.speed; ty = ny * this.speed;
          if (d < 85 && p.alive) this.fuse(false);
        }
        break;
      }

      // ---- Nexo de Escudo: se esconde detrás de sus aliados (el aura se aplica en main.js)
      case 'support': {
        let cx = 0, cy = 0, n = 0;
        for (const o of g.enemies) {
          if (o === this || !o.active || o.type === 'support' || o.isBoss) continue;
          const ex = o.x - this.x, ey = o.y - this.y;
          if (ex * ex + ey * ey < 520 * 520) { cx += o.x; cy += o.y; n++; }
        }
        let gx, gy;
        if (n) { gx = cx / n - nx * 90; gy = cy / n - ny * 90; }
        else { gx = p.x - nx * 420; gy = p.y - ny * 420; }
        if (d < 260) { gx = this.x - nx * 200; gy = this.y - ny * 200; } // huye si te acercas
        const ex = gx - this.x, ey = gy - this.y, ed = Math.hypot(ex, ey) || 1;
        const s = Math.min(1, ed / 80) * this.speed;
        tx = (ex / ed) * s; ty = (ey / ed) * s;
        this.angle += dt * 1.2;
        break;
      }

      // ---- Espectro de Fase: se vuelve intangible, se teletransporta delante de ti y embiste
      case 'phase': {
        if (this.state === 'move') {
          tx = nx * this.speed; ty = ny * this.speed;
          this.angle = Math.atan2(dy, dx);
          this.stateT -= dt;
          if (this.stateT <= 0 && d < 700 && p.alive) {
            this.state = 'fade'; this.stateT = 1; this.phased = true; this.dest = null;
            g.audio.phaseOut();
          }
        } else if (this.state === 'fade') {
          tx = nx * this.speed * 0.3; ty = ny * this.speed * 0.3;
          this.stateT -= dt;
          if (!this.dest && this.stateT < 0.45) {
            // destino: por delante de la trayectoria del jugador
            const sp = Math.hypot(p.vx, p.vy);
            let bx, by;
            if (sp > 60) {
              const ux = p.vx / sp, uy = p.vy / sp, side = Math.random() < 0.5 ? -1 : 1;
              bx = p.x + ux * 170 - uy * side * 70;
              by = p.y + uy * 170 + ux * side * 70;
            } else {
              const a = rand(TAU);
              bx = p.x + Math.cos(a) * 140; by = p.y + Math.sin(a) * 140;
            }
            this.dest = [clamp(bx, 40, g.arena.w - 40), clamp(by, 40, g.arena.h - 40)];
          }
          if (this.stateT <= 0) {
            g.fx.ring(this.x, this.y, { radius: 50, color: this.color, width: 2, life: 0.3 });
            this.x = this.dest[0]; this.y = this.dest[1];
            this.vx = this.vy = 0;
            this.phased = false;
            this.state = 'strike'; this.stateT = 0.3;
            g.fx.ring(this.x, this.y, { r0: 70, radius: 4, color: '#ffffff', width: 3, life: 0.25 });
            g.fx.spark(this.x, this.y, { count: 12, color: this.color, speed: 280, life: 0.35 });
            g.audio.phaseIn();
          }
        } else if (this.state === 'strike') {
          this.stateT -= dt;
          this.angle = Math.atan2(dy, dx);
          if (this.stateT <= 0) {
            this.state = 'lunge'; this.stateT = 0.3;
            this.vx = nx * 780; this.vy = ny * 780;
          }
        } else if (this.state === 'lunge') {
          steer = false;
          this.stateT -= dt;
          if (Math.random() < 0.6) g.fx.spark(this.x, this.y, { count: 1, color: this.color, speed: 60, life: 0.3 });
          if (this.stateT <= 0) { this.state = 'move'; this.stateT = rand(2.2, 3.2); }
        }
        break;
      }

      // ---- Pozo Gravitacional: avanza muy lento (la atracción se aplica en main.js)
      case 'vortex': {
        tx = nx * this.speed; ty = ny * this.speed;
        this.angle += dt * 1.5;
        if (Math.random() < 0.5) {
          const a = rand(TAU), R = VORTEX_R * rand(0.55, 1);
          g.fx.spark(this.x + Math.cos(a) * R, this.y + Math.sin(a) * R, {
            count: 1, angle: a + Math.PI + 0.6, spread: 0.2, speed: 230,
            color: Math.random() < 0.5 ? '#b388ff' : '#ff2bd6', life: 0.7, size: 1.5, drag: 0.4,
          });
        }
        break;
      }
    }

    if (steer) {
      // Aceleración limitada: el knockback se disipa de forma natural
      const a = this.def.accel * dt;
      this.vx += clamp(tx - this.vx, -a, a);
      this.vy += clamp(ty - this.vy, -a, a);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = clamp(this.x, this.r, g.arena.w - this.r);
    this.y = clamp(this.y, this.r, g.arena.h - this.r);
  }

  draw(c, t) {
    const { x, y, r } = this;
    if (this.spawnT > 0) {
      // Telegrafía de aparición: anillo que converge + cruz
      const k = 1 - this.spawnT / this.spawnMax;
      c.globalAlpha = 0.25 + 0.6 * k;
      c.beginPath(); c.arc(x, y, r * (3 - 2 * k), 0, TAU);
      glowStroke(c, this.color, 1.5);
      c.beginPath();
      c.moveTo(x - r * 0.6, y); c.lineTo(x + r * 0.6, y);
      c.moveTo(x, y - r * 0.6); c.lineTo(x, y + r * 0.6);
      c.stroke();
      c.globalAlpha = 1;
      return;
    }
    switch (this.type) {
      case 'sniper': this.drawSniper(c, t); break;
      case 'kamikaze': this.drawKamikaze(c, t); break;
      case 'support': this.drawSupport(c, t); break;
      case 'phase': this.drawPhase(c, t); break;
      case 'vortex': this.drawVortex(c, t); break;
      default: this.drawBasic(c, t);
    }
    if (this.shield) {
      // escudo del Nexo sobre este enemigo
      polyPath(c, x, y, r + 7, 6, t * 1.5);
      c.globalAlpha = 0.75;
      glowStroke(c, '#00ffc8', 1.5, 0.3);
      c.globalAlpha = 1;
    }
  }

  drawBasic(c) {
    const { x, y, r } = this;
    const col = this.hitFlash > 0.45 ? '#ffffff' : this.color;
    polyPath(c, x, y, r, this.def.sides, this.angle);
    c.globalAlpha = 0.16 + this.hitFlash * 0.4;
    c.fillStyle = col; c.fill();
    c.globalAlpha = 1;
    glowStroke(c, col, 2.2);

    switch (this.type) {
      case 'tank': {
        polyPath(c, x, y, r * 0.55, 4, -this.angle * 1.6);
        glowStroke(c, col, 1.5);
        if (this.hp < this.maxHp) {
          const f = this.hp / this.maxHp;
          c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x - r, y - r - 12, r * 2, 3);
          c.fillStyle = col; c.fillRect(x - r, y - r - 12, r * 2 * f, 3);
        }
        break;
      }
      case 'shooter': {
        c.beginPath(); c.arc(x, y, r * 0.35, 0, TAU);
        c.fillStyle = col; c.globalAlpha = 0.6; c.fill(); c.globalAlpha = 1;
        c.beginPath();
        c.moveTo(x + Math.cos(this.angle) * r * 0.4, y + Math.sin(this.angle) * r * 0.4);
        c.lineTo(x + Math.cos(this.angle) * (r + 8), y + Math.sin(this.angle) * (r + 8));
        glowStroke(c, col, 2.5);
        if (this.charge > 0) {
          const cx = x + Math.cos(this.angle) * (r + 8), cy = y + Math.sin(this.angle) * (r + 8);
          c.globalAlpha = this.charge;
          c.beginPath(); c.arc(cx, cy, 2 + this.charge * 7, 0, TAU);
          c.fillStyle = '#eaffdf'; c.fill();
          c.globalAlpha = this.charge * 0.35;
          c.beginPath(); c.moveTo(cx, cy);
          c.lineTo(cx + Math.cos(this.angle) * 260, cy + Math.sin(this.angle) * 260);
          c.strokeStyle = col; c.lineWidth = 1; c.stroke();
          c.globalAlpha = 1;
        }
        break;
      }
      case 'splitter': {
        polyPath(c, x, y, r * 0.5, 5, -this.angle);
        glowStroke(c, col, 1.2);
        break;
      }
      case 'fast': {
        c.beginPath(); c.arc(x, y, 2.5, 0, TAU); c.fillStyle = '#fff'; c.fill();
        break;
      }
    }
  }

  drawSniper(c, t) {
    const { x, y, r } = this;
    const col = this.hitFlash > 0.45 ? '#ffffff' : this.color;
    const a = this.angle;
    if (this.state === 'aim') {
      const k = 1 - this.stateT / 1.5;
      const locked = this.stateT < 0.35;
      const bx = x + Math.cos(a) * r * 2, by = y + Math.sin(a) * r * 2;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(x + Math.cos(a) * 2000, y + Math.sin(a) * 2000);
      c.globalAlpha = locked ? (Math.sin(t * 60) > 0 ? 0.95 : 0.45) : 0.15 + 0.45 * k;
      c.strokeStyle = locked ? '#ffd0d8' : '#ff3355';
      c.lineWidth = locked ? 2.2 : 1;
      c.stroke();
      c.globalAlpha = 0.4 + 0.6 * k;
      c.beginPath(); c.arc(bx, by, 2 + k * 6, 0, TAU); c.fillStyle = '#ff8095'; c.fill();
      c.globalAlpha = 1;
    }
    rotPoly(c, x, y, a, [[r * 1.4, 0], [-r * 0.8, -r * 0.75], [-r * 0.35, 0], [-r * 0.8, r * 0.75]]);
    c.globalAlpha = 0.18 + this.hitFlash * 0.4; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 2);
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
    c.lineTo(x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2);
    glowStroke(c, col, 1.5);
  }

  drawKamikaze(c, t) {
    const { x, y, r } = this;
    const blink = this.fused ? Math.sin(t * (30 + (1 - this.fuseT) * 60)) > 0 : Math.sin(t * 12) > 0.1;
    const col = this.hitFlash > 0.45 || (this.fused && blink) ? '#ffffff' : blink ? '#ff7a00' : '#ffb15c';
    if (this.fused) {
      const k = 1 - this.fuseT;
      c.globalAlpha = 0.3;
      c.beginPath(); c.arc(x, y, KAMI_R, 0, TAU);
      c.setLineDash([8, 8]); c.strokeStyle = '#ff7a00'; c.lineWidth = 2; c.stroke(); c.setLineDash([]);
      c.globalAlpha = 0.1 + 0.2 * k;
      c.beginPath(); c.arc(x, y, KAMI_R * k, 0, TAU); c.fillStyle = '#ff7a00'; c.fill();
      c.globalAlpha = 0.9;
      glowStroke(c, '#ffb000', 2.5);
      c.globalAlpha = 1;
    }
    const s = this.fused ? 1 + (1 - this.fuseT) * 0.5 : 1;
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = this.angle + (i / 12) * TAU;
      const rr = (i % 2 ? r * 0.7 : r * 1.25) * s;
      if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
    c.globalAlpha = 0.3; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 2);
    c.beginPath(); c.arc(x, y, 3 * s, 0, TAU); c.fillStyle = '#fff'; c.fill();
  }

  drawSupport(c, t) {
    const { x, y, r } = this;
    const col = this.hitFlash > 0.45 ? '#ffffff' : this.color;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3 + this.id);
    // aura
    c.beginPath(); c.arc(x, y, SUPPORT_R, 0, TAU);
    c.globalAlpha = 0.05 + 0.04 * pulse; c.fillStyle = '#00ffc8'; c.fill();
    c.globalAlpha = 0.35;
    c.setLineDash([10, 8]); c.lineDashOffset = -t * 20;
    c.strokeStyle = '#00ffc8'; c.lineWidth = 1.5; c.stroke();
    c.setLineDash([]); c.lineDashOffset = 0;
    // enlaces con los protegidos
    if (this.links && this.links.length) {
      c.globalAlpha = 0.3 + 0.2 * pulse;
      c.beginPath();
      for (const e of this.links) { if (e.dead) continue; c.moveTo(x, y); c.lineTo(e.x, e.y); }
      c.strokeStyle = '#7dffe0'; c.lineWidth = 1; c.stroke();
    }
    c.globalAlpha = 1;
    polyPath(c, x, y, r, 6, this.angle);
    c.globalAlpha = 0.2 + this.hitFlash * 0.4; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 2.2);
    c.beginPath();
    c.moveTo(x - r * 0.45, y); c.lineTo(x + r * 0.45, y);
    c.moveTo(x, y - r * 0.45); c.lineTo(x, y + r * 0.45);
    glowStroke(c, '#ffffff', 2.5, 0.3);
    polyPath(c, x, y, r * (1.35 + 0.1 * pulse), 6, -this.angle * 0.7);
    c.globalAlpha = 0.5; glowStroke(c, col, 1); c.globalAlpha = 1;
  }

  drawPhase(c, t) {
    const { x, y, r } = this;
    const col = this.hitFlash > 0.45 ? '#ffffff' : this.color;
    if (this.phased) c.globalAlpha = Math.max(0.06, 0.35 - (1 - this.stateT) * 0.3) * (0.6 + 0.4 * Math.sin(t * 40));
    rotPoly(c, x, y, this.angle, [[r * 1.3, 0], [0, -r * 0.8], [-r * 1.1, 0], [0, r * 0.8]]);
    const a0 = c.globalAlpha;
    c.globalAlpha = a0 * 0.2; c.fillStyle = col; c.fill(); c.globalAlpha = a0;
    glowStroke(c, col, 2);
    polyPath(c, x, y, r * 0.45, 4, -t * 4);
    glowStroke(c, '#ffffff', 1.2);
    c.globalAlpha = 1;
    if (this.state === 'fade' && this.dest) {
      // marca dónde va a reaparecer
      const [px, py] = this.dest;
      const k = clamp(this.stateT / 0.45, 0, 1);
      c.globalAlpha = 0.5 + 0.4 * Math.sin(t * 30);
      c.beginPath(); c.arc(px, py, r + k * 45, 0, TAU);
      glowStroke(c, this.color, 1.5);
      c.beginPath();
      c.moveTo(px - 7, py - 7); c.lineTo(px + 7, py + 7); c.moveTo(px + 7, py - 7); c.lineTo(px - 7, py + 7);
      c.stroke();
      c.globalAlpha = 1;
    } else if (this.state === 'strike') {
      c.globalAlpha = 0.8;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(this.angle) * 70, y + Math.sin(this.angle) * 70);
      glowStroke(c, '#ffffff', 2);
      c.globalAlpha = 1;
    }
  }

  drawVortex(c, t) {
    const { x, y, r } = this;
    const col = this.hitFlash > 0.45 ? '#ffffff' : this.color;
    // límite del campo
    c.globalAlpha = 0.22;
    c.beginPath(); c.arc(x, y, VORTEX_R, 0, TAU);
    c.setLineDash([6, 10]); c.lineDashOffset = t * 40;
    c.strokeStyle = '#7b2dff'; c.lineWidth = 2; c.stroke();
    c.setLineDash([]); c.lineDashOffset = 0;
    // núcleo oscuro (se pinta en modo normal para que "tape" lo de detrás)
    const prev = c.globalCompositeOperation;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    const gr = c.createRadialGradient(x, y, 0, x, y, r * 1.7);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.55, 'rgba(6,0,18,0.95)');
    gr.addColorStop(1, 'rgba(6,0,18,0)');
    c.fillStyle = gr;
    c.beginPath(); c.arc(x, y, r * 1.7, 0, TAU); c.fill();
    c.globalCompositeOperation = prev;
    // anillos de acreción
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(x, y, r * (1.05 + i * 0.35), r * (0.4 + i * 0.14), this.angle * (1 + i * 0.4) + i, 0, TAU);
      glowStroke(c, i % 2 ? '#ff2bd6' : '#b388ff', 2 - i * 0.4);
    }
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    glowStroke(c, col, 2.5);
  }
}

// ============================================================
//  JEFE 1 — HIPERNÚCLEO Ω
// ============================================================
const ATTACKS = ['radial', 'charge', 'spiral', 'summon'];
const TELE_TIME = { radial: 1.05, charge: 0.95, spiral: 0.85, summon: 0.9 };

export class Boss {
  constructor(x, y, level = 1) {
    this.id = nextId++;
    this.isBoss = true;
    this.type = 'boss';
    this.name = level > 1 ? `HIPERNÚCLEO Ω MK-${level}` : 'HIPERNÚCLEO Ω';
    this.barColor = 'linear-gradient(90deg, #ff0040, #ff6a3d)';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = 62;
    this.level = level;
    this.maxHp = this.hp = 2600 * (1 + (level - 1) * 0.9);
    this.color = '#ff2b5e';
    this.def = { xp: 70, score: 5000 * level, dmg: 28, mass: 40, big: true };
    this.xp = 70; this.score = 5000 * level;
    this.angle = 0; this.eye = 0;
    this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0;
    this.state = 'idle'; this.stateT = 1.6; this.teleMax = 1;
    this.attackIdx = 0; this.chargeAng = 0; this.chargesLeft = 0;
    this.shotsLeft = 0; this.shotT = 0; this.spiralA = 0;
    this.summonPts = [];
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }
  get phase() { const f = this.hp / this.maxHp; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 5; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    const ph = this.phase;
    this.angle += dt * (0.5 + ph * 0.35);

    const p = g.player;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    this.eye = Math.atan2(dy, dx);
    const tempo = 1 + (ph - 1) * 0.22;
    this.stateT -= dt * tempo;

    let tx = 0, ty = 0, accel = 260;
    switch (this.state) {
      case 'idle': {
        const want = d > 320 ? 1 : d < 200 ? -0.6 : 0.2;
        const s = 95 + ph * 25;
        tx = (dx / d) * s * want + (-dy / d) * s * 0.5;
        ty = (dy / d) * s * want + (dx / d) * s * 0.5;
        if (this.stateT <= 0) this.nextAttack(g);
        break;
      }
      case 'radialTele':
        if (this.stateT <= 0) { this.state = 'radial'; this.shotsLeft = 2 + ph; this.shotT = 0; this.stateT = 0.4 * this.shotsLeft + 0.3; }
        break;
      case 'radial': {
        this.shotT -= dt;
        if (this.shotT <= 0 && this.shotsLeft > 0) {
          this.shotsLeft--;
          this.shotT = 0.38;
          const n = 16 + ph * 4, off = rand(TAU);
          for (let i = 0; i < n; i++) g.enemyBullet(this.x, this.y, off + (i / n) * TAU, 230 + ph * 30, '#ff4d6d', 9, 14);
          g.fx.ring(this.x, this.y, { radius: this.r + 60, color: '#ff4d6d', width: 5, life: 0.3 });
          g.audio.bossShot();
        }
        if (this.stateT <= 0) this.toIdle();
        break;
      }
      case 'chargeTele':
        if (this.stateT > 0.28) this.chargeAng = this.eye; // fija la dirección justo antes de cargar
        if (this.stateT <= 0) {
          this.state = 'charge'; this.stateT = 0.62;
          this.vx = Math.cos(this.chargeAng) * (1150 + ph * 120);
          this.vy = Math.sin(this.chargeAng) * (1150 + ph * 120);
          g.audio.dash();
        }
        break;
      case 'charge': {
        accel = 0;
        g.fx.spark(this.x - this.vx * 0.04, this.y - this.vy * 0.04, { count: 3, color: '#ff6a3d', speed: 150, life: 0.4 });
        const hitWall = this.x <= this.r + 1 || this.x >= g.arena.w - this.r - 1 || this.y <= this.r + 1 || this.y >= g.arena.h - this.r - 1;
        if (hitWall) {
          g.fx.explosion(this.x, this.y, '#ff6a3d', 0.8);
          g.audio.explode(0.9);
          g.addWarp(this.x, this.y, 260, 60);
          this.vx *= -0.3; this.vy *= -0.3;
          this.stateT = 0;
        }
        if (this.stateT <= 0) {
          this.chargesLeft--;
          if (this.chargesLeft > 0) { this.state = 'chargeTele'; this.stateT = this.teleMax = 0.7; g.audio.telegraph(); }
          else this.toIdle();
        }
        break;
      }
      case 'spiralTele':
        if (this.stateT <= 0) { this.state = 'spiral'; this.stateT = 2.6; this.shotT = 0; this.spiralA = this.eye; }
        break;
      case 'spiral': {
        this.shotT -= dt;
        if (this.shotT <= 0) {
          this.shotT = 0.075;
          const arms = 2 + ph;
          for (let k = 0; k < arms; k++) g.enemyBullet(this.x, this.y, this.spiralA + (k / arms) * TAU, 225, '#ffb000', 7, 12);
          this.spiralA += 0.21 * (ph === 3 ? -1 : 1);
          g.audio.enemyShoot();
        }
        if (this.stateT <= 0) this.toIdle();
        break;
      }
      case 'summonTele':
        if (this.stateT <= 0) {
          for (const [sx, sy] of this.summonPts) {
            g.spawnEnemy(Math.random() < 0.25 ? 'splitter' : 'fast', sx, sy, { instant: true });
            g.fx.explosion(sx, sy, '#ff2bd6', 0.4);
          }
          g.audio.explode(0.6);
          this.toIdle();
        }
        break;
    }

    if (accel > 0) {
      const a = accel * dt * 4;
      this.vx += clamp(tx - this.vx, -a, a);
      this.vy += clamp(ty - this.vy, -a, a);
    }
    if (this.state.endsWith('Tele')) { this.vx *= Math.exp(-6 * dt); this.vy *= Math.exp(-6 * dt); }
    this.x = clamp(this.x + this.vx * dt, this.r, g.arena.w - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, g.arena.h - this.r);
  }

  nextAttack(g) {
    const atk = ATTACKS[this.attackIdx % ATTACKS.length];
    this.attackIdx += Math.random() < 0.3 ? 2 : 1;
    this.state = atk + 'Tele';
    this.stateT = this.teleMax = TELE_TIME[atk];
    if (atk === 'charge') { this.chargesLeft = this.phase; this.chargeAng = this.eye; }
    if (atk === 'summon') {
      const n = 3 + this.phase * 2;
      this.summonPts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(0.3);
        this.summonPts.push([
          clamp(this.x + Math.cos(a) * 170, 30, g.arena.w - 30),
          clamp(this.y + Math.sin(a) * 170, 30, g.arena.h - 30),
        ]);
      }
    }
    g.audio.telegraph();
  }

  toIdle() {
    this.state = 'idle';
    this.stateT = rand(1.1, 1.9) - (this.phase - 1) * 0.3;
  }

  drawTelegraph(c, t) {
    const s = this.state;
    if (!s.endsWith('Tele')) return;
    const p = 1 - this.stateT / this.teleMax;
    const blink = 0.5 + 0.5 * Math.sin(t * 32);
    const { x, y, r } = this;
    if (s === 'radialTele') {
      c.globalAlpha = 0.25 + 0.6 * p;
      c.beginPath(); c.arc(x, y, r + 20 + (1 - p) * 220, 0, TAU);
      glowStroke(c, '#ff4d6d', 3);
      const n = 16 + this.phase * 4;
      c.fillStyle = '#ff4d6d';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + this.angle;
        c.beginPath(); c.arc(x + Math.cos(a) * (r + 30), y + Math.sin(a) * (r + 30), 2 + p * 4, 0, TAU); c.fill();
      }
    } else if (s === 'chargeTele') {
      drawChargeLane(c, t, x, y, r, this.chargeAng, '#ff2b5e', '#ff8095', p, blink);
    } else if (s === 'spiralTele') {
      const arms = 2 + this.phase;
      c.globalAlpha = 0.3 + 0.6 * p;
      for (let k = 0; k < arms; k++) {
        const a = this.eye + (k / arms) * TAU + p * 2;
        c.beginPath(); c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * (r + 140 * p), y + Math.sin(a) * (r + 140 * p));
        glowStroke(c, '#ffb000', 2.5);
      }
    } else if (s === 'summonTele') {
      for (const [sx, sy] of this.summonPts) {
        c.globalAlpha = 0.4 + 0.5 * blink;
        c.beginPath(); c.arc(sx, sy, 10 + (1 - p) * 40, 0, TAU);
        glowStroke(c, '#ff2bd6', 2);
        c.beginPath(); c.moveTo(sx - 8, sy - 8); c.lineTo(sx + 8, sy + 8); c.moveTo(sx + 8, sy - 8); c.lineTo(sx - 8, sy + 8);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  draw(c, t) {
    const { x, y } = this;
    const sc = drawBossSpawn(c, this, '#ff2b5e');
    this.drawTelegraph(c, t);
    const r = this.r * sc;
    const enraged = this.phase === 3;
    const flash = this.hitFlash > 0.45 || (this.dying > 0 && Math.sin(t * 50) > 0);
    const col = flash ? '#ffffff' : enraged ? '#ff1744' : this.color;

    // Púas exteriores
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = this.angle + (i / 6) * TAU + Math.PI / 6;
      const bx = x + Math.cos(a) * r * 0.95, by = y + Math.sin(a) * r * 0.95;
      c.moveTo(bx + Math.cos(a + 1.57) * 10, by + Math.sin(a + 1.57) * 10);
      c.lineTo(x + Math.cos(a) * r * (1.3 + (enraged ? Math.sin(t * 12 + i) * 0.08 : 0)), y + Math.sin(a) * r * 1.3);
      c.lineTo(bx - Math.cos(a + 1.57) * 10, by - Math.sin(a + 1.57) * 10);
    }
    glowStroke(c, col, 2);

    polyPath(c, x, y, r, 6, this.angle);
    c.globalAlpha = 0.18; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 3.5);

    polyPath(c, x, y, r * 0.64, 6, -this.angle * 1.5);
    glowStroke(c, flash ? '#fff' : '#ffb000', 2);

    drawBossEye(c, t, x, y, r, this.eye, enraged, enraged ? '#ff2b5e' : '#ff6a3d');
  }
}

// ---- Utilidades de dibujo compartidas por los jefes ----
function drawBossSpawn(c, b, color) {
  if (b.spawnT <= 0) return 1;
  const k = 1 - b.spawnT / b.spawnMax;
  for (let i = 0; i < 3; i++) {
    c.globalAlpha = k * 0.7;
    c.beginPath(); c.arc(b.x, b.y, b.r * (1 + (1 - k) * 5) * (1 + i * 0.25), 0, TAU);
    glowStroke(c, color, 2);
  }
  c.globalAlpha = 1;
  return k * k;
}

function drawBossEye(c, t, x, y, r, eye, fast, color) {
  const pulse = 1 + Math.sin(t * (fast ? 16 : 6)) * 0.1;
  c.beginPath(); c.arc(x, y, r * 0.34 * pulse, 0, TAU);
  c.globalAlpha = 0.85; c.fillStyle = color; c.fill();
  c.globalAlpha = 1;
  c.beginPath(); c.arc(x + Math.cos(eye) * r * 0.14, y + Math.sin(eye) * r * 0.14, r * 0.12, 0, TAU);
  c.fillStyle = '#fff'; c.fill();
}

// Carril de embestida telegrafiado (franja + chevrons)
function drawChargeLane(c, t, x, y, r, ang, color, light, p, blink) {
  c.save();
  c.translate(x, y); c.rotate(ang);
  c.globalAlpha = (0.08 + 0.18 * blink) * (0.4 + p);
  c.fillStyle = color;
  c.fillRect(0, -r, 1300, r * 2);
  c.globalAlpha = 0.5 + 0.5 * blink;
  c.strokeStyle = color; c.lineWidth = 2;
  c.setLineDash([18, 12]);
  c.beginPath(); c.moveTo(0, -r); c.lineTo(1300, -r); c.moveTo(0, r); c.lineTo(1300, r); c.stroke();
  c.setLineDash([]);
  for (let i = 0; i < 6; i++) {
    const ox = r + 40 + i * 70 + ((t * 300) % 70);
    c.beginPath(); c.moveTo(ox, -18); c.lineTo(ox + 18, 0); c.lineTo(ox, 18);
    glowStroke(c, light, 3);
  }
  c.restore();
  c.globalAlpha = 1;
}

// ============================================================
//  JEFE 2 — GEMELOS BINARIOS (cian persigue, magenta dispara)
// ============================================================
export class Twin {
  constructor(x, y, role, level = 1) {
    this.id = nextId++;
    this.isBoss = true;
    this.type = 'twin';
    this.role = role; // 'chaser' | 'gunner'
    this.level = level;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = 40;
    this.color = role === 'chaser' ? '#00f0ff' : '#ff2bd6';
    this.barColor = role === 'chaser' ? 'linear-gradient(90deg, #0077ff, #00f0ff)' : 'linear-gradient(90deg, #a000ff, #ff2bd6)';
    this.maxHp = this.hp = 1600 * (1 + (level - 1) * 0.9);
    this.def = { xp: 35, score: 2500 * level, dmg: 24, mass: 30, big: true };
    this.xp = 35; this.score = 2500 * level;
    this.angle = 0; this.eye = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0;
    this.fury = false; this.partner = null;
    this.state = 'idle'; this.stateT = role === 'chaser' ? 2.2 : 1.4; this.teleMax = 1;
    this.chargeAng = 0; this.volley = 0;
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }

  // Modo furia: el superviviente duplica velocidad y cadencia
  enrage(g) {
    if (this.fury || !this.active) return;
    this.fury = true;
    this.hitFlash = 1;
    g.fx.ring(this.x, this.y, { radius: 260, color: '#ff1744', width: 6, life: 0.6 });
    g.fx.spark(this.x, this.y, { count: 40, color: '#ff1744', speed: 500, life: 0.6 });
  }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 5; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    const sp = this.fury ? 2 : 1;
    this.angle += dt * (0.8 + sp * 0.6) * (this.role === 'chaser' ? 1 : -1);

    const p = g.player;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    this.eye = Math.atan2(dy, dx);
    this.stateT -= dt * sp;
    let tx = 0, ty = 0, steer = true;

    if (this.fury && Math.random() < 0.5) {
      g.fx.spark(this.x + rand(-this.r, this.r), this.y + rand(-this.r, this.r), { count: 1, color: '#ff1744', speed: 120, life: 0.35, gravity: -200 });
    }

    if (this.role === 'chaser') {
      switch (this.state) {
        case 'idle':
          tx = nx * 150 * sp; ty = ny * 150 * sp;
          if (this.stateT <= 0 && p.alive) {
            this.state = 'chargeTele'; this.stateT = this.teleMax = 0.75; this.chargeAng = this.eye;
            g.audio.telegraph();
          }
          break;
        case 'chargeTele':
          if (this.stateT > 0.25) this.chargeAng = this.eye;
          if (this.stateT <= 0) {
            this.state = 'charge'; this.stateT = 0.5;
            const s = 1000 * (this.fury ? 1.3 : 1);
            this.vx = Math.cos(this.chargeAng) * s; this.vy = Math.sin(this.chargeAng) * s;
            g.audio.dash();
          }
          break;
        case 'charge': {
          steer = false;
          g.fx.spark(this.x - this.vx * 0.04, this.y - this.vy * 0.04, { count: 2, color: this.fury ? '#ff1744' : '#00f0ff', speed: 150, life: 0.35 });
          const wall = this.x <= this.r + 1 || this.x >= g.arena.w - this.r - 1 || this.y <= this.r + 1 || this.y >= g.arena.h - this.r - 1;
          if (wall) {
            g.fx.explosion(this.x, this.y, this.color, 0.7);
            g.audio.explode(0.8);
            g.addWarp(this.x, this.y, 240, 50);
            this.vx *= -0.3; this.vy *= -0.3;
            this.stateT = 0;
          }
          if (this.stateT <= 0) { this.state = 'idle'; this.stateT = rand(1.6, 2.4); }
          break;
        }
      }
    } else {
      // Artillero: se coloca al otro lado del jugador respecto a su gemelo,
      // así el rayo que los une cruza la arena
      let gx, gy;
      const m = this.partner;
      if (m && !m.dead && m.dying <= 0) {
        const ax = p.x - m.x, ay = p.y - m.y, al = Math.hypot(ax, ay) || 1;
        gx = p.x + (ax / al) * 430; gy = p.y + (ay / al) * 430;
      } else { gx = p.x - nx * 400; gy = p.y - ny * 400; }
      gx = clamp(gx, 80, g.arena.w - 80); gy = clamp(gy, 80, g.arena.h - 80);
      const ex = gx - this.x, ey = gy - this.y, ed = Math.hypot(ex, ey) || 1;
      const s = Math.min(1, ed / 120) * 170 * sp;
      tx = (ex / ed) * s; ty = (ey / ed) * s;

      if (this.state === 'idle') {
        if (this.stateT <= 0 && p.alive) {
          this.state = 'aimTele'; this.stateT = this.teleMax = 0.55; this.volley++;
          g.audio.telegraph();
        }
      } else if (this.state === 'aimTele') {
        tx *= 0.3; ty *= 0.3;
        if (this.stateT <= 0) {
          if (this.volley % 3 === 0) {
            const n = this.fury ? 26 : 18, off = rand(TAU);
            for (let i = 0; i < n; i++) g.enemyBullet(this.x, this.y, off + (i / n) * TAU, 230, '#ff4dd2', 8, 13);
          } else {
            const n = this.fury ? 7 : 5, spread = 0.55;
            for (let i = 0; i < n; i++) {
              g.enemyBullet(this.x + nx * this.r, this.y + ny * this.r, this.eye - spread / 2 + (spread * i) / (n - 1), 320, '#ff4dd2', 7, 12);
            }
          }
          g.fx.ring(this.x, this.y, { radius: this.r + 50, color: '#ff2bd6', width: 4, life: 0.3 });
          g.audio.bossShot();
          this.state = 'idle'; this.stateT = 1.4;
        }
      }
    }

    if (steer) {
      const a = 700 * dt;
      this.vx += clamp(tx - this.vx, -a, a);
      this.vy += clamp(ty - this.vy, -a, a);
    }
    if (this.state === 'chargeTele') { this.vx *= Math.exp(-6 * dt); this.vy *= Math.exp(-6 * dt); }
    this.x = clamp(this.x + this.vx * dt, this.r, g.arena.w - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, g.arena.h - this.r);
  }

  drawTelegraph(c, t) {
    if (!this.state.endsWith('Tele')) return;
    const p = 1 - this.stateT / this.teleMax;
    const blink = 0.5 + 0.5 * Math.sin(t * 32);
    const { x, y, r } = this;
    if (this.state === 'chargeTele') {
      drawChargeLane(c, t, x, y, r, this.chargeAng, this.fury ? '#ff1744' : '#00f0ff', '#bffcff', p, blink);
    } else if (this.state === 'aimTele') {
      c.globalAlpha = 0.3 + 0.6 * p;
      if (this.volley % 3 === 0) {
        const n = this.fury ? 26 : 18;
        c.fillStyle = '#ff4dd2';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + this.angle;
          c.beginPath(); c.arc(x + Math.cos(a) * (r + 22), y + Math.sin(a) * (r + 22), 2 + p * 3, 0, TAU); c.fill();
        }
      } else {
        const n = this.fury ? 7 : 5, spread = 0.55;
        c.beginPath();
        for (let i = 0; i < n; i++) {
          const a = this.eye - spread / 2 + (spread * i) / (n - 1);
          c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          c.lineTo(x + Math.cos(a) * (r + 60 + 160 * p), y + Math.sin(a) * (r + 60 + 160 * p));
        }
        c.strokeStyle = '#ff4dd2'; c.lineWidth = 1.5; c.stroke();
      }
      c.globalAlpha = 1;
    }
  }

  draw(c, t) {
    const { x, y } = this;
    const sc = drawBossSpawn(c, this, this.color);
    this.drawTelegraph(c, t);
    const r = this.r * sc;
    const flash = this.hitFlash > 0.45 || (this.dying > 0 && Math.sin(t * 50) > 0);
    const col = flash ? '#ffffff' : this.fury && Math.sin(t * 20) > 0 ? '#ff1744' : this.color;

    if (this.role === 'chaser') {
      // cuchillas giratorias
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = this.angle + (i / 4) * TAU;
        c.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
        c.lineTo(x + Math.cos(a + 0.35) * r * 1.45, y + Math.sin(a + 0.35) * r * 1.45);
        c.lineTo(x + Math.cos(a + 0.6) * r * 0.9, y + Math.sin(a + 0.6) * r * 0.9);
      }
      glowStroke(c, col, 2);
      polyPath(c, x, y, r, 8, this.angle * 0.5);
    } else {
      polyPath(c, x, y, r, 6, this.angle);
      // cañón
      c.beginPath();
      c.moveTo(x + Math.cos(this.eye) * r * 0.6, y + Math.sin(this.eye) * r * 0.6);
      c.lineTo(x + Math.cos(this.eye) * r * 1.5, y + Math.sin(this.eye) * r * 1.5);
      glowStroke(c, col, 4);
      polyPath(c, x, y, r, 6, this.angle);
    }
    c.globalAlpha = 0.18; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 3);
    polyPath(c, x, y, r * 0.6, this.role === 'chaser' ? 4 : 3, -this.angle * 1.4);
    glowStroke(c, flash ? '#fff' : '#ffffff', 1.5, 0.3);
    if (this.fury) {
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 25);
      c.beginPath(); c.arc(x, y, r * 1.6, 0, TAU);
      glowStroke(c, '#ff1744', 2);
      c.globalAlpha = 1;
    }
    drawBossEye(c, t, x, y, r * 0.9, this.eye, this.fury, this.fury ? '#ff1744' : this.color);
  }
}
