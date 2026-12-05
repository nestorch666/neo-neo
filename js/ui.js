// Capa de interfaz DOM: HUD, pantallas, cartas de mejora y banners
import { fmtNum, fmtTime } from './utils.js';
import { ALL_UPGRADES } from './upgrades.js';
import { SHIPS, shipSVG, LOCK_SVG } from './ships.js';
import { WORLDS, worldProgress } from './worlds.js';

const $ = (id) => document.getElementById(id);
const IDS = [
  'hud', 'hp-fill', 'hp-text', 'xp-fill', 'lvl', 'wave', 'timer', 'score', 'best',
  'boss-bar', 'boss-fill', 'boss-trail', 'boss-name', 'boss-b2', 'boss-fill2', 'boss-trail2', 'combo', 'combo-mult', 'combo-count', 'combo-fill',
  'dash-fill', 'dash-bar', 'upg-icons', 'banner', 'banner-title', 'banner-sub', 'cards', 'lu-level',
  'screen-menu', 'screen-levelup', 'screen-pause', 'screen-over', 'menu-best', 'btn-mute', 'btn-aim', 'aim-label',
  'damage-flash', 'btn-dash-touch', 'btn-ult-touch', 'ult-hud', 'ult-fill', 'ult-label',
  'btn-reroll', 'reroll-count',
  'ship-select', 'world-select', 'over-unlock', 'btn-restart', 'unlock-toast', 'ut-ship', 'ut-name', 'ut-title', 'over-title', 'over-stats', 'over-record', 'over-score', 'over-upg',
];

export class UI {
  constructor() {
    this.el = {};
    for (const id of IDS) this.el[id] = $(id);
    this.cache = {};
    this.bossTrails = [1, 1];
    this.cardsReady = false;
    this.choices = [];
    this.onPick = null;
    this.lastCombo = 0;
    this.bannerTimer = 0;
  }

  // ---- helpers con caché para no tocar el DOM sin necesidad ----
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].textContent = v; } }
  bar(id, f) {
    const r = Math.round(Math.max(0, Math.min(1, f)) * 500) / 500;
    const k = id + ':w';
    if (this.cache[k] !== r) { this.cache[k] = r; this.el[id].style.transform = `scaleX(${r})`; }
  }
  show(id, v) {
    const k = id + ':v';
    if (this.cache[k] !== v) { this.cache[k] = v; this.el[id].classList.toggle('hidden', !v); }
  }
  cls(id, name, v) {
    const k = id + ':' + name;
    if (this.cache[k] !== v) { this.cache[k] = v; this.el[id].classList.toggle(name, v); }
  }
  restartAnim(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

  showScreen(name) {
    for (const s of ['menu', 'levelup', 'pause', 'over']) this.show('screen-' + s, s === name);
  }
  setHud(v) { this.show('hud', v); }

  setMute(m) { this.el['btn-mute'].classList.toggle('muted', m); }
  setAim(mode) {
    this.el['btn-aim'].classList.toggle('mouse', mode === 'mouse');
    this.el['aim-label'].textContent = mode === 'mouse' ? 'RATÓN' : 'AUTO';
  }
  setMenuBest(best) {
    this.el['menu-best'].textContent = best.score > 0
      ? `RÉCORD: ${fmtNum(best.score)} · OLEADA ${best.wave} · ${fmtTime(best.time)}`
      : '';
  }

  updateHUD(g) {
    const p = g.player;
    this.bar('hp-fill', p.hp / p.maxHp);
    this.text('hp-text', `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`);
    const low = p.hp / p.maxHp < 0.3;
    if (this.cache.low !== low) { this.cache.low = low; this.el['hp-fill'].parentElement.classList.toggle('low', low); }
    this.bar('xp-fill', p.xp / p.xpNext);
    this.text('lvl', String(p.level));
    this.text('wave', `${g.wave}/${g.world.lastWave}`);
    this.text('timer', fmtTime(g.time));
    this.text('score', fmtNum(g.score));
    this.text('best', fmtNum(Math.max(g.best.score, g.score)));

    // Dash
    const dashF = p.dashCd <= 0 ? 1 : 1 - p.dashCd / p.dashMax;
    this.bar('dash-fill', dashF);
    this.cls('dash-bar', 'ready', p.dashCd <= 0);
    if (g.touch) {
      this.cls('btn-dash-touch', 'ready', p.dashCd <= 0);
      const cd = Math.round(dashF * 40) / 40;
      if (this.cache.cd !== cd) { this.cache.cd = cd; this.el['btn-dash-touch'].style.setProperty('--cd', cd); }
    }

    // Combo
    const showCombo = g.combo >= 2;
    this.show('combo', showCombo);
    if (showCombo) {
      this.text('combo-mult', 'x' + g.mult.toFixed(1).replace('.0', ''));
      this.text('combo-count', `${g.combo} COMBO`);
      this.bar('combo-fill', g.comboT / g.comboWindow);
      if (g.combo > this.lastCombo) this.restartAnim(this.el.combo, 'pop');
    }
    this.lastCombo = g.combo;

    // Jefe
    // Sobrecarga (habilidad definitiva)
    const firing = !!g.laser;
    const ultF = firing ? g.laser.t / g.laser.max : g.ult / 100;
    const ready = !firing && g.ult >= 100;
    this.bar('ult-fill', ultF);
    this.cls('ult-hud', 'ready', ready);
    this.cls('ult-hud', 'firing', firing);
    this.text('ult-label', firing ? 'RAYO ACTIVO' : ready ? '¡SOBRECARGA LISTA!' : `SOBRECARGA ${Math.floor(g.ult)}%`);
    if (g.touch) {
      this.cls('btn-ult-touch', 'ready', ready);
      const u = Math.round(ultF * 50) / 50;
      if (this.cache.ucd !== u) { this.cache.ucd = u; this.el['btn-ult-touch'].style.setProperty('--cd', u); }
    }

    // Jefe(s): una barra por miembro (los Gemelos muestran dos)
    const bg = g.bossGroup;
    const bossVis = !!bg && bg.members.some((m) => m.spawnT < m.spawnMax - 0.3);
    if (bossVis && !this.cache['boss-bar:v']) this.layoutBossBar();
    this.show('boss-bar', bossVis);
    if (bg) {
      this.text('boss-name', bg.name);
      this.show('boss-b2', bg.members.length > 1);
      bg.members.forEach((m, i) => {
        const suf = i ? '2' : '';
        const f = m.dead || m.dying > 0 ? 0 : Math.max(0, m.hp / m.maxHp);
        this.bar('boss-fill' + suf, f);
        const tr = this.bossTrails[i] ?? 1;
        this.bossTrails[i] = Math.max(f, tr - 0.004 - (tr - f) * 0.04);
        this.bar('boss-trail' + suf, this.bossTrails[i]);
        const col = m.fury ? 'linear-gradient(90deg, #ff0040, #ff9100)' : m.barColor;
        if (this.cache['bc' + i] !== col) { this.cache['bc' + i] = col; this.el['boss-fill' + suf].style.background = col; }
      });
    } else this.bossTrails = [1, 1];
  }

  // En pantallas estrechas la barra del jefe va justo debajo del HUD izquierdo
  // (que crece con los iconos de mejoras) para no taparlo
  layoutBossBar() {
    const narrow = innerWidth <= 1100;
    const top = narrow ? Math.round(document.querySelector('.hud-tl').getBoundingClientRect().bottom + 12) : 18;
    this.el['boss-bar'].style.top = top + 'px';
    this.el.combo.style.top = document.body.classList.contains('touch') ? (narrow ? top + 56 : 62) + 'px' : '';
  }

  renderUpgradeIcons(p, target = 'upg-icons') {
    const html = ALL_UPGRADES
      .filter((u) => p.upg[u.id])
      .map((u) => `<div class="upg-ico" style="--c:${u.color}" title="${u.name}">${u.icon}<i>${p.upg[u.id]}</i></div>`)
      .join('');
    this.el[target].innerHTML = html;
    if (target === 'upg-icons') this.layoutBossBar();
  }

  // Selector de naves del menú
  renderShipSelect(selected, isUnlocked, onSelect) {
    const el = this.el['ship-select'];
    el.innerHTML = SHIPS.map((s) => {
      const open = isUnlocked(s.id);
      const cls = ['ship-card', open ? '' : 'locked', s.id === selected ? 'sel' : ''].join(' ');
      const body = open
        ? `<div class="sc-stats">${s.stats}</div>`
        : `<div class="sc-lock">${LOCK_SVG}<span>${s.req}</span></div>`;
      return `<button class="${cls}" data-id="${s.id}" style="--c:${s.color}" aria-pressed="${s.id === selected}">
        <div class="sc-icon">${shipSVG(s.id, s.color)}</div>
        <div class="sc-name">${s.name}</div>
        <div class="sc-tag">${open ? s.tag : 'BLOQUEADA'}</div>
        ${body}
      </button>`;
    }).join('');
    el.querySelectorAll('.ship-card').forEach((b) => b.addEventListener('click', (e) => {
      e.currentTarget.blur();
      const id = b.dataset.id;
      if (!isUnlocked(id)) { this.restartAnim(b, 'denied'); onSelect(null); return; }
      onSelect(id);
    }));
  }

  // Selector de mundos del menú: los bloqueados o en construcción no se pueden elegir
  renderWorldSelect(selected, onSelect) {
    const el = this.el['world-select'];
    el.innerHTML = WORLDS.map((w) => {
      const open = worldProgress.isUnlocked(w.id);
      const playable = open && w.ready;
      const done = worldProgress.isCompleted(w.id);
      const cls = ['world-chip', playable ? '' : 'locked', w.id === selected ? 'sel' : ''].join(' ');
      const info = !open ? `${LOCK_SVG}<span>${w.req}</span>` : !w.ready ? `<span>${w.soon}</span>` : `<span>${w.desc}</span>`;
      return `<button class="${cls}" data-id="${w.id}" style="--c:${w.color}" aria-pressed="${w.id === selected}">
        <span class="wc-num">MUNDO ${w.id}${done ? ' <i class="wc-done" title="Completado">★</i>' : ''}</span>
        <span class="wc-name">${playable ? w.name : open ? w.name : '???'}</span>
        <span class="wc-info">${info}</span>
      </button>`;
    }).join('');
    el.querySelectorAll('.world-chip').forEach((b) => b.addEventListener('click', (e) => {
      e.currentTarget.blur();
      const id = +b.dataset.id;
      if (!worldProgress.isPlayable(id)) { this.restartAnim(b, 'denied'); onSelect(null); return; }
      onSelect(id);
    }));
  }

  unlockToast(ship, title = '¡NUEVA NAVE DESBLOQUEADA!', name = ship.name) {
    const t = this.el['unlock-toast'];
    t.style.setProperty('--c', ship.color);
    this.el['ut-ship'].innerHTML = shipSVG(ship.id, ship.color);
    this.el['ut-title'].textContent = title;
    this.el['ut-name'].textContent = name;
    this.restartAnim(t, 'show');
  }

  banner(title, sub = '', type = '') {
    this.el['banner-title'].textContent = title;
    this.el['banner-sub'].textContent = sub;
    const b = this.el.banner;
    b.className = type;
    void b.offsetWidth;
    b.className = 'show ' + type;
  }

  damageFlash() { this.restartAnim(this.el['damage-flash'], 'on'); }

  showLevelUp(choices, p, onPick, levelNum) {
    this.choices = choices;
    this.onPick = onPick;
    this.cardsReady = false;
    this.el['lu-level'].textContent = String(levelNum);
    this.el['reroll-count'].textContent = String(p.rerolls);
    this.el['btn-reroll'].disabled = p.rerolls <= 0;
    this.el.cards.innerHTML = choices.map((u, i) => {
      const cur = p.upg[u.id] || 0;
      const next = cur + 1;
      const pips = u.fallback ? '' : `<div class="card-pips">${Array.from({ length: u.max }, (_, k) =>
        `<i class="${k < cur ? 'on' : k === cur ? 'on new' : ''}"></i>`).join('')}</div>`;
      return `<div class="card" data-i="${i}" style="--c:${u.color};--d:${i * 90}ms">
        <div class="card-key">${i + 1}</div>
        ${cur === 0 && !u.fallback ? '<div class="card-new">NUEVO</div>' : ''}
        <div class="card-tag">${u.tag}</div>
        <div class="card-icon">${u.icon}</div>
        <div class="card-name">${u.name}</div>
        <div class="card-desc">${u.desc(next)}</div>
        ${pips}
      </div>`;
    }).join('');
    this.el.cards.querySelectorAll('.card').forEach((c) => {
      c.addEventListener('click', () => this.pickCard(+c.dataset.i));
    });
    this.showScreen('levelup');
    setTimeout(() => { this.cardsReady = true; }, 380);
  }

  pickCard(i) {
    if (!this.cardsReady || !this.choices[i]) return;
    this.cardsReady = false;
    const cards = this.el.cards.querySelectorAll('.card');
    cards.forEach((c, k) => c.classList.add(k === i ? 'picked' : 'discard'));
    const u = this.choices[i];
    setTimeout(() => this.onPick && this.onPick(u), 260);
  }

  showGameOver(g, stats, isRecord, victory, nextWorld = null) {
    const t = this.el['over-title'];
    t.textContent = victory ? `MUNDO ${g.world.id} COMPLETADO` : 'SISTEMA DESTRUIDO';
    t.className = 'glow-title ' + (victory ? 'victory' : 'danger');
    this.el['over-record'].classList.toggle('hidden', !isRecord);
    // Primera victoria: anuncia el mundo que se desbloquea
    const un = this.el['over-unlock'];
    un.classList.toggle('hidden', !nextWorld);
    if (nextWorld) {
      un.style.setProperty('--c', nextWorld.color);
      un.textContent = nextWorld.ready
        ? `MUNDO ${nextWorld.id} DESBLOQUEADO · ${nextWorld.name}`
        : `MUNDO ${nextWorld.id} DESBLOQUEADO · ${nextWorld.soon.toUpperCase()}`;
    }
    this.el['btn-restart'].firstChild.textContent = victory ? 'JUGAR DE NUEVO ' : 'REINICIAR ';
    const items = [
      ['TIEMPO', fmtTime(stats.time)],
      ['OLEADA', stats.wave],
      ['NIVEL', stats.level],
      ['ELIMINACIONES', fmtNum(stats.kills)],
      ['COMBO MÁX.', stats.maxCombo],
      ['DAÑO INFLIGIDO', fmtNum(stats.dmg)],
    ];
    this.el['over-stats'].innerHTML = items.map(([l, v], i) =>
      `<div class="stat" style="animation-delay:${150 + i * 70}ms"><span class="lbl">${l}</span><b>${v}</b></div>`).join('');
    this.renderUpgradeIcons(g.player, 'over-upg');
    // Conteo animado de la puntuación
    const el = this.el['over-score'];
    const target = stats.score;
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / 900);
      el.textContent = fmtNum(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    this.showScreen('over');
  }
}
