// MUNDO 2 · JEFE 1 — LA COLMENA MODULAR  (pregunta: ¿qué rompes primero?)
// Un núcleo con 5 módulos que orbitan; cada módulo es una amenaza o una ayuda distinta y el orden en que
// los rompes cambia la pelea. Los eliges con tu POSICIÓN (el auto-apuntado dispara al más cercano).
//   Fase 1 (100-66 %): 3 módulos despiertos (al azar). El núcleo recibe -60 % de daño mientras haya un Escudo.
//   Fase 2 (66-33 %):  despiertan los otros 2 y todos se unen al núcleo con HILOS: cortar uno con el dash
//                      aísla y aturde al módulo (×1,5 de daño).
//   Fase 3 (33-0 %):   NÚCLEO EXPUESTO: los módulos que queden estallan y el núcleo ataca él mismo.
//   Si rompes todos los módulos despiertos antes, el núcleo queda expuesto antes.
import { TAU, rand, clamp, angleDiff, polyPath, glowStroke } from './utils.js';
import { newId, drawBossSpawn, drawBossEye, drawChargeLane, HILO_COLOR } from './enemies.js';

const HIVE_COLOR = '#b9ff3a';  // familia lima del Mundo 2 (constructores de la red)
const HIVE_LIGHT = '#e6ffa8';
const DANGER = '#ff4d6d';
const STUN_COLOR = '#7f89a8';

export const HIVE = {
  coreHp: 1600, moduleHp: 320,          // vida del núcleo (la sobrescribe world.bossHp) y de cada módulo
  coreR: 52, modR: 24, orbitR: 215, orbitW: 0.5, motorW: 1.8,
  shieldMult: 0.4,                         // daño que recibe el núcleo con un Escudo activo
  cutStun: 2.2, tetherRetry: 4,            // módulo aislado: aturdimiento y espera antes de volver a atarse
  magnetR: 440, magnetPull: [60, 110],     // Imán: radio y tirón (mín., extra cerca)
  cannonCd: 3.2, summonCd: 7, chargeCd: 7.5, exposedCd: [1.6, 2.4],
  tele: { radial: 1.05, charge: 0.95, summon: 0.9 },
};
const ROLES = ['shield', 'cannon', 'summoner', 'magnet', 'motor'];
export const ROLE_INFO = {
  shield: 'ESCUDO', cannon: 'CAÑÓN', summoner: 'INVOCADOR', magnet: 'IMÁN', motor: 'MOTOR',
};

// ---------------------------------------------------------------- módulo
class HiveModule {
  constructor(core, role, slot) {
    this.id = newId();
    this.isBoss = false; this.isModule = true; this.noLinkRage = true;
    this.type = 'module'; this.role = role; this.core = core; this.slot = slot;
    this.r = HIVE.modR; this.maxHp = this.hp = HIVE.moduleHp;
    this.color = HIVE_COLOR;
    this.def = { xp: 0, score: 400, dmg: 14, mass: 60, big: true };
    this.xp = 8; this.score = 400;
    this.x = core.x; this.y = core.y; this.vx = 0; this.vy = 0;
    this.angle = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 0.65;
    this.dead = false; this.stunT = 0; this.vuln = 1;
    this.tether = null; this.tetherCd = 0;
    this.state = 'idle'; this.stateT = 0; this.cd = rand(1.4, 2.4); this.aimAng = 0;
  }

  get active() { return this.spawnT <= 0 && !this.dead; }
  get working() { return this.active && this.stunT <= 0; } // activo y no aturdido

  place(g) {
    const a = this.core.orbitA + (this.slot / ROLES.length) * TAU;
    this.x = clamp(this.core.x + Math.cos(a) * this.core.orbitR, this.r, g.arena.w - this.r);
    this.y = clamp(this.core.y + Math.sin(a) * this.core.orbitR, this.r, g.arena.h - this.r);
  }

  update(dt, g) {
    const core = this.core;
    this.place(g);
    if (this.spawnT > 0) { this.spawnT -= dt; return; }
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.angle += dt * 1.2;
    this.vuln = this.stunT > 0 ? 1.5 : 1;
    if (this.stunT > 0) { this.stunT -= dt; this.state = 'idle'; return; }
    if (core.spawnT > 0 || core.dying > 0) return;
    const p = g.player;

    switch (this.role) {
      case 'cannon': {
        const a = Math.atan2(p.y - this.y, p.x - this.x);
        if (this.state === 'idle') {
          this.cd -= dt;
          if (this.cd <= 0 && p.alive) { this.state = 'aim'; this.stateT = 0.9; this.aimAng = a; g.audio.laserCharge(); }
        } else {
          this.stateT -= dt;
          if (this.stateT > 0.3) this.aimAng += angleDiff(this.aimAng, a) * (1 - Math.exp(-dt * 5)); // se bloquea 0,3 s antes
          if (this.stateT <= 0) {
            for (let i = -1; i <= 1; i++) {
              g.enemyBullet(this.x + Math.cos(this.aimAng) * this.r, this.y + Math.sin(this.aimAng) * this.r, this.aimAng + i * 0.17, 370, DANGER, 6, 12);
            }
            g.fx.spark(this.x, this.y, { count: 6, angle: this.aimAng, spread: 0.6, speed: 260, color: DANGER, life: 0.25 });
            g.audio.enemyShoot();
            this.state = 'idle'; this.cd = core.phase === 3 ? HIVE.cannonCd * 0.75 : HIVE.cannonCd;
          }
        }
        break;
      }
      case 'summoner': {
        if (this.state === 'idle') {
          this.cd -= dt;
          if (this.cd <= 0) {
            if (g.pairCount() < 4) { this.state = 'cast'; this.stateT = 0.9; g.audio.telegraph(); } else this.cd = 1;
          }
        } else {
          this.stateT -= dt;
          if (this.stateT <= 0) {
            const out = Math.atan2(this.y - core.y, this.x - core.x);
            const sx = clamp(this.x + Math.cos(out) * 70, 60, g.arena.w - 60), sy = clamp(this.y + Math.sin(out) * 70, 60, g.arena.h - 60);
            g.spawnEnemy('yunta', sx, sy, { axis: out + Math.PI / 2 });
            g.fx.ring(sx, sy, { radius: 90, color: HIVE_COLOR, width: 3, life: 0.4 });
            this.state = 'idle'; this.cd = HIVE.summonCd;
          }
        }
        break;
      }
      case 'magnet': { // tira de la nave hacia el núcleo (el dash lo ignora)
        if (p.alive && p.dashT <= 0) {
          const dx = core.x - p.x, dy = core.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d < HIVE.magnetR && d > 70) {
            const f = (HIVE.magnetPull[0] + HIVE.magnetPull[1] * (1 - d / HIVE.magnetR)) * dt;
            p.x = clamp(p.x + (dx / d) * f, p.r, g.arena.w - p.r); p.y = clamp(p.y + (dy / d) * f, p.r, g.arena.h - p.r);
          }
        }
        break;
      }
      default: break; // Escudo y Motor son pasivos: los lee el núcleo
    }
  }

  draw(c, t) {
    const { x, y } = this;
    if (this.spawnT > 0) {
      const k = 1 - this.spawnT / this.spawnMax;
      c.globalAlpha = 0.25 + 0.6 * k;
      c.beginPath(); c.arc(x, y, this.r * (3 - 2 * k), 0, TAU);
      glowStroke(c, HIVE_COLOR, 1.5);
      c.globalAlpha = 1;
      return;
    }
    const stun = this.stunT > 0;
    const col = this.hitFlash > 0.45 ? '#ffffff' : stun ? STUN_COLOR : HIVE_COLOR;
    const r = this.r;
    // telegrafías por rol
    if (this.role === 'cannon' && this.state === 'aim') {
      const locked = this.stateT < 0.3, k = 1 - this.stateT / 0.9;
      c.globalAlpha = locked ? (Math.sin(t * 60) > 0 ? 0.95 : 0.45) : 0.15 + 0.4 * k;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(this.aimAng) * 900, y + Math.sin(this.aimAng) * 900);
      c.strokeStyle = locked ? '#ffd0d8' : DANGER; c.lineWidth = locked ? 2.2 : 1; c.stroke();
      c.globalAlpha = 1;
    } else if (this.role === 'summoner' && this.state === 'cast') {
      const k = 1 - this.stateT / 0.9;
      c.globalAlpha = 0.3 + 0.6 * k;
      c.beginPath(); c.arc(x, y, r + 50 * (1 - k), 0, TAU);
      glowStroke(c, HIVE_COLOR, 2);
      c.globalAlpha = 1;
    } else if (this.role === 'magnet' && !stun) { // campo del imán (centrado en el núcleo)
      const cx = this.core.x, cy = this.core.y;
      c.globalAlpha = 0.16;
      c.beginPath(); c.arc(cx, cy, HIVE.magnetR, 0, TAU);
      c.setLineDash([8, 12]); c.lineDashOffset = t * 30;
      c.strokeStyle = HIVE_COLOR; c.lineWidth = 1.5; c.stroke();
      c.setLineDash([]); c.lineDashOffset = 0;
      c.globalAlpha = 1;
    }
    // cuerpo hexagonal
    polyPath(c, x, y, r, 6, this.angle);
    c.globalAlpha = 0.18 + this.hitFlash * 0.4; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 2.4);
    // glifo del rol
    c.strokeStyle = stun ? '#c9d2ee' : '#ffffff'; c.lineWidth = 1.8; c.beginPath();
    switch (this.role) {
      case 'shield': c.arc(x, y + 3, r * 0.5, Math.PI * 1.1, Math.PI * 1.9); break;
      case 'cannon': c.moveTo(x, y); c.lineTo(x + Math.cos(this.aimAng) * r * 0.9, y + Math.sin(this.aimAng) * r * 0.9); break;
      case 'summoner': c.arc(x - r * 0.28, y, r * 0.18, 0, TAU); c.moveTo(x + r * 0.46, y); c.arc(x + r * 0.28, y, r * 0.18, 0, TAU); break;
      case 'magnet': c.moveTo(x - r * 0.4, y - r * 0.4); c.lineTo(x - r * 0.4, y + r * 0.05); c.arc(x, y + r * 0.05, r * 0.4, Math.PI, 0, true); c.lineTo(x + r * 0.4, y - r * 0.4); break;
      case 'motor': for (const o of [-0.25, 0.2]) { c.moveTo(x + r * (o - 0.15), y - r * 0.3); c.lineTo(x + r * (o + 0.15), y); c.lineTo(x + r * (o - 0.15), y + r * 0.3); } break;
      default: break;
    }
    c.stroke();
    if (stun) { // aturdido: cruz
      c.beginPath(); c.moveTo(x - 7, y - 7); c.lineTo(x + 7, y + 7); c.moveTo(x + 7, y - 7); c.lineTo(x - 7, y + 7);
      c.strokeStyle = '#c9d2ee'; c.lineWidth = 2; c.stroke();
    }
    if (this.hp < this.maxHp) {
      const f = this.hp / this.maxHp;
      c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x - r, y - r - 12, r * 2, 3);
      c.fillStyle = col; c.fillRect(x - r, y - r - 12, r * 2 * f, 3);
    }
  }
}

// ---------------------------------------------------------------- núcleo
export class Hive {
  constructor(x, y, level = 1) {
    this.id = newId();
    this.isBoss = true; this.noLinkRage = true;
    this.type = 'boss';
    this.name = 'LA COLMENA MODULAR';
    this.barColor = 'linear-gradient(90deg, #6fa80d, #d9ff6a)';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = HIVE.coreR; this.level = level;
    this.maxHp = this.hp = HIVE.coreHp;
    this.color = HIVE_COLOR;
    this.def = { xp: 70, score: 6000, dmg: 28, mass: 40, big: true };
    this.xp = 70; this.score = 6000 * level;
    this.angle = 0; this.eye = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0; this.vuln = 1;
    this.state = 'idle'; this.stateT = 0; this.teleMax = 1; this.atkT = 2.5; this.atkIdx = 0;
    this.orbitA = rand(TAU); this.orbitR = HIVE.orbitR;
    this.modules = []; this.dormant = [];
    this.lastPhase = 1; this.exposed = false; this.motor = false;
    this.chargeAng = 0; this.chargesLeft = 0; this.shotsLeft = 0; this.shotT = 0; this.summonPts = [];
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }
  get phase() { const f = this.hp / this.maxHp; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 5; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    const ph = this.phase, p = g.player;
    if (ph > this.lastPhase) this.onPhase(ph, g);
    for (const m of this.dormant) m.place(g); // las casillas de los módulos dormidos siguen la órbita
    this.angle += dt * (0.4 + ph * 0.25);

    const working = this.modules.filter((m) => m.working);
    this.vuln = working.some((m) => m.role === 'shield') ? HIVE.shieldMult : 1;
    this.motor = working.some((m) => m.role === 'motor');
    const awakeAlive = this.modules.some((m) => !m.dead && !this.dormant.includes(m));
    this.exposed = ph === 3 || !awakeAlive;
    this.orbitA += dt * HIVE.orbitW * (this.motor ? HIVE.motorW : 1) * (1 + (ph - 1) * 0.12);

    if (ph >= 2) this.updateTethers(dt, g);

    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    this.eye = Math.atan2(dy, dx);
    this.stateT -= dt;
    let tx = 0, ty = 0, accel = 260;
    switch (this.state) {
      case 'idle': {
        const want = d > 380 ? 1 : d < 250 ? -0.6 : 0.1;
        const s = 55 + ph * 10 + (this.motor ? 25 : 0);
        tx = (dx / d) * s * want + (-dy / d) * s * 0.6;
        ty = (dy / d) * s * want + (dx / d) * s * 0.6;
        this.atkT -= dt;
        if (this.atkT <= 0) this.chooseAttack(g);
        break;
      }
      case 'radialTele':
        if (this.stateT <= 0) { this.state = 'radial'; this.shotsLeft = ph === 3 ? 3 : 2; this.shotT = 0; this.stateT = 0.4 * this.shotsLeft + 0.3; }
        break;
      case 'radial': {
        this.shotT -= dt;
        if (this.shotT <= 0 && this.shotsLeft > 0) {
          this.shotsLeft--; this.shotT = 0.4;
          const n = 18, off = rand(TAU);
          for (let i = 0; i < n; i++) g.enemyBullet(this.x, this.y, off + (i / n) * TAU, 235, DANGER, 9, 14);
          g.fx.ring(this.x, this.y, { radius: this.r + 60, color: DANGER, width: 5, life: 0.3 });
          g.audio.bossShot();
        }
        if (this.stateT <= 0) this.toIdle();
        break;
      }
      case 'chargeTele':
        if (this.stateT > 0.28) this.chargeAng = this.eye;
        if (this.stateT <= 0) {
          this.state = 'charge'; this.stateT = 0.62;
          this.vx = Math.cos(this.chargeAng) * 950; this.vy = Math.sin(this.chargeAng) * 950;
          g.audio.dash();
        }
        break;
      case 'charge': {
        accel = 0;
        g.fx.spark(this.x - this.vx * 0.04, this.y - this.vy * 0.04, { count: 3, color: HIVE_COLOR, speed: 150, life: 0.4 });
        const hitWall = this.x <= this.r + 1 || this.x >= g.arena.w - this.r - 1 || this.y <= this.r + 1 || this.y >= g.arena.h - this.r - 1;
        if (hitWall) {
          g.fx.explosion(this.x, this.y, HIVE_COLOR, 0.8); g.audio.explode(0.9); g.addWarp(this.x, this.y, 260, 60);
          this.vx *= -0.3; this.vy *= -0.3; this.stateT = 0;
        }
        if (this.stateT <= 0) {
          this.chargesLeft--;
          if (this.chargesLeft > 0) { this.state = 'chargeTele'; this.stateT = this.teleMax = 0.7; g.audio.telegraph(); }
          else this.toIdle();
        }
        break;
      }
      case 'summonTele':
        if (this.stateT <= 0) {
          for (const [sx, sy, ax] of this.summonPts) {
            g.spawnEnemy('yunta', sx, sy, { axis: ax });
            g.fx.ring(sx, sy, { radius: 90, color: HIVE_COLOR, width: 3, life: 0.4 });
          }
          g.audio.explode(0.5);
          this.toIdle();
        }
        break;
      default: break;
    }
    if (accel > 0) {
      const a = accel * dt * 4;
      this.vx += clamp(tx - this.vx, -a, a); this.vy += clamp(ty - this.vy, -a, a);
    }
    if (this.state.endsWith('Tele')) { this.vx *= Math.exp(-6 * dt); this.vy *= Math.exp(-6 * dt); }
    this.x = clamp(this.x + this.vx * dt, this.r, g.arena.w - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, g.arena.h - this.r);
  }

  // Fase fuera de las dos primeras: despiertan los módulos dormidos (fase 2) / estallan los que queden (fase 3)
  onPhase(ph, g) {
    const prev = this.lastPhase;
    this.lastPhase = ph;
    if (ph === 2 && prev < 2) {
      for (const m of this.dormant) { m.spawnT = m.spawnMax; g.enemies.push(m); g.fx.ring(m.x, m.y, { radius: 120, color: HIVE_COLOR, width: 4, life: 0.5 }); }
      this.dormant = [];
      if (!g.demo) g.ui.banner('LA COLMENA SE DESPLIEGA', 'LOS MÓDULOS SE ATAN AL NÚCLEO · CORTA SUS HILOS CON EL DASH', 'warn');
    } else if (ph === 3) {
      for (const m of this.dormant) m.dead = true; // nunca llegaron a despertar
      this.dormant = [];
      for (const m of this.modules) if (!m.dead) g.killEnemy(m);
      this.atkT = 1.2;
      if (!g.demo) g.ui.banner('NÚCLEO EXPUESTO', 'LOS MÓDULOS ESTALLAN · SIN ESCUDO', 'warn');
      g.addShake(0.5);
    }
  }

  // Fase 2+: cada módulo despierto se ata al núcleo con un hilo (se vuelve a atar tras ser cortado)
  updateTethers(dt, g) {
    for (const m of this.modules) {
      if (m.dead || m.tether || m.spawnT > 0 || m.stunT > 0 || this.dormant.includes(m)) continue;
      m.tetherCd -= dt;
      if (m.tetherCd > 0) continue;
      const L = { a: this, b: m, noTension: true, onEnd: () => { m.tether = null; m.tetherCd = HIVE.tetherRetry; } };
      m.tether = L;
      g.links.push(L);
    }
  }

  chooseAttack(g) {
    const list = [];
    if (this.motor) list.push('charge');
    if (this.exposed) { list.push('radial', 'summon'); if (!list.includes('charge')) list.push('charge'); }
    if (!list.length) { this.atkT = 1; return; }
    const atk = list[this.atkIdx++ % list.length];
    this.state = atk + 'Tele';
    this.stateT = this.teleMax = HIVE.tele[atk];
    if (atk === 'charge') { this.chargesLeft = this.phase === 3 ? 2 : 1; this.chargeAng = this.eye; }
    if (atk === 'summon') {
      this.summonPts = [];
      for (let i = 0; i < 2; i++) {
        const a = this.eye + (i ? Math.PI : 0) + Math.PI / 2;
        this.summonPts.push([clamp(this.x + Math.cos(a) * 170, 60, g.arena.w - 60), clamp(this.y + Math.sin(a) * 170, 60, g.arena.h - 60), a + Math.PI / 2]);
      }
    }
    this.atkT = this.exposed ? rand(...HIVE.exposedCd) : HIVE.chargeCd;
    g.audio.telegraph();
  }

  toIdle() { this.state = 'idle'; }

  drawTelegraph(c, t) {
    const s = this.state;
    if (!s.endsWith('Tele')) return;
    const p = 1 - this.stateT / this.teleMax, blink = 0.5 + 0.5 * Math.sin(t * 32);
    const { x, y, r } = this;
    if (s === 'radialTele') {
      c.globalAlpha = 0.25 + 0.6 * p;
      c.beginPath(); c.arc(x, y, r + 20 + (1 - p) * 220, 0, TAU);
      glowStroke(c, DANGER, 3);
      c.fillStyle = DANGER;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU + this.angle;
        c.beginPath(); c.arc(x + Math.cos(a) * (r + 30), y + Math.sin(a) * (r + 30), 2 + p * 4, 0, TAU); c.fill();
      }
    } else if (s === 'chargeTele') {
      drawChargeLane(c, t, x, y, r, this.chargeAng, DANGER, '#ff8095', p, blink);
    } else if (s === 'summonTele') {
      for (const [sx, sy] of this.summonPts) {
        c.globalAlpha = 0.4 + 0.5 * blink;
        c.beginPath(); c.arc(sx, sy, 10 + (1 - p) * 40, 0, TAU);
        glowStroke(c, HIVE_COLOR, 2);
        c.beginPath(); c.moveTo(sx - 8, sy - 8); c.lineTo(sx + 8, sy + 8); c.moveTo(sx + 8, sy - 8); c.lineTo(sx - 8, sy + 8);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  draw(c, t) {
    const { x, y } = this;
    const sc = drawBossSpawn(c, this, HIVE_COLOR);
    this.drawTelegraph(c, t);
    const r = this.r * sc;
    const exposed = this.exposed;
    const flash = this.hitFlash > 0.45 || (this.dying > 0 && Math.sin(t * 50) > 0);
    const col = flash ? '#ffffff' : exposed ? HIVE_LIGHT : this.color;

    // órbita de los módulos y casillas de los que duermen
    c.globalAlpha = 0.14;
    c.beginPath(); c.arc(x, y, this.orbitR, 0, TAU);
    c.setLineDash([6, 10]); c.strokeStyle = HIVE_COLOR; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
    c.globalAlpha = 0.4;
    for (const m of this.dormant) { polyPath(c, m.x, m.y, m.r * 0.8, 6, t * 0.3); glowStroke(c, HIVE_COLOR, 1, 0.15); }
    c.globalAlpha = 1;

    // escudo activo: burbuja hexagonal
    if (this.vuln < 1) {
      polyPath(c, x, y, r * 1.55, 6, -t * 0.6);
      c.globalAlpha = 0.6; glowStroke(c, HILO_COLOR, 1.6, 0.3); c.globalAlpha = 1;
    }
    // cuerpo: celdas de panal
    polyPath(c, x, y, r, 6, this.angle);
    c.globalAlpha = 0.18; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 3.5);
    for (let i = 0; i < 6; i++) {
      const a = this.angle + (i / 6) * TAU + Math.PI / 6;
      polyPath(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.28, 6, this.angle);
      glowStroke(c, col, 1.2, 0.15);
    }
    polyPath(c, x, y, r * 0.5, 6, -this.angle * 1.4);
    glowStroke(c, flash ? '#fff' : HIVE_LIGHT, 1.8);
    drawBossEye(c, t, x, y, r * 0.8, this.eye, exposed, exposed ? DANGER : '#7fb812');
  }
}

// ---------------------------------------------------------------- construcción
// Devuelve el núcleo (miembro del encuentro) y los 3 módulos que nacen despiertos (extra); los otros 2 duermen.
// Siempre hay entre los despiertos un módulo que ataca (Cañón o Invocador) para que la fase 1 enseñe algo.
export function buildHive(x, y, lvl) {
  const core = new Hive(x, y, lvl);
  const roles = [...ROLES];
  for (let i = roles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [roles[i], roles[j]] = [roles[j], roles[i]]; }
  if (!roles.slice(0, 3).some((r) => r === 'cannon' || r === 'summoner')) {
    const k = roles.findIndex((r) => r === 'cannon' || r === 'summoner');
    [roles[2], roles[k]] = [roles[k], roles[2]];
  }
  const slots = [0, 2, 3, 1, 4]; // los despiertos quedan repartidos por la órbita
  core.modules = roles.map((role, i) => new HiveModule(core, role, slots[i]));
  core.dormant = core.modules.slice(3);
  const awake = core.modules.slice(0, 3);
  return { members: [core], name: core.name, extra: awake, extraHp: ROLES.length * HIVE.moduleHp };
}
