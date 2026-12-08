// Naves jugables y progreso de desbloqueo (guardado en localStorage)
import { storage, SHIP_SHAPES } from './utils.js';

export const SHIPS = [
  {
    id: 'vanguard', name: 'VANGUARDIA', tag: 'ORIGINAL', color: '#00f0ff',
    stats: 'Equilibrada · Dash estándar', req: null,
  },
  {
    id: 'titan', name: 'TITÁN', tag: 'PESADA', color: '#ff9100',
    stats: '+40% vida · 1 escudo orbital · Dash que daña y empuja', req: 'Vence al Hipernúcleo (Mundo 1)',
  },
  {
    id: 'techno', name: 'TECNOMANTE', tag: 'ENJAMBRE', color: '#b44dff',
    stats: 'Disparo ligero · 2 drones permanentes · Imán +60%', req: 'Vence a los Gemelos Binarios (Mundo 1)',
  },
  {
    id: 'link', name: 'ENLACE', tag: 'HILO', color: '#4d9bff',
    stats: 'Hoja giratoria entre 2 nodos · Frena balas', req: 'Vence al Sifón (Mundo 2)',
  },
];

export const shipById = (id) => SHIPS.find((s) => s.id === id) || SHIPS[0];

// Ajusta las estadísticas base del jugador según la nave elegida.
// Las mejoras parten de estos valores base (baseHp, baseOrbitals...).
export function applyShip(p, id) {
  const s = shipById(id);
  p.ship = s.id;
  p.color = s.color;
  p.bulletColor = '#a8fdff';
  p.baseHp = 100; p.baseOrbitals = 0; p.baseDrones = 0; p.baseMagnet = 130; p.baseSpeed = 330;
  p.dashRam = false; p.blade = false;
  if (s.id === 'titan') {
    p.baseHp = 140;
    p.baseOrbitals = 1;
    p.baseSpeed = 315;
    p.r = 15;
    p.dashRam = true; // el dash embiste: daña y empuja
    p.bulletColor = '#ffd9a8';
  } else if (s.id === 'techno') {
    p.dmg = 7; // disparo básico más ligero
    p.baseDrones = 2;
    p.baseMagnet = 130 * 1.6;
    p.bulletColor = '#e2b8ff';
  } else if (s.id === 'link') {
    p.blade = true; // dos nodos unidos por un hilo giran alrededor de la nave (ver updateBlade en main.js)
    p.bulletColor = '#cfe4ff';
  }
  p.maxHp = p.hp = p.baseHp;
  p.orbitals = p.baseOrbitals;
  p.droneCount = p.baseDrones;
  p.magnet = p.baseMagnet;
  p.speed = p.baseSpeed;
}

// Icono SVG de la nave (apuntando hacia arriba)
export function shipSVG(id, color) {
  const pts = (SHIP_SHAPES[id] || SHIP_SHAPES.vanguard).map(([x, y]) => `${y.toFixed(1)},${(-x).toFixed(1)}`).join(' ');
  return `<svg viewBox="-26 -26 52 52"><polygon points="${pts}" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="0" cy="-4" r="2.4" fill="#fff"/></svg>`;
}

export const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

export const progress = {
  unlocked() { return storage.get('neon.ships', {}); },
  isUnlocked(id) { return id === 'vanguard' || !!this.unlocked()[id]; },
  unlock(id) {
    const u = this.unlocked();
    if (u[id]) return false;
    u[id] = true;
    storage.set('neon.ships', u);
    return true;
  },
  unlockAll() { for (const s of SHIPS) this.unlock(s.id); },
  selected() {
    const id = storage.get('neon.ship', 'vanguard');
    return this.isUnlocked(id) ? id : 'vanguard';
  },
  select(id) { if (this.isUnlocked(id)) storage.set('neon.ship', id); },
};
