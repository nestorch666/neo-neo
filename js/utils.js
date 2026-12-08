// Utilidades matemáticas y de dibujo compartidas
export const TAU = Math.PI * 2;

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
// Distancia al cuadrado de un punto a un segmento
export function distSeg2(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x1 + dx * t - px, ey = y1 + dy * t - py;
  return ex * ex + ey * ey;
}
// ¿Se cruzan los segmentos AB y CD? (corte de hilos con el dash)
export function segsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1x = bx - ax, d1y = by - ay, d2x = dx - cx, d2y = dy - cy;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-9) return false;
  const t = ((cx - ax) * d2y - (cy - ay) * d2x) / den;
  const u = ((cx - ax) * d1y - (cy - ay) * d1x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
export const angleDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export function weightedPick(obj) {
  let total = 0;
  for (const k in obj) total += obj[k];
  let r = Math.random() * total;
  for (const k in obj) { r -= obj[k]; if (r <= 0) return k; }
  return Object.keys(obj)[0];
}

export const storage = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
};

export const fmtTime = (s) => {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
};
export const fmtNum = (n) => Math.floor(n).toLocaleString('es-ES');

// ---- Dibujo ----
export function polyPath(ctx, x, y, r, sides, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

// Traza el path actual dos veces: halo ancho y tenue + núcleo brillante
export function glowStroke(ctx, color, width = 2, glow = 0.22) {
  const a = ctx.globalAlpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width * 4;
  ctx.globalAlpha = a * glow;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.globalAlpha = a;
  ctx.stroke();
}

// Siluetas de las 3 naves (apuntando a la derecha)
export const SHIP_SHAPES = {
  vanguard: [[20, 0], [-12, -12], [-6, 0], [-12, 12]],
  titan: [[19, 0], [6, -13], [-13, -15], [-8, 0], [-13, 15], [6, 13]],
  techno: [[22, 0], [-2, -7], [-13, -16], [-7, 0], [-13, 16], [-2, 7]],
  link: [[20, 0], [-2, -8], [-8, -17], [-13, -13], [-7, 0], [-13, 13], [-8, 17], [-2, 8]],
};
export function shipPath(ctx, x, y, angle, s = 1, shape = 'vanguard') {
  const SHIP = SHIP_SHAPES[shape] || SHIP_SHAPES.vanguard;
  const c = Math.cos(angle), sn = Math.sin(angle);
  ctx.beginPath();
  for (let i = 0; i < SHIP.length; i++) {
    const [px, py] = SHIP[i];
    const X = x + (px * c - py * sn) * s, Y = y + (px * sn + py * c) * s;
    if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
  }
  ctx.closePath();
}
