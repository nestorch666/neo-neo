// Mundos: cada uno es una partida cerrada (empiezas en nivel 1) que termina al vencer a su último jefe.
// Aquí vive TODO lo que cambia de un mundo a otro: enemigos, calendario de jefes, escoltas,
// tipos de oleada y curva de dificultad. El motor (main.js) solo lee estos datos.
// Los catálogos compartidos siguen fuera: enemigos en enemies.js (ENEMY_TYPES) y mejoras en upgrades.js.
import { storage } from './utils.js';

// Modo de pruebas (?debug): deja elegir mundos en construcción
const DEBUG = new URLSearchParams(location.search).has('debug');

// Tema visual y musical de un mundo. Lo que un mundo no defina usa estos valores (los del Mundo 1).
//   bg: color de fondo · stars: 2 colores de estrellas · gridMinor/gridMajor: rejilla
//   arenaEdge/arenaCorner: borde y esquinas de la arena · accent: anillo de inicio de oleada
//   music: canción de cada modo ('normal' | 'boss') → clave de SONGS en audio.js
const THEME_DEFAULT = {
  bg: '#05010d',
  stars: ['#7a5cff', '#00c8ff'],
  gridMinor: 'rgba(110,60,255,0.16)', gridMajor: 'rgba(0,200,255,0.22)',
  arenaEdge: '#ff2bd6', arenaCorner: '#00f0ff', accent: '#00f0ff',
  music: { normal: 'normal', boss: 'boss' },
};
export const worldTheme = (w) => ({ ...THEME_DEFAULT, ...w.theme, music: { ...THEME_DEFAULT.music, ...w.theme?.music } });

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
  // Ficha de cada jefe: alerta que se muestra al acercarse y nave que desbloquea al vencerlo (ship: null = ninguna).
  // La clase que lo construye está en BOSS_BUILDERS (main.js), el catálogo compartido entre mundos.
  bossInfo: {
    core:  { alert: 'SE APROXIMA UN JEFE: HIPERNÚCLEO Ω', ship: 'titan' },
    twins: { alert: 'SE APROXIMAN LOS GEMELOS BINARIOS', ship: 'techno' },
    carto: { alert: 'SE APROXIMA UN JEFE: EL CARTÓGRAFO', ship: null }, // el Cartógrafo desbloquea el Mundo 2
  },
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
  //   from (opcional): un tipo entra en la bolsa del primer acto que empieza en esa oleada o después.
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

// ============================================================
//  MUNDO 2 — LA RED (oleadas 1-12) · diseño en MUNDO2.md
//  Actos: enseñar → enseñar → combinar → JEFE (oleadas 4, 8 y 12)
//  Se desbloquea al vencer al Cartógrafo (Mundo 1). Con ?debug se puede elegir sin haberlo vencido.
//  Hecho: hilos, corte con dash, Yunta (1), Tejedor (2), Colmena Modular (jefe de la 4), Ladrón (5), Reflejo (6),
//  Sifón (jefe de la 8), nave ENLACE y 2 cartas exclusivas (Filo Cortante, Rastro de Botín).
//  Acto III: Pilón (9, tipo de oleada CERCO), veteranos del Mundo 1 (10) y Coreógrafo Σ (jefe final de la 12).
//  Paso 6: balance medido por simulación (partida completa ≈ 12 min frente a ≈ 10 del Mundo 1) y mundo abierto.
// ============================================================
const WORLD_2 = {
  id: 2, name: 'LA RED', color: '#c9d6ff', ready: true,
  req: 'Vence al Cartógrafo (Mundo 1)', soon: 'En construcción',
  desc: '12 oleadas · 3 jefes',
  lastWave: 12,
  theme: {
    bg: '#040813',
    stars: ['#c9d6ff', '#5f7dff'],
    gridMinor: 'rgba(150,170,255,0.09)', gridMajor: 'rgba(210,225,255,0.19)',
    arenaEdge: '#c9d6ff', arenaCorner: '#e8f0ff', accent: '#e8f0ff',
  },

  // ---- Jefes (se añaden en los pasos 3-5): oleada → jefe
  bosses: { 4: 'colmena', 8: 'sifon', 12: 'coreografo' },
  bossInfo: {
    coreografo: { alert: 'SE APROXIMA EL JEFE FINAL: EL COREÓGRAFO Σ', ship: null }, // cierra el mundo
    colmena: { alert: 'SE APROXIMA UN JEFE: LA COLMENA MODULAR', ship: null }, // sin nave: solo el +1 reroll
    sifon: { alert: 'SE APROXIMA UN JEFE: EL SIFÓN', ship: 'link' },           // nave ENLACE
  },
  // Vida del NÚCLEO de la Colmena (cada módulo tiene 320, ver hive.js) y del Sifón. Medido por simulación; se recalibra en el paso 6.
  bossHp: { colmena: 1600, sifon: 5000, coreografo: 6000 },
  // Escolta: Colmena sin escolta en la fase 1 (ya trae sus módulos); luego Dardos y Vigías.
  // Sifón: Dardos, Vigías y Bastiones (sus muertes sueltan gemas: alimento para él).
  bossEscort: {
    colmena: { fast: 0.7, shooter: 0.3 }, sifon: { fast: 0.5, shooter: 0.3, tank: 0.2 },
    coreografo: { fast: 0.6, shooter: 0.2, tank: 0.2 },
  },
  // Coreógrafo = examen final: la escolta suma Yuntas y los veteranos del Mundo 1 (fase 2: Francotiradores · fase 3: + Detonadores y Tejedores)
  bossEscortPhases: {
    coreografo: {
      2: { fast: 0.4, yunta: 0.25, shooter: 0.15, sniper: 0.1, tank: 0.1 },
      3: { fast: 0.35, yunta: 0.2, weaver: 0.1, kamikaze: 0.15, sniper: 0.1, tank: 0.1 },
    },
  },
  bossEscortMax: 24,
  // El Sifón se alimenta de lo que sueltan sus escoltas: menos escolta que el resto de jefes
  escortRate: { default: [0, 0, 0.45, 0.9], sifon: [0, 0, 0.22, 0.35], coreografo: [0, 0, 0.3, 0.5] },

  // ---- Enemigos: la base del Mundo 1 + un enemigo nuevo por oleada de enseñanza
  baseMix: { fast: 0.5, shooter: 0.22, tank: 0.16, splitter: 0.12 },
  firstWaveMix: { tank: 0.08 },
  // La Yunta (pareja de Dardos unidos por un hilo) cuenta como un solo spawn; su límite se mide en parejas vivas
  newTypes: [[1, 'yunta', 0.3], [2, 'weaver', 0.07], [5, 'thief', 0.1], [6, 'mirror', 0.09], [9, 'pylon', 0.08]],
  // Veteranos (ola 10+): especiales del Mundo 1 que vuelven, ahora dentro de la red
  veterans: {
    from: 10, mix: { sniper: 0.09, kamikaze: 0.1, support: 0.05, phase: 0.08, vortex: 0.03 },
    title: 'LOS VETERANOS REGRESAN', hint: 'FRANCOTIRADORES, DETONADORES, NEXOS Y ESPECTROS · AHORA DENTRO DE LA RED',
  },
  introBoost: 1.6,
  typeCaps: { yunta: [3, 3], weaver: [2, 4], thief: [2, 4], mirror: [2, 4], pylon: [4, 4], support: [2, 0], sniper: [3, 6], vortex: [1, 9], splitter: [3, 4] },
  swarmType: 'fast',

  // ---- Curva de dificultad (misma base que el Mundo 1; se recalibra en el paso 6)
  hpGrowth: 1.18,
  fixedWaves: { 1: { dur: 35, rate0: 1.0, rate1: 2.2, max: 55, comp: false } },
  scaling: {
    from: 2, lateFrom: 7, maxCap: 150,
    rate0: [1.6, 0.25], rate1: [3.0, 0.35, 0.1], max: [75, 8, 4],
  },

  // ---- Tipos de oleada (desde la 2): ASALTO y RED; EXPOLIO entra con el Ladrón (acto II).
  kindsFrom: 2,
  waveKinds: {
    assault: { name: 'ASALTO', hint: 'LA INTENSIDAD AUMENTA', dur: 32, rate: 1, max: 1 },
    red: {
      name: 'RED', hint: 'HILOS POR TODAS PARTES · CORTA CON EL DASH', dur: 30, rate: 0.95, max: 1,
      mix: { yunta: 0.45, weaver: 0.08, mirror: 0.05, sniper: 0.05, kamikaze: 0.06, fast: 0.2, shooter: 0.14, tank: 0.13 },
      noSwarms: true,
      wall: { type: 'yunta', count: 3, gap: 280, text: '¡RED TENDIDA!' }, // pico: cortina de Yuntas desde un lado
    },
    expolio: {
      name: 'EXPOLIO', hint: 'LOS LADRONES VAN POR TUS GEMAS · RECÓGELAS Y CÁZALOS', dur: 30, rate: 0.95, max: 1, from: 5,
      mix: { thief: 0.34, fast: 0.28, shooter: 0.14, tank: 0.1, yunta: 0.08, weaver: 0.04, mirror: 0.05, sniper: 0.05, phase: 0.05 },
      noSwarms: true, xpMult: 1.15, // las gemas son la presa: algo más de XP por baja
    },
    cerco: {
      name: 'CERCO', hint: 'VALLAS DE HILO · NO TE QUEDES ENCERRADO', dur: 32, rate: 0.85, max: 0.9, from: 9,
      mix: { pylon: 0.3, fast: 0.25, yunta: 0.1, weaver: 0.06, shooter: 0.14, tank: 0.1, sniper: 0.05, kamikaze: 0.06, phase: 0.05 },
      noSwarms: true,
    },
  },
};

// Mundo 3: aún sin diseñar (bancos de ideas en JEFES.md: Metrónomo y Eco). Se desbloquea al completar el Mundo 2.
const WORLD_3 = {
  id: 3, name: 'PRÓXIMAMENTE', color: '#ffb000', ready: false,
  req: 'Vence al Coreógrafo (Mundo 2)', soon: 'En construcción',
};

export const WORLDS = [WORLD_1, WORLD_2, WORLD_3];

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
  isUnlocked(id) { return id === 1 || DEBUG || this.isCompleted(id - 1); },
  isPlayable(id) { return this.isUnlocked(id) && worldById(id).ready; },
  // Récord por mundo. El Mundo 1 hereda el récord antiguo (neon.best) de antes de los mundos.
  best(id) {
    const b = storage.get('neon.best.w' + id, null);
    if (b) return b;
    return id === 1 ? storage.get('neon.best', EMPTY_BEST) : { ...EMPTY_BEST };
  },
  setBest(id, b) { storage.set('neon.best.w' + id, b); },
};
