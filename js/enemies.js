// Enemigos: 9 tipos con comportamientos distintos + jefes (Hipernúcleo Ω, Gemelos Binarios y Cartógrafo)
import { TAU, rand, clamp, angleDiff, polyPath, glowStroke, distSeg2 } from './utils.js';

export const KAMI_R = 120;    // radio de explosión del Detonador
export const SUPPORT_R = 170; // radio del aura del Nexo
export const VORTEX_R = 280;  // radio del campo gravitacional
export const HILO_COLOR = '#e8f0ff'; // hilos del Mundo 2: blanco-plata, reservado (ningún enemigo ni gema lo usa)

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
  // --- Mundo 2 (LA RED). Familia lima: los constructores de la red (Tejedor y Colmena)
  // Tejedor: mantiene la distancia y une aliados con hilos (los enlazados reciben -40 % de daño)
  weaver:   { name: 'Tejedor',   hp: 60,  speed: 82,  accel: 300, r: 19, color: '#c3ff4d', sides: 6, xp: 5, score: 50, dmg: 10, mass: 3 },
  // Ladrón: roba gemas del suelo y huye con ellas (si muere, las devuelve; si escapa, se pierden)
  thief:    { name: 'Ladrón',    hp: 34,  speed: 195, accel: 700, r: 13, color: '#ff8fb1', sides: 3, xp: 4, score: 40, dmg: 6,  mass: 0.8 },
  // Reflejo: copia tu posición en espejo respecto al centro de la arena y dispara hacia ti
  mirror:   { name: 'Reflejo',   hp: 40,  speed: 270, accel: 800, r: 14, color: '#8ad1ff', sides: 4, xp: 4, score: 40, dmg: 14, mass: 1 },
  // Pilón: fijo e inofensivo al tacto; sus hilos forman vallas (se rearman 5 s después de cortarlas, salvo que mates un pilón)
  pylon:    { name: 'Pilón',     hp: 90,  speed: 0,   accel: 0,   r: 16, color: '#8fd400', sides: 6, xp: 4, score: 40, dmg: 0,  mass: 500 },
};
export const WEAVE_MULT = 0.6; // daño que reciben los enlazados por un Tejedor

// Texto de presentación cuando aparece un enemigo nuevo
export const NEW_INFO = {
  sniper:   ['FRANCOTIRADOR LÁSER', 'ESQUIVA SU RAYO CON EL DASH'],
  kamikaze: ['DETONADOR INESTABLE', 'SU EXPLOSIÓN TAMBIÉN DESTRUYE ENEMIGOS'],
  support:  ['NEXO DE ESCUDO', 'PROTEGE Y REPARA A SUS ALIADOS: ELIMÍNALO PRIMERO'],
  phase:    ['ESPECTRO DE FASE', 'SE TELETRANSPORTA DELANTE DE TI'],
  vortex:   ['POZO GRAVITACIONAL', 'ATRAE TU NAVE Y CURVA TUS DISPAROS'],
  // Mundo 2 (LA RED)
  yunta:    ['YUNTA ENLAZADA', 'SU HILO DAÑA · CÓRTALO CON EL DASH'],
  weaver:   ['TEJEDOR', 'ENLAZA ALIADOS: -40% DE DAÑO · CORTA EL HILO CON EL DASH'],
  thief:    ['LADRÓN', 'ROBA TUS GEMAS Y HUYE · MÁTALO PARA RECUPERARLAS'],
  mirror:   ['REFLEJO', 'COPIA TU POSICIÓN EN ESPEJO Y DISPARA HACIA TI'],
  pylon:    ['PILÓN', 'FORMA VALLAS DE HILO · CÓRTALAS CON EL DASH O ROMPE UN PILÓN'],
};

let nextId = 1;
export const newId = () => nextId++; // para las entidades definidas en otros archivos (jefes del Mundo 2)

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
    // Mundo 2 (hilos): pareja enlazada, lado que ocupa, desprogramado (hilo cortado) y furia al soltarse
    this.partner = null; this.side = 1; this.stunT = 0; this.rage = 0;
    this.wovenBy = null; this.targets = null; // Tejedor: quién me protege / a quiénes va a enlazar
    this.puppet = null; // marioneta del Coreógrafo (guion de movimiento)
    this.loot = 0; this.gemTarget = null; this.master = null; // Ladrón: gemas robadas, gema que persigue, jefe al que las lleva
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

    // Desprogramado (le cortaron el hilo con el dash): inerte e inofensivo unos instantes
    if (this.stunT > 0) {
      this.stunT -= dt;
      const k = Math.exp(-6 * dt);
      this.vx *= k; this.vy *= k;
      this.x = clamp(this.x + this.vx * dt, this.r, g.arena.w - this.r);
      this.y = clamp(this.y + this.vy * dt, this.r, g.arena.h - this.r);
      this.angle += dt * 0.5;
      return;
    }

    // Marioneta del Coreógrafo: se mueve por guion, no por IA (en línea recta o en órbita alrededor del jefe)
    if (this.puppet) {
      const pu = this.puppet;
      if (pu.kind === 'line') {
        this.x += pu.vx * dt; this.y += pu.vy * dt; this.angle += dt * 3;
        if (this.x < -40 || this.x > g.arena.w + 40) this.dead = true; // sale de la arena: desaparece sin premio
        return;
      }
      if (pu.kind === 'orbit') {
        if (pu.boss.dead || pu.boss.dying > 0) this.puppet = null;
        else {
          pu.a += pu.w * dt;
          this.x = pu.boss.x + Math.cos(pu.a) * pu.r; this.y = pu.boss.y + Math.sin(pu.a) * pu.r;
          this.angle += dt; this.vx = this.vy = 0;
          return;
        }
      }
    }

    const p = g.player;
    const dx = p.x - this.x, dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    let tx = 0, ty = 0, steer = true;

    switch (this.type) {
      case 'fast': {
        this.wobble += dt * 7;
        let ax = nx, ay = ny;
        const q = this.partner;
        if (q && !q.dead) {
          // Yunta: cada uno se coloca a un lado del jugador para tender el hilo por delante de él
          const mx = (this.x + q.x) / 2, my = (this.y + q.y) / 2;
          const ud = Math.hypot(p.x - mx, p.y - my) || 1;
          const ux = (p.x - mx) / ud, uy = (p.y - my) / ud;
          const off = Math.min(170, ud * 0.6) * this.side;
          const gx = p.x - uy * off - this.x, gy = p.y + ux * off - this.y, gd = Math.hypot(gx, gy) || 1;
          ax = gx / gd; ay = gy / gd;
        }
        const w = Math.sin(this.wobble) * (q ? 0.25 : 0.65);
        tx = (ax - ay * w) * this.speed;
        ty = (ay + ax * w) * this.speed;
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

      // ---- Tejedor: se queda a distancia, se detiene 0,8 s (aviso: hilos tenues hacia sus víctimas) y las enlaza
      case 'weaver': {
        this.angle += dt * 0.8;
        if (this.state !== 'cast') {
          const range = 380;
          const s = d > range + 60 ? 1 : d < range - 90 ? -1 : 0;
          this.wobble += dt * 0.7;
          const strafe = Math.sin(this.wobble) * 0.5;
          tx = (nx * s - ny * strafe) * this.speed;
          ty = (ny * s + nx * strafe) * this.speed;
          this.stateT -= dt;
          if (this.stateT <= 0 && p.alive) {
            const picks = g.weavePicks(this);
            if (picks.length) { this.targets = picks; this.state = 'cast'; this.stateT = 0.8; g.audio.telegraph(); }
            else this.stateT = 1.2;
          }
        } else {
          this.stateT -= dt;
          if (this.stateT <= 0) { g.weave(this, this.targets); this.targets = null; this.state = 'move'; this.stateT = 6.5; }
        }
        break;
      }

      // ---- Ladrón: va a por la gema más cercana; con 4 de botín huye (al borde, o hacia su jefe) y lo pierde todo si escapa
      case 'thief': {
        this.angle += dt * 2.5;
        if (this.master && (this.master.dead || this.master.dying > 0)) this.master = null;
        if (this.state === 'flee') {
          this.stateT -= dt;
          let gx, gy;
          if (this.master) { gx = this.master.x; gy = this.master.y; }
          else { const ax = this.x - p.x, ay = this.y - p.y, ad = Math.hypot(ax, ay) || 1; gx = this.x + (ax / ad) * 400; gy = this.y + (ay / ad) * 400; }
          const ex = gx - this.x, ey = gy - this.y, ed = Math.hypot(ex, ey) || 1;
          tx = (ex / ed) * this.speed * 1.05; ty = (ey / ed) * this.speed * 1.05;
          if (this.master) { if (ed < this.master.r + 30) g.thiefDeliver(this); }
          else if (this.stateT <= 0 || this.x < 70 || this.x > g.arena.w - 70 || this.y < 70 || this.y > g.arena.h - 70) g.thiefEscape(this);
        } else {
          this.fireT -= dt; // temporizador de búsqueda
          let tg = this.gemTarget;
          if (!tg || tg.dead || this.fireT <= 0) { this.fireT = 0.4; tg = this.gemTarget = g.nearestGem(this.x, this.y); }
          if (tg) {
            const ex = tg.x - this.x, ey = tg.y - this.y, ed = Math.hypot(ex, ey) || 1;
            tx = (ex / ed) * this.speed; ty = (ey / ed) * this.speed;
            if (ed < this.r + 12) g.thiefGrab(this, tg);
          } else if (this.loot > 0) { // no quedan gemas que robar: se marcha con lo que lleva
            this.state = 'flee'; this.stateT = 9;
          } else { // sin gemas ni botín: ronda lejos del jugador
            const s = d > 560 ? 1 : d < 400 ? -1 : 0;
            this.wobble += dt * 0.8;
            const strafe = Math.sin(this.wobble) * 0.6;
            tx = (nx * s - ny * strafe) * this.speed * 0.7; ty = (ny * s + nx * strafe) * this.speed * 0.7;
          }
        }
        break;
      }

      // ---- Reflejo: se coloca donde estaría tu imagen en un espejo en el centro de la arena (nunca encima de ti) y dispara
      case 'mirror': {
        const rx = g.arena.w - p.x, ry = g.arena.h - p.y;
        let gx = rx, gy = ry;
        const ddx = rx - p.x, ddy = ry - p.y, dd = Math.hypot(ddx, ddy);
        if (dd < 240) { // si el espejo cae sobre ti, se queda a 240 en esa dirección
          const ux = dd > 1 ? ddx / dd : 1, uy = dd > 1 ? ddy / dd : 0;
          gx = p.x + ux * 240; gy = p.y + uy * 240;
        }
        const ex = gx - this.x, ey = gy - this.y, ed = Math.hypot(ex, ey) || 1;
        const s = Math.min(1, ed / 60) * this.speed;
        tx = (ex / ed) * s; ty = (ey / ed) * s;
        this.angle = Math.atan2(dy, dx);
        if (d < 760 && p.alive) {
          this.fireT -= dt;
          this.charge = this.fireT < 0.5 ? 1 - this.fireT / 0.5 : 0; // telegrafía el disparo
          if (this.fireT <= 0) {
            this.fireT = rand(2.0, 2.8); this.charge = 0;
            const a = this.angle;
            g.enemyBullet(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r, a, 360, '#8ad1ff', 6, 10);
            g.fx.spark(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r, { count: 5, angle: a, spread: 0.7, speed: 250, color: '#8ad1ff', life: 0.2 });
            g.audio.enemyShoot();
          }
        }
        break;
      }

      // ---- Pilón: no se mueve (sus hilos los gestiona main.js: vallas que se rearman)
      case 'pylon': {
        this.angle += dt * 1.2;
        const k = Math.exp(-8 * dt); this.vx *= k; this.vy *= k; // el retroceso de los golpes se apaga solo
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

    if (this.rage > 0) { this.rage -= dt; tx *= 1.3; ty *= 1.3; } // su pareja murió: se suelta con furia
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
    if (this.wovenBy) { // enlazado por un Tejedor: -40 % de daño
      polyPath(c, x, y, r + 6, 6, -t * 0.8);
      c.globalAlpha = 0.7;
      glowStroke(c, HILO_COLOR, 1.3, 0.3);
      c.globalAlpha = 1;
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
    const col = this.hitFlash > 0.45 ? '#ffffff' : this.stunT > 0 ? '#7f89a8' : this.color;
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
      case 'pylon': {
        polyPath(c, x, y, r * 0.5, 3, this.angle * 2);
        glowStroke(c, col, 1.4);
        c.beginPath(); c.arc(x, y, r + 5 + 2 * Math.sin(performance.now() / 200), 0, TAU);
        c.globalAlpha = 0.5; glowStroke(c, HILO_COLOR, 1, 0.15); c.globalAlpha = 1;
        break;
      }
      case 'thief': {
        if (this.state !== 'flee' && this.gemTarget && !this.gemTarget.dead) { // marca la gema que persigue
          const q = this.gemTarget;
          c.globalAlpha = 0.5 + 0.3 * Math.sin(performance.now() / 90);
          c.beginPath(); c.arc(q.x, q.y, 11, 0, TAU);
          glowStroke(c, col, 1.2, 0.2);
          c.globalAlpha = 1;
        }
        for (let i = 0; i < Math.min(6, this.loot); i++) { // botín: gemas que orbitan
          const a = performance.now() / 200 + (i / Math.min(6, this.loot)) * TAU;
          c.beginPath(); c.arc(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8), 2.6, 0, TAU);
          c.fillStyle = '#ffe45c'; c.fill();
        }
        if (this.state === 'flee') { c.beginPath(); c.arc(x, y, r + 16, 0, TAU); c.globalAlpha = 0.4; glowStroke(c, col, 1, 0.15); c.globalAlpha = 1; }
        break;
      }
      case 'mirror':
      case 'shooter': {
        if (this.type === 'mirror') { polyPath(c, x, y, r * 0.55, 4, this.angle + Math.PI / 4); glowStroke(c, col, 1.2, 0.2); }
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
      case 'weaver': {
        polyPath(c, x, y, r * 0.5, 3, -this.angle * 1.4);
        glowStroke(c, col, 1.4);
        if (this.state === 'cast' && this.targets) { // aviso: hilos tenues hacia las víctimas
          c.globalAlpha = 0.35 + 0.35 * Math.sin(performance.now() / 40);
          c.beginPath();
          for (const q of this.targets) { c.moveTo(x, y); c.lineTo(q.x, q.y); }
          c.setLineDash([6, 6]); c.strokeStyle = HILO_COLOR; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
          c.globalAlpha = 1;
        }
        break;
      }
      case 'fast': {
        c.beginPath(); c.arc(x, y, 2.5, 0, TAU); c.fillStyle = '#fff'; c.fill();
        if (this.partner) { // anclaje del hilo (Yunta)
          c.beginPath(); c.arc(x, y, r + 4, 0, TAU);
          c.globalAlpha = 0.8; glowStroke(c, HILO_COLOR, 1.4); c.globalAlpha = 1;
        } else if (this.stunT > 0) { // desprogramado: cruz apagada
          c.beginPath(); c.moveTo(x - 5, y - 5); c.lineTo(x + 5, y + 5); c.moveTo(x + 5, y - 5); c.lineTo(x - 5, y + 5);
          c.strokeStyle = '#c9d2ee'; c.lineWidth = 1.5; c.stroke();
        }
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
            g.spawnEnemy(Math.random() < 0.1 ? 'splitter' : 'fast', sx, sy, { instant: true });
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
export function drawBossSpawn(c, b, color) {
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

export function drawBossEye(c, t, x, y, r, eye, fast, color) {
  const pulse = 1 + Math.sin(t * (fast ? 16 : 6)) * 0.1;
  c.beginPath(); c.arc(x, y, r * 0.34 * pulse, 0, TAU);
  c.globalAlpha = 0.85; c.fillStyle = color; c.fill();
  c.globalAlpha = 1;
  c.beginPath(); c.arc(x + Math.cos(eye) * r * 0.14, y + Math.sin(eye) * r * 0.14, r * 0.12, 0, TAU);
  c.fillStyle = '#fff'; c.fill();
}

// Carril de embestida telegrafiado (franja + chevrons)
export function drawChargeLane(c, t, x, y, r, ang, color, light, p, blink) {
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
//  JEFE 2 — GEMELOS BINARIOS (cian embiste, magenta dispara; un rayo los une)
//  Fases por la vida CONJUNTA de la pareja:
//   1 · Sincronía (100-66 %): embestidas rápidas. Si una embestida acaba contra la pared, queda
//       ATURDIDO 1,2 s y recibe ×1,5 de daño. Magenta: abanico, ráfaga de 3 y anillo.
//   2 · Tenaza (66-33 %): + TENAZA (embisten a la vez desde lados opuestos; si chocan entre sí,
//       quedan aturdidos) + RAYO GIRATORIO (orbitan un punto fijo y el rayo barre la zona).
//   3 · Resonancia (33-0 %): embestidas triples, anillo doble y el rayo LATE (filas de balas
//       perpendiculares con un hueco marcado).
//  Furia: el superviviente va más rápido y hereda un ataque de su gemelo.
//  El rayo se apaga mientras se recolocan (nunca aparece encima de ti) y también daña a los
//  enemigos normales (main.js → updateTwinBeam).
// ============================================================
const TWIN = {
  chaseSpeed: 220, gunSpeed: 210, furySpeed: 1.5,       // jugador: 330
  chargeTele: 0.75, chainTele: 0.55, chargeSpeed: 1050, chargeTime: 0.5,
  stun: 1.2, stunVuln: 1.5,
  pincerMove: 0.45, pincerTele: 0.9, pincerDist: 460, pincerSpeed: 1150, clashStun: 1.1,
  spinMove: 1.0, spinTime: 3.0, spinR: 420, spinW: [0, 0.9, 0.9, 1.15], spinWarn: 0.45,
  pulseEvery: 3.2, pulseTele: 0.7, pulseGap: 120, pulseStep: 70, pulseSpeed: 210,
};
// Secuencia de acciones de cada gemelo por fase (los ataques conjuntos los lanza el cian)
const CHASER_PLAN = { 1: ['charge'], 2: ['charge', 'pincer', 'charge', 'spin'], 3: ['charge3', 'pincer', 'charge3', 'spin'] };
const GUNNER_PLAN = { 1: ['fan', 'burst', 'ring'], 2: ['fan', 'burst', 'ring2'], 3: ['fan', 'burst', 'ring2'] };
// Furia: el cian suelta un anillo al chocar contra la pared; el magenta empieza a embestir
const FURY_PLAN = { chaser: ['charge3'], gunner: ['fan', 'charge', 'burst', 'ring2', 'charge'] };
const easeIO = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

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
    this.light = role === 'chaser' ? '#bffcff' : '#ffc2f2';
    this.barColor = role === 'chaser' ? 'linear-gradient(90deg, #0077ff, #00f0ff)' : 'linear-gradient(90deg, #a000ff, #ff2bd6)';
    this.maxHp = this.hp = 1600 * (1 + (level - 1) * 0.9); // main.js la sustituye por world.bossHp.twins
    this.def = { xp: 35, score: 2500 * level, dmg: 24, mass: 30, big: true };
    this.xp = 35; this.score = 2500 * level;
    this.angle = 0; this.eye = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0;
    this.fury = false; this.partner = null;
    this.state = 'idle'; this.stateT = role === 'chaser' ? 1.8 : 1.2; this.teleMax = 1;
    this.step = 0; this.volley = 'fan'; this.ringOff = 0;
    this.chargeAng = 0; this.chargesLeft = 0; this.pincer = false; this.target = null;
    this.moveFrom = null; this.moveTo = null; this.spin = null; this.spinOff = 0;
    this.burstLeft = 0; this.shotT = 0;
    this.vuln = 1; this.lastPhase = 1;
    this.pulseT = TWIN.pulseEvery; this.pulseTele = 0; this.pulseGapK = 0.5;
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }
  // Gemelo vivo (null si murió o está explotando)
  get mate() { const m = this.partner; return m && !m.dead && m.dying <= 0 ? m : null; }
  // Fase de la pareja según la vida conjunta (1-3)
  get phase() {
    const m = this.partner;
    let hp = this.dead || this.dying > 0 ? 0 : Math.max(0, this.hp), max = this.maxHp;
    if (m) { max += m.maxHp; if (!m.dead && m.dying <= 0) hp += Math.max(0, m.hp); }
    const f = hp / max;
    return f > 0.66 ? 1 : f > 0.33 ? 2 : 3;
  }
  // El rayo se apaga mientras se recolocan para un ataque conjunto
  get beamLive() { return this.state !== 'pincerMove' && this.state !== 'pincerTele' && this.state !== 'spinMove'; }
  get pairBusy() { return this.pincer || this.state.startsWith('pincer') || this.state.startsWith('spin'); }
  canJoin() { return this.active && !this.fury && (this.state === 'idle' || this.state === 'aimTele'); }

  // Modo furia: el superviviente acelera y hereda un ataque de su gemelo
  enrage(g) {
    if (this.fury || !this.active) return;
    this.fury = true;
    this.hitFlash = 1;
    if (this.state !== 'stunned') { this.state = 'idle'; this.stateT = 0.8; }
    this.pincer = false; this.spin = null; this.step = 0; this.pulseTele = 0;
    g.fx.ring(this.x, this.y, { radius: 260, color: '#ff1744', width: 6, life: 0.6 });
    g.fx.spark(this.x, this.y, { count: 40, color: '#ff1744', speed: 500, life: 0.6 });
  }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 5; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    const sp = this.fury ? TWIN.furySpeed : 1;
    this.angle += dt * (0.8 + sp * 0.6) * (this.role === 'chaser' ? 1 : -1);

    const p = g.player;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    this.eye = Math.atan2(dy, dx);
    const mate = this.mate;
    const lead = this.role === 'chaser' && !!mate; // el cian dirige los ataques conjuntos y las fases
    const ph = this.phase;
    if (lead && ph !== this.lastPhase) this.onPhase(ph, g);
    this.stateT -= dt * sp;
    this.vuln = this.state === 'stunned' ? TWIN.stunVuln : 1;
    if (lead && ph === 3) this.updatePulse(dt, g, mate);

    if (this.fury && Math.random() < 0.5) {
      g.fx.spark(this.x + rand(-this.r, this.r), this.y + rand(-this.r, this.r), { count: 1, color: '#ff1744', speed: 120, life: 0.35, gravity: -200 });
    }

    let tx = 0, ty = 0, steer = true;
    switch (this.state) {
      case 'idle':
        if (this.role === 'chaser') { tx = nx * TWIN.chaseSpeed * sp; ty = ny * TWIN.chaseSpeed * sp; }
        else [tx, ty] = this.gunnerSpot(g, nx, ny, sp);
        if (this.stateT <= 0 && p.alive) this.nextAction(g);
        break;
      case 'aimTele':
        [tx, ty] = this.gunnerSpot(g, nx, ny, sp); tx *= 0.3; ty *= 0.3;
        if (this.stateT <= 0) this.fireVolley(g, nx, ny);
        break;
      case 'burst':
        [tx, ty] = this.gunnerSpot(g, nx, ny, sp); tx *= 0.3; ty *= 0.3;
        this.shotT -= dt * sp;
        if (this.shotT <= 0) {
          this.shotT = 0.12;
          this.burstLeft--;
          g.enemyBullet(this.x + nx * this.r, this.y + ny * this.r, this.eye, 400, '#ff4dd2', 7, 12);
          g.audio.enemyShoot();
          if (this.burstLeft <= 0) this.toIdle();
        }
        break;
      case 'ring2b': // segundo anillo, desfasado medio hueco
        if (this.stateT <= 0) { this.ring(g, this.ringOff + Math.PI / this.ringN()); this.toIdle(); }
        break;
      case 'chargeTele':
        if (this.stateT > 0.25) this.chargeAng = this.eye; // fija la dirección justo antes de cargar
        if (this.stateT <= 0) this.launch(g, TWIN.chargeSpeed * (this.fury ? 1.25 : 1), TWIN.chargeTime);
        break;
      case 'pincerMove': { // vuela a su lado de la tenaza (rayo apagado)
        steer = false; this.vx = this.vy = 0;
        const k = easeIO(clamp(1 - this.stateT / this.teleMax, 0, 1));
        this.x = this.moveFrom[0] + (this.moveTo[0] - this.moveFrom[0]) * k;
        this.y = this.moveFrom[1] + (this.moveTo[1] - this.moveFrom[1]) * k;
        if (this.stateT <= 0) { this.state = 'pincerTele'; this.stateT = this.teleMax = TWIN.pincerTele; this.target = [p.x, p.y]; }
        break;
      }
      case 'pincerTele':
        steer = false; this.vx = this.vy = 0;
        if (this.stateT > 0.3) this.target = [p.x, p.y]; // los dos fijan el mismo punto
        this.chargeAng = Math.atan2(this.target[1] - this.y, this.target[0] - this.x);
        if (this.stateT <= 0) {
          const dist = Math.hypot(this.target[0] - this.x, this.target[1] - this.y);
          this.chargesLeft = 1;
          this.launch(g, TWIN.pincerSpeed, Math.min(1, (dist + 260) / TWIN.pincerSpeed));
        }
        break;
      case 'charge': {
        steer = false;
        g.fx.spark(this.x - this.vx * 0.04, this.y - this.vy * 0.04, { count: 2, color: this.fury ? '#ff1744' : this.color, speed: 150, life: 0.35 });
        if (this.pincer && mate && mate.pincer && mate.state === 'charge') {
          const ex = mate.x - this.x, ey = mate.y - this.y, rr = this.r + mate.r;
          if (ex * ex + ey * ey < rr * rr) { this.clash(g, mate); break; }
        }
        const wall = this.x <= this.r + 1 || this.x >= g.arena.w - this.r - 1 || this.y <= this.r + 1 || this.y >= g.arena.h - this.r - 1;
        if (wall) { this.hitWall(g); break; }
        if (this.stateT <= 0) {
          this.chargesLeft--;
          if (this.chargesLeft > 0) { this.state = 'chargeTele'; this.stateT = this.teleMax = TWIN.chainTele; g.audio.telegraph(); }
          else { this.pincer = false; this.toIdle(); }
        }
        break;
      }
      case 'stunned': // ventana de castigo: quieto y recibe ×1,5 de daño
        steer = false;
        this.vx *= Math.exp(-5 * dt); this.vy *= Math.exp(-5 * dt);
        if (this.stateT <= 0) { this.state = 'idle'; this.stateT = 0.5; }
        break;
      case 'spinMove': { // se colocan en la órbita (rayo apagado, se ve dónde estará)
        steer = false; this.vx = this.vy = 0;
        const k = easeIO(clamp(1 - this.stateT / this.teleMax, 0, 1));
        const [ox, oy] = this.spinPos();
        this.x = this.moveFrom[0] + (ox - this.moveFrom[0]) * k;
        this.y = this.moveFrom[1] + (oy - this.moveFrom[1]) * k;
        if (this.stateT <= 0) { this.state = 'spin'; this.stateT = TWIN.spinTime; }
        break;
      }
      case 'spin': {
        steer = false; this.vx = this.vy = 0;
        const S = this.spin;
        if (lead) { // el cian hace girar el compás compartido
          S.t += dt;
          if (!S.flipped && S.t >= TWIN.spinTime / 2) { S.flipped = true; S.dir *= -1; g.audio.telegraph(); }
          S.th += S.dir * S.w * dt;
        }
        [this.x, this.y] = this.spinPos();
        if (this.stateT <= 0) { this.spin = null; this.toIdle(); }
        break;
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

  // Artillero: se coloca al otro lado del jugador respecto a su gemelo, así el rayo cruza la arena
  gunnerSpot(g, nx, ny, sp) {
    const p = g.player, m = this.mate;
    let gx, gy;
    if (m) {
      const ax = p.x - m.x, ay = p.y - m.y, al = Math.hypot(ax, ay) || 1;
      gx = p.x + (ax / al) * 430; gy = p.y + (ay / al) * 430;
    } else { gx = p.x - nx * 400; gy = p.y - ny * 400; }
    gx = clamp(gx, 80, g.arena.w - 80); gy = clamp(gy, 80, g.arena.h - 80);
    const ex = gx - this.x, ey = gy - this.y, ed = Math.hypot(ex, ey) || 1;
    const s = Math.min(1, ed / 120) * TWIN.gunSpeed * sp;
    return [(ex / ed) * s, (ey / ed) * s];
  }

  toIdle() {
    this.state = 'idle';
    const ph = this.fury ? 3 : this.phase;
    this.stateT = this.role === 'chaser' ? rand(1.0, 1.5) - (ph - 1) * 0.15 : 1.1 - (ph - 1) * 0.1;
  }

  nextAction(g) {
    const plan = this.fury ? FURY_PLAN[this.role] : (this.role === 'chaser' ? CHASER_PLAN : GUNNER_PLAN)[this.phase];
    let act = plan[this.step++ % plan.length];
    const mate = this.mate;
    // los ataques conjuntos necesitan al gemelo libre (si no, embiste)
    if ((act === 'pincer' || act === 'spin') && !(mate && mate.canJoin() && this.pulseTele <= 0)) act = 'charge';
    if (act === 'charge' || act === 'charge3') {
      this.chargesLeft = act === 'charge3' ? 3 : 1;
      this.state = 'chargeTele'; this.stateT = this.teleMax = TWIN.chargeTele; this.chargeAng = this.eye;
    } else if (act === 'pincer') this.startPincer(g, mate);
    else if (act === 'spin') this.startSpin(g, mate);
    else { this.volley = act; this.state = 'aimTele'; this.stateT = this.teleMax = 0.55; }
    g.audio.telegraph();
  }

  launch(g, speed, time) {
    this.state = 'charge'; this.stateT = time;
    this.vx = Math.cos(this.chargeAng) * speed; this.vy = Math.sin(this.chargeAng) * speed;
    g.audio.dash();
  }

  // Embestida contra la pared: aturdido (ventana de castigo). En furia, el cian suelta un anillo.
  hitWall(g) {
    g.fx.explosion(this.x, this.y, this.color, 0.7);
    g.audio.explode(0.8);
    g.addWarp(this.x, this.y, 240, 50);
    this.vx *= -0.3; this.vy *= -0.3;
    this.pincer = false; this.chargesLeft = 0;
    this.state = 'stunned'; this.stateT = TWIN.stun * (this.fury ? 0.7 : 1); this.hitFlash = 1;
    if (this.fury && this.role === 'chaser') {
      const n = 12, off = rand(TAU);
      for (let i = 0; i < n; i++) g.enemyBullet(this.x, this.y, off + (i / n) * TAU, 200, '#7ff8ff', 7, 12);
      g.audio.bossShot();
    }
  }

  // Tenaza: los dos chocan entre sí → ambos aturdidos
  clash(g, mate) {
    for (const t of [this, mate]) {
      t.state = 'stunned'; t.stateT = TWIN.clashStun;
      t.vx *= -0.25; t.vy *= -0.25;
      t.pincer = false; t.chargesLeft = 0; t.hitFlash = 1;
    }
    const mx = (this.x + mate.x) / 2, my = (this.y + mate.y) / 2;
    g.fx.explosion(mx, my, '#ffffff', 1.2);
    g.fx.ring(mx, my, { radius: 260, color: '#ffffff', width: 5, life: 0.5 });
    g.addWarp(mx, my, 320, 70);
    g.addShake(0.6);
    g.audio.explode(1.2);
    if (!g.demo) g.fx.text(mx, my - 60, '¡CHOQUE!', { color: '#ffffff', size: 18, crit: true, life: 1.2, vy: -30 });
  }

  startPincer(g, mate) {
    const p = g.player, a = rand(TAU), D = TWIN.pincerDist, W = g.arena.w, H = g.arena.h;
    const pts = [1, -1].map((s) => [clamp(p.x + Math.cos(a) * D * s, 80, W - 80), clamp(p.y + Math.sin(a) * D * s, 80, H - 80)]);
    // cada uno va al punto que le queda más cerca
    const d0 = (this.x - pts[0][0]) ** 2 + (this.y - pts[0][1]) ** 2, d1 = (this.x - pts[1][0]) ** 2 + (this.y - pts[1][1]) ** 2;
    if (d1 < d0) pts.reverse();
    [this, mate].forEach((t, i) => {
      t.state = 'pincerMove'; t.stateT = t.teleMax = TWIN.pincerMove;
      t.moveFrom = [t.x, t.y]; t.moveTo = pts[i]; t.pincer = true; t.target = [p.x, p.y];
    });
  }

  startSpin(g, mate) {
    const p = g.player, R = TWIN.spinR, W = g.arena.w, H = g.arena.h;
    const cx = clamp(p.x, R + 90, W - R - 90), cy = clamp(p.y, R + 90, H - R - 90);
    const S = { cx, cy, th: Math.atan2(this.y - cy, this.x - cx), dir: Math.random() < 0.5 ? 1 : -1, w: TWIN.spinW[this.phase], t: 0, flipped: false };
    [this, mate].forEach((t, i) => {
      t.spin = S; t.spinOff = i * Math.PI;
      t.state = 'spinMove'; t.stateT = t.teleMax = TWIN.spinMove; t.moveFrom = [t.x, t.y];
    });
  }

  spinPos() {
    const S = this.spin, a = S.th + this.spinOff;
    return [S.cx + Math.cos(a) * TWIN.spinR, S.cy + Math.sin(a) * TWIN.spinR];
  }

  ringN() { return this.fury ? 26 : 18; }
  ring(g, off) {
    const n = this.ringN();
    for (let i = 0; i < n; i++) g.enemyBullet(this.x, this.y, off + (i / n) * TAU, 230, '#ff4dd2', 8, 13);
  }

  fireVolley(g, nx, ny) {
    const v = this.volley;
    if (v === 'fan') {
      const n = this.fury ? 7 : 5, spread = 0.55;
      for (let i = 0; i < n; i++) {
        g.enemyBullet(this.x + nx * this.r, this.y + ny * this.r, this.eye - spread / 2 + (spread * i) / (n - 1), 320, '#ff4dd2', 7, 12);
      }
    } else if (v === 'burst') {
      this.state = 'burst'; this.burstLeft = 3; this.shotT = 0;
      return;
    } else if (v === 'ring') this.ring(g, rand(TAU));
    else if (v === 'ring2') {
      this.ringOff = rand(TAU);
      this.ring(g, this.ringOff);
      this.state = 'ring2b'; this.stateT = 0.28;
    }
    g.fx.ring(this.x, this.y, { radius: this.r + 50, color: '#ff2bd6', width: 4, life: 0.3 });
    g.audio.bossShot();
    if (this.state === 'aimTele') this.toIdle();
  }

  // Fase 3 · Resonancia: el rayo late y suelta filas de balas perpendiculares con un hueco
  updatePulse(dt, g, mate) {
    if (this.pairBusy || mate.pairBusy) { this.pulseTele = 0; return; }
    if (this.pulseTele > 0) {
      this.pulseTele -= dt;
      if (this.pulseTele <= 0) { this.pulseTele = 0; this.firePulse(g, mate); }
      return;
    }
    this.pulseT -= dt;
    if (this.pulseT <= 0) {
      this.pulseT = TWIN.pulseEvery;
      this.pulseTele = TWIN.pulseTele;
      this.pulseGapK = rand(0.3, 0.7);
      g.audio.telegraph();
    }
  }

  firePulse(g, mate) {
    const ax = this.x, ay = this.y, bx = mate.x, by = mate.y;
    const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
    const a1 = Math.atan2(ux, -uy), a2 = a1 + Math.PI; // perpendiculares al rayo
    for (let s = this.r + 20; s < len - mate.r - 20; s += TWIN.pulseStep) {
      if (Math.abs(s - this.pulseGapK * len) < TWIN.pulseGap) continue; // hueco
      const x = ax + ux * s, y = ay + uy * s;
      g.enemyBullet(x, y, a1, TWIN.pulseSpeed, '#bffcff', 6, 12);
      g.enemyBullet(x, y, a2, TWIN.pulseSpeed, '#ffc2f2', 6, 12);
    }
    g.fx.beam(ax, ay, bx, by, '#ffffff', 8, 0.3);
    g.audio.bossShot();
    g.addShake(0.15);
  }

  // Cambio de fase (lo detecta el cian): respiro y aviso
  onPhase(ph, g) {
    this.lastPhase = ph;
    for (const t of [this, this.mate]) {
      if (!t) continue;
      if (t.state !== 'stunned') { t.state = 'idle'; t.stateT = 2.0; }
      t.pincer = false; t.spin = null; t.step = 0; t.hitFlash = 1;
      g.fx.ring(t.x, t.y, { radius: 300, color: t.color, width: 6, life: 0.7 });
    }
    this.pulseTele = 0; this.pulseT = TWIN.pulseEvery;
    g.audio.fury();
    g.addShake(0.4);
    if (g.demo) return;
    if (ph === 2) g.ui.banner('CAMPO BINARIO', 'ESQUIVA LA TENAZA · CRUZA EL RAYO CON EL DASH', 'warn');
    else if (ph === 3) g.ui.banner('RESONANCIA', 'EL RAYO LATE · BUSCA EL HUECO', 'warn');
  }

  drawTelegraph(c, t) {
    const s = this.state;
    const blink = 0.5 + 0.5 * Math.sin(t * 32);
    const { x, y, r } = this;
    if (s === 'chargeTele' || s === 'pincerTele') {
      const p = 1 - this.stateT / this.teleMax;
      drawChargeLane(c, t, x, y, r, this.chargeAng, this.fury ? '#ff1744' : this.color, this.light, p, blink);
    } else if (s === 'pincerMove' && this.moveTo) {
      const [mx, my] = this.moveTo;
      c.globalAlpha = 0.4 + 0.4 * blink;
      c.beginPath(); c.arc(mx, my, r + 14, 0, TAU);
      glowStroke(c, this.color, 2);
    } else if (s === 'aimTele') {
      const p = 1 - this.stateT / this.teleMax;
      c.globalAlpha = 0.3 + 0.6 * p;
      if (this.volley === 'ring' || this.volley === 'ring2') {
        const n = this.ringN();
        c.fillStyle = '#ff4dd2';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + this.angle;
          c.beginPath(); c.arc(x + Math.cos(a) * (r + 22), y + Math.sin(a) * (r + 22), 2 + p * 3, 0, TAU); c.fill();
        }
        if (this.volley === 'ring2') { c.beginPath(); c.arc(x, y, r + 34, 0, TAU); glowStroke(c, '#ff4dd2', 1.5); }
      } else if (this.volley === 'burst') {
        c.beginPath();
        c.moveTo(x + Math.cos(this.eye) * r, y + Math.sin(this.eye) * r);
        c.lineTo(x + Math.cos(this.eye) * (r + 100 + 260 * p), y + Math.sin(this.eye) * (r + 100 + 260 * p));
        glowStroke(c, '#ff4dd2', 3);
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
    } else if (s === 'stunned') {
      // aturdido: anillo blanco discontinuo que gira (ventana de castigo)
      c.globalAlpha = 0.6 + 0.3 * blink;
      c.setLineDash([8, 8]); c.lineDashOffset = -t * 60;
      c.beginPath(); c.arc(x, y, r * 1.75, 0, TAU);
      c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke();
      c.setLineDash([]); c.lineDashOffset = 0;
    }
    // Rayo giratorio: órbita y sentido de giro (lo dibuja el cian)
    if (this.role === 'chaser' && this.spin && (s === 'spinMove' || s === 'spin')) {
      const S = this.spin, R = TWIN.spinR;
      const warn = s === 'spin' && !S.flipped && S.t > TWIN.spinTime / 2 - TWIN.spinWarn;
      c.globalAlpha = s === 'spinMove' ? 0.25 + 0.35 * (1 - this.stateT / this.teleMax) : 0.3;
      c.setLineDash([12, 10]); c.lineDashOffset = -t * 40 * S.dir;
      c.beginPath(); c.arc(S.cx, S.cy, R, 0, TAU);
      c.strokeStyle = warn ? '#ffffff' : '#bffcff'; c.lineWidth = warn ? 3 : 2; c.stroke();
      c.setLineDash([]); c.lineDashOffset = 0;
      // flechas de sentido (parpadean en blanco antes de invertirse)
      c.globalAlpha = warn ? 0.5 + 0.5 * blink : 0.85;
      for (let i = 0; i < 6; i++) {
        const a = S.th + (i / 6) * TAU + Math.PI / 6;
        const px = S.cx + Math.cos(a) * R, py = S.cy + Math.sin(a) * R;
        const ta = a + (Math.PI / 2) * S.dir;
        c.beginPath();
        c.moveTo(px + Math.cos(ta + 2.5) * 20, py + Math.sin(ta + 2.5) * 20);
        c.lineTo(px + Math.cos(ta) * 6, py + Math.sin(ta) * 6);
        c.lineTo(px + Math.cos(ta - 2.5) * 20, py + Math.sin(ta - 2.5) * 20);
        glowStroke(c, warn ? '#ffffff' : '#bffcff', 3);
      }
    }
    c.globalAlpha = 1;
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

// ============================================================
//  JEFE 3 — CARTÓGRAFO (dibuja la arena con tinta que daña)
//  Pregunta: ¿sabes no quedarte quieto en una zona?
//  - Meridianos: líneas que cruzan la arena (fase 3: cuadrícula).
//  - Compás: traza un círculo alrededor de ti.
//  - Sello (fase 2+): marca la región donde estás; sal antes de que se seque.
//  - Fase 3: el mapa se cierra (los bordes de la arena se vuelven tinta).
//  La tinta seca también daña a los enemigos normales: llévalos a ella.
//  Cada forma se avisa antes con su silueta exacta (relleno rojo que se intensifica). El dash atraviesa la tinta.
// ============================================================
const CARTO_COLOR = '#4d7cff'; // cuerpo del jefe (azul)
const CARTO_LIGHT = '#a8bfff';
const INK_COLOR = '#ff4436';   // tinta (rojiza: peligro)
const INK_LIGHT = '#ffa294';
const INK_DMG = 12;            // daño al jugador por contacto (con 1 s de invulnerabilidad ≈ 12/s)
const INK_ENEMY_DMG = 18;      // daño a enemigos por tick (× hpMult de la oleada)
const INK_ENEMY_TICK = 0.4;
const INK_FADE = 0.3;          // en sus últimos 0,3 s la tinta ya no daña (se desvanece)
const CARTO_TELE = { meridian: 1.1, compass: 0.95, seal: 1.3, sealDoor: 1.3 };
const CARTO_BORDER = 230;      // fase 3: cuánto se cierra cada borde
const SEAL_SIZE = 560;
const SAFE_COLOR = '#7dff5a';  // puertas y casillas seguras
// Examen final del Mundo 1 (rediseño 2026-12-04)
const CARTO = {
  foldMeridian: 1.1,          // plegado tras los meridianos (antes 1,4 s)
  dominoStep: 0.25,           // fase 2+: los meridianos caen uno tras otro
  doorR: 466, doorHalf: 0.32, // sello con puerta: círculo alrededor del sello con un hueco de ~0,64 rad
  rumboSize: 380, rumboTele: 1.0, rumboEvery: 0.9, rumboLife: 2.6, // fase 3: 3 sellos que te persiguen
  finalAt: 0.1, finalTele: 1.8, finalInk: 2.2, finalFold: 3.0, finalCols: 4, finalRows: 3, // "Última página"
};
// Ataques por fase: enseñar → combinar → examinar
const CARTO_POOL = {
  1: ['meridian', 'compass'],
  2: ['meridian', 'compass', 'sealDoor'],
  3: ['meridian', 'rumbo', 'sealDoor', 'compass'],
};

export class Cartographer {
  constructor(x, y, level = 1) {
    this.id = nextId++;
    this.isBoss = true;
    this.type = 'carto';
    this.level = level;
    this.name = level > 1 ? `CARTÓGRAFO MK-${level}` : 'CARTÓGRAFO';
    this.barColor = 'linear-gradient(90deg, #2a3cff, #8fb0ff)';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = 54;
    this.maxHp = this.hp = 4200 * (1 + (level - 1) * 0.9);
    this.color = CARTO_COLOR;
    this.def = { xp: 75, score: 5500 * level, dmg: 24, mass: 40, big: true };
    this.xp = 75; this.score = 5500 * level;
    this.angle = 0; this.eye = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0;
    this.state = 'idle'; this.stateT = 2.2; this.teleMax = 1;
    this.attackIdx = 0; this.axisFlip = false;
    this.vuln = 1;             // multiplicador de daño recibido (ventana de castigo)
    this.ink = [];             // zonas de tinta: seg {x1,y1,x2,y2,w} o rect {x,y,w,h}
    this.plan = [];            // líneas telegrafiadas del ataque en curso
    this.cx = x; this.cy = y; this.radii = [];
    this.seal = null; this.door = null;
    this.pending = [];         // formas avisadas que se secan más tarde (dominó, Rumbo, Última página)
    this.rumboLeft = 0; this.rumboT = 0;
    this.finalDone = false; this.safe = null;
    this.border = 0; this.borderTarget = 0;
    this.lastPhase = 1;
    this.aw = 2400; this.ah = 1600;
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }
  get phase() { const f = this.hp / this.maxHp; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }

  update(dt, g) {
    this.aw = g.arena.w; this.ah = g.arena.h;
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 5; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    const ph = this.phase;
    if (ph !== this.lastPhase) this.onPhase(ph, g);
    if (!this.finalDone && this.hp < this.maxHp * CARTO.finalAt) this.startFinal(g);
    this.angle += dt * (0.4 + ph * 0.25);

    const p = g.player;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    this.eye = Math.atan2(dy, dx);
    // la Última página va a tiempo real (sus avisos no se acortan con la fase)
    this.stateT -= dt * (this.state.startsWith('final') || this.finalFold ? 1 : 1 + (ph - 1) * 0.18);
    this.vuln = this.state === 'fold' ? 1.5 : 1;

    let tx = 0, ty = 0;
    switch (this.state) {
      case 'idle': {
        // Orbita a media distancia: su pluma te va rodeando de tinta
        const want = d > 400 ? 1 : d < 250 ? -0.7 : 0;
        const s = 110 + ph * 20, side = this.level % 2 ? 1 : -1;
        tx = nx * s * want - ny * s * 0.8 * side;
        ty = ny * s * want + nx * s * 0.8 * side;
        if (this.stateT <= 0) this.nextAttack(g);
        break;
      }
      case 'compassTele':
        if (this.stateT > 0.3) { this.cx = p.x; this.cy = p.y; } // sigue al jugador hasta 0,3 s antes
        if (this.stateT <= 0) this.release(g);
        break;
      case 'meridianTele':
      case 'sealTele':
      case 'sealDoorTele':
        if (this.stateT <= 0) this.release(g);
        break;
      case 'rumbo': // fase 3: deja caer 3 sellos sobre ti, uno cada 0,9 s
        this.rumboT -= dt;
        if (this.rumboT <= 0 && this.rumboLeft > 0) {
          this.rumboLeft--;
          this.rumboT = CARTO.rumboEvery;
          const s = CARTO.rumboSize;
          const rx = clamp(p.x - s / 2, 0, g.arena.w - s), ry = clamp(p.y - s / 2, 0, g.arena.h - s);
          this.pending.push({ k: 'rect', x: rx, y: ry, w: s, h: s, t: CARTO.rumboTele, max: CARTO.rumboTele, life: CARTO.rumboLife });
          g.fx.ring(rx + s / 2, ry + s / 2, { r0: 480, radius: 60, color: INK_COLOR, width: 3, life: 0.45 });
          g.audio.telegraph();
        }
        if (this.stateT <= 0 && this.rumboLeft <= 0) this.toIdle();
        break;
      case 'finalTele': // Última página: la casilla segura está marcada
        if (this.stateT <= 0) { this.state = 'final'; this.stateT = CARTO.finalInk; }
        break;
      case 'final':
        if (this.stateT <= 0) {
          this.state = 'fold'; this.stateT = CARTO.finalFold; this.finalFold = true; this.safe = null;
          if (!g.demo) g.ui.banner('¡REMÁTALO!', 'EL CARTÓGRAFO SE HA QUEDADO SIN TINTA', 'gold');
        }
        break;
      case 'fold': // "pliega el mapa": quieto y vulnerable (×1,5 daño)
        if (this.stateT <= 0) { this.finalFold = false; this.toIdle(); }
        break;
    }

    if (this.state === 'idle') {
      const a = 260 * dt * 4;
      this.vx += clamp(tx - this.vx, -a, a);
      this.vy += clamp(ty - this.vy, -a, a);
    } else {
      this.vx *= Math.exp(-6 * dt); this.vy *= Math.exp(-6 * dt);
    }
    this.x = clamp(this.x + this.vx * dt, this.r, g.arena.w - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, g.arena.h - this.r);
    this.updateInk(dt, g);
  }

  addSeg(x1, y1, x2, y2, w, life, fresh = 0) {
    this.ink.push({ k: 'seg', x1, y1, x2, y2, w, life, max: life, fresh });
  }

  nextAttack(g) {
    const ph = this.phase, p = g.player, W = g.arena.w, H = g.arena.h;
    const pool = CARTO_POOL[ph];
    const atk = pool[this.attackIdx++ % pool.length];
    this.plan = [];
    if (atk === 'rumbo') {
      this.state = 'rumbo'; this.stateT = this.teleMax = 2.9;
      this.rumboLeft = 3; this.rumboT = 0;
      return;
    }
    this.state = atk + 'Tele';
    this.stateT = this.teleMax = CARTO_TELE[atk];
    if (atk === 'meridian') {
      // Líneas paralelas cada 280 px cerca del jugador; fase 3: cuadrícula en los dos ejes
      this.axisFlip = !this.axisFlip;
      const axes = ph === 3 ? ['v', 'h'] : [this.axisFlip ? 'v' : 'h'];
      const sp = 280, n = 1 + ph;
      for (const ax of axes) {
        const base = (ax === 'v' ? p.x : p.y) + rand(-sp * 0.4, sp * 0.4);
        const L = ax === 'v' ? W : H;
        for (let k = -n; k <= n; k++) {
          const v = base + k * sp;
          if (v < 30 || v > L - 30) continue;
          this.plan.push(ax === 'v' ? [v, 0, v, H] : [0, v, W, v]);
        }
      }
    } else if (atk === 'compass') {
      this.cx = p.x; this.cy = p.y;
      this.radii = ph === 1 ? [210] : [210, 380];
      g.fx.ring(p.x, p.y, { r0: 560, radius: 60, color: INK_COLOR, width: 3, life: 0.5 }); // anillo que converge: "aquí"
    } else if (atk === 'seal' || atk === 'sealDoor') {
      const s = SEAL_SIZE;
      this.seal = { x: clamp(p.x - s / 2, 0, W - s), y: clamp(p.y - s / 2, 0, H - s), w: s, h: s };
      g.fx.ring(this.seal.x + s / 2, this.seal.y + s / 2, { r0: 700, radius: 80, color: INK_COLOR, width: 3, life: 0.55 });
      // Sello con puerta: además, un círculo alrededor del sello con un solo hueco por el que salir
      this.door = atk === 'sealDoor' ? { cx: this.seal.x + s / 2, cy: this.seal.y + s / 2, ang: rand(TAU) } : null;
    }
    g.audio.telegraph();
  }

  // ¿El ángulo a está dentro de la puerta del sello?
  inDoor(a) { return Math.abs(angleDiff(a, this.door.ang)) < CARTO.doorHalf; }

  // Última página (por debajo del 10 %): borra la tinta, cubre toda la arena menos una casilla segura
  // (vecina de la tuya), y después se queda 3 s indefenso para que lo remates.
  startFinal(g) {
    this.finalDone = true;
    this.plan = []; this.seal = null; this.door = null; this.pending = []; this.rumboLeft = 0;
    this.ink = []; // toda la tinta se seca de golpe
    const B = Math.max(this.border, this.borderTarget), W = g.arena.w, H = g.arena.h, C = CARTO.finalCols, R = CARTO.finalRows;
    const cw = (W - 2 * B) / C, ch = (H - 2 * B) / R, p = g.player;
    const pc = clamp(Math.floor((p.x - B) / cw), 0, C - 1), pr = clamp(Math.floor((p.y - B) / ch), 0, R - 1);
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [pc + a, pr + b]).filter(([c, r]) => c >= 0 && c < C && r >= 0 && r < R);
    const [sc, sr] = near[Math.floor(Math.random() * near.length)];
    this.safe = { x: B + sc * cw, y: B + sr * ch, w: cw, h: ch };
    for (let c = 0; c < C; c++) {
      for (let r = 0; r < R; r++) {
        if (c === sc && r === sr) continue;
        this.pending.push({ k: 'rect', x: B + c * cw, y: B + r * ch, w: cw, h: ch, t: CARTO.finalTele, max: CARTO.finalTele, life: CARTO.finalInk });
      }
    }
    this.state = 'finalTele'; this.stateT = this.teleMax = CARTO.finalTele;
    this.vx = this.vy = 0;
    this.hitFlash = 1;
    g.fx.ring(this.x, this.y, { radius: 900, color: INK_COLOR, width: 6, life: 0.9 });
    g.audio.fury();
    g.addShake(0.5);
    if (!g.demo) g.ui.banner('ÚLTIMA PÁGINA', 'CORRE A LA CASILLA VERDE', 'warn');
  }

  release(g) {
    const atk = this.state.slice(0, -4), ph = this.phase;
    if (atk === 'meridian') {
      if (ph === 1) {
        for (const [x1, y1, x2, y2] of this.plan) {
          this.addSeg(x1, y1, x2, y2, 14, 3.2);
          g.fx.beam(x1, y1, x2, y2, INK_LIGHT, 10, 0.35);
        }
      } else {
        // Dominó: las líneas caen una tras otra (por eje, en un sentido al azar); hay que moverse a su ritmo
        const dir = Math.random() < 0.5 ? 1 : -1;
        const byAxis = (v) => this.plan.filter((l) => (l[0] === l[2]) === v).sort((a, b) => dir * ((a[0] + a[1]) - (b[0] + b[1])));
        for (const list of [byAxis(true), byAxis(false)]) {
          list.forEach(([x1, y1, x2, y2], i) => {
            const delay = i * CARTO.dominoStep;
            if (!delay) { this.addSeg(x1, y1, x2, y2, 14, 3.2); g.fx.beam(x1, y1, x2, y2, INK_LIGHT, 10, 0.35); }
            else this.pending.push({ k: 'seg', x1, y1, x2, y2, w: 14, t: delay, max: delay + CARTO_TELE.meridian, life: 3.2 });
          });
        }
      }
      g.audio.laserFire();
      g.addShake(0.3);
      this.state = 'fold'; this.stateT = CARTO.foldMeridian; // ventana de castigo
      g.fx.ring(this.x, this.y, { radius: this.r * 2.2, color: '#ffffff', width: 3, life: 0.5 });
    } else if (atk === 'compass') {
      const N = 30;
      for (const r of this.radii) {
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU;
          this.addSeg(this.cx + Math.cos(a0) * r, this.cy + Math.sin(a0) * r, this.cx + Math.cos(a1) * r, this.cy + Math.sin(a1) * r, 13, ph === 1 ? 4.5 : 5.5);
        }
        g.fx.ring(this.cx, this.cy, { r0: r + 60, radius: r, color: INK_COLOR, width: 5, life: 0.35 });
      }
      g.audio.bossShot();
      this.state = 'fold'; this.stateT = 0.7;
    } else if (atk === 'seal' || atk === 'sealDoor') {
      const s = this.seal;
      this.ink.push({ k: 'rect', x: s.x, y: s.y, w: s.w, h: s.h, life: 4.5, max: 4.5, fresh: 0 });
      if (this.door) {
        const D = this.door, N = 40, r = CARTO.doorR;
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU;
          if (this.inDoor((a0 + a1) / 2)) continue; // la puerta
          this.addSeg(D.cx + Math.cos(a0) * r, D.cy + Math.sin(a0) * r, D.cx + Math.cos(a1) * r, D.cy + Math.sin(a1) * r, 13, 5);
        }
        g.fx.ring(D.cx, D.cy, { r0: r + 60, radius: r, color: INK_COLOR, width: 5, life: 0.35 });
        this.door = null;
      }
      g.fx.explosion(s.x + s.w / 2, s.y + s.h / 2, INK_COLOR, 1);
      g.addWarp(s.x + s.w / 2, s.y + s.h / 2, s.w, 70);
      g.audio.explode(0.9);
      this.seal = null;
      this.toIdle();
    }
    this.plan = [];
  }

  toIdle() {
    this.state = 'idle';
    this.stateT = rand(1.3, 2.1) - (this.phase - 1) * 0.3;
  }

  onPhase(ph, g) {
    this.lastPhase = ph;
    // cancela el ataque en curso (coincide con el respiro BOSS_LULL de main.js)
    if (this.state.startsWith('final') || this.finalFold) return; // la Última página no se interrumpe
    this.state = 'idle'; this.stateT = 2.2; this.plan = []; this.seal = null;
    this.door = null; this.pending = []; this.rumboLeft = 0;
    this.hitFlash = 1;
    g.fx.ring(this.x, this.y, { radius: 420, color: CARTO_COLOR, width: 6, life: 0.8 });
    g.audio.fury();
    g.addShake(0.4);
    if (ph === 3) {
      this.borderTarget = CARTO_BORDER;
      if (!g.demo) g.ui.banner('EL MAPA SE CIERRA', 'LOS BORDES SE CUBREN DE TINTA · QUÉDATE EN EL CENTRO', 'warn');
    } else if (!g.demo) {
      g.ui.banner('TERRITORIO SELLADO', 'SAL POR LA PUERTA VERDE ANTES DE QUE SE SEQUE', 'warn');
    }
  }

  // ¿El punto (x, y) con radio r toca tinta seca?
  inInk(x, y, r, withBorder = true) {
    const b = this.border;
    if (withBorder && b > 0 && (x < b || y < b || x > this.aw - b || y > this.ah - b)) return true;
    for (const z of this.ink) {
      if (z.fresh > 0 || z.life < INK_FADE) continue;
      if (z.k === 'seg') {
        const rr = z.w + r;
        if (distSeg2(x, y, z.x1, z.y1, z.x2, z.y2) < rr * rr) return true;
      } else if (x > z.x - r && x < z.x + z.w + r && y > z.y - r && y < z.y + z.h + r) return true;
    }
    return false;
  }

  updateInk(dt, g) {
    if (this.border < this.borderTarget) this.border = Math.min(this.borderTarget, this.border + 40 * dt);
    for (const z of this.ink) { if (z.fresh > 0) z.fresh -= dt; else z.life -= dt; }
    this.ink = this.ink.filter((z) => z.life > 0);
    // Formas avisadas que se secan ahora (dominó, Rumbo, Última página)
    for (const z of this.pending) {
      z.t -= dt;
      if (z.t > 0) continue;
      if (z.k === 'seg') {
        this.addSeg(z.x1, z.y1, z.x2, z.y2, z.w, z.life);
        g.fx.beam(z.x1, z.y1, z.x2, z.y2, INK_LIGHT, 10, 0.3);
        g.audio.pop();
      } else {
        this.ink.push({ k: 'rect', x: z.x, y: z.y, w: z.w, h: z.h, life: z.life, max: z.life, fresh: 0 });
        g.fx.explosion(z.x + z.w / 2, z.y + z.h / 2, INK_COLOR, 0.6);
        g.audio.explode(0.6);
      }
    }
    this.pending = this.pending.filter((z) => z.t > 0);

    const p = g.player;
    if (p.alive && p.dashT <= 0 && p.inv <= 0 && this.inInk(p.x, p.y, p.r * 0.5)) g.hurtPlayer(INK_DMG);

    // La tinta también daña a los enemigos normales (tick escalonado para no saturar)
    for (const e of g.enemies) {
      if (!e.active || e.isBoss) continue;
      e.inkT = (e.inkT ?? rand(INK_ENEMY_TICK)) - dt;
      if (e.inkT > 0) continue;
      e.inkT = INK_ENEMY_TICK;
      if (this.inInk(e.x, e.y, e.r * 0.6, false)) g.damageEnemy(e, INK_ENEMY_DMG * (g.hpMult || 1), { color: INK_LIGHT });
    }
  }

  // ---- Dibujo: la tinta va en el suelo (debajo de gemas y enemigos) ----
  drawGround(c, t) {
    for (const z of this.ink) {
      const fade = Math.min(1, z.life / 0.6);
      if (z.k === 'seg') {
        c.beginPath(); c.moveTo(z.x1, z.y1); c.lineTo(z.x2, z.y2);
        c.globalAlpha = 0.28 * fade;
        c.strokeStyle = INK_COLOR; c.lineWidth = z.w * 2; c.stroke();
        c.globalAlpha = 0.95 * fade;
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2.5; c.stroke();
      } else {
        drawHatch(c, z.x, z.y, z.w, z.h, t, 0.18 * fade, 0.8 * fade);
      }
    }
    // Fase 3: bordes de tinta + línea discontinua hasta donde llegarán
    if (this.borderTarget > 0) {
      const b = this.border, W = this.aw, H = this.ah;
      if (b > 0) {
        drawHatch(c, 0, 0, W, b, t, 0.16, 0);
        drawHatch(c, 0, H - b, W, b, t, 0.16, 0);
        drawHatch(c, 0, b, b, H - 2 * b, t, 0.16, 0);
        drawHatch(c, W - b, b, b, H - 2 * b, t, 0.16, 0);
        c.globalAlpha = 0.9;
        c.beginPath(); c.rect(b, b, W - 2 * b, H - 2 * b);
        glowStroke(c, INK_LIGHT, 2.5);
      }
      if (b < this.borderTarget) {
        // aviso: la franja que aún no está cubierta parpadea en rojo tenue + línea del límite final
        const T = this.borderTarget, blink = 0.5 + 0.5 * Math.sin(t * 12);
        c.globalAlpha = 0.05 + 0.08 * blink;
        c.fillStyle = INK_COLOR;
        c.beginPath();
        c.rect(b, b, W - 2 * b, T - b); c.rect(b, H - T, W - 2 * b, T - b);
        c.rect(b, T, T - b, H - 2 * T); c.rect(W - T, T, T - b, H - 2 * T);
        c.fill();
        c.globalAlpha = 0.55 + 0.4 * blink;
        c.setLineDash([16, 12]);
        c.beginPath(); c.rect(T, T, W - 2 * T, H - 2 * T);
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2.5; c.stroke();
        c.setLineDash([]);
      }
    }
    c.globalAlpha = 1;
  }

  // Formas pendientes (dominó, Rumbo, Última página): su silueta exacta se intensifica hasta secarse
  drawPending(c, t) {
    const blink = 0.5 + 0.5 * Math.sin(t * 30);
    for (const z of this.pending) {
      const p = clamp(1 - z.t / z.max, 0, 1);
      const fa = (0.1 + 0.3 * p) * (0.6 + 0.4 * blink);
      if (z.k === 'seg') {
        c.beginPath(); c.moveTo(z.x1, z.y1); c.lineTo(z.x2, z.y2);
        c.globalAlpha = fa;
        c.strokeStyle = INK_COLOR; c.lineWidth = 28; c.stroke();
        c.globalAlpha = 0.5 + 0.5 * p;
        c.setLineDash([22, 14]); c.lineDashOffset = -t * 120;
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2; c.stroke();
        c.setLineDash([]); c.lineDashOffset = 0;
      } else {
        drawHatch(c, z.x, z.y, z.w, z.h, t, fa * 0.8, 0);
        c.globalAlpha = 0.5 + 0.5 * blink;
        c.setLineDash([18, 12]); c.lineDashOffset = -t * 80;
        c.beginPath(); c.rect(z.x, z.y, z.w, z.h);
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2.5; c.stroke();
        c.setLineDash([]); c.lineDashOffset = 0;
      }
    }
    // Última página: la casilla segura en verde
    if (this.safe) {
      const z = this.safe;
      c.globalAlpha = 0.1 + 0.08 * blink;
      c.fillStyle = SAFE_COLOR; c.fillRect(z.x, z.y, z.w, z.h);
      c.globalAlpha = 0.7 + 0.3 * blink;
      c.beginPath(); c.rect(z.x + 6, z.y + 6, z.w - 12, z.h - 12);
      glowStroke(c, SAFE_COLOR, 4);
    }
    c.globalAlpha = 1;
  }

  drawTelegraph(c, t) {
    this.drawPending(c, t);
    const s = this.state;
    if (!s.endsWith('Tele') || s === 'finalTele') return;
    const p = 1 - this.stateT / this.teleMax;
    const blink = 0.5 + 0.5 * Math.sin(t * 30);
    // Aviso = la silueta EXACTA de lo que va a aparecer: relleno rojo que se intensifica y parpadea
    const fillA = (0.1 + 0.3 * p) * (0.6 + 0.4 * blink);
    if (s === 'meridianTele') {
      for (const [x1, y1, x2, y2] of this.plan) {
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
        c.globalAlpha = fillA;
        c.strokeStyle = INK_COLOR; c.lineWidth = 28; c.stroke();
        c.globalAlpha = 0.5 + 0.5 * p;
        c.setLineDash([22, 14]); c.lineDashOffset = -t * 120;
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2; c.stroke();
        c.setLineDash([]); c.lineDashOffset = 0;
      }
    } else if (s === 'compassTele') {
      for (const r of this.radii) {
        c.beginPath(); c.arc(this.cx, this.cy, r, 0, TAU);
        c.globalAlpha = fillA;
        c.strokeStyle = INK_COLOR; c.lineWidth = 26; c.stroke();
        c.globalAlpha = 0.45 + 0.35 * blink;
        c.setLineDash([12, 10]);
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2; c.stroke();
        c.setLineDash([]);
        // el compás traza el círculo: arco sólido que crece
        c.globalAlpha = 0.95;
        c.beginPath(); c.arc(this.cx, this.cy, r, this.eye, this.eye + p * TAU);
        glowStroke(c, INK_LIGHT, 3);
      }
      c.globalAlpha = 0.8;
      c.beginPath(); c.moveTo(this.cx - 12, this.cy); c.lineTo(this.cx + 12, this.cy); c.moveTo(this.cx, this.cy - 12); c.lineTo(this.cx, this.cy + 12);
      c.strokeStyle = INK_LIGHT; c.lineWidth = 2; c.stroke();
      // brazo del compás desde el jefe
      c.globalAlpha = 0.35;
      c.beginPath(); c.moveTo(this.x, this.y); c.lineTo(this.cx, this.cy);
      c.strokeStyle = CARTO_LIGHT; c.lineWidth = 1.5; c.stroke();
    } else if ((s === 'sealTele' || s === 'sealDoorTele') && this.seal) {
      const z = this.seal;
      // círculo con puerta (sello con puerta): silueta roja + la puerta en verde
      if (this.door) {
        const D = this.door, r = CARTO.doorR, a0 = D.ang + CARTO.doorHalf, a1 = D.ang - CARTO.doorHalf + TAU;
        c.beginPath(); c.arc(D.cx, D.cy, r, a0, a1);
        c.globalAlpha = fillA;
        c.strokeStyle = INK_COLOR; c.lineWidth = 26; c.stroke();
        c.globalAlpha = 0.45 + 0.35 * blink;
        c.setLineDash([12, 10]);
        c.strokeStyle = INK_LIGHT; c.lineWidth = 2; c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 0.6 + 0.4 * blink;
        c.beginPath(); c.arc(D.cx, D.cy, r, D.ang - CARTO.doorHalf, D.ang + CARTO.doorHalf);
        glowStroke(c, SAFE_COLOR, 5);
        // flecha hacia la puerta
        const ax = D.cx + Math.cos(D.ang) * (r - 70), ay = D.cy + Math.sin(D.ang) * (r - 70), da = D.ang;
        c.beginPath();
        c.moveTo(ax + Math.cos(da + 2.4) * 26, ay + Math.sin(da + 2.4) * 26);
        c.lineTo(ax + Math.cos(da) * 8, ay + Math.sin(da) * 8);
        c.lineTo(ax + Math.cos(da - 2.4) * 26, ay + Math.sin(da - 2.4) * 26);
        glowStroke(c, SAFE_COLOR, 3);
      }
      drawHatch(c, z.x, z.y, z.w, z.h, t, fillA * 0.8, 0);
      c.globalAlpha = 0.5 + 0.5 * blink;
      c.setLineDash([18, 12]); c.lineDashOffset = -t * 80;
      c.beginPath(); c.rect(z.x, z.y, z.w, z.h);
      c.strokeStyle = INK_LIGHT; c.lineWidth = 3; c.stroke();
      c.setLineDash([]); c.lineDashOffset = 0;
      // esquinas que se cierran hacia el centro
      const k = 40 + (1 - p) * 60;
      c.beginPath();
      for (const [cx, cy, sx, sy] of [[z.x, z.y, 1, 1], [z.x + z.w, z.y, -1, 1], [z.x, z.y + z.h, 1, -1], [z.x + z.w, z.y + z.h, -1, -1]]) {
        c.moveTo(cx + sx * k, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + sy * k);
      }
      c.globalAlpha = 1;
      glowStroke(c, '#ffffff', 2.5);
    }
    c.globalAlpha = 1;
  }

  draw(c, t) {
    const { x, y } = this;
    const sc = drawBossSpawn(c, this, CARTO_COLOR);
    this.drawTelegraph(c, t);
    const r = this.r * sc;
    const ph = this.phase;
    const flash = this.hitFlash > 0.45 || (this.dying > 0 && Math.sin(t * 50) > 0);
    const col = flash ? '#ffffff' : this.color;

    // Rosa de los vientos: 4 puntas largas + 4 cortas
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = this.angle + (i / 16) * TAU;
      const rr = i % 4 === 0 ? r * 1.45 : i % 2 === 0 ? r * 0.95 : r * 0.42;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
    c.globalAlpha = 0.16; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 3);

    // anillo graduado que gira al revés
    c.beginPath(); c.arc(x, y, r * 0.78, 0, TAU);
    glowStroke(c, flash ? '#fff' : CARTO_LIGHT, 1.5);
    c.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = -this.angle * 1.6 + (i / 24) * TAU, l = i % 6 === 0 ? 0.62 : 0.7;
      c.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
      c.lineTo(x + Math.cos(a) * r * l, y + Math.sin(a) * r * l);
    }
    c.strokeStyle = CARTO_LIGHT; c.lineWidth = 1; c.stroke();

    // plegado (vulnerable): anillo blanco que late
    if (this.state === 'fold') {
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 22);
      c.beginPath(); c.arc(x, y, r * 1.7, 0, TAU);
      glowStroke(c, '#ffffff', 2);
      c.globalAlpha = 1;
    }
    drawBossEye(c, t, x, y, r * 0.85, this.eye, ph === 3, ph === 3 ? '#ff1744' : '#7da2ff');
  }
}

// Zona rayada (tinta seca o sello telegrafiado)
function drawHatch(c, x, y, w, h, t, fillA, strokeA) {
  if (w <= 0 || h <= 0) return;
  c.globalAlpha = fillA;
  c.fillStyle = INK_COLOR;
  c.fillRect(x, y, w, h);
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.globalAlpha = Math.min(1, fillA * 2.2);
  c.beginPath();
  const sp = 36, off = (t * 20) % sp;
  for (let k = -h; k < w; k += sp) { c.moveTo(x + k + off, y); c.lineTo(x + k + off + h, y + h); }
  c.strokeStyle = INK_LIGHT; c.lineWidth = 1.5; c.stroke();
  c.restore();
  if (strokeA > 0) {
    c.globalAlpha = strokeA;
    c.beginPath(); c.rect(x, y, w, h);
    c.strokeStyle = INK_LIGHT; c.lineWidth = 2; c.stroke();
  }
  c.globalAlpha = 1;
}
