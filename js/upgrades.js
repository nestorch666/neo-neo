// Mejoras roguelite acumulables
const svg = (p) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;

export const UPGRADES = [
  {
    // Peso 1.0 (antes 1.4) y -20 % de daño por bala: sigue siendo fuerte, pero ya no es obligatoria
    id: 'triple', name: 'Disparo Triple', tag: 'ARMA', color: '#00f0ff', max: 3, weight: 1.0,
    icon: svg('<path d="M24 42V8M24 8l-6 7M24 8l6 7"/><path d="M14 42L7 13M7 13l-1 9M7 13l7 5"/><path d="M34 42l7-29M41 13l-7 5M41 13l1 9"/>'),
    desc: (lv) => (lv === 1
      ? 'Disparas <b>3 proyectiles</b> en abanico, con <b>-20%</b> de daño cada uno.'
      : `+2 proyectiles por ráfaga (<b>${1 + 2 * lv}</b> en total, -20% de daño cada uno).`),
    apply: (p, lv) => { p.multishot = 1 + 2 * lv; p.spreadDmg = 0.8; },
  },
  {
    id: 'orbital', name: 'Escudos Orbitales', tag: 'DEFENSA', color: '#ffe600', max: 5, weight: 1.3,
    icon: svg('<circle cx="24" cy="24" r="5"/><circle cx="24" cy="24" r="16" stroke-dasharray="4 5"/><circle cx="40" cy="24" r="4" fill="currentColor"/><circle cx="8" cy="24" r="4" fill="currentColor"/>'),
    desc: (lv) => (lv === 1 ? 'Un escudo gira a tu alrededor: <b>daña</b> enemigos y <b>bloquea</b> balas.' : `+1 escudo orbital (<b>${lv}</b>) y giran más rápido.`),
    apply: (p, lv) => { p.orbitals = (p.baseOrbitals || 0) + lv; p.orbSpeed = 3 + lv * 0.35; },
  },
  {
    id: 'chain', name: 'Rayos en Cadena', tag: 'ARMA', color: '#b388ff', max: 5, weight: 1.3,
    icon: svg('<path d="M27 4L11 27h12l-3 17 17-25H25z"/>'),
    desc: (lv) => `Cada impacto tiene <b>${Math.round((0.2 + 0.12 * lv) * 100)}%</b> de probabilidad de lanzar un rayo que salta entre <b>${1 + lv}</b> enemigos.`,
    apply: (p, lv) => { p.chain = lv; },
  },
  {
    id: 'drone', name: 'Drones Aliados', tag: 'ALIADO', color: '#ff9100', max: 4, weight: 1.3,
    icon: svg('<path d="M24 13l9 11-9 11-9-11z"/><path d="M6 19h9M33 19h9M6 29h9M33 29h9"/><circle cx="24" cy="24" r="2.5" fill="currentColor"/>'),
    desc: (lv) => (lv === 1 ? 'Un dron te escolta y dispara al enemigo más cercano.' : `+1 dron aliado (<b>${lv}</b> en total).`),
    apply: (p, lv) => { p.droneCount = (p.baseDrones || 0) + lv; },
  },
  {
    id: 'turbo', name: 'Cadencia Turbo', tag: 'ARMA', color: '#ff2bd6', max: 5, weight: 1.3,
    icon: svg('<path d="M8 34a17 17 0 1 1 32 0"/><path d="M24 31l9-13"/><circle cx="24" cy="31" r="3" fill="currentColor"/><path d="M12 22l3 2M36 22l-3 2M24 14v4"/>'),
    desc: (lv) => `Disparas un <b>25% más rápido</b> (cadencia total <b>x${(1 / Math.pow(0.8, lv)).toFixed(2)}</b>).`,
    apply: (p, lv) => { p.fireMult = Math.pow(0.8, lv); },
  },
  {
    id: 'bounce', name: 'Disparos Rebotantes', tag: 'ARMA', color: '#7cff6b', max: 4, weight: 1.3,
    icon: svg('<path d="M5 40L19 10l11 22 13-20"/><circle cx="43" cy="12" r="3" fill="currentColor"/><path d="M4 44h40" stroke-dasharray="3 4"/>'),
    desc: (lv) => `Tus balas <b>rebotan</b> en las paredes y saltan al siguiente enemigo tras impactar: <b>${lv}</b> rebote${lv > 1 ? 's' : ''}.`,
    apply: (p, lv) => { p.bounce = lv; },
  },
  {
    id: 'missile', name: 'Misiles Teledirigidos', tag: 'ARMA', color: '#ff6a00', max: 4, weight: 1.1,
    icon: svg('<path d="M31 5l12 12-17 17-9-9z"/><path d="M17 25l-8 1-5 6 8-1M23 31l-1 8-6 5 1-8"/><path d="M5 43l9-9"/>'),
    desc: (lv) => (lv === 1 ? 'Lanzas periódicamente un <b>misil buscador</b> que explota en área.' : `+1 misil por salva (<b>${lv}</b>) y recarga más rápida.`),
    apply: (p, lv) => { p.missiles = lv; },
  },
  {
    id: 'nova', name: 'Pulso de Plasma', tag: 'DEFENSA', color: '#9d7bff', max: 5, weight: 1.1,
    icon: svg('<circle cx="24" cy="24" r="4" fill="currentColor"/><circle cx="24" cy="24" r="11"/><circle cx="24" cy="24" r="19" stroke-dasharray="5 4"/>'),
    desc: (lv) => (lv === 1 ? 'Emites una <b>onda de choque</b> que daña, repele enemigos y <b>destruye balas</b>.' : `Pulso más grande, fuerte y frecuente (nivel <b>${lv}</b>).`),
    apply: (p, lv) => { p.nova = lv; },
  },
  {
    id: 'explosive', name: 'Balas Explosivas', tag: 'ARMA', color: '#ffb000', max: 3, weight: 0.9,
    icon: svg('<circle cx="20" cy="28" r="12"/><path d="M28 20l6-6M34 14l5 1M34 14l-1-5M40 7l2-2"/>'),
    desc: (lv) => `Cada impacto <b>detona</b> una explosión que daña a los enemigos cercanos (radio <b>${40 + 14 * lv}</b>).`,
    apply: (p, lv) => { p.explosive = lv; },
  },
  {
    id: 'power', name: 'Núcleo Sobrecargado', tag: 'ARMA', color: '#ff3355', max: 5, weight: 0.8,
    icon: svg('<path d="M24 5l16 9v20l-16 9-16-9V14z"/><circle cx="24" cy="24" r="6" fill="currentColor"/>'),
    desc: (lv) => `+25% de daño en todas tus armas (total <b>+${lv * 25}%</b>).`,
    apply: (p, lv) => { p.dmgMult = 1 + 0.25 * lv; },
  },
  {
    id: 'pierce', name: 'Balas Perforantes', tag: 'ARMA', color: '#7cffcb', max: 3, weight: 0.7,
    icon: svg('<path d="M4 24h34M30 16l8 8-8 8"/><rect x="16" y="12" width="6" height="24" rx="1" stroke-dasharray="3 3"/>'),
    desc: (lv) => `Tus disparos atraviesan <b>${lv}</b> enemigo${lv > 1 ? 's' : ''} más.`,
    apply: (p, lv) => { p.pierce = lv; },
  },
  {
    id: 'thrusters', name: 'Propulsores Iónicos', tag: 'MOVILIDAD', color: '#00ffa3', max: 4, weight: 0.8,
    icon: svg('<path d="M24 6l8 20h-16z"/><path d="M18 32l-3 10M24 32v12M30 32l3 10"/>'),
    desc: (lv) => `+10% de velocidad, dash un 15% más rápido y el dash deja una <b>estela de plasma</b> que daña (<b>${10 * lv}</b> por toque).`,
    apply: (p, lv) => { p.speed = (p.baseSpeed || 330) * (1 + 0.1 * lv); p.dashMax = 1.4 * Math.pow(0.85, lv); p.trailLv = lv; },
  },
  {
    id: 'magnet', name: 'Imán Cuántico', tag: 'UTILIDAD', color: '#4dd2ff', max: 3, weight: 0.7,
    icon: svg('<path d="M12 8v16a12 12 0 0 0 24 0V8"/><path d="M12 8h7v16a5 5 0 0 0 10 0V8h7"/>'),
    desc: (lv) => `+60% de radio de atracción de gemas y <b>+10% de experiencia</b> (total <b>+${lv * 60}%</b> radio · <b>+${lv * 10}%</b> XP).`,
    apply: (p, lv) => { p.magnet = (p.baseMagnet || 130) * (1 + 0.6 * lv); p.xpMult = 1 + 0.1 * lv; },
  },
  {
    id: 'nano', name: 'Nanorreparación', tag: 'DEFENSA', color: '#39ff14', max: 4, weight: 0.8,
    icon: svg('<path d="M24 42s-16-9-16-21a9 9 0 0 1 16-5 9 9 0 0 1 16 5c0 12-16 21-16 21z"/><path d="M24 18v12M18 24h12"/>'),
    desc: (lv) => `+20 de integridad máxima, <b>reparación total</b> y regeneras <b>${(0.5 * lv).toFixed(1).replace('.0', '')}</b> por segundo.`,
    apply: (p, lv) => { p.maxHp = (p.baseHp || 100) + 20 * lv; p.hp = p.maxHp; p.regen = 0.5 * lv; },
  },
];

// ---- Cartas exclusivas del Mundo 2 (worlds: [2]): solo salen en LA RED
UPGRADES.push(
  {
    id: 'cutter', name: 'Filo Cortante', tag: 'MOVILIDAD', color: '#e8f0ff', max: 3, weight: 0.9, worlds: [2],
    icon: svg('<path d="M6 40L42 8"/><path d="M14 14l8 8M30 30l8 8M10 28l6 3M32 14l3 6"/>'),
    desc: (lv) => `Cada hilo que cortas con el dash lanza una <b>descarga</b> que daña a los enemigos cercanos (<b>${22 * lv}</b> de daño).`,
    apply: (p, lv) => { p.cutter = lv; },
  },
  {
    id: 'loot', name: 'Rastro de Botín', tag: 'UTILIDAD', color: '#ffe45c', max: 3, weight: 0.8, worlds: [2],
    icon: svg('<path d="M24 5l5 11 12 2-9 8 3 12-11-6-11 6 3-12-9-8 12-2z"/><path d="M8 42h32" stroke-dasharray="4 4"/>'),
    desc: (lv) => `Los Ladrones reciben <b>+${25 * lv}%</b> de daño y al morir sueltan <b>+${50 * lv}%</b> del botín robado.`,
    apply: (p, lv) => { p.lootLv = lv; },
  },
);

export const FALLBACKS = [
  {
    id: 'repair', name: 'Reparación de Emergencia', tag: 'EXTRA', color: '#39ff14', max: Infinity, fallback: true,
    icon: svg('<path d="M18 6h12v12h12v12H30v12H18V30H6V18h12z"/>'),
    desc: () => 'Recupera <b>40</b> de integridad.',
    apply: (p) => { p.hp = Math.min(p.maxHp, p.hp + 40); },
  },
  {
    id: 'bounty', name: 'Botín de Datos', tag: 'EXTRA', color: '#ffe600', max: Infinity, fallback: true,
    icon: svg('<path d="M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z"/>'),
    desc: () => '+<b>2.500</b> puntos al instante.',
    apply: (p, lv, g) => { if (g) g.score += 2500; },
  },
];

export const ALL_UPGRADES = [...UPGRADES, ...FALLBACKS];

// worldId: las cartas con `worlds: [ids]` solo salen en esos mundos (sin `worlds` = todos)
export function rollChoices(p, n = 3, worldId = 1) {
  const pool = UPGRADES
    .filter((u) => (p.upg[u.id] || 0) < u.max && (!u.worlds || u.worlds.includes(worldId)))
    .map((u) => ({ u, w: (u.weight || 1) * (p.upg[u.id] ? 1.15 : 1) }));
  const out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, e) => s + e.w, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) { r -= pool[idx].w; if (r <= 0) break; }
    out.push(pool[idx].u);
    pool.splice(idx, 1);
  }
  let f = 0;
  while (out.length < n) out.push(FALLBACKS[f++ % FALLBACKS.length]);
  return out;
}

export function applyUpgrade(p, u, g) {
  const lv = (p.upg[u.id] || 0) + 1;
  if (!u.fallback) p.upg[u.id] = lv;
  u.apply(p, lv, g);
  return lv;
}
