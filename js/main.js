// NEON OVERDRIVE — motor principal
import { Synth } from './audio.js';
import { FX } from './particles.js';
import { Enemy, Boss, Twin, Cartographer, KAMI_R, SUPPORT_R, VORTEX_R, NEW_INFO, HILO_COLOR, WEAVE_MULT } from './enemies.js';
import { rollChoices, applyUpgrade } from './upgrades.js';
import { buildHive } from './hive.js';
import { buildSiphon } from './siphon.js';
import { buildChoreographer } from './choreographer.js';
import { UI } from './ui.js';
import { applyShip, shipById, progress, SHIPS } from './ships.js';
import { WORLDS, worldById, worldProgress, worldTheme } from './worlds.js';
import { TAU, rand, clamp, lerp, dist2, distSeg2, segsIntersect, angleDiff, weightedPick, storage, polyPath, glowStroke, shipPath } from './utils.js';

const ARENA = { w: 2400, h: 1600 };
// Modo de pruebas: abre el juego con ?debug en la dirección (p. ej. http://127.0.0.1:8080/?debug)
const DEBUG = new URLSearchParams(location.search).has('debug');
// Botón secreto ◆ del menú (desbloquea naves y Mundo 2 para probar). Ponlo en false para quitarlo de una versión final.
const SECRET_BUTTON = true;
// Experiencia necesaria para pasar del nivel L al L+1 (curva cuadrática empinada)
// Nv2: 19 · Nv5: 190 acumulada · Nv10: ~1.200 · Nv15: ~3.600 (antes Nv10 costaba ~450)
const xpFor = (L) => Math.round(10 + 6 * L + 3 * L * L);
// La configuración de cada mundo (enemigos, jefes, escoltas, tipos de oleada, curva de vida)
// está en worlds.js; aquí quedan solo las reglas del motor, iguales en todos los mundos.

// Habilidad definitiva: carga por gema (por punto de XP) y por eliminación
// La ult es una herramienta táctica frecuente (~1 cada 20 s en oleadas normales), no un botón para saltarse al jefe.
//   · Bajas: ULT_PER_KILL × factor de combo (×1 → ×2 con multiplicador x5, ver ultComboFactor)
//   · Jefes: cada 1 % de la vida total del jefe (o de la pareja de Gemelos) suma ULT_PER_BOSS_PCT %
//     → ~1 ult por fase. El daño del propio rayo no carga.
const ULT_PER_XP = 0.2, ULT_PER_KILL = 0.75, ULT_PER_BOSS_PCT = 3;
// Rayo: golpe corto (1,2 s, antes 2,5 s). Contra jefes hace el 40 % (≈5-13 % de la vida del Hipernúcleo).
const LASER_TIME = 1.2, LASER_DPS = 320, LASER_WIDTH = 34, LASER_BOSS_MULT = 0.4;
// Qué jefe sale en cada oleada lo decide el mundo (world.bosses). Sin rotación ni MK-n:
// el último jefe del mundo cierra la partida con una victoria.
const VICTORY_DELAY = 4; // s de celebración antes de la pantalla de victoria
// Cómo se construye cada jefe (catálogo compartido entre mundos; qué jefe sale y cuándo lo decide world.bosses).
// Recibe la posición de aparición, el nivel y el ángulo hacia el centro; devuelve sus cuerpos y su nombre.
// Un jefe nuevo se registra aquí y en world.bossInfo (alerta y nave que desbloquea).
// Opcional: `extra` = otros cuerpos que nacen con el jefe (módulos), `extraHp` = vida suya sumada al encuentro (carga de la ult).
const BOSS_BUILDERS = {
  colmena: (x, y, lvl) => buildHive(x, y, lvl),
  sifon: (x, y, lvl) => buildSiphon(x, y, lvl),
  coreografo: (x, y, lvl) => buildChoreographer(x, y, lvl),
  core: (x, y, lvl) => { const b = new Boss(x, y, lvl); return { members: [b], name: b.name }; },
  carto: (x, y, lvl) => { const b = new Cartographer(x, y, lvl); return { members: [b], name: b.name }; },
  // Gemelos Binarios: aparecen juntos al mismo lado, así el rayo no te atrapa al nacer
  twins: (x, y, lvl, toC) => {
    const perp = toC + Math.PI / 2;
    const a = new Twin(clamp(x + Math.cos(perp) * 230, 80, ARENA.w - 80), clamp(y + Math.sin(perp) * 230, 80, ARENA.h - 80), 'chaser', lvl);
    const b = new Twin(clamp(x - Math.cos(perp) * 230, 80, ARENA.w - 80), clamp(y - Math.sin(perp) * 230, 80, ARENA.h - 80), 'gunner', lvl);
    a.partner = b; b.partner = a;
    return { members: [a, b], name: lvl > 1 ? `GEMELOS BINARIOS MK-${lvl}` : 'GEMELOS BINARIOS' };
  },
};
// Números de daño: los golpes seguidos a un mismo enemigo se suman en un solo número cada NUM_MERGE s
// (el primero sale al instante). Críticos y el golpe que mata salen siempre al momento.
const NUM_MERGE = 0.12;
// Hilos (Mundo 2): daño al cruzarlos, longitud máxima antes de tensarse y tiempo que queda desprogramado quien pierde el hilo
const LINK_DMG = 8, LINK_MAX = 340, LINK_STUN = 1.5;
// Nave ENLACE: la hoja (hilo entre dos nodos) mide 2×BLADE_R, gira BLADE_SPIN rad/s y daña cada BLADE_TICK s por enemigo
const BLADE_R = 125, BLADE_SPIN = 2.1, BLADE_DMG = 13, BLADE_TICK = 0.22;
const BOSS_LULL = 2; // s sin generar enemigos tras un cambio de fase del jefe
// Rayo de los Gemelos contra enemigos normales: daño × hpMult cada TWIN_BEAM_TICK s
const TWIN_BEAM_ENEMY_DMG = 20, TWIN_BEAM_TICK = 0.4;
// Forma de una oleada normal: subida (0-70 %) → PICO (ritmo final ×1,5 + enjambre) → RESPIRO (últimos s sin apariciones)
const WAVE_SURGE_AT = 0.7;
const WAVE_SURGE_MULT = 1.5;
const WAVE_LULL = 3;
const WAVE_RATE_COMP = 1.2; // compensa la menor duración (45 s → 32-33 s)
const WAVE_BREAK = 2;       // pausa entre oleadas normales (antes 3 s)
const BOSS_ENTRY_DELAY = 1.5; // s tras la pausa entre oleadas antes de que aparezca el jefe (arena ya purgada)
const COMBO_WINDOW = 2.6;
// Auto-apuntado: radio, amenaza inmediata, umbral de cambio (histéresis 30 %) y pesos por tipo
const AIM_RANGE = 700, AIM_THREAT = 160, AIM_SWITCH = 0.7;
const AIM_W = { support: 3, sniperAim: 3, sniper: 1.8, boss: 1.5, module: 1.4 };
// Rerolls de la pantalla de nivel: 2 al empezar, +1 por jefe derrotado
const REROLLS_START = 2;
// Estela de plasma del dash (Propulsores Iónicos)
const TRAIL_LIFE = 0.6, TRAIL_R = 18, TRAIL_DMG = 10, TRAIL_TICK = 0.25;
const PLAYER_COLOR = '#00f0ff';

function createPlayer(shipId) {
  const p = {
    x: ARENA.w / 2, y: ARENA.h / 2, vx: 0, vy: 0, r: 13,
    angle: -Math.PI / 2, aim: -Math.PI / 2, thrust: 0, alive: true,
    hp: 100, maxHp: 100, speed: 330, inv: 0,
    // armas
    fireCd: 0, fireRate: 0.2, fireMult: 1, dmg: 10, dmgMult: 1, bulletSpeed: 980,
    multishot: 1, pierce: 0, critChance: 0.1,
    // dash
    dashCd: 0, dashMax: 1.4, dashT: 0, dashDur: 0.2, dashSpeed: 1250, dashX: 0, dashY: 0, ghostT: 0,
    // progresión
    level: 1, xp: 0, xpNext: xpFor(1), magnet: 130, slow: 0,
    orbitals: 0, orbSpeed: 3, orbAngle: 0, chain: 0, droneCount: 0, drones: [],
    bounce: 0, explosive: 0, missiles: 0, missileCd: 1.5, nova: 0, novaCd: 1,
    upg: {}, dashHit: new Set(), blade: false, bladeA: 0, cutter: 0, lootLv: 0,
    // mejora 4: daño por bala del abanico, XP extra (Imán), regeneración (Nano), estela del dash (Propulsores)
    spreadDmg: 1, xpMult: 1, regen: 0, trailLv: 0, trail: [], trailT: 0,
    rerolls: REROLLS_START,
  };
  applyShip(p, shipId); // estadísticas base según la nave elegida
  return p;
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new Synth();
    this.ui = new UI();
    this.fx = new FX();
    this.arena = ARENA;
    this.comboWindow = COMBO_WINDOW;
    this.keys = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2 };
    this.aimMode = storage.get('neon.aim', 'auto');
    this.worldId = this.savedWorld();
    this.world = worldById(this.worldId);
    this.theme = worldTheme(this.world);
    this.best = worldProgress.best(this.worldId);
    this.shipId = progress.selected();
    this.ult = 0; this.laser = null; this.laserSnd = null;
    this.state = 'menu';
    this.shakeAmt = 0; this.shakeX = 0; this.shakeY = 0; this.shakeR = 0;
    this.stars = Array.from({ length: 170 }, () => ({
      x: Math.random(), y: Math.random(), z: rand(0.1, 0.5), s: rand(0.6, 1.9),
      k: Math.random() < 0.5 ? 0 : 1, // índice en theme.stars
    }));

    this.resize();
    addEventListener('resize', () => { this.resize(); this.ui.layoutBossBar(); });
    this.bindInput();
    this.bindUI();
    this.setupTouch();

    this.reset(true);
    this.ui.showScreen('menu');
    this.ui.setHud(false);
    this.ui.setMenuBest(this.best);
    this.renderShips();
    this.renderWorlds();
    this.ui.setMute(this.audio.muted);
    this.ui.setAim(this.aimMode);

    this.last = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ===================== Configuración =====================
  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = innerWidth; this.vh = innerHeight;
    this.canvas.width = Math.floor(this.vw * this.dpr);
    this.canvas.height = Math.floor(this.vh * this.dpr);
    this.canvas.style.width = this.vw + 'px';
    this.canvas.style.height = this.vh + 'px';
    // Zoom para ver siempre ~1600x900 unidades de mundo
    this.zoom = clamp(Math.min(this.vw / 1600, this.vh / 900), 0.55, 1.5);
  }

  bindInput() {
    addEventListener('keydown', (e) => {
      const k = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
      this.audio.unlock();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'Space') this.tryDash();
      else if (k === 'KeyE') this.fireUlt();
      else if (this.state === 'menu' && (k === 'ArrowLeft' || k === 'ArrowRight')) this.cycleShip(k === 'ArrowRight' ? 1 : -1);
      else if (k === 'KeyM') this.toggleMute();
      else if (k === 'KeyQ') this.toggleAim();
      else if (k === 'Escape' || k === 'KeyP') this.togglePause();
      else if (this.state === 'levelup' && /^(Digit|Numpad)[123]$/.test(k)) this.ui.pickCard(+k.slice(-1) - 1);
      else if (this.state === 'levelup' && k === 'KeyR') this.rerollLevelUp();
      else if (this.state === 'over' && (k === 'Enter' || k === 'KeyR')) this.startGame();
      else if (this.state === 'menu' && k === 'Enter') this.startGame();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); if (this.state === 'playing') this.togglePause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.togglePause(); });
    addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (e.button === 2) this.tryDash();
      else if (e.button === 1) { e.preventDefault(); this.fireUlt(); } // clic central
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindUI() {
    const on = (id, fn) => document.getElementById(id).addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.audio.unlock();
      fn();
    });
    on('btn-play', () => this.startGame());
    on('btn-restart', () => this.startGame());
    on('btn-menu', () => this.toMenu());
    on('btn-resume', () => this.togglePause());
    on('btn-quit', () => this.toMenu());
    on('btn-mute', () => this.toggleMute());
    on('btn-aim', () => this.toggleAim());
    on('btn-pause', () => this.togglePause());
    on('btn-reroll', () => this.rerollLevelUp());
    // Botón de pruebas del menú (◆ casi invisible, abajo a la izquierda): desbloquea todas las naves y el Mundo 2.
    // Para quitarlo en una versión final: pon SECRET_BUTTON = false (arriba del archivo); sin ?debug desaparece del menú.
    if (!SECRET_BUTTON && !DEBUG) { document.getElementById('btn-secret').remove(); return; }
    on('btn-secret', () => {
      progress.unlockAll();
      worldProgress.complete(1); // el Mundo 1 cuenta como completado → se desbloquea el Mundo 2
      this.renderShips();
      this.renderWorlds();
      this.ui.unlockToast(shipById('techno'), 'TODO DESBLOQUEADO', 'NAVES + MUNDO 2');
      this.audio.unlockFanfare();
    });
  }

  // ===================== Naves =====================
  renderShips() {
    this.ui.renderShipSelect(this.shipId, (id) => progress.isUnlocked(id), (id) => {
      if (!id) { this.audio.hurt(); return; } // nave bloqueada
      this.selectShip(id);
    });
  }

  selectShip(id) {
    if (!progress.isUnlocked(id) || id === this.shipId) return;
    this.shipId = id;
    progress.select(id);
    this.audio.ui();
    this.renderShips();
    if (this.state === 'menu') this.reset(true); // el fondo del menú usa la nave elegida
  }

  cycleShip(dir) {
    const open = SHIPS.filter((s) => progress.isUnlocked(s.id));
    const i = open.findIndex((s) => s.id === this.shipId);
    this.selectShip(open[(i + dir + open.length) % open.length].id);
  }

  // ===================== Mundos =====================
  savedWorld() {
    const id = storage.get('neon.world', 1);
    return worldProgress.isPlayable(id) ? id : 1;
  }

  renderWorlds() {
    this.ui.renderWorldSelect(this.worldId, (id) => {
      if (!id) { this.audio.hurt(); return; } // mundo bloqueado o en construcción
      this.selectWorld(id);
    });
  }

  selectWorld(id) {
    if (!worldProgress.isPlayable(id) || id === this.worldId) return;
    this.worldId = id;
    this.world = worldById(id);
    this.theme = worldTheme(this.world);
    storage.set('neon.world', id);
    this.best = worldProgress.best(id);
    this.audio.ui();
    if (this.state === 'menu') this.reset(true); // el fondo del menú usa los enemigos del mundo elegido
    this.renderWorlds();
    this.ui.setMenuBest(this.best);
  }

  // Último jefe del mundo derrotado: celebración y pantalla de victoria
  winWorld() {
    this.state = 'victory';
    this.victoryT = VICTORY_DELAY;
    this.slowT = Math.max(this.slowT, 1.4);
    // la arena queda limpia: los enemigos que quedaban sueltan sus gemas y el imán las atrae
    for (const e of this.enemies) {
      if (e.dead || e.isBoss) continue;
      e.dead = true;
      if (!e.active) continue;
      this.fx.explosion(e.x, e.y, e.color, Math.min(1, e.r / 26));
      this.dropGems(e.x, e.y, e.xp);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.enemyBullets = [];
    for (const gm of this.gems) gm.pull = true;
    this.stopLaser();
    const p = this.player;
    this.fx.ring(p.x, p.y, { radius: 1400, color: '#ffe600', width: 8, life: 1.4 });
    this.fx.ring(p.x, p.y, { radius: 900, color: this.world.color, width: 4, life: 1.1 });
    this.addWarp(p.x, p.y, 1200, 120);
    this.audio.setMusic(null);
    this.audio.unlockFanfare();
    this.ui.banner(`MUNDO ${this.world.id} COMPLETADO`, `${this.world.name} · ¡HAS VENCIDO A TODOS LOS JEFES!`, 'gold');
  }

  // Desbloqueo en plena partida: guarda el progreso y lo anuncia
  unlockShip(id) {
    if (this.demo || !progress.unlock(id)) return;
    this.ui.unlockToast(shipById(id));
    this.audio.unlockFanfare();
  }

  // ===================== Habilidad definitiva: rayo láser =====================
  addUlt(v) {
    if (this.demo || this.laser || !this.player.alive) return;
    const was = this.ult >= 100;
    this.ult = Math.min(100, this.ult + v);
    if (!was && this.ult >= 100) {
      const p = this.player;
      this.fx.text(p.x, p.y - 48, '¡SOBRECARGA LISTA!', { color: '#ffd000', size: 16, crit: true, life: 1.4, vy: -40 });
      this.fx.ring(p.x, p.y, { radius: 110, color: '#ffd000', width: 3, life: 0.5 });
      this.audio.ultReady();
    }
  }

  fireUlt() {
    const p = this.player;
    if (this.state !== 'playing' || this.demo || !p.alive || this.laser || this.ult < 100) return;
    this.ult = 0;
    this.laser = { t: LASER_TIME, max: LASER_TIME, angle: p.aim, tick: 0, len: 0 };
    this.audio.ultStart();
    this.laserSnd = this.audio.laserBeam();
    this.addShake(0.5);
    this.fx.flash(p.x, p.y, 140, p.color, 0.3);
    this.fx.ring(p.x, p.y, { radius: 220, color: '#ffffff', width: 6, life: 0.4 });
    this.addWarp(p.x, p.y, 320, -70);
  }

  stopLaser() {
    this.laser = null;
    if (this.laserSnd) { this.laserSnd.stop(); this.laserSnd = null; }
  }

  // Origen y fin del rayo (recortado contra las paredes de la arena)
  laserSegment() {
    const p = this.player, L = this.laser;
    const ca = Math.cos(L.angle), sa = Math.sin(L.angle);
    const x1 = p.x + ca * 20, y1 = p.y + sa * 20;
    const tx = ca > 0 ? (ARENA.w - x1) / ca : ca < 0 ? -x1 / ca : Infinity;
    const ty = sa > 0 ? (ARENA.h - y1) / sa : sa < 0 ? -y1 / sa : Infinity;
    const len = Math.min(L.len, tx, ty);
    return [x1, y1, x1 + ca * len, y1 + sa * len, ca, sa];
  }

  updateLaser(dt) {
    const L = this.laser;
    if (!L) return;
    const p = this.player;
    if (!p.alive) { this.stopLaser(); return; }
    if (!this.laserSnd) this.laserSnd = this.audio.laserBeam(); // se reanuda tras una pausa
    L.t -= dt;
    L.angle += angleDiff(L.angle, p.aim) * (1 - Math.exp(-dt * 3.5)); // gira suavemente con el apuntado
    L.len = Math.min(2400, L.len + 9000 * dt);
    this.shakeAmt = Math.max(this.shakeAmt, 0.32);
    const [x1, y1, x2, y2, ca, sa] = this.laserSegment();
    p.vx -= ca * 500 * dt; p.vy -= sa * 500 * dt; // retroceso

    L.tick -= dt;
    if (L.tick <= 0) {
      L.tick = 0.1;
      const dmg = LASER_DPS * p.dmgMult * 0.1;
      for (const e of this.enemies.slice()) {
        if (!e.active) continue;
        if (distSeg2(e.x, e.y, x1, y1, x2, y2) < (e.r + LASER_WIDTH) ** 2) {
          this.damageEnemy(e, e.isBoss ? dmg * LASER_BOSS_MULT : dmg, { kx: ca, ky: sa, knock: 0.7, color: '#fff3b0', ult: true });
          this.fx.spark(e.x, e.y, { count: 7, angle: L.angle + Math.PI, spread: 2.4, speed: 460, color: Math.random() < 0.5 ? '#ffffff' : p.color, life: 0.35 });
        }
      }
      for (const b of this.enemyBullets) {
        if (!b.dead && distSeg2(b.x, b.y, x1, y1, x2, y2) < (b.r + LASER_WIDTH) ** 2) {
          b.dead = true;
          this.fx.spark(b.x, b.y, { count: 3, color: b.color, speed: 200, life: 0.25 });
        }
      }
    }
    this.fx.spark(x2, y2, { count: 3, angle: L.angle + Math.PI, spread: 2.2, speed: 380, color: Math.random() < 0.5 ? '#ffffff' : p.color, life: 0.3 });
    if (Math.random() < 0.5) this.fx.spark(x1, y1, { count: 1, angle: L.angle, spread: 1, speed: 300, color: '#ffffff', life: 0.2 });
    if (L.t <= 0) {
      this.fx.ring(x1, y1, { radius: 120, color: p.color, width: 4, life: 0.35 });
      this.stopLaser();
    }
  }

  drawLaser(c, t) {
    const L = this.laser;
    if (!L) return;
    const p = this.player;
    const [x1, y1, x2, y2, ca, sa] = this.laserSegment();
    const fade = Math.min(1, L.t / 0.25, (L.max - L.t) / 0.1);
    const flick = 0.85 + 0.15 * Math.sin(t * 70);
    c.lineCap = 'round';
    for (const [w, col, a] of [[90, p.color, 0.12], [56, p.color, 0.25], [30, p.color, 0.8], [12, '#ffffff', 1]]) {
      c.globalAlpha = a * fade;
      c.strokeStyle = col;
      c.lineWidth = w * flick * (0.6 + 0.4 * fade);
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    // hebras de energía ondulantes
    const len = Math.hypot(x2 - x1, y2 - y1), nx = -sa, ny = ca;
    for (let k = 0; k < 2; k++) {
      c.beginPath();
      for (let d = 0; d <= len; d += 30) {
        const off = Math.sin(d * 0.03 - t * 40 + k * Math.PI) * 16 * fade;
        const x = x1 + ca * d + nx * off, y = y1 + sa * d + ny * off;
        if (d) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.globalAlpha = 0.55 * fade; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
    }
    // destellos en la boca y el impacto
    for (const [x, y, r] of [[x1, y1, 34], [x2, y2, 46]]) {
      c.globalAlpha = 0.8 * fade;
      c.beginPath(); c.arc(x, y, r * flick, 0, TAU); c.fillStyle = p.color; c.fill();
      c.beginPath(); c.arc(x, y, r * 0.45, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
    }
    c.globalAlpha = 1;
  }

  // ===================== Controles táctiles =====================
  setupTouch() {
    this.touch = false;
    const st = (this.stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 });
    this.tUI = document.getElementById('touch-ui');
    const zone = document.getElementById('stick-zone');
    const base = document.getElementById('stick');
    const knob = document.getElementById('stick-knob');
    const dashBtn = document.getElementById('btn-dash-touch');
    const R = 60, DEAD = 0.14;

    const enable = () => {
      if (this.touch) return;
      this.touch = true;
      document.body.classList.add('touch');
      this.aimMode = 'auto'; // en táctil el apuntado siempre es automático
      this.ui.setAim('auto');
    };
    if (matchMedia('(pointer: coarse)').matches) enable();
    addEventListener('touchstart', enable, { passive: true });

    this.resetStick = () => {
      st.active = false; st.id = null; st.x = st.y = 0;
      base.classList.remove('active');
      base.style.left = base.style.top = '';
      knob.style.transform = '';
    };

    // Joystick flotante: aparece donde apoyas el pulgar
    zone.addEventListener('pointerdown', (e) => {
      if (st.active) return;
      e.preventDefault();
      this.audio.unlock();
      st.active = true; st.id = e.pointerId; st.ox = e.clientX; st.oy = e.clientY;
      try { zone.setPointerCapture(e.pointerId); } catch { /* ignorar */ }
      base.classList.add('active');
      base.style.left = st.ox + 'px'; base.style.top = st.oy + 'px';
      knob.style.transform = '';
    });
    zone.addEventListener('pointermove', (e) => {
      if (!st.active || e.pointerId !== st.id) return;
      e.preventDefault();
      let dx = e.clientX - st.ox, dy = e.clientY - st.oy;
      let d = Math.hypot(dx, dy);
      if (d > R * 1.6) { // el pad sigue al pulgar si se aleja mucho
        const k = (d - R * 1.6) / d;
        st.ox += dx * k; st.oy += dy * k;
        base.style.left = st.ox + 'px'; base.style.top = st.oy + 'px';
        dx = e.clientX - st.ox; dy = e.clientY - st.oy; d = Math.hypot(dx, dy);
      }
      const kx = d > R ? (dx * R) / d : dx, ky = d > R ? (dy * R) / d : dy;
      knob.style.transform = `translate(${kx}px, ${ky}px)`;
      const m = Math.min(1, d / R);
      if (m < DEAD) { st.x = st.y = 0; return; }
      const out = Math.min(1, ((m - DEAD) / (1 - DEAD)) * 1.25);
      st.x = (dx / d) * out; st.y = (dy / d) * out;
    });
    const end = (e) => { if (e.pointerId === st.id) this.resetStick(); };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);

    dashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.audio.unlock();
      dashBtn.classList.add('pressed');
      this.tryDash();
    });
    const up = () => dashBtn.classList.remove('pressed');
    dashBtn.addEventListener('pointerup', up);
    dashBtn.addEventListener('pointercancel', up);
    dashBtn.addEventListener('pointerleave', up);

    // Botón de la habilidad definitiva (versión móvil)
    const ultBtn = document.getElementById('btn-ult-touch');
    ultBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.audio.unlock();
      ultBtn.classList.add('pressed');
      this.fireUlt();
    });
    const upU = () => ultBtn.classList.remove('pressed');
    ultBtn.addEventListener('pointerup', upU);
    ultBtn.addEventListener('pointercancel', upU);
    ultBtn.addEventListener('pointerleave', upU);
  }

  toggleMute() {
    const m = this.audio.toggle();
    this.ui.setMute(m);
    if (!m) this.audio.ui();
  }

  toggleAim() {
    if (this.touch) return; // en móvil siempre automático
    this.aimMode = this.aimMode === 'auto' ? 'mouse' : 'auto';
    storage.set('neon.aim', this.aimMode);
    this.ui.setAim(this.aimMode);
    this.audio.ui();
    if (this.state === 'playing') this.ui.banner(this.aimMode === 'auto' ? 'APUNTADO AUTO' : 'APUNTADO RATÓN', 'PULSA Q PARA CAMBIAR');
  }

  togglePause() {
    if (this.state === 'playing') { this.state = 'paused'; this.ui.showScreen('pause'); this.audio.ui(); this.audio.duck(true); }
    else if (this.state === 'paused') { this.state = 'playing'; this.ui.showScreen(null); this.audio.ui(); this.audio.duck(false); }
  }

  startGame() {
    this.reset(false);
    this.state = 'playing';
    this.ui.showScreen(null);
    this.ui.setHud(true);
    this.ui.renderUpgradeIcons(this.player);
    this.audio.unlock();
    this.audio.select();
    this.audio.duck(false);
    this.music('normal');
    this.ui.banner('OLEADA 1', `MUNDO ${this.world.id} · ${this.world.name} · ${shipById(this.shipId).name}`);
  }

  toMenu() {
    this.reset(true);
    this.state = 'menu';
    this.audio.setMusic(null);
    this.audio.duck(false);
    this.ui.setHud(false);
    this.ui.showScreen('menu');
    this.ui.setMenuBest(this.best);
    this.renderShips();
    this.renderWorlds();
  }

  reset(demo) {
    this.demo = demo;
    this.audio.silent = demo;
    this.stopLaser();
    this.ult = 0;
    this.player = createPlayer(this.shipId);
    this.enemies = []; this.bullets = []; this.enemyBullets = []; this.gems = []; this.warps = []; this.missiles = [];
    this.bossGroup = null; this.vortices = []; this.introType = null;
    this.links = []; // hilos entre enemigos (Mundo 2): { a, b }
    this.rearms = []; // vallas de pilones por volver a tender
    this.wavePlan = {}; // orden de los tipos de oleada de cada acto (se baraja por partida)
    this.runId = (this.runId || 0) + 1; // invalida banners programados de partidas anteriores
    this.fx.clear();
    this.cam = { x: this.player.x, y: this.player.y };
    this.shakeAmt = 0; this.hitStop = 0; this.slowT = 0;
    this.time = 0; this.spawnAcc = 0; this.swarmT = 9;
    this.combo = 0; this.comboT = 0; this.score = 0;
    this.pendingLevels = 0; this.pickStep = 0; this.pickT = 0;
    this.stats = { kills: 0, dmg: 0, maxCombo: 0, cuts: 0 };
    this.startWave(1);
  }

  // ===================== Bucle principal =====================
  loop(now) {
    requestAnimationFrame(this.loop);
    let dt = (now - this.last) / 1000;
    this.last = now;
    dt = clamp(dt, 0, 0.05);

    switch (this.state) {
      case 'menu':
      case 'playing': this.step(dt); break;
      case 'dying':
        this.step(dt * 0.35);
        this.dyingT -= dt;
        if (this.dyingT <= 0) this.showGameOver(false);
        break;
      case 'victory':
        this.step(dt);
        this.victoryT -= dt;
        if (this.victoryT <= 0) this.showGameOver(true);
        break;
      case 'over': this.step(dt * 0.4); break;
      default: break; // levelup / paused: congelado
    }
    this.render();
    if (!this.demo) this.ui.updateHUD(this);

    // El sonido del rayo se corta en pausa / mejora y se reanuda al volver
    if (this.laserSnd && this.state !== 'playing') { this.laserSnd.stop(); this.laserSnd = null; }

    const showTouch = this.touch && this.state === 'playing';
    if (showTouch !== this._touchShown) {
      this._touchShown = showTouch;
      this.tUI.classList.toggle('hidden', !showTouch);
      if (!showTouch) this.resetStick();
    }
  }

  step(dt) {
    // Vibración de cámara basada en "trauma" (cuadrático)
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.6);
    const s = this.shakeAmt * this.shakeAmt;
    this.shakeX = rand(-1, 1) * s * 30;
    this.shakeY = rand(-1, 1) * s * 30;
    this.shakeR = rand(-1, 1) * s * 0.035;

    if (this.hitStop > 0) { this.hitStop -= dt; return; } // micro-pausa de impacto
    if (this.slowT > 0) { this.slowT -= dt; dt *= 0.3; }
    this.update(dt);
  }

  update(dt) {
    this.time += dt;
    if (this.demo && this.time > 140) { this.reset(true); return; }

    this.vortices = this.enemies.filter((e) => e.type === 'vortex' && e.active);
    this.updatePlayer(dt);
    this.updateWeapons(dt);
    this.updateBlade(dt);
    this.updateLaser(dt);
    this.updateBullets(dt);
    this.updateMissiles(dt);
    this.updateEnemies(dt);
    for (const e of this.enemies) if (e.expire !== undefined && (e.expire -= dt) <= 0 && !e.dead) { // marionetas temporales
      e.dead = true; this.fx.explosion(e.x, e.y, e.color, 0.5);
    }
    this.updateLinks(dt);
    this.updateDamageNumbers(dt);
    this.updateTwinBeam();
    this.updateEnemyBullets(dt);
    this.updateGems(dt);
    this.updateWaves(dt);

    if (this.combo > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    this.pickT -= dt;
    if (this.pickT <= 0) this.pickStep = 0;

    for (const w of this.warps) w.life -= dt;
    this.warps = this.warps.filter((w) => w.life > 0);

    this.fx.update(dt, ARENA);

    // Cámara suave con anticipación
    const p = this.player;
    let tx = p.x + p.vx * 0.15, ty = p.y + p.vy * 0.15;
    if (this.aimMode === 'mouse' && !this.demo) {
      tx += (this.mouse.x - this.vw / 2) * 0.12;
      ty += (this.mouse.y - this.vh / 2) * 0.12;
    }
    const k = 1 - Math.exp(-dt * 5);
    this.cam.x = lerp(this.cam.x, tx, k);
    this.cam.y = lerp(this.cam.y, ty, k);
  }

  get mult() { return Math.min(10, 1 + Math.floor(this.combo / 5) * 0.5); }
  // El combo acelera la carga de la ult: x1 → ×1, x2 → ×1,25 ... x5 o más → ×2
  get ultComboFactor() { return Math.min(2, 1 + (this.mult - 1) * 0.25); }

  addShake(a) { this.shakeAmt = Math.min(1.1, this.shakeAmt + a); }
  addWarp(x, y, r, s) {
    this.warps.push({ x, y, r, s, life: 0.7, max: 0.7 });
    if (this.warps.length > 14) this.warps.shift();
  }

  screenToWorld(sx, sy) {
    return { x: (sx - this.vw / 2) / this.zoom + this.cam.x, y: (sy - this.vh / 2) / this.zoom + this.cam.y };
  }

  // ===================== Jugador =====================
  nearestEnemy(x, y, maxD) {
    let best = null, bd = maxD * maxD;
    for (const e of this.enemies) {
      if (!e.active) continue;
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // Peso de prioridad para el auto-apuntado (mayor = más prioritario)
  aimWeight(e) {
    if (e.type === 'support') return AIM_W.support;
    if (e.type === 'sniper') return e.state === 'aim' ? AIM_W.sniperAim : AIM_W.sniper;
    if (e.isBoss) return AIM_W.boss;
    if (e.isModule) return AIM_W.module; // módulos de la Colmena: casi como el núcleo, decide la cercanía
    return 1;
  }

  // Auto-apuntado inteligente:
  // 1) amenaza inmediata (< AIM_THREAT) -> el más cercano, siempre
  // 2) si no, nota = distancia / peso del tipo (gana la menor)
  // 3) histéresis: se mantiene el objetivo salvo que otro sea >= 30 % mejor
  pickTarget(p) {
    let near = null, nd = AIM_RANGE * AIM_RANGE;
    let best = null, bs = Infinity;
    for (const e of this.enemies) {
      if (!e.active) continue;
      const d2 = dist2(p.x, p.y, e.x, e.y);
      if (d2 >= AIM_RANGE * AIM_RANGE) continue;
      if (d2 < nd) { nd = d2; near = e; }
      const s = Math.sqrt(d2) / this.aimWeight(e);
      if (s < bs) { bs = s; best = e; }
    }
    if (near && nd < AIM_THREAT * AIM_THREAT) return (p.lock = near);
    const L = p.lock;
    if (L && L.active && dist2(p.x, p.y, L.x, L.y) < AIM_RANGE * AIM_RANGE && best !== L) {
      const ls = Math.hypot(L.x - p.x, L.y - p.y) / this.aimWeight(L);
      if (bs > ls * AIM_SWITCH) return L;
    }
    return (p.lock = best);
  }

  readInput() {
    if (this.demo) return this.aiInput();
    const K = this.keys;
    let ix = 0, iy = 0;
    if (K.has('KeyW') || K.has('ArrowUp')) iy -= 1;
    if (K.has('KeyS') || K.has('ArrowDown')) iy += 1;
    if (K.has('KeyA') || K.has('ArrowLeft')) ix -= 1;
    if (K.has('KeyD') || K.has('ArrowRight')) ix += 1;
    if (this.stick && this.stick.active) { ix += this.stick.x; iy += this.stick.y; }
    return [ix, iy];
  }

  // Piloto automático para el fondo vivo del menú
  aiInput() {
    const p = this.player;
    let ax = 0, ay = 0, danger = false;
    for (const e of this.enemies) {
      if (!e.active) continue;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const R = 260 + e.r * 2;
      if (d < R) { const w = (R - d) / R; ax += (dx / d) * w * 2.2; ay += (dy / d) * w * 2.2; if (d < 80 + e.r) danger = true; }
    }
    for (const b of this.enemyBullets) {
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (d < 140) { ax += (dx / d) * 1.5; ay += (dy / d) * 1.5; }
    }
    let gem = null, gd = 450 * 450;
    for (const g of this.gems) { const d = dist2(p.x, p.y, g.x, g.y); if (d < gd) { gd = d; gem = g; } }
    if (gem) { const d = Math.sqrt(gd) || 1; ax += ((gem.x - p.x) / d) * 0.8; ay += ((gem.y - p.y) / d) * 0.8; }
    ax += ((ARENA.w / 2 - p.x) / ARENA.w) * 1.6 + Math.sin(this.time * 0.6) * 0.5;
    ay += ((ARENA.h / 2 - p.y) / ARENA.h) * 1.6 + Math.cos(this.time * 0.45) * 0.5;
    if (danger && p.dashCd <= 0) this.tryDash(true, ax, ay);
    return [ax, ay];
  }

  tryDash(ai = false, dx, dy) {
    const p = this.player;
    if (!p.alive || p.dashCd > 0 || p.dashT > 0) return;
    if (!ai && (this.state !== 'playing' || this.demo)) return;
    let ix, iy;
    if (ai) { ix = dx; iy = dy; } else [ix, iy] = this.readInput();
    let l = Math.hypot(ix, iy);
    if (l < 0.01) { ix = Math.cos(p.aim); iy = Math.sin(p.aim); l = 1; }
    p.dashX = ix / l; p.dashY = iy / l;
    p.dashT = p.dashDur;
    p.dashCd = p.dashMax;
    p.ghostT = 0;
    p.dashHit.clear();
    this.audio.dash();
    this.addShake(0.12);
    this.fx.ring(p.x, p.y, { radius: p.dashRam ? 90 : 60, color: p.color, width: 3, life: 0.3 });
    this.fx.spark(p.x, p.y, { count: 14, angle: Math.atan2(-p.dashY, -p.dashX), spread: 1.2, speed: 380, color: p.color, life: 0.4 });
    this.addWarp(p.x, p.y, 150, -25);
  }

  updatePlayer(dt) {
    const p = this.player;
    if (!p.alive) return;
    let [ix, iy] = this.readInput();
    const il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }

    p.dashPX = p.x; p.dashPY = p.y; p.dashMoved = false; // tramo recorrido por el dash en este frame (corte de hilos)
    p.inv = Math.max(0, p.inv - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt); // Nanorreparación

    // Pozo gravitacional: atrae la nave y reduce su movilidad (el dash lo ignora)
    p.slow = 0;
    if (p.dashT <= 0) {
      for (const v of this.vortices) {
        const dx = v.x - p.x, dy = v.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d < VORTEX_R) {
          const f = 1 - d / VORTEX_R;
          const pull = (60 + 170 * f) * dt;
          p.x += (dx / d) * pull; p.y += (dy / d) * pull;
          p.slow = Math.max(p.slow, 0.1 + 0.35 * f);
        }
      }
    }

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.dashMoved = true;
      p.vx = p.dashX * p.dashSpeed;
      p.vy = p.dashY * p.dashSpeed;
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.018;
        const hue = Math.random() < 0.5 ? p.color : '#ff2bd6';
        this.fx.ghost(p.x, p.y, p.angle, hue, p.r / 13 * 1.05, p.ship);
      }
      // Propulsores Iónicos: el dash va soltando puntos de una estela que daña
      if (p.trailLv > 0) {
        p.trailT -= dt;
        if (p.trailT <= 0) { p.trailT = 0.025; p.trail.push({ x: p.x, y: p.y, t: TRAIL_LIFE }); }
      }
      // TITÁN: el dash embiste, daña y aparta a los enemigos que atraviesa
      if (p.dashRam) {
        for (const e of this.enemies) {
          if (!e.active || p.dashHit.has(e.id)) continue;
          const rr = e.r + p.r + 12;
          if (dist2(e.x, e.y, p.x, p.y) < rr * rr) {
            p.dashHit.add(e.id);
            // empuje lateral: hacia el lado del enemigo respecto a la trayectoria
            const side = Math.sign((e.x - p.x) * -p.dashY + (e.y - p.y) * p.dashX) || 1;
            const kx = -p.dashY * side + p.dashX * 0.6, ky = p.dashX * side + p.dashY * 0.6;
            this.damageEnemy(e, 40 * p.dmgMult, { kx, ky, knock: 5, color: '#ffb15c' });
            this.fx.spark(e.x, e.y, { count: 10, color: '#ff9100', speed: 380, life: 0.35 });
            this.audio.pop();
          }
        }
      }
      if (p.dashT <= 0) {
        p.vx *= 0.3; p.vy *= 0.3;
        if (!this.demo && p.dashCd > 0) this.fx.spark(p.x, p.y, { count: 6, color: '#ffffff', speed: 160, life: 0.25 });
      }
    } else {
      const k = 1 - Math.exp(-dt * (il > 0.01 ? 11 : 7));
      const spd = p.speed * (1 - p.slow) * (this.laser ? 0.6 : 1); // más lento mientras dispara el rayo
      p.vx += (ix * spd - p.vx) * k;
      p.vy += (iy * spd - p.vy) * k;
    }
    p.x = clamp(p.x + p.vx * dt, p.r, ARENA.w - p.r);
    p.y = clamp(p.y + p.vy * dt, p.r, ARENA.h - p.r);
    p.thrust = lerp(p.thrust, Math.min(1, il), 1 - Math.exp(-dt * 10));

    // Apuntado
    p.target = null;
    if (this.aimMode === 'mouse' && !this.demo) {
      const m = this.screenToWorld(this.mouse.x, this.mouse.y);
      p.aim = Math.atan2(m.y - p.y, m.x - p.x);
      p.target = m;
    } else {
      const e = this.pickTarget(p);
      if (e) { p.aim = Math.atan2(e.y - p.y, e.x - p.x); p.target = e; }
      else if (il > 0.1) p.aim = Math.atan2(iy, ix);
    }
    p.angle += angleDiff(p.angle, p.aim) * (1 - Math.exp(-dt * 18));

    // Propulsor
    if (il > 0.1 && Math.random() < 0.6) {
      const back = p.angle + Math.PI;
      this.fx.spark(p.x + Math.cos(back) * 10, p.y + Math.sin(back) * 10, {
        count: 1, angle: back, spread: 0.5, speed: 140, color: Math.random() < 0.5 ? '#ff9100' : '#ff2bd6', life: 0.25, size: 2,
      });
    }
  }

  // ENLACE: dos nodos unidos por un hilo giran alrededor de la nave; el hilo daña a lo que cruza y frena las balas
  bladeEnds(p) {
    const ca = Math.cos(p.bladeA), sa = Math.sin(p.bladeA);
    return [p.x + ca * BLADE_R, p.y + sa * BLADE_R, p.x - ca * BLADE_R, p.y - sa * BLADE_R];
  }

  updateBlade(dt) {
    const p = this.player;
    if (!p.blade || !p.alive) return;
    p.bladeA += dt * BLADE_SPIN;
    const [x1, y1, x2, y2] = this.bladeEnds(p);
    for (const e of this.enemies) {
      if (!e.active) continue;
      e.bladeCd = (e.bladeCd || 0) - dt;
      if (e.bladeCd > 0) continue;
      if (distSeg2(e.x, e.y, x1, y1, x2, y2) < (e.r + 5) ** 2) {
        e.bladeCd = BLADE_TICK;
        this.damageEnemy(e, BLADE_DMG * p.dmgMult, { color: '#9cc8ff', kx: e.x - p.x, ky: e.y - p.y, knock: 0.6 });
      }
    }
    for (const b of this.enemyBullets) {
      if (!b.dead && distSeg2(b.x, b.y, x1, y1, x2, y2) < (b.r + 4) ** 2) { b.dead = true; this.fx.spark(b.x, b.y, { count: 2, color: b.color, speed: 120, life: 0.3 }); }
    }
  }

  drawBlade(c, t) {
    const p = this.player;
    if (!p.blade || !p.alive) return;
    const [x1, y1, x2, y2] = this.bladeEnds(p);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
    glowStroke(c, p.color, 2.6, 0.35);
    c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke();
    for (const [x, y] of [[x1, y1], [x2, y2]]) { // nodos
      c.beginPath(); c.arc(x, y, 5, 0, TAU);
      c.fillStyle = p.color; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
      glowStroke(c, '#ffffff', 1.4, 0.2);
    }
  }

  updateWeapons(dt) {
    const p = this.player;
    if (!p.alive) return;

    // Arma principal (disparo automático)
    p.fireCd -= dt;
    const canFire = p.target != null;
    if (p.fireCd <= 0 && canFire) {
      p.fireCd = p.fireRate * p.fireMult;
      const n = p.multishot;
      const spread = n > 1 ? Math.min(0.13 * (n - 1), 0.85) : 0;
      const mx = p.x + Math.cos(p.aim) * 18, my = p.y + Math.sin(p.aim) * 18;
      for (let i = 0; i < n; i++) {
        const a = p.aim + (n > 1 ? -spread / 2 + (spread * i) / (n - 1) : 0) + rand(-0.025, 0.025);
        this.spawnBullet(mx, my, a, p.bulletSpeed, p.dmg * p.dmgMult * (n > 1 ? p.spreadDmg : 1), p.bulletColor, p.pierce, true);
      }
      this.fx.spark(mx, my, { count: 3, angle: p.aim, spread: 0.7, speed: 420, color: '#ffffff', life: 0.12, size: 1.5 });
      this.fx.flash(mx, my, 14, p.color, 0.06);
      p.vx -= Math.cos(p.aim) * 14; p.vy -= Math.sin(p.aim) * 14; // retroceso
      this.audio.shoot(1);
    }

    this.updateTrail(dt);

    // Escudos orbitales
    p.orbAngle += dt * p.orbSpeed;
    if (p.orbitals > 0) {
      const R = 74;
      for (let i = 0; i < p.orbitals; i++) {
        const a = p.orbAngle + (i / p.orbitals) * TAU;
        const ox = p.x + Math.cos(a) * R, oy = p.y + Math.sin(a) * R;
        for (const e of this.enemies) {
          if (!e.active || e.orbCd > 0) continue;
          const rr = e.r + 10;
          if (dist2(ox, oy, e.x, e.y) < rr * rr) {
            e.orbCd = 0.3;
            this.damageEnemy(e, 14 * p.dmgMult, { kx: e.x - p.x, ky: e.y - p.y, knock: 2.2 });
            this.fx.spark(ox, oy, { count: 6, color: '#ffe600', speed: 260, life: 0.3 });
          }
        }
        for (const b of this.enemyBullets) {
          if (!b.dead && dist2(ox, oy, b.x, b.y) < (b.r + 10) ** 2) {
            b.dead = true;
            this.fx.spark(b.x, b.y, { count: 5, color: '#ffe600', speed: 200, life: 0.25 });
          }
        }
      }
    }

    // Drones
    while (p.drones.length < p.droneCount) p.drones.push({ x: p.x, y: p.y, fireCd: rand(0.4), angle: 0 });
    p.drones.forEach((d, i) => {
      const a = this.time * 1.3 + (i / p.drones.length) * TAU;
      const tx = p.x + Math.cos(a) * 52, ty = p.y + Math.sin(a) * 52;
      const k = 1 - Math.exp(-dt * 8);
      d.x = lerp(d.x, tx, k); d.y = lerp(d.y, ty, k);
      d.fireCd -= dt;
      const e = this.nearestEnemy(d.x, d.y, 560);
      if (e) d.angle = Math.atan2(e.y - d.y, e.x - d.x);
      if (e && d.fireCd <= 0) {
        d.fireCd = 0.42 * Math.sqrt(p.fireMult);
        this.spawnBullet(d.x, d.y, d.angle, 820, 6 * p.dmgMult, '#ffd27a', 0, false, 3);
        this.fx.spark(d.x, d.y, { count: 2, angle: d.angle, spread: 0.5, speed: 300, color: '#ffd27a', life: 0.1 });
        this.audio.shoot(1.6);
      }
    });

    // Misiles teledirigidos
    if (p.missiles > 0) {
      p.missileCd -= dt;
      if (p.missileCd <= 0 && this.nearestEnemy(p.x, p.y, 900)) {
        p.missileCd = Math.max(1.1, 2.6 - 0.3 * p.missiles);
        const n = p.missiles;
        for (let i = 0; i < n; i++) {
          const a = p.angle + Math.PI + (n > 1 ? (i / (n - 1) - 0.5) * 2.4 : 0);
          this.missiles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, life: 3.2, target: null, smoke: 0, dead: false });
        }
        this.audio.missile();
      }
    }

    // Pulso de plasma
    if (p.nova > 0) {
      p.novaCd -= dt;
      const R = 130 + 22 * p.nova;
      if (p.novaCd <= 0 && this.nearestEnemy(p.x, p.y, R + 20)) {
        p.novaCd = Math.max(1.6, 4.2 - 0.45 * p.nova);
        const dmg = (14 + 7 * p.nova) * p.dmgMult;
        this.fx.ring(p.x, p.y, { r0: 20, radius: R, color: '#9d7bff', width: 7, life: 0.4 });
        this.fx.ring(p.x, p.y, { r0: 10, radius: R * 0.8, color: '#e6dcff', width: 2, life: 0.3 });
        this.addWarp(p.x, p.y, R + 70, 45);
        this.audio.nova();
        for (const e of this.enemies.slice()) {
          if (!e.active) continue;
          const rr = R + e.r;
          if (dist2(p.x, p.y, e.x, e.y) < rr * rr) this.damageEnemy(e, dmg, { kx: e.x - p.x, ky: e.y - p.y, knock: 2.6, color: '#d4c4ff' });
        }
        for (const b of this.enemyBullets) {
          if (dist2(b.x, b.y, p.x, p.y) < R * R) { b.dead = true; this.fx.spark(b.x, b.y, { count: 3, color: '#9d7bff', speed: 160, life: 0.25 }); }
        }
      }
    }
  }

  // Estela de plasma: cada enemigo que la toca recibe daño, como mucho cada TRAIL_TICK s
  updateTrail(dt) {
    const p = this.player;
    if (!p.trail.length) return;
    for (const q of p.trail) q.t -= dt;
    p.trail = p.trail.filter((q) => q.t > 0);
    const dmg = TRAIL_DMG * p.trailLv * p.dmgMult;
    for (const e of this.enemies) {
      if (!e.active || this.time - (e.trailHitT ?? -9) < TRAIL_TICK) continue;
      for (const q of p.trail) {
        const rr = e.r + TRAIL_R;
        if (dist2(e.x, e.y, q.x, q.y) < rr * rr) {
          e.trailHitT = this.time;
          this.damageEnemy(e, dmg, { color: '#00ffa3' });
          this.fx.spark(e.x, e.y, { count: 4, color: '#00ffa3', speed: 180, life: 0.25 });
          break;
        }
      }
    }
  }

  drawTrail(c, t) {
    const tr = this.player.trail;
    if (!tr.length) return;
    for (const q of tr) {
      const k = q.t / TRAIL_LIFE;
      c.globalAlpha = 0.35 * k;
      c.beginPath(); c.arc(q.x, q.y, TRAIL_R * (0.7 + 0.3 * Math.sin(t * 20 + q.x)), 0, TAU);
      c.fillStyle = '#00ffa3'; c.fill();
      c.globalAlpha = 0.7 * k;
      c.beginPath(); c.arc(q.x, q.y, TRAIL_R * 0.35, 0, TAU);
      c.fillStyle = '#d9fff0'; c.fill();
    }
    c.globalAlpha = 1;
  }

  spawnBullet(x, y, a, speed, dmg, color, pierce = 0, main = true, r = 4) {
    const p = this.player;
    this.bullets.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 1.1, dmg, color, pierce, r, hit: null, main, dead: false,
      bounce: main ? p.bounce : 0, explosive: main ? p.explosive : 0,
    });
  }

  // Redirige una bala hacia el enemigo más cercano que aún no haya golpeado
  ricochet(b, from) {
    (b.hit ||= []).push(from.id);
    let best = null, bd = 420 * 420;
    for (const e of this.enemies) {
      if (!e.active || b.hit.includes(e.id)) continue;
      const d = dist2(b.x, b.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) return false;
    const sp = Math.hypot(b.vx, b.vy);
    const a = Math.atan2(best.y - b.y, best.x - b.x);
    b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
    b.bounce--;
    b.life = Math.max(b.life, 0.7);
    this.fx.ring(b.x, b.y, { r0: 2, radius: 22, color: '#7cff6b', width: 2, life: 0.2 });
    this.audio.bounce();
    return true;
  }

  explodeAt(x, y, r, dmg, skipId = -1, color = '#ffb000') {
    this.fx.flash(x, y, r * 0.9, color, 0.14);
    this.fx.ring(x, y, { r0: 4, radius: r, color, width: 3, life: 0.28 });
    this.fx.spark(x, y, { count: 7, color, speed: 260, life: 0.3 });
    this.audio.pop();
    for (const e of this.enemies.slice()) {
      if (!e.active || e.id === skipId) continue;
      const rr = r + e.r;
      if (dist2(x, y, e.x, e.y) < rr * rr) this.damageEnemy(e, dmg, { kx: e.x - x, ky: e.y - y, knock: 0.8, color });
    }
  }

  updateMissiles(dt) {
    const p = this.player;
    for (const m of this.missiles) {
      m.life -= dt;
      if (!m.target || !m.target.active) m.target = this.nearestEnemy(m.x, m.y, 1000);
      const sp = Math.hypot(m.vx, m.vy);
      let ang = Math.atan2(m.vy, m.vx);
      if (m.target) ang += clamp(angleDiff(ang, Math.atan2(m.target.y - m.y, m.target.x - m.x)), -7 * dt, 7 * dt);
      const ns = Math.min(820, sp + 1400 * dt);
      m.vx = Math.cos(ang) * ns; m.vy = Math.sin(ang) * ns;
      m.x += m.vx * dt; m.y += m.vy * dt;
      m.smoke -= dt;
      if (m.smoke <= 0) {
        m.smoke = 0.02;
        this.fx.spark(m.x, m.y, { count: 1, angle: ang + Math.PI, spread: 0.6, speed: 90, color: Math.random() < 0.5 ? '#ff6a00' : '#ffd27a', life: 0.3, size: 2 });
      }
      let boom = m.life <= 0 || m.x < 0 || m.y < 0 || m.x > ARENA.w || m.y > ARENA.h;
      if (!boom) {
        for (const e of this.enemies) {
          if (e.active && dist2(m.x, m.y, e.x, e.y) < (e.r + 8) ** 2) { boom = true; break; }
        }
      }
      if (boom) {
        m.dead = true;
        this.explodeAt(clamp(m.x, 0, ARENA.w), clamp(m.y, 0, ARENA.h), 80, 26 * p.dmgMult, -1, '#ff6a00');
        this.addWarp(m.x, m.y, 140, 30);
      }
    }
    this.missiles = this.missiles.filter((m) => !m.dead);
  }

  enemyBullet(x, y, a, speed, color, r = 6, dmg = 10) {
    if (this.enemyBullets.length > 500) return;
    this.enemyBullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, color, dmg, life: 6, dead: false });
  }

  updateBullets(dt) {
    const p = this.player;
    for (const b of this.bullets) {
      // los pozos gravitacionales curvan la trayectoria (misma rapidez, nueva dirección)
      for (const v of this.vortices) {
        const dx = v.x - b.x, dy = v.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < VORTEX_R * VORTEX_R) {
          const d = Math.sqrt(d2) || 1, f = 1 - d / VORTEX_R;
          const sp = Math.hypot(b.vx, b.vy);
          b.vx += (dx / d) * 2600 * f * dt; b.vy += (dy / d) * 2600 * f * dt;
          const ns = Math.hypot(b.vx, b.vy) || 1;
          b.vx *= sp / ns; b.vy *= sp / ns;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0) { b.dead = true; continue; }
      if (b.x < 0 || b.y < 0 || b.x > ARENA.w || b.y > ARENA.h) {
        if (b.bounce > 0) {
          // Rebote contra las paredes de la arena
          b.bounce--;
          if (b.x < 0) { b.x = -b.x; b.vx = -b.vx; } else if (b.x > ARENA.w) { b.x = 2 * ARENA.w - b.x; b.vx = -b.vx; }
          if (b.y < 0) { b.y = -b.y; b.vy = -b.vy; } else if (b.y > ARENA.h) { b.y = 2 * ARENA.h - b.y; b.vy = -b.vy; }
          b.life = Math.max(b.life, 0.8);
          b.hit = null;
          this.fx.spark(b.x, b.y, { count: 5, color: '#7cff6b', speed: 220, life: 0.25 });
          this.audio.bounce();
        } else {
          b.dead = true;
          this.fx.spark(clamp(b.x, 0, ARENA.w), clamp(b.y, 0, ARENA.h), { count: 3, color: b.color, speed: 180, life: 0.25 });
          continue;
        }
      }
      for (const e of this.enemies) {
        if (!e.active || (b.hit && b.hit.includes(e.id))) continue;
        const rr = e.r + b.r;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          const crit = Math.random() < p.critChance;
          this.damageEnemy(e, b.dmg * (crit ? 2.2 : 1), { crit, kx: b.vx, ky: b.vy, knock: b.main ? 1 : 0.5 });
          this.fx.spark(b.x, b.y, { count: crit ? 8 : 4, angle: Math.atan2(-b.vy, -b.vx), spread: 1.6, speed: 260, color: crit ? '#ffe600' : e.color, life: 0.3 });
          if (p.chain > 0 && Math.random() < 0.2 + 0.12 * p.chain) this.chainLightning(e, b.dmg * 0.7);
          if (b.explosive > 0) this.explodeAt(b.x, b.y, 40 + 14 * b.explosive, b.dmg * (0.3 + 0.15 * b.explosive), e.id);
          if (b.pierce > 0) { b.pierce--; (b.hit ||= []).push(e.id); }
          else if (b.bounce > 0 && this.ricochet(b, e)) break;
          else { b.dead = true; break; }
        }
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead);
  }

  chainLightning(from, dmg) {
    const jumps = 1 + this.player.chain;
    const hit = new Set([from.id]);
    let cx = from.x, cy = from.y, any = false;
    for (let j = 0; j < jumps; j++) {
      let best = null, bd = 250 * 250;
      for (const e of this.enemies) {
        if (!e.active || hit.has(e.id)) continue;
        const d = dist2(cx, cy, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) break;
      any = true;
      hit.add(best.id);
      this.fx.bolt(cx, cy, best.x, best.y, '#b388ff');
      this.fx.spark(best.x, best.y, { count: 5, color: '#d6c2ff', speed: 220, life: 0.25 });
      const nx = best.x, ny = best.y;
      this.damageEnemy(best, dmg, { kx: nx - cx, ky: ny - cy, knock: 0.4, color: '#d6c2ff' });
      cx = nx; cy = ny;
    }
    if (any) this.audio.zap();
  }

  // ===================== Daño y muertes =====================
  damageEnemy(e, dmg, o = {}) {
    if (!e.active) return;
    if (e.shield) { dmg *= 0.3; o.color = '#7dffe0'; } // protegido por un Nexo de Escudo
    if (e.vuln) dmg *= e.vuln; // ventana de castigo de un jefe (p. ej. Cartógrafo plegando el mapa)
    // Dañar a un jefe carga la ult (salvo el propio rayo): ~1 ult por fase del encuentro
    if ((e.isBoss || e.isModule) && !o.ult && this.bossGroup) {
      this.addUlt((Math.min(dmg, Math.max(0, e.hp)) / this.bossGroup.maxHp) * 100 * ULT_PER_BOSS_PCT);
    }
    if (e.wovenBy) { dmg *= WEAVE_MULT; o.color = '#c9d6ff'; } // enlazado por un Tejedor
    if (e.type === 'thief' && this.player.lootLv) dmg *= 1 + 0.25 * this.player.lootLv; // Rastro de Botín
    e.hp -= dmg;
    e.hitFlash = 1;
    this.stats.dmg += dmg;
    if (e.onHit) e.onHit(dmg, this); // p. ej. el Sifón suelta gemas al ser golpeado
    if (o.kx !== undefined) {
      const l = Math.hypot(o.kx, o.ky) || 1;
      const f = ((o.knock ?? 1) * 110) / (e.def.mass || 1);
      e.vx += (o.kx / l) * f; e.vy += (o.ky / l) * f;
    }
    if (!this.demo) this.showDamage(e, dmg, o);
    this.audio.hit();
    if (e.hp <= 0) this.killEnemy(e);
  }

  // Número de daño con fusión: el primer golpe sale al instante; los siguientes a ese enemigo se suman
  // y salen juntos cada NUM_MERGE s (updateDamageNumbers). Críticos y el golpe que mata salen siempre al momento.
  showDamage(e, dmg, o) {
    e.numColor = o.color;
    if (o.crit || e.hp <= 0 || !(e.numCd > 0)) {
      this.emitDamage(e, dmg + (e.numAcc || 0), o.crit);
      e.numAcc = 0; e.numCd = NUM_MERGE;
    } else {
      e.numAcc = (e.numAcc || 0) + dmg;
    }
  }

  emitDamage(e, v, crit) {
    this.fx.text(e.x + rand(-10, 10), e.y - e.r - 4, Math.round(v),
      crit ? { color: '#ffe600', size: 22, crit: true } : { color: e.numColor || '#ffffff', size: 14 });
  }

  updateDamageNumbers(dt) {
    for (const e of this.enemies) {
      if (!(e.numCd > 0)) continue;
      e.numCd -= dt;
      if (e.numCd > 0) continue;
      if (e.numAcc > 0 && e.active && !e.dead) { this.emitDamage(e, e.numAcc, false); e.numAcc = 0; e.numCd = NUM_MERGE; }
      else e.numAcc = 0;
    }
  }

  killEnemy(e) {
    if (e.isBoss) { this.startBossDeath(e); return; }
    if (e.type === 'kamikaze') { e.fuse(true); return; } // al destruirlo inicia su cuenta regresiva
    e.dead = true;
    const size = e.r / 26;
    this.fx.explosion(e.x, e.y, e.color, size); // sin vibración de cámara en muertes normales
    this.addWarp(e.x, e.y, 80 + e.r * 4, 22 + e.r * 1.2);
    if (e.def.big) this.hitStop = Math.max(this.hitStop, 0.085); // hit-stop en enemigos grandes
    this.audio.explode(size);
    // desprogramado (hilo cortado): XP extra · Ladrón: devuelve el botín (más con Rastro de Botín)
    const loot = e.loot ? Math.round(e.loot * (1 + 0.5 * (this.player.lootLv || 0))) : 0;
    this.dropGems(e.x, e.y, (e.stunT > 0 ? e.xp * 3 : e.xp) + loot);
    if (loot && !this.demo) this.fx.text(e.x, e.y - 28, '+BOTÍN', { color: '#ffe45c', size: 14, crit: true, life: 1 });
    if (Math.random() < (e.def.big ? 0.15 : 0.02)) this.gems.push({ x: e.x, y: e.y, vx: rand(-60, 60), vy: rand(-60, 60), val: 0, heal: 15, pull: false, pt: 0, t: 0 });
    this.registerKill(e);

    if (e.type === 'splitter' && e.gen < 1) { // se divide una sola vez (antes dos)
      const a = rand(TAU);
      for (let k = 0; k < 2; k++) {
        const ang = a + k * Math.PI;
        const child = new Enemy('splitter', e.x + Math.cos(ang) * e.r * 0.5, e.y + Math.sin(ang) * e.r * 0.5, {
          gen: e.gen + 1, instant: true, hpMult: this.hpMult,
          vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300,
        });
        child.hitFlash = 1;
        this.enemies.push(child);
      }
    }
  }

  registerKill(e) {
    this.stats.kills++;
    this.combo++;
    this.comboT = COMBO_WINDOW;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    this.score += Math.round(e.score * this.mult);
    if (!e.isBoss) this.addUlt(ULT_PER_KILL * this.ultComboFactor); // el jefe ya cargó mientras lo dañabas
    if (this.combo % 10 === 0 && !this.demo) {
      this.audio.combo(this.combo / 10);
      const p = this.player;
      this.fx.text(p.x, p.y - 40, `COMBO ${this.combo}!`, { color: '#ff2bd6', size: 20, crit: true, life: 1, vy: -50 });
      this.fx.ring(p.x, p.y, { radius: 120, color: '#ff2bd6', width: 3, life: 0.4 });
    }
  }

  dropGems(x, y, xp) {
    let v = xp;
    while (v > 0) {
      const val = v >= 5 ? 5 : v >= 3 ? 3 : 1;
      v -= val;
      if (this.gems.length > 350) {
        const g = this.gems[(Math.random() * this.gems.length) | 0];
        if (!g.heal) { g.val += val; continue; }
      }
      const a = rand(TAU), s = rand(60, 230);
      this.gems.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, val, pull: false, pt: 0, t: rand(10) });
    }
  }

  hurtPlayer(dmg) {
    const p = this.player;
    if (p.inv > 0 || p.dashT > 0 || !p.alive || this.demo || this.state === 'victory') return;
    dmg = Math.round(dmg);
    p.hp -= dmg;
    p.inv = 1.0;
    this.addShake(0.55);
    this.hitStop = Math.max(this.hitStop, 0.07);
    this.audio.hurt();
    this.ui.damageFlash();
    this.fx.spark(p.x, p.y, { count: 26, color: '#ff3355', speed: 420, life: 0.5 });
    this.fx.ring(p.x, p.y, { radius: 160, color: '#ff3355', width: 4, life: 0.4 });
    this.fx.text(p.x, p.y - 26, '-' + dmg, { color: '#ff3355', size: 22, crit: true });
    if (this.combo >= 5) this.fx.text(p.x, p.y - 50, 'COMBO PERDIDO', { color: '#ff8095', size: 14, life: 1 });
    this.combo = 0; this.comboT = 0;
    // empuja a los enemigos cercanos
    for (const e of this.enemies) {
      if (!e.active || e.isBoss) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 180) { e.vx += (dx / d) * 500 / e.def.mass; e.vy += (dy / d) * 500 / e.def.mass; }
    }
    if (p.hp <= 0) this.playerDeath();
  }

  playerDeath() {
    const p = this.player;
    p.hp = 0; p.alive = false;
    this.state = 'dying';
    this.dyingT = 1.5;
    this.hitStop = 0.18;
    this.addShake(1);
    this.fx.explosion(p.x, p.y, p.color, 2.2);
    this.fx.explosion(p.x, p.y, '#ff2bd6', 1.4);
    this.addWarp(p.x, p.y, 500, 90);
    this.stopLaser();
    this.audio.setMusic(null);
    this.audio.gameOver();
  }

  showGameOver(victory) {
    this.state = 'over';
    const stats = { ...this.stats, score: this.score, time: this.time, wave: this.wave, level: this.player.level };
    const isRecord = this.score > this.best.score;
    if (isRecord) {
      this.best = { score: this.score, wave: this.wave, time: Math.floor(this.time) };
      worldProgress.setBest(this.worldId, this.best);
    }
    // Primera victoria en este mundo: se guarda y desbloquea el siguiente
    const firstClear = victory && worldProgress.complete(this.worldId);
    const next = firstClear ? WORLDS.find((w) => w.id === this.worldId + 1) : null;
    this.ui.setHud(false);
    this.ui.showGameOver(this, stats, isRecord, victory, next);
  }

  // ===================== Enemigos =====================
  spawnEnemy(type, x, y, opts = {}) {
    if (type === 'yunta') return this.spawnYunta(x, y, opts); // grupo: dos Dardos unidos por un hilo
    if (type === 'pylon') return this.spawnPylons(x, y);      // grupo: 2-3 pilones unidos por vallas
    const e = new Enemy(type, x, y, { hpMult: this.hpMult, ...opts });
    if (this.wd && this.wd.xpMult) e.xp = Math.round(e.xp * this.wd.xpMult); // p. ej. Asedio ×1,5
    this.enemies.push(e);
    return e;
  }

  // Yunta (Mundo 2): dos Dardos unidos por un hilo (opts.axis = dirección del hilo al aparecer). Devuelve el primero.
  spawnYunta(x, y, opts = {}) {
    const ax = opts.axis ?? rand(TAU), s = 90;
    const mk = (sg) => this.spawnEnemy('fast', clamp(x + Math.cos(ax) * s * sg, 40, ARENA.w - 40), clamp(y + Math.sin(ax) * s * sg, 40, ARENA.h - 40));
    const a = mk(1), b = mk(-1);
    a.partner = b; b.partner = a; a.side = 1; b.side = -1;
    this.links.push({ a, b, pair: true });
    return a;
  }

  // ---- Pilones (Mundo 2): 2 (o 3 en triángulo) pilones fijos unidos por vallas de hilo.
  // Cortar una valla la abre 5 s y vuelve a cerrarse; matar un pilón la quita para siempre.
  spawnPylons(x, y) {
    const n = Math.random() < 0.25 ? 3 : 2;
    const ps = [];
    const a0 = rand(TAU), R = n === 2 ? 150 : 170;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU;
      const e = new Enemy('pylon', clamp(x + Math.cos(a) * R, 50, ARENA.w - 50), clamp(y + Math.sin(a) * R, 50, ARENA.h - 50), { hpMult: this.hpMult });
      if (this.wd && this.wd.xpMult) e.xp = Math.round(e.xp * this.wd.xpMult);
      this.enemies.push(e); ps.push(e);
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (n === 3 || j === i + 1) this.addFence(ps[i], ps[j]);
    return ps[0];
  }

  addFence(a, b) {
    this.links.push({ a, b, noTension: true, fence: true, onEnd: () => {
      if (!a.dead && !b.dead) this.rearms.push({ a, b, t: 5 }); // cortada con el dash: se rearma
    } });
  }

  // ---- Ladrón (Mundo 2)
  nearestGem(x, y) {
    let best = null, bd = 1400 * 1400;
    for (const g of this.gems) {
      if (g.dead || g.heal) continue;
      const d = dist2(x, y, g.x, g.y);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }

  thiefGrab(e, gm) {
    gm.dead = true; gm.x = gm.y = -1e5; // la gema desaparece del suelo (updateGems la limpia)
    e.loot += gm.val; e.gemTarget = null;
    if (!this.demo) this.fx.spark(e.x, e.y, { count: 4, color: '#ffe45c', speed: 160, life: 0.25 });
    if (e.loot >= 4 && e.state !== 'flee') {
      e.state = 'flee'; e.stateT = 9;
      if (!this.demo) { this.fx.text(e.x, e.y - 24, '¡ROBA!', { color: '#ff8fb1', size: 13, crit: true, life: 0.9 }); this.audio.telegraph(); }
    }
  }

  thiefEscape(e) { // se va con el botín: se pierde
    e.dead = true;
    if (!this.demo) {
      this.fx.ring(e.x, e.y, { radius: 60, color: e.color, width: 2, life: 0.4 });
      this.fx.text(e.x, e.y - 24, '¡SE ESCAPÓ!', { color: '#ff8fb1', size: 14, crit: true, life: 1.2 });
    }
  }

  thiefDeliver(e) { // lo entrega a su jefe (Sifón): le cura
    e.dead = true;
    if (e.master) e.master.feed(e.loot);
    if (!this.demo) this.fx.spark(e.x, e.y, { count: 8, color: '#b9b4ff', speed: 200, life: 0.3 });
  }

  pairCount() { let n = 0; for (const l of this.links) if (l.pair) n++; return n; } // Yuntas vivas

  // Tejedor: víctimas posibles (aliados cercanos sin enlazar, ni jefes, ni otros tejedores)
  weavePicks(w) {
    const out = [];
    for (const e of this.enemies) {
      if (e === w || !e.active || e.isBoss || e.isModule || e.type === 'weaver' || e.wovenBy || e.stunT > 0) continue;
      const d2 = dist2(e.x, e.y, w.x, w.y);
      if (d2 < 450 * 450) out.push([d2, e]);
    }
    out.sort((p, q) => p[0] - q[0]);
    return out.slice(0, 3).map((x) => x[1]);
  }

  // Une al Tejedor con cada víctima: reciben -40 % de daño mientras el hilo exista (cortarlo los aísla)
  weave(w, targets) {
    if (w.dead) return;
    for (const t of targets) {
      if (t.dead || !t.active || t.wovenBy) continue;
      t.wovenBy = w;
      this.links.push({ a: w, b: t, noTension: true, maxLen: 620, onEnd: () => { t.wovenBy = null; } });
      if (!this.demo) this.fx.spark(t.x, t.y, { count: 5, color: HILO_COLOR, speed: 160, life: 0.25 });
    }
    if (!this.demo) this.fx.ring(w.x, w.y, { radius: 70, color: HILO_COLOR, width: 2, life: 0.35 });
  }

  spawnPos(minD = 420, maxD = 760) {
    const p = this.player;
    let x = 0, y = 0;
    for (let i = 0; i < 8; i++) {
      const a = rand(TAU), d = rand(minD, maxD);
      x = clamp(p.x + Math.cos(a) * d, 40, ARENA.w - 40);
      y = clamp(p.y + Math.sin(a) * d, 40, ARENA.h - 40);
      if (dist2(x, y, p.x, p.y) > 340 * 340) break;
    }
    return [x, y];
  }

  spawnSwarm() {
    const p = this.player;
    const a = rand(TAU);
    const cx = clamp(p.x + Math.cos(a) * 650, 80, ARENA.w - 80);
    const cy = clamp(p.y + Math.sin(a) * 650, 80, ARENA.h - 80);
    const n = 5 + Math.min(6, this.wave);
    for (let i = 0; i < n; i++) this.spawnEnemy(this.world.swarmType, cx + rand(-70, 70), cy + rand(-70, 70));
  }

  // Pico de una oleada con muralla (Mundo 1: Asedio, 3 Bastiones): una fila que avanza desde un lado
  // (rodéala o atraviésala con el dash)
  spawnWall(wall) {
    const p = this.player;
    const a = rand(TAU), perp = a + Math.PI / 2;
    const cx = p.x + Math.cos(a) * 620, cy = p.y + Math.sin(a) * 620;
    const half = (wall.count - 1) / 2, gap = wall.gap || 80;
    for (let i = -half; i <= half; i++) {
      this.spawnEnemy(wall.type, clamp(cx + Math.cos(perp) * i * gap, 80, ARENA.w - 80), clamp(cy + Math.sin(perp) * i * gap, 80, ARENA.h - 80), { axis: perp });
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    const list = this.enemies;
    for (const e of list) {
      if (e.isBoss && e.dying > 0) this.updateBossDeath(e, dt);
      else e.update(dt, this);
    }

    // Separación entre enemigos
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.active || a.isBoss) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.active || b.isBoss) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr && d2 > 0.0001) {
          const d = Math.sqrt(d2), push = (rr - d) * 0.5;
          const ma = a.def.mass, mb = b.def.mass, tot = ma + mb;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push * (mb / tot) * 2; a.y -= ny * push * (mb / tot) * 2;
          b.x += nx * push * (ma / tot) * 2; b.y += ny * push * (ma / tot) * 2;
        }
      }
    }

    // Contacto con el jugador
    if (p.alive && !this.demo) {
      for (const e of list) {
        if (!e.active) continue;
        const rr = e.r + p.r * 0.75;
        if (e.def.dmg > 0 && !(e.stunT > 0) && dist2(e.x, e.y, p.x, p.y) < rr * rr) {
          this.hurtPlayer(e.def.dmg * (e.isBoss && e.state === 'charge' ? 1.4 : 1));
          break;
        }
      }
    }
    this.enemies = list.filter((e) => !e.dead);

    // Aura de los Nexos de Escudo: reducen el daño y regeneran a los aliados cercanos
    for (const e of this.enemies) e.shield = false;
    for (const s of this.enemies) {
      if (s.type !== 'support' || !s.active) continue;
      s.links = [];
      for (const e of this.enemies) {
        if (e === s || !e.active || e.isBoss || e.isModule || e.type === 'support') continue;
        if (dist2(e.x, e.y, s.x, s.y) < SUPPORT_R * SUPPORT_R) {
          e.shield = true;
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.06 * dt);
          s.links.push(e);
        }
      }
    }
  }

  // ===================== Hilos (Mundo 2) =====================
  // Un hilo une a dos enemigos. Daña si lo cruzas; el dash lo corta (los dos quedan desprogramados);
  // si uno muere, el otro se suelta con furia. Inofensivo mientras alguno de los dos aún aparece.
  updateLinks(dt) {
    if (this.rearms.length) { // vallas de pilones cortadas: se vuelven a tender
      for (const r of this.rearms) r.t -= dt;
      for (const r of this.rearms) if (r.t <= 0 && !r.a.dead && !r.b.dead) this.addFence(r.a, r.b);
      this.rearms = this.rearms.filter((r) => r.t > 0 && !r.a.dead && !r.b.dead);
    }
    if (!this.links.length) return;
    const p = this.player;
    const dashing = p.alive && p.dashMoved;
    const keep = [];
    for (const L of this.links) {
      const { a, b } = L;
      if (a.dead || b.dead) { // uno murió: en una Yunta, el otro se suelta con furia
        const s = a.dead ? b : a;
        if (L.pair && !s.dead) {
          s.partner = null; s.rage = 3;
          if (!this.demo) this.fx.spark(s.x, s.y, { count: 8, color: HILO_COLOR, speed: 220, life: 0.3 });
        }
        if (L.onEnd) L.onEnd();
        continue;
      }
      if (a.spawnT > 0 || b.spawnT > 0) { keep.push(L); continue; }
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      if (L.maxLen && d > L.maxLen) { // demasiado estirado: se rompe
        if (!this.demo) this.fx.spark((a.x + b.x) / 2, (a.y + b.y) / 2, { count: 6, color: HILO_COLOR, speed: 200, life: 0.3 });
        if (L.onEnd) L.onEnd();
        continue;
      }
      // tensión: si se alejan más del largo máximo, se arrastran el uno al otro
      if (!L.noTension && d > LINK_MAX) {
        const k = ((d - LINK_MAX) * Math.min(1, 8 * dt) * 0.5) / d;
        a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k;
      }
      if (dashing && (segsIntersect(p.dashPX, p.dashPY, p.x, p.y, a.x, a.y, b.x, b.y) || distSeg2(p.x, p.y, a.x, a.y, b.x, b.y) < (p.r + 6) ** 2)) {
        this.cutLink(L);
        if (L.onEnd) L.onEnd();
        continue;
      }
      if (p.alive && !this.demo && distSeg2(p.x, p.y, a.x, a.y, b.x, b.y) < (p.r * 0.7 + 2) ** 2) this.hurtPlayer(LINK_DMG);
      keep.push(L);
    }
    this.links = keep;
  }

  cutLink(L) {
    const { a, b } = L;
    for (const e of [a, b]) {
      if (e.isBoss) { if (e.onCut) e.onCut(L, this); continue; } // los jefes no se desprograman (algunos reaccionan al corte)
      e.partner = null; e.stunT = e.isModule ? 2.2 : LINK_STUN; e.vx = e.vy = 0; e.hitFlash = 1; // módulo de la Colmena: más tiempo (y ×1,5 de daño)
    }
    this.score += 50;
    this.stats.cuts++;
    if (this.demo) return;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const cut = this.player.cutter; // Filo Cortante: cada corte lanza una descarga que daña alrededor
    if (cut) {
      const dmg = 22 * cut * this.player.dmgMult;
      for (const e of this.enemies.slice()) {
        if (!e.active || dist2(e.x, e.y, mx, my) > (150 + e.r) ** 2) continue;
        this.damageEnemy(e, dmg, { color: HILO_COLOR, kx: e.x - mx, ky: e.y - my, knock: 1.5 });
      }
      this.fx.ring(mx, my, { radius: 150, color: HILO_COLOR, width: 4, life: 0.35 });
    }
    this.fx.beam(a.x, a.y, b.x, b.y, HILO_COLOR, 5, 0.25);
    this.fx.ring(mx, my, { radius: 70, color: HILO_COLOR, width: 3, life: 0.3 });
    this.fx.spark(mx, my, { count: 14, color: HILO_COLOR, speed: 300, life: 0.4 });
    this.fx.text(mx, my - 22, 'CORTE', { color: HILO_COLOR, size: 14, crit: true, life: 0.9 });
    this.audio.zap();
  }

  drawLinks(c, t) {
    for (const { a, b } of this.links) {
      if (a.dead || b.dead) continue;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
      if (a.spawnT <= 0 && b.spawnT <= 0) {
        c.globalAlpha = 0.9;
        glowStroke(c, HILO_COLOR, 2.2, 0.4);
        c.globalAlpha = 1;
        for (let i = 0; i < 3; i++) { // pulsos que viajan por el hilo: está activo
          const k = (t * 0.9 + i / 3) % 1;
          c.beginPath(); c.arc(lerp(a.x, b.x, k), lerp(a.y, b.y, k), 2.2, 0, TAU);
          c.fillStyle = '#ffffff'; c.fill();
        }
      } else { // aún aparecen: hilo tenue y discontinuo, no daña
        c.setLineDash([6, 8]); c.globalAlpha = 0.25;
        c.strokeStyle = HILO_COLOR; c.lineWidth = 1; c.stroke();
        c.setLineDash([]); c.globalAlpha = 1;
      }
    }
  }

  // Francotirador: rayo instantáneo en la dirección bloqueada
  sniperFire(e) {
    const a = e.aimAng, L = 2000;
    const x1 = e.x + Math.cos(a) * e.r * 2, y1 = e.y + Math.sin(a) * e.r * 2;
    const x2 = e.x + Math.cos(a) * L, y2 = e.y + Math.sin(a) * L;
    this.fx.beam(x1, y1, x2, y2, '#ff3355', 7, 0.3);
    this.fx.spark(x1, y1, { count: 8, angle: a, spread: 0.5, speed: 420, color: '#ff8095', life: 0.3 });
    this.audio.laserFire();
    e.vx -= Math.cos(a) * 150; e.vy -= Math.sin(a) * 150;
    const p = this.player;
    if (p.alive && distSeg2(p.x, p.y, x1, y1, x2, y2) < (p.r * 0.6 + 6) ** 2) this.hurtPlayer(22);
  }

  // Detonador: explosión que daña al jugador y destruye a los enemigos cercanos
  detonate(e) {
    if (e.dead) return;
    e.dead = true;
    this.fx.explosion(e.x, e.y, '#ff7a00', 1.3);
    this.fx.ring(e.x, e.y, { r0: 10, radius: KAMI_R, color: '#ffd27a', width: 5, life: 0.35 });
    this.addWarp(e.x, e.y, KAMI_R * 2, 60);
    this.audio.explode(1.1);
    if (e.byPlayer) { this.dropGems(e.x, e.y, e.xp); this.registerKill(e); }
    const p = this.player;
    if (p.alive && dist2(p.x, p.y, e.x, e.y) < (KAMI_R + p.r * 0.5) ** 2) this.hurtPlayer(25);
    for (const o of this.enemies.slice()) {
      if (o === e || !o.active) continue;
      if (dist2(o.x, o.y, e.x, e.y) < (KAMI_R + o.r) ** 2) {
        this.damageEnemy(o, 150, { kx: o.x - e.x, ky: o.y - e.y, knock: 3, color: '#ffb000' });
      }
    }
  }

  // ---- Gemelos Binarios: rayo eléctrico que los une ----
  twinPair() {
    const g = this.bossGroup;
    if (!g || !g.twins) return null;
    const [a, b] = g.members;
    if (a.dead || b.dead || a.dying > 0 || b.dying > 0) return null;
    return [a, b];
  }

  updateTwinBeam() {
    const pair = this.twinPair();
    if (!pair) return;
    const [a, b] = pair;
    if (a.spawnT > 0 || b.spawnT > 0) return;
    // Apagado mientras se recolocan para la Tenaza o el Rayo giratorio (se dibuja como vista previa)
    if (!a.beamLive || !b.beamLive) return;
    const p = this.player;
    if (p.alive && distSeg2(p.x, p.y, a.x, a.y, b.x, b.y) < (p.r * 0.6 + 9) ** 2) this.hurtPlayer(16);
    // También daña a los enemigos normales (p. ej. llevar Detonadores al rayo)
    for (const e of this.enemies) {
      if (!e.active || e.isBoss || this.time - (e.beamHitT ?? -9) < TWIN_BEAM_TICK) continue;
      if (distSeg2(e.x, e.y, a.x, a.y, b.x, b.y) < (e.r + 9) ** 2) {
        e.beamHitT = this.time;
        this.damageEnemy(e, TWIN_BEAM_ENEMY_DMG * this.hpMult, { color: '#bffcff' });
      }
    }
    if (Math.random() < 0.5) {
      const k = Math.random();
      this.fx.spark(lerp(a.x, b.x, k), lerp(a.y, b.y, k), { count: 1, color: Math.random() < 0.5 ? '#00f0ff' : '#ff2bd6', speed: 160, life: 0.3 });
    }
  }

  drawTwinBeam(c) {
    const pair = this.twinPair();
    if (!pair) return;
    const [a, b] = pair;
    const k = Math.min(1 - a.spawnT / a.spawnMax, 1 - b.spawnT / b.spawnMax);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    // Rayo apagado (se recolocan): línea discontinua tenue que anticipa dónde estará
    if (!a.beamLive || !b.beamLive) {
      c.globalAlpha = 0.35 * k;
      c.setLineDash([10, 12]);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
      c.strokeStyle = '#bffcff'; c.lineWidth = 2; c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
      return;
    }
    // Resonancia: el rayo parpadea en blanco antes de latir y marca el hueco por el que pasar
    if (a.pulseTele > 0) {
      const blink = 0.5 + 0.5 * Math.sin(this.time * 40);
      c.globalAlpha = 0.4 + 0.5 * blink;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
      glowStroke(c, '#ffffff', 7, 0.3);
      const gx = a.x + dx * a.pulseGapK, gy = a.y + dy * a.pulseGapK, ux = dx / len, uy = dy / len, G = 120;
      c.globalAlpha = 0.9;
      for (const s of [-1, 1]) {
        const ex = gx + ux * G * s, ey = gy + uy * G * s;
        c.beginPath(); c.moveTo(ex + nx * 40, ey + ny * 40); c.lineTo(ex - nx * 40, ey - ny * 40);
        glowStroke(c, '#7dff5a', 3);
      }
      c.globalAlpha = 1;
    }
    const seg = Math.max(4, Math.floor(len / 28));
    for (let pass = 0; pass < 2; pass++) {
      c.beginPath();
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, off = i === 0 || i === seg ? 0 : rand(-12, 12);
        const x = a.x + dx * t + nx * off, y = a.y + dy * t + ny * off;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.globalAlpha = k * (a.spawnT > 0 || b.spawnT > 0 ? 0.35 : 1);
      glowStroke(c, pass ? '#ff2bd6' : '#00f0ff', pass ? 1.5 : 3, 0.35);
    }
    c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke();
    c.globalAlpha = 1;
  }

  updateEnemyBullets(dt) {
    const p = this.player;
    for (const b of this.enemyBullets) {
      if (b.dead) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.y < -20 || b.x > ARENA.w + 20 || b.y > ARENA.h + 20) { b.dead = true; continue; }
      if (p.alive && !this.demo && dist2(b.x, b.y, p.x, p.y) < (b.r + p.r * 0.6) ** 2) {
        if (p.dashT > 0 || p.inv > 0) continue; // el dash atraviesa las balas
        b.dead = true;
        this.hurtPlayer(b.dmg);
      }
    }
    this.enemyBullets = this.enemyBullets.filter((b) => !b.dead);
  }

  // ===================== Jefe =====================
  spawnBoss() {
    const p = this.player;
    // Aparece a ~560 unidades del jugador, hacia el lado con más espacio
    const toC = Math.hypot(ARENA.w / 2 - p.x, ARENA.h / 2 - p.y) > 50
      ? Math.atan2(ARENA.h / 2 - p.y, ARENA.w / 2 - p.x) : rand(TAU);
    const x = clamp(p.x + Math.cos(toC) * 560, 120, ARENA.w - 120);
    const y = clamp(p.y + Math.sin(toC) * 560, 120, ARENA.h - 120);
    const kind = this.bossKind(), lvl = 1; // sin MK-n: cada jefe aparece una vez por mundo
    const { members, name, extra = [], extraHp = 0 } = BOSS_BUILDERS[kind](x, y, lvl, toC);
    // Vida de los jefes según el mundo (world.bossHp; en los Gemelos es la de cada uno)
    const hp = this.world.bossHp && this.world.bossHp[kind];
    if (hp) for (const m of members) m.maxHp = m.hp = hp;
    this.bossGroup = { name, kind, members, twins: members.length === 2, firstDeathT: null, maxHp: members.reduce((s, m) => s + m.maxHp, 0) + extraHp };
    for (const m of members) {
      this.enemies.push(m);
      this.addWarp(m.x, m.y, 600, -80);
      this.fx.ring(m.x, m.y, { radius: 400, color: m.color, width: 6, life: 1.2 });
    }
    for (const m of extra) this.enemies.push(m);
    this.addShake(0.6);
    // Alerta + música de jefe (más rápida, grave e intensa) mientras siga vivo
    this.audio.bossAlert();
    if (!this.demo) this.music('boss');
  }

  // Jefe de cada oleada según el mundo (Mundo 1: 3 Hipernúcleo · 7 Gemelos · 11 Cartógrafo). Sin jefe: undefined.
  bossKind(wave = this.wave) { return this.world.bosses[wave]; }

  // Música del modo ('normal' | 'boss') según el tema del mundo; null = silencio
  music(mode) { this.audio.setMusic(mode && (this.theme.music[mode] || mode)); }

  startBossDeath(b) {
    if (b.dying > 0) return;
    b.hp = 0;
    const g = this.bossGroup;
    const others = g ? g.members.filter((m) => m !== b && !m.dead && m.dying <= 0) : [];
    const last = others.length === 0;
    b.dying = last ? 2.2 : 1.2;
    b.boomT = 0;
    this.slowT = last ? 1.4 : 0.6;
    this.addShake(0.6);
    if (last) {
      for (const m of b.modules || []) { if (!m.dead) { m.dead = true; this.fx.explosion(m.x, m.y, m.color, 0.8); } } // los módulos caen con el núcleo
      this.audio.bossDie();
      // las balas enemigas se desintegran
      for (const eb of this.enemyBullets) this.fx.spark(eb.x, eb.y, { count: 2, color: eb.color, speed: 120, life: 0.4 });
      this.enemyBullets = [];
    } else this.audio.explode(1.5);
  }

  updateBossDeath(b, dt) {
    b.dying -= dt;
    b.angle += dt * 6;
    b.boomT -= dt;
    if (b.boomT <= 0) {
      b.boomT = 0.11;
      const a = rand(TAU), d = rand(b.r * 1.1);
      const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
      this.fx.explosion(x, y, Math.random() < 0.5 ? b.color : '#ffb000', rand(0.6, 1.2));
      this.audio.explode(0.7);
    }
    if (b.dying > 0) return;

    b.dead = true;
    this.fx.explosion(b.x, b.y, b.color, 3);
    this.fx.explosion(b.x, b.y, '#ffffff', 2);
    this.addWarp(b.x, b.y, 900, 140);
    this.audio.explode(2);
    this.dropGems(b.x, b.y, b.xp);
    this.registerKill(b);

    const g = this.bossGroup;
    const members = g ? g.members : [b];
    const standing = members.filter((m) => !m.dead && m.dying <= 0);
    const pending = members.filter((m) => !m.dead && m.dying > 0);
    if (g && g.firstDeathT === null) g.firstDeathT = this.time;
    if (standing.length) {
      // Gemelos: el superviviente entra en modo furia
      for (const m of standing) if (m.enrage) m.enrage(this);
      if (!this.demo) this.ui.banner('¡MODO FURIA!', 'EL SUPERVIVIENTE ACELERA Y HEREDA UN ATAQUE DE SU GEMELO', 'warn');
      this.audio.fury();
      this.addShake(0.4);
      return;
    }
    if (pending.length) return; // el otro gemelo sigue explotando

    // Encuentro terminado
    this.hitStop = 0.3;
    this.addShake(1.1);
    this.fx.ring(b.x, b.y, { radius: 900, color: '#ffb000', width: 8, life: 1.2 });
    for (let i = 0; i < 3; i++) this.gems.push({ x: b.x, y: b.y, vx: rand(-200, 200), vy: rand(-200, 200), val: 0, heal: 25, pull: false, pt: 0, t: 0 });
    // la onda de choque destruye a los enemigos menores
    for (const e of this.enemies) if (e.active && !e.isBoss && !e.def.big) this.killEnemy(e);
    const total = members.reduce((s, m) => s + m.score, 0);
    const sync = g && g.twins && this.time - g.firstDeathT < 4;
    if (sync) {
      const bonus = 4000 * members[0].level;
      this.score += bonus;
      if (!this.demo) this.ui.banner('SINCRONÍA PERFECTA', `+${(total + bonus).toLocaleString('es-ES')} PUNTOS · ¡GEMELOS ELIMINADOS A LA VEZ!`, 'gold');
    } else if (!this.demo) {
      this.ui.banner('JEFE DERROTADO', `+${total.toLocaleString('es-ES')} PUNTOS · ¡SIGUE SOBREVIVIENDO!`, 'gold');
    }
    this.bossGroup = null;
    const kind = g ? g.kind : null;
    // Último jefe del mundo: victoria (sin oleada siguiente ni reroll)
    if (!this.demo && this.wave >= this.world.lastWave) { this.unlockBossShip(kind); this.winWorld(); return; }
    this.player.rerolls++; // recompensa: +1 reroll por jefe derrotado
    if (!this.demo) {
      this.music('normal');
      this.fx.text(this.player.x, this.player.y - 60, '+1 REROLL', { color: '#ffe600', size: 16, crit: true, life: 1.6, vy: -30 });
    }
    this.unlockBossShip(kind);
    this.startWave(this.wave + 1, 4.5);
  }

  // Desbloqueo por jefe: lo dice la ficha del jefe en el mundo (world.bossInfo[kind].ship)
  // Mundo 1: Hipernúcleo -> TITÁN · Gemelos Binarios -> TECNOMANTE (el Cartógrafo desbloquea el Mundo 2)
  unlockBossShip(kind) {
    const ship = kind && this.world.bossInfo?.[kind]?.ship;
    if (ship) this.unlockShip(ship);
  }

  // ===================== Oleadas =====================
  // Todo sale de la configuración del mundo (worlds.js): mezcla base, un enemigo nuevo por oleada,
  // jefes con su escolta, tipos de oleada y curva de ritmo / tope.
  isBossWave(n) { return n in this.world.bosses; }

  waveDef(n) {
    const W = this.world;
    const mix = { ...W.baseMix, ...(n === 1 ? W.firstWaveMix : null) };
    let intro = null;
    for (const [w, type, weight] of W.newTypes) {
      if (n < w) continue;
      mix[type] = weight * (n === w ? W.introBoost : 1); // el recién llegado aparece más a menudo
      if (n === w) intro = type;
    }
    // Veteranos: especiales del mundo anterior que vuelven a partir de una oleada (sin presentación, ya los conoces)
    if (W.veterans && n >= W.veterans.from) Object.assign(mix, W.veterans.mix);
    if (this.isBossWave(n)) {
      const escort = W.bossEscort[this.bossKind(n)];
      return { boss: true, mix: { ...escort }, max: W.bossEscortMax, intro: null }; // ritmo: world.escortRate
    }
    // Oleadas cortas con forma de pico + respiro (ver updateWaves). Los ritmos van ×WAVE_RATE_COMP
    // para generar ~el mismo número de enemigos (y de XP) que con oleadas de 45 s.
    const c = WAVE_RATE_COMP;
    const F = W.fixedWaves[n];
    if (F) {
      const fc = F.comp === false ? 1 : c;
      return { kind: 'assault', dur: F.dur, rate0: F.rate0 * fc, rate1: F.rate1 * fc, mix, max: F.max, intro };
    }
    const S = W.scaling;
    const k = n - S.from;
    const late = Math.max(0, n - S.lateFrom); // al final del mundo, algo más de densidad
    // Tipo de oleada: cambia la mezcla, la duración, el ritmo y el pico (world.waveKinds)
    const kind = this.waveKind(n), K = W.waveKinds[kind];
    let kmix = mix;
    if (K.mix) {
      kmix = {};
      for (const [type, w] of Object.entries(K.mix)) if (type in mix) kmix[type] = w;
      if (intro) kmix[intro] = mix[intro]; // el recién llegado siempre aparece (con su peso de estreno)
    }
    return {
      kind, dur: K.dur, mix: kmix, intro, fallback: K.fallback, xpMult: K.xpMult,
      rate0: (S.rate0[0] + k * S.rate0[1]) * c * K.rate,
      rate1: (S.rate1[0] + k * S.rate1[1] + late * S.rate1[2]) * c * K.rate,
      max: Math.min(S.maxCap, Math.round((S.max[0] + k * S.max[1] + late * S.max[2]) * K.max)),
    };
  }

  // Cada acto (las oleadas normales entre dos jefes) baraja una bolsa con todos los tipos de oleada:
  // nunca se repite tipo dentro de un acto y el orden cambia en cada partida.
  // Antes de world.kindsFrom: siempre Asalto (aprendizaje).
  waveKind(n) {
    const W = this.world;
    if (n < W.kindsFrom || this.isBossWave(n)) return 'assault';
    // inicio del acto: la oleada siguiente al último jefe anterior (o kindsFrom)
    let base = W.kindsFrom;
    for (const b of Object.keys(W.bosses).map(Number)) if (b < n && b + 1 > base) base = b + 1;
    this.wavePlan ||= {};
    if (!this.wavePlan[base]) {
      const bag = Object.keys(W.waveKinds).filter((k) => (W.waveKinds[k].from || 0) <= base);
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      this.wavePlan[base] = bag;
    }
    const bag = this.wavePlan[base];
    return bag[(n - base) % bag.length];
  }

  // Límite de enemigos especiales vivos a la vez: [base, +1 cada N oleadas] según el mundo
  typeCap(type) {
    const cap = this.world.typeCaps[type];
    if (!cap) return Infinity;
    return cap[0] + (cap[1] ? Math.floor(this.wave / cap[1]) : 0);
  }

  // Multiplicador de vida de los enemigos normales en la oleada n
  hpMultFor(n) { return Math.pow(this.world.hpGrowth, n - 1); }

  pickSpawnType(mix, fallback = 'fast') {
    const type = weightedPick(mix);
    const cap = this.typeCap(type);
    if (cap === Infinity) return type;
    let n = 0;
    if (type === 'yunta') n = this.pairCount();
    else for (const e of this.enemies) if (e.type === type && !e.dead && !e.gen) n++;
    if (n < cap) return type;
    return Array.isArray(fallback) ? fallback[Math.floor(Math.random() * fallback.length)] : fallback;
  }

  // Purga antes del jefe: una onda desde el jugador destruye a todos los enemigos y sus balas.
  // Se siente como recompensa: sueltan sus gemas y el imán las atrae todas. Sin divisiones,
  // sin mechas de Detonador y sin sumar combo (evita el spam de sonidos de combo).
  purgeForBoss() {
    const p = this.player;
    let killed = 0;
    for (const e of this.enemies) {
      if (e.dead || e.isBoss) continue;
      e.dead = true;
      if (!e.active) continue; // los que aún estaban apareciendo se desvanecen sin premio
      killed++;
      this.fx.explosion(e.x, e.y, e.color, Math.min(1, e.r / 26));
      this.dropGems(e.x, e.y, e.xp + (e.loot || 0));
      this.stats.kills++;
      this.score += Math.round(e.score * this.mult);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    for (const eb of this.enemyBullets) this.fx.spark(eb.x, eb.y, { count: 2, color: eb.color, speed: 120, life: 0.4 });
    this.enemyBullets = [];
    for (const gm of this.gems) gm.pull = true;
    this.fx.ring(p.x, p.y, { radius: 1400, color: '#ffffff', width: 8, life: 1.1 });
    this.fx.ring(p.x, p.y, { radius: 900, color: '#ff2b5e', width: 4, life: 0.9 });
    this.addWarp(p.x, p.y, 1200, 120);
    this.addShake(0.5);
    this.slowT = Math.max(this.slowT || 0, 0.5);
    this.audio.explode(2);
    if (killed) this.fx.text(p.x, p.y - 70, 'ARENA PURGADA', { color: '#ffffff', size: 18, crit: true, life: 1.6, vy: -25 });
  }

  // Pico de la oleada: aviso + enjambre garantizado; después llega el respiro (WAVE_LULL)
  startSurge() {
    this.surged = true;
    const wall = this.world.waveKinds[this.wd.kind].wall;
    if (wall) this.spawnWall(wall); else this.spawnSwarm();
    this.swarmT = Math.max(this.swarmT, 6);
    if (this.demo) return;
    const p = this.player;
    this.fx.text(p.x, p.y - 70, wall ? wall.text : '¡OLEADA MÁXIMA!', { color: '#ff2b5e', size: 18, crit: true, life: 1.4, vy: -30 });
    this.fx.ring(p.x, p.y, { r0: 700, radius: 120, color: '#ff2b5e', width: 3, life: 0.6 });
    this.audio.telegraph();
    this.addShake(0.2);
  }

  // Fase del encuentro con el jefe (1-3) según la vida total del grupo; un Gemelo en furia = fase 3
  bossPhase() {
    const g = this.bossGroup;
    if (!g) return 1;
    let hp = 0, max = 0;
    for (const m of g.members) {
      if (m.fury) return 3;
      hp += m.dead || m.dying > 0 ? 0 : Math.max(0, m.hp);
      max += m.maxHp;
    }
    const f = max ? hp / max : 1;
    return f > 0.66 ? 1 : f > 0.33 ? 2 : 3;
  }

  startWave(n, breakT) {
    if (this.demo && n > 2) n = 1;
    this.wave = n;
    this.wd = this.waveDef(n);
    this.waveT = 0;
    this.breakT = breakT ?? (n === 1 ? 1 : WAVE_BREAK);
    this.surged = false;
    // Vida de los enemigos: escalado exponencial suave (antes lineal +22 %/oleada).
    // Oleadas 1-4 casi idénticas; a partir de la 7 acompaña al poder multiplicativo del jugador.
    this.hpMult = this.hpMultFor(n);
    this.bossSpawnT = this.wd.boss ? BOSS_ENTRY_DELAY : 0;
    this.bossLullT = 0;
    this.introType = this.wd.intro;
    if (this.demo || this.state !== 'playing') return;
    this.fx.ring(this.player.x, this.player.y, { radius: 300, color: this.theme.accent, width: 3, life: 0.8 });
    const delay = breakT ? 2600 : 0;
    const info = this.wd.intro && NEW_INFO[this.wd.intro];
    const runId = this.runId;
    const later = (ms, fn) => setTimeout(() => { if (this.runId === runId && (this.state === 'playing' || this.state === 'levelup')) fn(); }, ms);
    if (this.wd.boss) {
      this.purgeForBoss();
      const kind = this.bossKind(n);
      later(delay, () => {
        this.ui.banner('⚠ ALERTA ⚠', this.world.bossInfo[kind].alert, 'warn');
        this.audio.bossWarn();
      });
      if (info) later(delay + 3000, () => this.ui.banner(`NUEVA AMENAZA: ${info[0]}`, info[1], 'warn'));
    } else if (n > 1) {
      const K = this.world.waveKinds[this.wd.kind];
      const title = n >= this.world.kindsFrom ? `OLEADA ${n} · ${K.name}` : `OLEADA ${n}`;
      later(delay, () => {
        const vet = this.world.veterans && n === this.world.veterans.from;
        if (info) this.ui.banner(title, `NUEVA AMENAZA: ${info[0]} · ${info[1]}`, 'warn');
        else if (vet) this.ui.banner(this.world.veterans.title, this.world.veterans.hint, 'warn');
        else this.ui.banner(title, K.hint, this.wd.kind === 'assault' ? undefined : 'warn');
      });
    }
  }

  updateWaves(dt) {
    if (this.breakT > 0) { this.breakT -= dt; return; }
    const wd = this.wd;
    this.waveT += dt;
    if (wd.boss && !this.bossGroup && this.bossSpawnT > 0) {
      this.bossSpawnT -= dt;
      if (this.bossSpawnT <= 0) this.spawnBoss();
    }
    // Respiro en cada cambio de fase del encuentro (vida del grupo o furia de un Gemelo)
    const bossPhase = wd.boss ? this.bossPhase() : 0;
    if (this.bossGroup) {
      const g = this.bossGroup;
      if (g.phaseSig !== undefined && bossPhase !== g.phaseSig) this.bossLullT = BOSS_LULL;
      g.phaseSig = bossPhase;
    }
    if (this.bossLullT > 0) { this.bossLullT -= dt; return; }
    // Presentación del enemigo nuevo de esta oleada
    if (this.introType && this.waveT > 1.5) {
      const type = this.introType;
      this.introType = null;
      // la oleada 1 no muestra banner de oleada: el estreno de la primera amenaza se anuncia aquí
      if (this.wave === 1 && !this.demo && NEW_INFO[type]) this.ui.banner(`NUEVA AMENAZA: ${NEW_INFO[type][0]}`, NEW_INFO[type][1], 'warn');
      const n = type === 'support' || type === 'vortex' ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const [x, y] = this.spawnPos(type === 'kamikaze' || type === 'phase' ? 380 : 450);
        const e = this.spawnEnemy(type, x, y);
        if (!this.demo) this.fx.text(x, y - 40, NEW_INFO[type][0], { color: e.color, size: 13, life: 2.2, vy: -20 });
      }
    }
    // Oleada de jefe: sin escolta hasta que el jefe aparece y crece con sus fases.
    // Oleada normal: subida → pico → respiro.
    let rate, lull = false;
    if (wd.boss) {
      const er = this.world.escortRate;
      rate = this.bossGroup ? (er[this.bossGroup.kind] || er.default)[bossPhase] : 0;
    }
    else {
      const surgeT = wd.dur * WAVE_SURGE_AT, lullT = wd.dur - WAVE_LULL;
      if (this.waveT >= lullT) { rate = 0; lull = true; }
      else if (this.waveT >= surgeT) {
        rate = wd.rate1 * WAVE_SURGE_MULT;
        if (!this.surged) this.startSurge();
      } else rate = lerp(wd.rate0, wd.rate1, this.waveT / surgeT);
    }
    this.spawnAcc += rate * dt;
    // escolta por fase del jefe (world.bossEscortPhases), si la hay
    const phaseMix = wd.boss && this.bossGroup && this.world.bossEscortPhases?.[this.bossGroup.kind]?.[bossPhase];
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.enemies.length < wd.max) {
        const [x, y] = this.spawnPos();
        this.spawnEnemy(this.pickSpawnType(phaseMix || wd.mix, wd.fallback), x, y);
      }
    }
    const K = !wd.boss && this.world.waveKinds[wd.kind];
    if (!lull) this.swarmT -= dt;
    if (this.swarmT <= 0) {
      const every = (K && K.swarmEvery) || [9, 14];
      this.swarmT = rand(every[0], every[1]);
      if (wd.boss ? (this.bossGroup && bossPhase >= 2 && Math.random() < 0.4) : !K.noSwarms) this.spawnSwarm();
    }
    if (!wd.boss && this.waveT >= wd.dur) this.startWave(this.wave + 1);
  }

  // ===================== Gemas y nivel =====================
  updateGems(dt) {
    const p = this.player;
    const m2 = p.magnet * p.magnet;
    for (const g of this.gems) {
      g.t += dt;
      const dx = p.x - g.x, dy = p.y - g.y, d2 = dx * dx + dy * dy;
      if (p.alive && !g.pull && d2 < m2) g.pull = true;
      if (g.pull && p.alive) {
        g.pt += dt;
        const d = Math.sqrt(d2) || 1;
        const s = Math.min(1100, 260 + g.pt * 1500);
        g.vx = (dx / d) * s; g.vy = (dy / d) * s;
      } else {
        const k = Math.exp(-4 * dt);
        g.vx *= k; g.vy *= k;
      }
      g.x += g.vx * dt; g.y += g.vy * dt;
      if (p.alive && d2 < (p.r + 10) ** 2) { g.dead = true; this.collectGem(g); }
    }
    this.gems = this.gems.filter((g) => !g.dead);
  }

  collectGem(g) {
    const p = this.player;
    if (g.heal) {
      p.hp = Math.min(p.maxHp, p.hp + g.heal);
      this.audio.heal();
      this.fx.text(p.x, p.y - 28, '+' + g.heal, { color: '#39ff14', size: 18, crit: true });
      this.fx.ring(p.x, p.y, { radius: 50, color: '#39ff14', width: 3, life: 0.35 });
      return;
    }
    this.audio.pickup(this.pickStep++);
    this.pickT = 0.6;
    this.fx.spark(g.x, g.y, { count: 3, color: this.gemColor(g.val), speed: 120, life: 0.25 });
    this.score += g.val * 2;
    p.xp += g.val * p.xpMult;
    this.addUlt(g.val * ULT_PER_XP);
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = xpFor(p.level);
      this.pendingLevels++;
    }
    if (this.pendingLevels > 0 && (this.state === 'playing' || this.demo)) this.openLevelUp();
  }

  // Gemas en tonos dorados: ningún enemigo usa este color, así no se confunden
  gemColor(v) { return v >= 5 ? '#fff2b3' : v >= 3 ? '#ffc400' : '#ffe45c'; }

  openLevelUp() {
    const p = this.player;
    if (this.demo) {
      while (this.pendingLevels > 0) { applyUpgrade(p, rollChoices(p, 3, this.worldId)[0], this); this.pendingLevels--; }
      return;
    }
    this.state = 'levelup';
    this.audio.levelUp();
    this.audio.duck(true);
    this.fx.ring(p.x, p.y, { radius: 200, color: '#ffe600', width: 5, life: 0.6 });
    const choices = rollChoices(p, 3, this.worldId);
    this.luLevel = p.level - this.pendingLevels + 1;
    this.luPick = (u) => {
      applyUpgrade(p, u, this);
      this.audio.select();
      this.pendingLevels--;
      this.ui.renderUpgradeIcons(p);
      if (this.pendingLevels > 0) { this.openLevelUp(); return; }
      this.ui.showScreen(null);
      this.state = 'playing';
      this.audio.duck(false);
      // Nova de subida de nivel: aleja a los enemigos cercanos
      p.inv = Math.max(p.inv, 0.5);
      this.fx.ring(p.x, p.y, { radius: 260, color: '#ffe600', width: 6, life: 0.5 });
      this.fx.spark(p.x, p.y, { count: 30, color: '#ffe600', speed: 500, life: 0.5 });
      this.addWarp(p.x, p.y, 320, 60);
      this.addShake(0.25);
      for (const e of this.enemies) {
        if (!e.active || e.isBoss) continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d < 260) { e.vx += (dx / d) * 700 / e.def.mass; e.vy += (dy / d) * 700 / e.def.mass; }
      }
    };
    this.ui.showLevelUp(choices, p, this.luPick, this.luLevel);
  }

  // Reroll: vuelve a sortear las 3 cartas (2 por partida, +1 por jefe derrotado)
  rerollLevelUp() {
    const p = this.player;
    if (this.state !== 'levelup' || !this.ui.cardsReady || p.rerolls <= 0) return;
    p.rerolls--;
    this.audio.select();
    this.ui.showLevelUp(rollChoices(p, 3, this.worldId), p, this.luPick, this.luLevel);
  }

  // ===================== Render =====================
  render() {
    const c = this.ctx, z = this.zoom, t = this.time;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = this.theme.bg;
    c.fillRect(0, 0, this.vw, this.vh);

    this.drawStars(c);

    c.save();
    c.translate(this.vw / 2 + this.shakeX, this.vh / 2 + this.shakeY);
    c.rotate(this.shakeR);
    c.scale(z, z);
    c.translate(-this.cam.x, -this.cam.y);

    this.drawGrid(c);
    c.globalCompositeOperation = 'lighter';
    this.drawArena(c, t);
    for (const e of this.enemies) if (e.drawGround) e.drawGround(c, t); // suelo de los jefes (tinta del Cartógrafo)
    this.drawGems(c, t);
    this.drawTrail(c, t);
    this.drawTwinBeam(c);
    this.drawLinks(c, t);
    for (const e of this.enemies) e.draw(c, t);
    this.drawBlade(c, t);
    this.drawEnemyBullets(c, t);
    this.drawBullets(c);
    this.drawMissiles(c);
    this.drawLaser(c, t);
    this.drawPlayer(c, t);
    this.fx.draw(c);
    c.restore();

    c.globalCompositeOperation = 'source-over';
    this.drawBossIndicator(c, t);
  }

  drawStars(c) {
    const W = this.vw, H = this.vh;
    for (const s of this.stars) {
      let x = (s.x * W * 1.5 - this.cam.x * s.z * this.zoom) % W; if (x < 0) x += W;
      let y = (s.y * H * 1.5 - this.cam.y * s.z * this.zoom) % H; if (y < 0) y += H;
      c.globalAlpha = 0.25 + s.z;
      c.fillStyle = this.theme.stars[s.k];
      c.fillRect(x, y, s.s, s.s);
    }
    c.globalAlpha = 1;
  }

  // Rejilla que se deforma con las explosiones (estilo arcade vectorial)
  drawGrid(c) {
    const z = this.zoom, sp = 64, step = 32;
    const hw = this.vw / 2 / z + sp, hh = this.vh / 2 / z + sp;
    const x0 = Math.max(0, Math.floor((this.cam.x - hw) / sp) * sp), x1 = Math.min(ARENA.w, this.cam.x + hw);
    const y0 = Math.max(0, Math.floor((this.cam.y - hh) / sp) * sp), y1 = Math.min(ARENA.h, this.cam.y + hh);
    const warps = this.warps;
    const p = this.player;
    const out = [0, 0];
    const disp = (x, y) => {
      let dx = 0, dy = 0;
      for (const w of warps) {
        const ex = x - w.x, ey = y - w.y, d2 = ex * ex + ey * ey;
        if (d2 < w.r * w.r && d2 > 1) {
          const d = Math.sqrt(d2), f = 1 - d / w.r;
          const k = 1 - w.life / w.max;
          const amt = w.s * f * f * Math.sin(k * Math.PI) * 1.2;
          dx += (ex / d) * amt; dy += (ey / d) * amt;
        }
      }
      if (p.alive) {
        const ex = x - p.x, ey = y - p.y, d2 = ex * ex + ey * ey;
        if (d2 < 140 * 140 && d2 > 1) { const d = Math.sqrt(d2), f = 1 - d / 140; dx -= (ex / d) * f * f * 14; dy -= (ey / d) * f * f * 14; }
      }
      out[0] = x + dx; out[1] = y + dy;
      return out;
    };
    const minor = new Path2D(), major = new Path2D();
    for (let x = x0; x <= x1; x += sp) {
      const path = (Math.round(x / sp) % 4 === 0) ? major : minor;
      for (let y = y0; y <= y1 + 0.1; y += step) {
        const yy = Math.min(y, y1);
        disp(x, yy);
        if (y === y0) path.moveTo(out[0], out[1]); else path.lineTo(out[0], out[1]);
      }
    }
    for (let y = y0; y <= y1; y += sp) {
      const path = (Math.round(y / sp) % 4 === 0) ? major : minor;
      for (let x = x0; x <= x1 + 0.1; x += step) {
        const xx = Math.min(x, x1);
        disp(xx, y);
        if (x === x0) path.moveTo(out[0], out[1]); else path.lineTo(out[0], out[1]);
      }
    }
    c.lineWidth = 1;
    c.strokeStyle = this.theme.gridMinor;
    c.stroke(minor);
    c.strokeStyle = this.theme.gridMajor;
    c.lineWidth = 1.5;
    c.stroke(major);
  }

  drawArena(c, t) {
    const pulse = 0.7 + 0.3 * Math.sin(t * 2);
    c.globalAlpha = pulse;
    c.beginPath(); c.rect(0, 0, ARENA.w, ARENA.h);
    glowStroke(c, this.theme.arenaEdge, 3, 0.3);
    c.globalAlpha = 1;
    const L = 60;
    c.beginPath();
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [ARENA.w, 0, -1, 1], [0, ARENA.h, 1, -1], [ARENA.w, ARENA.h, -1, -1]]) {
      c.moveTo(x + sx * 10, y + sy * (10 + L)); c.lineTo(x + sx * 10, y + sy * 10); c.lineTo(x + sx * (10 + L), y + sy * 10);
    }
    glowStroke(c, this.theme.arenaCorner, 3);
  }

  drawGems(c, t) {
    for (const g of this.gems) {
      if (g.heal) {
        const s = 7 + Math.sin(t * 6) * 1.5;
        c.beginPath();
        c.moveTo(g.x - s, g.y); c.lineTo(g.x + s, g.y); c.moveTo(g.x, g.y - s); c.lineTo(g.x, g.y + s);
        glowStroke(c, '#39ff14', 3, 0.35);
        continue;
      }
      // Destello de 4 puntas dorado con halo pulsante y núcleo blanco
      const col = this.gemColor(g.val);
      const r = (g.val >= 5 ? 11 : g.val >= 3 ? 9 : 7) * (1 + Math.sin(t * 6 + g.t * 3) * 0.12);
      const rot = Math.sin(t * 2 + g.t) * 0.4;
      c.globalAlpha = 0.18;
      c.beginPath(); c.arc(g.x, g.y, r * 1.5, 0, TAU); c.fillStyle = col; c.fill();
      c.globalAlpha = 1;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = rot + (i / 8) * TAU, rr = i % 2 ? r * 0.32 : r;
        const x = g.x + Math.cos(a) * rr, y = g.y + Math.sin(a) * rr;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
      c.globalAlpha = 0.55; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
      glowStroke(c, col, 1.3, 0.3);
      c.beginPath(); c.arc(g.x, g.y, r * 0.22, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
    }
  }

  drawBullets(c) {
    c.lineCap = 'round';
    for (const b of this.bullets) {
      c.beginPath();
      c.moveTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
      c.lineTo(b.x, b.y);
      glowStroke(c, b.color, b.r * 0.8, 0.28);
    }
  }

  drawMissiles(c) {
    for (const m of this.missiles) {
      const a = Math.atan2(m.vy, m.vx);
      c.beginPath();
      c.moveTo(m.x + Math.cos(a) * 10, m.y + Math.sin(a) * 10);
      c.lineTo(m.x + Math.cos(a + 2.5) * 6, m.y + Math.sin(a + 2.5) * 6);
      c.lineTo(m.x + Math.cos(a - 2.5) * 6, m.y + Math.sin(a - 2.5) * 6);
      c.closePath();
      glowStroke(c, '#ff6a00', 2, 0.4);
    }
  }

  drawEnemyBullets(c, t) {
    for (const b of this.enemyBullets) {
      const r = b.r * (1 + Math.sin(t * 20 + b.x * 0.05) * 0.12);
      c.beginPath(); c.arc(b.x, b.y, r * 1.8, 0, TAU);
      c.globalAlpha = 0.22; c.fillStyle = b.color; c.fill();
      c.globalAlpha = 1;
      c.beginPath(); c.arc(b.x, b.y, r, 0, TAU); c.fillStyle = b.color; c.fill();
      c.beginPath(); c.arc(b.x, b.y, r * 0.45, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
    }
  }

  drawPlayer(c, t) {
    const p = this.player;
    if (!p.alive) return;

    // Escudos orbitales
    if (p.orbitals > 0) {
      c.globalAlpha = 0.18;
      c.beginPath(); c.arc(p.x, p.y, 74, 0, TAU);
      c.strokeStyle = '#ffe600'; c.lineWidth = 1; c.stroke();
      c.globalAlpha = 1;
      for (let i = 0; i < p.orbitals; i++) {
        const a = p.orbAngle + (i / p.orbitals) * TAU;
        const ox = p.x + Math.cos(a) * 74, oy = p.y + Math.sin(a) * 74;
        c.beginPath(); c.arc(ox, oy, 8, 0, TAU);
        c.globalAlpha = 0.35; c.fillStyle = '#ffe600'; c.fill(); c.globalAlpha = 1;
        glowStroke(c, '#ffe600', 2.5, 0.35);
        // estela
        c.beginPath(); c.arc(p.x, p.y, 74, a - 0.45, a);
        c.globalAlpha = 0.4; c.strokeStyle = '#ffe600'; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1;
      }
    }

    // Drones
    for (const d of p.drones) {
      c.globalAlpha = 0.15;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(d.x, d.y); c.strokeStyle = '#ffd27a'; c.lineWidth = 1; c.stroke();
      c.globalAlpha = 1;
      polyPath(c, d.x, d.y, 8, 4, d.angle);
      glowStroke(c, '#ff9100', 2);
      c.beginPath(); c.arc(d.x, d.y, 2, 0, TAU); c.fillStyle = '#fff'; c.fill();
    }

    const blink = p.inv > 0 && p.dashT <= 0 && Math.floor(t * 18) % 2 === 0;
    c.globalAlpha = blink ? 0.3 : 1;

    // Llama del propulsor
    const back = p.angle + Math.PI;
    const fl = 8 + p.thrust * 16 + Math.random() * 6;
    const bx = p.x + Math.cos(back) * 7, by = p.y + Math.sin(back) * 7;
    c.beginPath();
    c.moveTo(bx + Math.cos(back + 1.57) * 5, by + Math.sin(back + 1.57) * 5);
    c.lineTo(bx + Math.cos(back) * fl, by + Math.sin(back) * fl);
    c.lineTo(bx + Math.cos(back - 1.57) * 5, by + Math.sin(back - 1.57) * 5);
    c.fillStyle = '#ff6a00'; c.fill();

    // Nave
    shipPath(c, p.x, p.y, p.angle, p.r / 13, p.ship);
    c.save(); c.globalAlpha *= 0.25; c.fillStyle = p.color; c.fill(); c.restore();
    glowStroke(c, p.dashT > 0 || this.laser ? '#ffffff' : p.color, 2.5, 0.3);
    if (p.dashRam && p.dashT > 0) { // el Titán embiste con un escudo frontal
      c.beginPath(); c.arc(p.x, p.y, p.r + 12, p.angle - 1.1, p.angle + 1.1);
      glowStroke(c, '#ff9100', 3, 0.4);
    }
    c.beginPath(); c.arc(p.x + Math.cos(p.angle) * 3, p.y + Math.sin(p.angle) * 3, 2.5, 0, TAU);
    c.fillStyle = '#ffffff'; c.fill();
    c.globalAlpha = 1;

    // Indicador de recarga del dash
    if (p.dashCd > 0) {
      c.beginPath();
      c.arc(p.x, p.y, 25, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.dashCd / p.dashMax));
      c.strokeStyle = 'rgba(0,240,255,0.4)'; c.lineWidth = 2; c.stroke();
    }

    // Retícula en modo ratón / marca de objetivo en modo auto
    if (!this.demo && p.target) {
      const tx = p.target.x, ty = p.target.y;
      const mouse = this.aimMode === 'mouse';
      // objetivo prioritario (Nexo, Francotirador, jefe): marca dorada, más grande y opaca
      const prio = !mouse && p.target.active !== undefined && this.aimWeight(p.target) > 1;
      const s = mouse ? 10 : (p.target.r || 10) + (prio ? 12 : 8);
      const rot = t * (prio ? 5 : 3);
      c.globalAlpha = prio ? 0.95 : 0.6;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = rot + (i * Math.PI) / 2;
        c.moveTo(tx + Math.cos(a) * s, ty + Math.sin(a) * s);
        c.lineTo(tx + Math.cos(a) * (s + 6), ty + Math.sin(a) * (s + 6));
      }
      c.strokeStyle = mouse ? '#ff2bd6' : prio ? '#ffd000' : '#a8fdff'; c.lineWidth = prio ? 3 : 2; c.stroke();
      if (prio) {
        c.globalAlpha = 0.35 + 0.25 * Math.sin(t * 10);
        c.beginPath(); c.arc(tx, ty, s + 2, 0, TAU);
        c.strokeStyle = '#ffd000'; c.lineWidth = 1.5; c.stroke();
      }
      c.globalAlpha = 1;
    }
  }

  drawBossIndicator(c, t) {
    if (!this.bossGroup || this.demo) return;
    for (const b of this.bossGroup.members) {
      if (b.dead) continue;
      const sx = (b.x - this.cam.x) * this.zoom + this.vw / 2;
      const sy = (b.y - this.cam.y) * this.zoom + this.vh / 2;
      const m = 40;
      if (sx > m && sx < this.vw - m && sy > m && sy < this.vh - m) continue;
      const cx = clamp(sx, m, this.vw - m), cy = clamp(sy, m, this.vh - m);
      const a = Math.atan2(sy - this.vh / 2, sx - this.vw / 2);
      c.save();
      c.translate(cx, cy); c.rotate(a);
      c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 10);
      c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -12); c.lineTo(-4, 0); c.lineTo(-10, 12); c.closePath();
      c.fillStyle = b.fury ? '#ff1744' : b.color; c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
  }
}

window.__neon = new Game();
