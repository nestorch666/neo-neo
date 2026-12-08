// MUNDO 2 · JEFE 2 — EL SIFÓN  (pregunta: ¿persigues o proteges?)
// Ataca tu economía, no solo tu vida: aspira las gemas del suelo, se cura con ellas y las gasta como munición.
// Al golpearlo suelta gemas (hay que recogerlas antes de que las aspire de nuevo).
//   Fase 1 · Aspiración (100-66 %): cada pocos segundos aspira las gemas de un radio grande. Si se ha alimentado,
//                                   las escupe en un anillo de balas (más gemas robadas = más balas).
//   Fase 2 · Suministro (66-33 %):  aspiración mayor, embestidas e invoca Ladrones que le llevan gemas (mátalos para devolverlas).
//   Fase 3 · Hambre (33-0 %):       tira de las gemas de toda la arena todo el tiempo y suelta el doble al ser golpeado.
import { TAU, rand, clamp, glowStroke } from './utils.js';
import { newId, drawBossSpawn, drawChargeLane } from './enemies.js';

const SIPHON_COLOR = '#6c63ff';
const SIPHON_LIGHT = '#b9b4ff';
const DANGER = '#ff4d6d';

export const SIPHON = {
  hp: 6500, r0: 46, rMax: 72,
  suckR: [440, 560, 560],          // radio de aspiración por fase
  suckPull: 320, suckTime: 3.5,    // velocidad con que arrastra las gemas (la ventosa del jugador es más rápida de cerca) y duración
  globalPull: 90, globalR: 1000,   // fase 3: tirón constante
  healPerXp: 1,                    // vida que recupera por punto de XP aspirado
  dropPerDmg: 1 / 12,              // XP que suelta por punto de daño recibido (mientras le quede reserva)
  stash0: 30,                      // reserva inicial (gemas "guardadas")
  spitMin: 4,                      // XP mínimo ingerido para escupir
  idle: [2.6, 2.1, 1.5],           // pausa entre ataques por fase
  tele: { suck: 1.0, spit: 0.9, charge: 0.95, summon: 0.9 },
  thiefCap: 4,
};

export class Siphon {
  constructor(x, y, level = 1) {
    this.id = newId();
    this.isBoss = true; this.noLinkRage = true;
    this.type = 'boss';
    this.name = 'EL SIFÓN';
    this.barColor = 'linear-gradient(90deg, #4a3fd1, #9a94ff)';
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.r = SIPHON.r0; this.level = level;
    this.maxHp = this.hp = SIPHON.hp;
    this.color = SIPHON_COLOR;
    this.def = { xp: 80, score: 7000, dmg: 28, mass: 40, big: true };
    this.xp = 80; this.score = 7000 * level;
    this.angle = 0; this.eye = 0; this.hitFlash = 0; this.orbCd = 0;
    this.spawnT = this.spawnMax = 2.4;
    this.dead = false; this.dying = 0; this.boomT = 0; this.vuln = 1;
    this.state = 'idle'; this.stateT = 0; this.teleMax = 1; this.atkT = 2.2; this.atkIdx = 0;
    this.stash = SIPHON.stash0; this.fed = 0; this.fedTotal = 0; this.dropAcc = 0; this.spitN = 12;
    this.lastPhase = 1; this.afterSuck = false;
    this.chargeAng = 0; this.chargesLeft = 0; this.shotsLeft = 0; this.shotT = 0; this.summonPts = [];
  }

  get active() { return this.spawnT <= 0 && !this.dead && this.dying <= 0; }
  get phase() { const f = this.hp / this.maxHp; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }

  // Un golpe suelta parte de su reserva de gemas (el doble en la fase 3)
  onHit(dmg, g) {
    if (this.stash <= 0) return;
    this.dropAcc += Math.min(this.stash, dmg * SIPHON.dropPerDmg * (this.phase === 3 ? 2 : 1));
    const n = Math.floor(this.dropAcc);
    if (n >= 1) {
      this.dropAcc -= n; this.stash = Math.max(0, this.stash - n);
      g.dropGems(this.x, this.y, n);
    }
  }

  // Recibe gemas (aspiradas o entregadas por un Ladrón): cura y engorda
  feed(v) {
    this.hp = Math.min(this.maxHp, this.hp + v * SIPHON.healPerXp);
    this.stash += v; this.fed += v; this.fedTotal += v;
    this.r = Math.min(SIPHON.rMax, SIPHON.r0 + this.fedTotal * 0.25);
  }

  absorb(g, R, pull, dt) {
    for (const gm of g.gems) {
      if (gm.dead || gm.heal) continue;
      const dx = this.x - gm.x, dy = this.y - gm.y, d = Math.hypot(dx, dy) || 1;
      if (d > R) continue;
      if (d < this.r + 8) {
        gm.dead = true; gm.x = gm.y = -1e5;
        this.feed(gm.val);
        if (!g.demo) g.fx.spark(this.x, this.y, { count: 2, color: SIPHON_LIGHT, speed: 120, life: 0.25 });
        continue;
      }
      const s = pull * (1.2 - 0.6 * (d / R)) * dt;
      gm.x += (dx / d) * s; gm.y += (dy / d) * s;
      if (!g.demo && Math.random() < 0.04) g.fx.spark(gm.x, gm.y, { count: 1, color: SIPHON_LIGHT, speed: 60, life: 0.2, size: 1.2 });
    }
  }

  update(dt, g) {
    if (this.spawnT > 0) { this.spawnT -= dt; this.angle += dt * 5; return; }
    if (this.dying > 0) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
    this.orbCd -= dt;
    const ph = this.phase, p = g.player;
    if (ph > this.lastPhase) this.onPhase(ph, g);
    this.angle += dt * (0.7 + ph * 0.3);

    if (ph === 3) this.absorb(g, SIPHON.globalR, SIPHON.globalPull, dt); // Hambre: tira siempre de todo

    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    this.eye = Math.atan2(dy, dx);
    this.stateT -= dt;
    let tx = 0, ty = 0, accel = 260;
    switch (this.state) {
      case 'idle': {
        const want = d > 420 ? 1 : d < 280 ? -0.6 : 0.1;
        const s = 60 + ph * 10;
        tx = (dx / d) * s * want + (-dy / d) * s * 0.6; ty = (dy / d) * s * want + (dx / d) * s * 0.6;
        this.atkT -= dt;
        if (this.atkT <= 0) this.chooseAttack(g);
        break;
      }
      case 'suckTele':
        if (this.stateT <= 0) { this.state = 'suck'; this.stateT = SIPHON.suckTime; }
        break;
      case 'suck': {
        accel = 90; // casi quieto mientras aspira
        this.absorb(g, SIPHON.suckR[ph - 1], SIPHON.suckPull, dt);
        if (this.stateT <= 0) { this.afterSuck = true; this.toIdle(ph); }
        break;
      }
      case 'spitTele':
        if (this.stateT <= 0) {
          this.state = 'spit'; this.shotsLeft = ph >= 2 ? 2 : 1; this.shotT = 0; this.stateT = 0.5 * this.shotsLeft + 0.3;
          this.spitN = clamp(Math.round(10 + this.fed * 1.5), 12, 36); this.fed = 0;
        }
        break;
      case 'spit': {
        this.shotT -= dt;
        if (this.shotT <= 0 && this.shotsLeft > 0) {
          this.shotsLeft--; this.shotT = 0.5;
          const n = this.spitN, off = rand(TAU);
          for (let i = 0; i < n; i++) g.enemyBullet(this.x, this.y, off + (i / n) * TAU, 225, DANGER, 8, 12);
          g.fx.ring(this.x, this.y, { radius: this.r + 70, color: DANGER, width: 5, life: 0.3 });
          g.audio.bossShot();
        }
        if (this.stateT <= 0) this.toIdle(ph);
        break;
      }
      case 'chargeTele':
        if (this.stateT > 0.28) this.chargeAng = this.eye;
        if (this.stateT <= 0) {
          this.state = 'charge'; this.stateT = 0.62;
          this.vx = Math.cos(this.chargeAng) * 1000; this.vy = Math.sin(this.chargeAng) * 1000;
          g.audio.dash();
        }
        break;
      case 'charge': {
        accel = 0;
        g.fx.spark(this.x - this.vx * 0.04, this.y - this.vy * 0.04, { count: 3, color: SIPHON_COLOR, speed: 150, life: 0.4 });
        const hitWall = this.x <= this.r + 1 || this.x >= g.arena.w - this.r - 1 || this.y <= this.r + 1 || this.y >= g.arena.h - this.r - 1;
        if (hitWall) {
          g.fx.explosion(this.x, this.y, SIPHON_COLOR, 0.8); g.audio.explode(0.9); g.addWarp(this.x, this.y, 260, 60);
          this.vx *= -0.3; this.vy *= -0.3; this.stateT = 0;
        }
        if (this.stateT <= 0) {
          this.chargesLeft--;
          if (this.chargesLeft > 0) { this.state = 'chargeTele'; this.stateT = this.teleMax = 0.7; g.audio.telegraph(); }
          else this.toIdle(ph);
        }
        break;
      }
      case 'summonTele':
        if (this.stateT <= 0) {
          let n = 0;
          for (const e of g.enemies) if (e.type === 'thief' && !e.dead) n++;
          for (const [sx, sy] of this.summonPts) {
            if (n >= SIPHON.thiefCap) break;
            const t = g.spawnEnemy('thief', sx, sy, { instant: true });
            t.master = this; t.loot = 4; t.state = 'flee'; t.stateT = 12; n++; // llega con botín: hay que cazarla antes de que lo entregue
            g.fx.ring(sx, sy, { radius: 80, color: '#ff8fb1', width: 3, life: 0.4 });
          }
          g.audio.explode(0.5);
          this.toIdle(ph);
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

  onPhase(ph, g) {
    this.lastPhase = ph;
    if (g.demo) return;
    if (ph === 2) g.ui.banner('SUMINISTRO', 'LOS LADRONES LE LLEVAN GEMAS · MÁTALOS ANTES DE QUE LLEGUEN', 'warn');
    else if (ph === 3) { g.ui.banner('HAMBRE', 'ASPIRA TODAS LAS GEMAS SIN PARAR · RECÓGELAS RÁPIDO', 'warn'); g.addShake(0.4); }
  }

  toIdle(ph) { this.state = 'idle'; this.atkT = SIPHON.idle[ph - 1]; }

  chooseAttack(g) {
    const ph = this.phase;
    let atk;
    if (this.afterSuck && this.fed >= SIPHON.spitMin) atk = 'spit'; // lo que ha robado, lo escupe
    else atk = (ph === 1 ? ['suck'] : ph === 2 ? ['suck', 'summon', 'charge'] : ['suck', 'charge', 'summon'])[this.atkIdx++ % (ph === 1 ? 1 : 3)];
    this.afterSuck = false;
    this.state = atk + 'Tele';
    this.stateT = this.teleMax = SIPHON.tele[atk];
    if (atk === 'charge') { this.chargesLeft = ph === 3 ? 2 : 1; this.chargeAng = this.eye; }
    if (atk === 'summon') {
      this.summonPts = [];
      for (let i = 0; i < 2; i++) {
        const a = this.eye + Math.PI / 2 + (i ? Math.PI : 0);
        this.summonPts.push([clamp(this.x + Math.cos(a) * 140, 60, g.arena.w - 60), clamp(this.y + Math.sin(a) * 140, 60, g.arena.h - 60)]);
      }
    }
    g.audio.telegraph();
  }

  drawTelegraph(c, t) {
    const s = this.state;
    const { x, y, r } = this;
    const ph = this.phase;
    if (s === 'suckTele' || s === 'suck') {
      const R = SIPHON.suckR[ph - 1];
      const p = s === 'suckTele' ? 1 - this.stateT / this.teleMax : 1;
      c.globalAlpha = 0.12 + 0.2 * p;
      c.beginPath(); c.arc(x, y, R, 0, TAU);
      c.setLineDash([10, 12]); c.lineDashOffset = -t * 60;
      c.strokeStyle = SIPHON_COLOR; c.lineWidth = 2; c.stroke();
      c.setLineDash([]); c.lineDashOffset = 0;
      for (let i = 0; i < 3; i++) { // anillos que convergen
        const k = ((t * 0.9 + i / 3) % 1);
        c.globalAlpha = (1 - k) * (0.15 + 0.35 * p);
        c.beginPath(); c.arc(x, y, r + (R - r) * (1 - k), 0, TAU);
        glowStroke(c, SIPHON_LIGHT, 1.6, 0.2);
      }
    } else if (s === 'spitTele') {
      const p = 1 - this.stateT / this.teleMax;
      c.globalAlpha = 0.25 + 0.6 * p;
      c.beginPath(); c.arc(x, y, r + 20 + (1 - p) * 220, 0, TAU);
      glowStroke(c, DANGER, 3);
      const n = clamp(Math.round(10 + this.fed * 1.5), 12, 36);
      c.fillStyle = DANGER;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + this.angle;
        c.beginPath(); c.arc(x + Math.cos(a) * (r + 30), y + Math.sin(a) * (r + 30), 2 + p * 3, 0, TAU); c.fill();
      }
    } else if (s === 'chargeTele') {
      const p = 1 - this.stateT / this.teleMax, blink = 0.5 + 0.5 * Math.sin(t * 32);
      drawChargeLane(c, t, x, y, r, this.chargeAng, DANGER, '#ff8095', p, blink);
    } else if (s === 'summonTele') {
      const p = 1 - this.stateT / this.teleMax, blink = 0.5 + 0.5 * Math.sin(t * 32);
      for (const [sx, sy] of this.summonPts) {
        c.globalAlpha = 0.4 + 0.5 * blink;
        c.beginPath(); c.arc(sx, sy, 10 + (1 - p) * 40, 0, TAU);
        glowStroke(c, '#ff8fb1', 2);
        c.beginPath(); c.moveTo(sx - 8, sy - 8); c.lineTo(sx + 8, sy + 8); c.moveTo(sx + 8, sy - 8); c.lineTo(sx - 8, sy + 8);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  draw(c, t) {
    const { x, y } = this;
    const sc = drawBossSpawn(c, this, SIPHON_COLOR);
    this.drawTelegraph(c, t);
    const r = this.r * sc;
    const flash = this.hitFlash > 0.45 || (this.dying > 0 && Math.sin(t * 50) > 0);
    const col = flash ? '#ffffff' : this.phase === 3 ? SIPHON_LIGHT : this.color;
    const sucking = this.state === 'suck' || this.state === 'suckTele';

    // embudo: espirales que entran
    for (let i = 0; i < 5; i++) {
      const a0 = this.angle * (sucking ? 2.2 : 1) + (i / 5) * TAU;
      c.beginPath();
      for (let k = 0; k <= 8; k++) {
        const f = k / 8, rr = r * (1.25 - 0.95 * f), a = a0 + f * 1.3;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (k) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.globalAlpha = 0.6; glowStroke(c, col, 1.4, 0.15); c.globalAlpha = 1;
    }
    // aro con boca (un hueco que gira hacia el jugador al aspirar)
    const gap = sucking ? this.eye : this.angle;
    c.beginPath(); c.arc(x, y, r, gap + 0.55, gap + TAU - 0.55);
    c.globalAlpha = 0.18; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
    glowStroke(c, col, 3.5);
    c.beginPath(); c.arc(x, y, r * 0.3, 0, TAU);
    c.fillStyle = flash ? '#fff' : '#0a0420'; c.fill();
    glowStroke(c, SIPHON_LIGHT, 1.6);
    // reserva: gemas que guarda, en órbita
    const n = Math.min(14, Math.floor(this.stash / 3));
    for (let i = 0; i < n; i++) {
      const a = t * 1.4 + (i / Math.max(1, n)) * TAU;
      c.beginPath(); c.arc(x + Math.cos(a) * (r + 12), y + Math.sin(a) * (r + 12), 2.4, 0, TAU);
      c.fillStyle = '#ffe45c'; c.fill();
    }
  }
}

export function buildSiphon(x, y, lvl) {
  const b = new Siphon(x, y, lvl);
  return { members: [b], name: b.name };
}
