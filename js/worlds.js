// Mundos: cada uno es una partida cerrada (empiezas en nivel 1) que termina al vencer a su último jefe.
// Aquí vive TODO lo que cambia de un mundo a otro: enemigos, calendario de jefes, escoltas,
// tipos de oleada y curva de dificultad. El motor (main.js) solo lee estos datos.
// Los catálogos compartidos siguen fuera: enemigos en enemies.js (ENEMY_TYPES) y mejoras en upgrades.js.
import { storage } from './utils.js';

// ============================================================
//  MUNDO 1 — LA SIMULACIÓN (oleadas 1-11)
//  Actos: enseñar → enseñar → combinar → JEFE (oleadas 3, 7 y 11)
// ============================================================
const WORLD_1 = {
  id: 1, name: 'LA SIMULACIÓN', color: '#00f0ff', ready: true,
  desc: '11 oleadas · 3 jefes',
  lastWave: 11, // el último jefe cierra el mundo

  // ---- Jefes: oleada → jefe (Hipernúcleo, Gemelos Binarios, Cartógrafo)
  bosses: { 3: 'core', 7: 'twins', 11: 'carto' },
  // Vida de cada jefe (Gemelos: de CADA uno). Los jefes no escalan con la oleada: se ajusta aquí.
  // Gemelos: medido por simulación con builds equivalentes (daño ×1,9 respecto a la oleada 3), 2800 cada uno
  // duraban ~32 s frente a ~62 s del Hipernúcleo (el aturdimiento ×1,5 y su tamaño los hacen frágiles).
  // Cartógrafo (examen final, oleada 11): con 4200 duraba ~16 s; con 26000, 88-107 s (daño ×3,8 respecto a la oleada 3).
  bossHp: { core: 2600, twins: 6000, carto: 26000 },
  // Escolta temática de cada jefe (complementa su pregunta sin tapar sus avisos)
  bossEscort: {
    core: { fast: 0.75, splitter: 0.25 },           // presión de movimiento, sin más balas
    twins: { fast: 0.6, kamikaze: 0.4 },            // Detonadores que puedes llevar hasta ellos
    carto: { fast: 0.5, tank: 0.3, splitter: 0.2 }, // Dardos que te empujan a la tinta, Bastiones que puedes llevar a ella
  },
  // Escolta distinta según la fase del jefe (sustituye a bossEscort en esa fase).
  // Cartógrafo = examen final: en la fase 2 se suman Francotiradores (sus láseres se mezclan con las
  // líneas de tinta) y en la 3, Detonadores.
  bossEscortPhases: {
    carto: {
      2: { fast: 0.4, tank: 0.25, splitter: 0.15, sniper: 0.2 },
      3: { fast: 0.4, tank: 0.2, sniper: 0.15, kamikaze: 0.25 },
    },
  },
  bossEscortMax: 24,
  // Escolta por fase del jefe (enemigos/s; índice = fase 1-3): fase 1 = duelo puro, fase 2 = entra poco a poco, fase 3 = examen
  escortRate: {
    default: [0, 0, 0.45, 0.9],
    carto: [0, 0.4, 0.6, 0.85], // su tinta daña a los enemigos: necesita víctimas desde el principio
  },

  // ---- Enemigos
  // Mezcla base (oleada 1). Los Fractales son escasos: con autoapuntado se acumulaban.
  baseMix: { fast: 0.46, splitter: 0.1, shooter: 0.22, tank: 0.12 },
  firstWaveMix: { tank: 0.06 }, // la oleada 1 es más suave
  // [oleada, tipo, peso]: uno nuevo por oleada, nunca en una oleada de jefe (el jefe examina, no enseña)
  newTypes: [[2, 'sniper', 0.12], [4, 'kamikaze', 0.14], [5, 'support', 0.06], [6, 'phase', 0.12], [8, 'vortex', 0.05]],
  introBoost: 1.6, // el recién llegado aparece más a menudo en su oleada de estreno
  // Límite de vivos a la vez: [base, +1 cada N oleadas] (N = 0: fijo)
  typeCaps: { support: [2, 0], vortex: [1, 9], sniper: [3, 6], splitter: [3, 4] },
  swarmType: 'fast', // los enjambres son de Dardos

  // ---- Curva de dificultad
  // Vida de los enemigos: hpGrowth^(n-1) → Ol.3 ×1,39 · Ol.5 ×1,94 · Ol.7 ×2,70 · Ol.11 ×5,23
  hpGrowth: 1.18,
  // Oleadas de aprendizaje con valores fijos (sin compensación de ritmo en la 1)
  fixedWaves: {
    1: { dur: 35, rate0: 1.0, rate1: 2.2, max: 55, comp: false },
    2: { dur: 33, rate0: 1.6, rate1: 3.0, max: 75 },
  },
  // Resto: k = n - from. rate0 = a + b·k · rate1 = a + b·k + late·(n - lateFrom) · max = a + b·k + late·(n - lateFrom)
  scaling: {
    from: 3, lateFrom: 6, maxCap: 150,
    rate0: [1.8, 0.25], rate1: [3.2, 0.35, 0.1], max: [85, 8, 4],
  },

  // ---- Tipos de oleada (desde kindsFrom). Cada acto baraja una bolsa con todos: no se repiten dentro de un acto.
  //   rate/max: multiplicadores sobre el ritmo y el tope de la oleada normal.
  //   La XP por segundo queda parecida: Enjambre = muchos de 1 XP; Asedio = pocos de 3-6 XP.
  kindsFrom: 4,
  waveKinds: {
    assault: { name: 'ASALTO', hint: 'LA INTENSIDAD AUMENTA', dur: 32, rate: 1, max: 1 },
    swarm: {
      name: 'ENJAMBRE', hint: 'UN MAR DE DARDOS · NO DEJES DE MOVERTE', dur: 25, rate: 1.8, max: 1.3,
      mix: { fast: 0.85, splitter: 0.15 }, swarmEvery: [5, 7],
    },
    siege: {
      name: 'ASEDIO', hint: 'POCOS PERO DUROS · ELIGE TUS OBJETIVOS', dur: 38, rate: 0.55, max: 0.6,
      mix: { tank: 0.35, shooter: 0.3, sniper: 0.15, splitter: 0.1, support: 0.06 },
      fallback: ['tank', 'shooter'], noSwarms: true, xpMult: 1.5, // objetivos duros = más XP por enemigo
      wall: { type: 'tank', count: 3, text: '¡MURALLA DE BASTIONES!' }, // pico: fila que avanza desde un lado
    },
  },
};

const WORLD_2 = {
  id: 2, name: 'PRÓXIMAMENTE', color: '#ff2bd6', ready: false,
  req: 'Vence al Cartógrafo (Mundo 1)', soon: 'En construcción',
};

export const WORLDS = [WORLD_1, WORLD_2];

export const worldById = (id) => WORLDS.find((w) => w.id === id) || WORLDS[0];

const EMPTY_BEST = { score: 0, wave: 0, time: 0 };

export const worldProgress = {
  completed() { return storage.get('neon.worlds', {}); },
  isCompleted(id) { return !!this.completed()[id]; },
  // Devuelve true si es la primera vez que se completa
  complete(id) {
    const c = this.completed();
    if (c[id]) return false;
    c[id] = true;
    storage.set('neon.worlds', c);
    return true;
  },
  isUnlocked(id) { return id === 1 || this.isCompleted(id - 1); },
  isPlayable(id) { return this.isUnlocked(id) && worldById(id).ready; },
  // Récord por mundo. El Mundo 1 hereda el récord antiguo (neon.best) de antes de los mundos.
  best(id) {
    const b = storage.get('neon.best.w' + id, null);
    if (b) return b;
    return id === 1 ? storage.get('neon.best', EMPTY_BEST) : { ...EMPTY_BEST };
  },
  setBest(id, b) { storage.set('neon.best.w' + id, b); },
};
