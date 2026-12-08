# MEJORAS — NEON OVERDRIVE

Plan de mejora basado en el análisis de Game Design Theory (MDA, canal de flow, Teoría de la Autodeterminación, balance y progresión).
Fecha del análisis: 2026-12-03.

---

## 1. LO QUE NO SE DEBE TOCAR (Mecánicas aprobadas)

Estos elementos ya funcionan bien. Ninguna mejora debe romperlos ni debilitarlos.

- **Game feel / feedback inmediato** — hit-stop en enemigos grandes y al recibir daño, temblor de cámara por "trauma" cuadrático, distorsiones (warps), chispas, flash de daño (`main.js`: `step`, `addShake`, `addWarp`, `damageEnemy`, `killEnemy`, `hurtPlayer`).
- **Telegrafía de todas las amenazas** — son la base de que las muertes se sientan justas:
  - Anillo convergente al aparecer un enemigo (`enemies.js` → `Enemy.draw`, `spawnT` 0,65 s).
  - Carga visible del disparo del Vigía (`charge`, últimos 0,5 s).
  - Láser del Francotirador: 1,5 s de apuntado y bloqueo en los últimos 0,35 s.
  - Marca de destino del Espectro de Fase antes de reaparecer.
  - Radio de explosión visible del Detonador durante la mecha de 1 s.
  - Carril con chevrons de las embestidas y avisos `*Tele` de los jefes (`TELE_TIME`).
- **Introducción escalonada de enemigos** — uno nuevo por oleada, con banner + texto flotante y aparición con peso ×1,6 en su oleada de estreno (`main.js` → `waveDef`, `NEW_TYPES`, `NEW_INFO`).
- **Identidad táctica de los enemigos** — Nexo (prioridad de objetivo), Pozo Gravitacional (atrae y curva balas), Detonador (su explosión daña también a enemigos), Espectro (teletransporte delante del jugador). Las dinámicas emergentes que generan se conservan.
- **Gemelos Binarios** — rayo que los une cruzando la arena, modo furia del superviviente y bonus de "Sincronía Perfecta" (< 4 s entre muertes, +4000 × nivel). Es el mejor diseño del juego.
- **Válvulas de alivio** — nova al subir de nivel (empuje en radio 260 + 0,5 s de invulnerabilidad), empuje de enemigos al recibir daño (radio 180), 1 s de invulnerabilidad tras un golpe, onda del jefe al morir que limpia enemigos menores + 3 gemas de curación de 25.
- **Dash invulnerable** que atraviesa balas (`dashDur` 0,2 s, `dashMax` 1,4 s) y la embestida del Titán.
- **Bucle principal** matar → gemas → XP → elegir 1 de 3 cartas → más poder.
- **Colores de las gemas** en tonos dorados que ningún enemigo usa (`gemColor`).
- **Pausa automática** al perder el foco o cambiar de pestaña.
- **Controles táctiles** (joystick flotante, botones DASH/ULT).

---

## 2. LISTA DE MEJORAS PENDIENTES

Ordenadas de mayor a menor prioridad.

### 🔴 Prioridad alta

- [x] **1. Corregir la curva de poder (el jugador escapa del canal de flow)**
  - **Problema:** la vida de los enemigos crece linealmente (`hpMult = 1 + (n - 1) * 0.22`, ×3 en la oleada 10), mientras el daño del jugador crece multiplicativamente (Núcleo ×2,25 · Turbo ×3,05 · Triple ×7 proyectiles ≈ **×48 DPS** del arma principal, sin contar efectos al impactar). Desde la oleada 7–8 el juego cae en el aburrimiento.
  - **Propuesta:**
    - Cambiar a escalado exponencial suave: `this.hpMult = Math.pow(1.18, n - 1);`
    - Complementar subiendo la densidad (`max`, `rate1` en `waveDef`) y añadiendo elementos nuevos (ver mejora 2) en lugar de depender solo de la vida.
    - Validar con pruebas de juego que las oleadas 1–3 siguen sintiéndose igual (1,18 ≈ 1,22 lineal al principio).
  - **Archivos:** `js/main.js` (`startWave`, `waveDef`).

- [ ] **2. Rellenar el precipicio de contenido tras la oleada 6**
  - **Problema:** `NEW_TYPES` termina en la oleada 6; después solo suben los números y los jefes MK-n. La estética de *Discovery* desaparece justo cuando el jugador ya domina el juego.
  - **Propuesta:**
    - **Enemigos élite** a partir de la oleada 7: variantes con un modificador (rápido, escudado o que se divide), más vida, color/aura distintivos y más XP.
    - **Eventos de oleada:** lluvia de Detonadores, arena que se encoge, etc.
    - Opcional: **tercer jefe** en la rotación.
  - **Archivos:** `js/main.js` (`waveDef`, `NEW_TYPES`, `startWave`, `updateWaves`), `js/enemies.js` (`Enemy`, `ENEMY_TYPES`, dibujo de élites / nuevo jefe).
  - **Avance (2026-12-03):** ya existe la estructura por actos y hay **tipos de oleada** (Asalto / Enjambre / Asedio) barajados por acto (ver registro). Siguiente: añadir los tipos **Evento** y **Caza** a `WAVE_KINDS` (entran solos en la bolsa de cada acto), **élites** y el ~~**tercer jefe** en la oleada 11~~ ✅ hecho: el **Cartógrafo** (ver registro).

### 🟠 Prioridad media

- [x] **3. El auto-apuntado debe priorizar objetivos tácticos**
  - **Problema:** el banner del Nexo dice "ELIMÍNALO PRIMERO", pero el auto-apuntado dispara siempre al enemigo más cercano (`nearestEnemy(p.x, p.y, 700)`), y el Nexo huye y se esconde detrás de sus aliados. En modo AUTO (y en móvil, que siempre lo es) el jugador no puede cumplir la instrucción: falta de autonomía.
  - **Propuesta:** dentro del radio de 700, priorizar Nexos (`support`) y Francotiradores (`sniper`) sobre el más cercano, salvo que haya una amenaza inmediata (p. ej. un enemigo a menos de ~150 unidades). Alternativa: que el dash marque un objetivo.
  - **Archivos:** `js/main.js` (`updatePlayer` → apuntado, `nearestEnemy` o una nueva función de selección de objetivo).

- [x] **4. Romper la estrategia dominante de las mejoras** *(aplicados A + B + C; las evoluciones pasaron a la mejora 4b)*
  - **Problema:** Disparo Triple multiplica todos los efectos al impactar (cadena, explosivas y rebote se activan por bala). Lo que ya tienes pesa ×1,15 al sortear, así que se refuerza apilar. Imán, Propulsores y Nanorreparación quedan como cartas trampa. No hay *reroll* ni *banish*.
  - **Propuesta:**
    - Darle un compromiso a Triple: **−20 % de daño por bala** (p. ej. multiplicador `0.8` aplicado al daño de cada proyectil cuando `multishot > 1`).
    - Sinergias o evoluciones explícitas que premien builds alternativas (p. ej. Imán + Nanorreparación, Propulsores + Pulso de Plasma).
    - **1–2 rerolls por partida** en la pantalla de subida de nivel.
  - **Archivos:** `js/upgrades.js` (`UPGRADES`, `rollChoices`), `js/main.js` (`updateWeapons`, `openLevelUp`), `js/ui.js` (botón de reroll en `showLevelUp`).

- [ ] **4b. Evoluciones de mejoras** *(separada de la mejora 4: es contenido nuevo)*
  - **Propuesta:** con dos mejoras al máximo aparece una carta especial de evolución. Ejemplos: Propulsores + Pulso de Plasma → el dash lanza una nova; Imán + Nanorreparación → las gemas curan 1 punto.
  - **Archivos:** `js/upgrades.js` (nueva lista de evoluciones, `rollChoices`), `js/main.js` (efectos), `js/ui.js` (estilo de la carta de evolución).

- [x] **5. Que el combo afecte al juego, no solo a la puntuación** *(hecho: el combo acelera la carga de la ult hasta ×2, ver registro "Rework de la ult")*
  - **Problema:** el multiplicador (`mult = min(10, 1 + floor(combo/5) * 0.5)`) solo multiplica los puntos, y los puntos solo sirven para el récord. Perder el combo no tiene consecuencia de juego.
  - **Propuesta:** que el combo acelere la carga de la ult y/o aumente el XP de las gemas. Por ejemplo: `ULT_PER_KILL * this.mult` en `registerKill`, o un bonus de XP proporcional a `mult`.
  - **Archivos:** `js/main.js` (`registerKill`, `collectGem`, `addUlt`, `mult`).

- [x] **6. Revisar el ritmo de carga de la ult** *(hecho en el "Rework de la ult", 2026-12-04)*
  - **Dato:** con Dardos hacen falta ~250 bajas por ult (0,3 por baja + 0,1 por XP); un jefe da 12.
  - **Propuesta:** medir en pruebas cuántas veces se usa por partida. Si es menos de ~1 vez cada 2 oleadas, subir `ULT_PER_KILL` / `ULT_PER_XP` o combinarlo con la mejora 5.
  - **Archivos:** `js/main.js` (constantes `ULT_PER_XP`, `ULT_PER_KILL`, `ULT_PER_BOSS`).

### 🟡 Prioridad baja

- [ ] **7. Reforzar la meta-progresión y proteger el desbloqueo**
  - **Problema:** solo hay 3 naves; Titán se desbloquea muy pronto (primer jefe, oleada 3). El botón secreto ◆ (`btn-secret`) desbloquea todas las naves y elimina la motivación de logro.
  - **Propuesta:**
    - Quitar el botón secreto o ponerlo detrás de un flag de depuración (p. ej. `?debug` en la URL).
    - Añadir más hitos: logros, una nave por jefe MK-2, modificadores de dificultad tipo "heat".
  - **Archivos:** `js/main.js` (`bindUI`, `unlockShip`), `js/ships.js` (`SHIPS`, `progress`), `index.html` (`#btn-secret`).

- [x] **8. Añadir un objetivo final y una condición de victoria** *(hecho con los mundos: el Mundo 1 termina al vencer al Cartógrafo, ver registro 2026-12-04)*
  - **Problema:** `showGameOver(victory)` acepta una victoria, pero nunca se llama con `true`; es código muerto. El menú dice "sobrevive hasta el jefe de la oleada 3", pero no pasa nada al conseguirlo.
  - **Propuesta:** definir una meta ("derrota a 3 jefes" o "aguanta 15 min") que llame a `showGameOver(true)` ("SIMULACIÓN COMPLETADA") y luego ofrecer un modo infinito. Actualizar el texto `.hint` del menú.
  - **Archivos:** `js/main.js` (`updateBossDeath`, `showGameOver`), `js/ui.js` (`showGameOver`), `index.html` (texto `.hint`).

- [x] **9. Reducir el ruido visual de los números de daño** *(hecho 2026-12-07 en la Fase 0 del Mundo 2: fusión por enemigo cada 0,12 s, ver `MUNDO2.md`)*
  - **Problema:** se muestra un número en cada impacto. Con 7 proyectiles, cadena y explosiones, tapan las telegrafías (la mayor fortaleza del juego).
  - **Propuesta:** a partir de cierto volumen, mostrar solo críticos y golpes grandes, o agrupar el daño por enemigo en un único número acumulado.
  - **Archivos:** `js/main.js` (`damageEnemy`), `js/particles.js` (`FX.text`).

---

## 3. REGISTRO DE CAMBIOS APLICADOS

<!-- Formato sugerido:
### AAAA-MM-DD — Mejora N: título
- **Qué se modificó:** archivos y cambios.
- **Probado:** sí / no — cómo se probó y resultado.
- **Notas:** efectos secundarios o ajustes pendientes.
-->

### 2026-12-03 — Mejora 1: Corregir la curva de poder
- **Qué se modificó (`js/main.js`):**
  - Nuevas constantes `HP_GROWTH = 1.18` y `hpMultFor(n) = 1.18^(n-1)` junto a `xpFor`.
  - `startWave`: `this.hpMult = hpMultFor(n)` (antes `1 + (n - 1) * 0.22`). Afecta a todos los enemigos normales y a los hijos del Fractal. Los jefes **no** cambian (siguen con su escalado propio por MK).
  - `waveDef` (oleadas normales ≥ 4): desde la oleada 7 se suma `+0.1 × (n-6)` a `rate1` y `+4 × (n-6)` a `max`, con un tope de **150** enemigos vivos por rendimiento.
- **Valores resultantes:**

  | Oleada | hpMult antes | hpMult ahora | max | rate1 |
  |---|---|---|---|---|
  | 2 | 1,22 | 1,18 | 75 | 3,00 |
  | 4 | 1,66 | 1,64 | 93 | 3,55 |
  | 5 | 1,88 | 1,94 | 101 | 3,90 |
  | 7 | 2,32 | 2,70 | 121 | 4,70 |
  | 10 | 2,98 | 4,44 | 150 | 6,05 |
  | 15 | 4,08 | 10,15 | (jefe) | — |

- **Probado:** sí, parcialmente (técnico).
  - En el navegador, vía `window.__neon`: los valores de la tabla salen de `startWave`/`waveDef`, y un Dardo de la oleada 10 tiene 53 de vida (12 × 4,44). ✔
  - Se simularon 10 s de la oleada 7: genera enemigos con normalidad y no hay errores en la consola. ✔
  - **Pendiente:** una partida real hasta la oleada 8–10 con una build fuerte para confirmar que vuelve la tensión sin volverse un muro.
- **Notas:** si las oleadas 9+ resultan demasiado duras, bajar `HP_GROWTH` a 1,15–1,16. Los jefes MK-2/MK-3 siguen con escalado lineal (`1 + 0,9·(nivel-1)`); puede que haya que revisarlos más adelante.

### 2026-12-03 — Mejora 3: Auto-apuntado inteligente (prioridad móvil)
- **Decisión de diseño:** en móvil no hay un dedo libre para apuntar (pulgar izquierdo = movimiento, derecho = dash/ult), así que se descartó "tocar para marcar". El modo AUTO decide mejor y la agencia del jugador está en el **movimiento**: el Nexo se sigue escondiendo tras sus aliados y hay que rodear la manada para abrir línea de tiro (esto da valor extra a Perforantes y Rebotantes).
- **Qué se modificó (`js/main.js`):**
  - Constantes nuevas: `AIM_RANGE = 700`, `AIM_THREAT = 160`, `AIM_SWITCH = 0.7` y `AIM_W = { support: 3, sniperAim: 3, sniper: 1.8, boss: 1.5 }` (resto = 1).
  - `aimWeight(e)`: peso por tipo. El Francotirador vale ×3 mientras **apunta**, porque matarlo cancela el rayo.
  - `pickTarget(p)`: sustituye a `nearestEnemy` **solo** en el apuntado del jugador (modo AUTO).
    1. Si hay un enemigo a menos de 160 → el más cercano, siempre (amenaza inmediata).
    2. Si no → nota = `distancia / peso`; gana la menor.
    3. Histéresis: el objetivo actual (`p.lock`) se mantiene salvo que muera, salga del radio o aparezca otro con nota ≤ 70 % de la suya. Esto estabiliza también el rayo de la ult, que sigue a `p.aim`.
  - `drawPlayer`: si el objetivo es prioritario (peso > 1), la mira es **dorada**, más grande, gira más rápido y lleva un anillo pulsante.
  - Sin cambios: el modo RATÓN de PC, los drones y los misiles (siguen con el más cercano).
- **Probado:** sí (técnico, en el navegador vía `window.__neon`, con enemigos colocados a mano):
  - Nexo a 600 vs Dardo a 250 → Nexo. ✔
  - Dardo a 150 → Dardo (amenaza inmediata). ✔
  - Dardo a 190 con objetivo fijado → se mantiene el Dardo (histéresis). ✔
  - Dardo se aleja a 400 → cambia al Nexo. ✔
  - Francotirador a 650 moviéndose vs Dardo a 300 → Dardo; apuntando → mantiene el Dardo a 300 (histéresis) y cambia al Francotirador si el Dardo está a 350. ✔
  - Captura: la mira dorada sobre el Nexo, y la nave le dispara aunque los Dardos estén más cerca. ✔ Sin errores en la consola.
  - **Pendiente:** probarlo jugando en un móvil real (sensación de la histéresis y de la distancia de amenaza).
- **Notas:** valores para ajustar si hace falta: `AIM_THREAT` (subir a ~200 si en móvil se siente arriesgado) y `AIM_SWITCH` (0,6 = cambia menos de objetivo, 0,8 = más). Si se añaden nuevos jefes en otro chat, heredan el peso ×1,5 automáticamente por `isBoss`.

### 2026-12-03 — Mejora 4: Romper la estrategia dominante (paquete A + B + C)
- **A · Ajustar Disparo Triple** (`js/upgrades.js`, `js/main.js`):
  - Peso en el sorteo: **1,4 → 1,0**.
  - Nuevo `p.spreadDmg = 0.8`: con más de una bala por ráfaga, cada bala hace **−20 %** de daño (`updateWeapons`). Triple 3 pasa de ×7 a ×5,6. Las descripciones de la carta lo indican.
- **B · Rerolls** (`index.html`, `css/style.css`, `js/ui.js`, `js/main.js`):
  - Botón amarillo **"⟳ CAMBIAR CARTAS (n)"** bajo las cartas, grande para el pulgar (mín. 52 px de alto; 44 px en pantallas bajas); tecla **R** en PC (oculta en táctil).
  - **2 por partida** (`REROLLS_START`) y **+1 por cada jefe derrotado** (texto flotante "+1 REROLL").
  - `openLevelUp` guarda el callback (`luPick`, `luLevel`) y el nuevo `rerollLevelUp()` vuelve a sortear. Bloqueado mientras las cartas se animan (evita gastar dos por un doble toque). Con 0 rerolls el botón se desactiva.
- **C · Revivir las cartas débiles** (`js/upgrades.js`, `js/main.js`):
  - **Imán Cuántico:** además **+10 % de XP por nivel** (`p.xpMult`, aplicado en `collectGem`). No afecta a la carga de la ult.
  - **Propulsores Iónicos:** el dash deja una **estela de plasma** verde (puntos cada 0,025 s que duran 0,6 s, radio 18) que hace **10 × nivel × dmgMult** por toque, como mucho cada 0,25 s por enemigo (`updateTrail`, `drawTrail`; constantes `TRAIL_*`).
  - **Nanorreparación:** además regenera **0,5 × nivel** de integridad por segundo (`p.regen`, en `updatePlayer`).
- **Probado:** sí (técnico, en el navegador vía `window.__neon`):
  - Peso de Triple = 1,0; con Triple 1 → 3 balas de 5,6 (nave Tecnomante, base 7 × 0,8). ✔
  - Imán 1: una gema de 5 da 5,5 XP. ✔ · Nano 1: +0,5 de vida en 1 s. ✔
  - Estela (sin drones ni orbitales): un Bastión parado a 120 recibe 30 de daño en ~0,66 s (3 toques de 10). ✔
  - Rerolls: empieza con 2; tras un reroll cambian las cartas y el contador baja a 1; un segundo reroll inmediato queda bloqueado; al llegar a 0 el botón se desactiva; al derrotar un jefe sube +1. ✔
  - Móvil (375×812, táctil): el botón se ve bajo las 3 cartas, la tecla R queda oculta y **tocarlo** cambia las cartas. ✔ Sin errores en la consola.
  - **Pendiente:** partidas reales para confirmar que salen builds distintas (cañón / dash / supervivencia) y que la estela se siente útil.
- **Notas:** si Triple queda floja, subir `spreadDmg` a 0,85. Si la estela es demasiado fuerte con muchos niveles de Núcleo, bajar `TRAIL_DMG`. Las evoluciones quedan como mejora 4b.

### 2026-12-03 — Mejora 2 (parte 1): Jefes por actos + escolta temática
- **Calendario por actos** (`js/main.js`): `isBossWave(n)` → jefe en la **oleada 3** y luego **cada 4** (7, 11, 15…). Cada acto: enseñar → enseñar → combinar → JEFE. `bossIndex` se adapta (3→1, 7→2, 11→3…); impar = Hipernúcleo, par = Gemelos.
- **El jefe ya no presenta enemigos nuevos:** `NEW_TYPES` pasa a Francotirador 2 · Detonador **4** · Nexo **5** · Espectro **6** · Pozo **8** (antes 3/4/5/6). Las oleadas de jefe fuerzan `intro: null`.
- **Escolta temática** (`BOSS_ESCORT`), sustituye a la mezcla general en las oleadas de jefe:
  - Hipernúcleo: Dardos 75 % + Fractales 25 % (presión de movimiento, sin balas extra que tapen sus patrones).
  - Gemelos: Dardos 60 % + Detonadores 40 % (su explosión de 150 daña a los gemelos: premia atraerlos).
- **Respiro en los cambios de fase:** cuando cambia la fase del Hipernúcleo o un Gemelo entra en furia, se dejan de generar enemigos y enjambres durante `BOSS_LULL` = 2 s (`updateWaves`, `bossLullT`).
- **Probado:** sí (técnico, en el navegador vía `window.__neon`, simulando frames):
  - `waveDef` 1–16: jefes en 3, 7, 11 y 15; presentaciones en 2, 4, 5, 6 y 8; ninguna en oleada de jefe. ✔
  - Oleada 7: aparecen los Gemelos con escolta de Dardos y Detonadores; al morir uno, el otro entra en furia y hay 2 s sin apariciones. ✔
  - Oleada 3: el Hipernúcleo pasa a fase 2 → respiro de 2 s; al morir empieza la oleada 4 con la presentación del Detonador. ✔ Sin errores en la consola.
  - **Pendiente:** partida real para sentir el nuevo ritmo (≈ 3,5 min entre jefes) y si la escolta de Detonadores es demasiado o poco intensa.
- **Notas:** el texto del menú ("jefe de la oleada 3") sigue siendo válido. Si la oleada 7 se hace larga sin jefe, bajar a "cada 3" cambiando solo `isBossWave`. Ajustar pesos en `BOSS_ESCORT` según las pruebas.

### 2026-12-03 — Purga antes del jefe + escolta por fases
- **Purga** (`purgeForBoss`, llamada desde `startWave` en las oleadas de jefe): onda blanca y roja desde el jugador que destruye a todos los enemigos y balas enemigas. Los enemigos activos **sueltan sus gemas** y suman puntos y bajas (sin combo, sin divisiones de Fractal ni mechas de Detonador); los que aún estaban apareciendo se desvanecen sin premio. Todas las gemas del suelo pasan a ser atraídas por el imán. Texto "ARENA PURGADA", warp, vibración y 0,5 s de cámara lenta.
- **Silencio antes del jefe:** pausa entre oleadas (3 s) + `BOSS_ENTRY_DELAY` = 1,5 s (antes 3 s) sin generar enemigos; el jefe entra en una arena vacía.
- **Escolta por fases** (`bossPhase()` según la vida total del grupo; un Gemelo en furia = fase 3): `ESCORT_RATE` → fase 1 **0** (duelo puro), fase 2 **0,45/s**, fase 3 **0,9/s**. Los enjambres solo desde la fase 2 (40 %). El respiro de 2 s (`BOSS_LULL`) usa ahora esta misma fase. Las oleadas de jefe ya no usan `rate0`/`rate1`.
- **Probado:** sí (técnico, en el navegador vía `window.__neon`, simulando frames):
  - Final de la oleada 6 con 78 enemigos y 42 balas → al empezar la 7 quedan 0 y 0, y todas las gemas son atraídas. ✔
  - Los Gemelos llegan solos y siguen solos 10 s en fase 1. ✔ Fase 2: respiro de 2 s y luego ~4 enemigos en 12 s. ✔ Furia (fase 3): ~22 enemigos en 10 s (con enjambre; tope de 24). ✔ Sin errores en la consola.
  - **Pendiente:** jugarlo de verdad. La fase 3 con un Gemelo en furia + escolta completa puede ser intensa: si lo es, bajar `ESCORT_RATE[3]` a 0,6 o quitar los enjambres de la fase 3.

### 2026-12-03 — Mejora 2 (parte 2): tercer jefe, el CARTÓGRAFO
- **Rotación** (`js/main.js`): `BOSS_ROTATION = ['core', 'twins', 'carto']` con `bossKind()` y `bossLevel()`. Oleada 3 Hipernúcleo · 7 Gemelos · **11 Cartógrafo** · 15 Hipernúcleo MK-2 · 19 Gemelos MK-2 · 23 Cartógrafo MK-2. `bossGroup.kind` guarda el tipo. El Cartógrafo no desbloquea nave.
- **Jefe** (`Cartographer` en `js/enemies.js`): rosa de los vientos azul tinta `#4d7cff`, radio 54, vida 3000 (escalado MK normal). Pregunta: **¿sabes no quedarte quieto en una zona?**
  - **Pluma:** al moverse deja un rastro de tinta (fresca/discontinua 0,6 s → seca y daña). Orbita al jugador, así que el jugador decide dónde dibuja.
  - **Meridianos** (aviso 1,1 s): líneas paralelas cada 280 px que cruzan la arena; fase 3 = cuadrícula. Después "pliega el mapa": 1,4 s quieto y recibe **×1,5 de daño** (`vuln`, aplicado en `damageEnemy`).
  - **Compás** (aviso 0,95 s, sigue al jugador hasta 0,3 s antes): círculo de tinta de radio 210 a tu alrededor (fase 2+: otro de 380).
  - **Sello** (fase 2+, aviso 1,3 s): cuadrado de 560 px donde estás; sal antes de que se seque (dura 4,5 s).
  - **Fase 3, "EL MAPA SE CIERRA":** los bordes se cubren de tinta (230 px por lado, avanza a 40 px/s, con línea discontinua del límite final).
  - Tinta: 12 de daño al jugador (con su 1 s de invulnerabilidad); el dash la atraviesa. **También daña a los enemigos normales** (18 × hpMult cada 0,4 s; el borde no) → atraerlos a la tinta es parte de la pelea.
- **Escolta propia** (excepción a la purga del jefe): `BOSS_ESCORT.carto` = Dardos 50 % + Bastiones 30 % + Fractales 20 %, y `ESCORT_RATE_CARTO = [0, 0.4, 0.6, 0.85]` → hay enemigos **desde la fase 1** (la tinta necesita víctimas). La purga de entrada se mantiene.
- **Render:** nuevo gancho `drawGround(c, t)` en los enemigos, dibujado antes de las gemas (la tinta va en el suelo).
- **Probado:** sí (técnico, en el navegador vía `window.__neon`, simulando frames): aparece en la oleada 11 con su nombre; recorre los estados de las 3 fases (idle, meridianos, plegado, compás, sello); el borde llega a 230; la tinta mata escolta (71 bajas en ~55 s de simulación). Sin errores en la consola.
  - **Pendiente:** partida real. Vigilar si el sello es demasiado justo en móvil (subir su aviso a 1,5 s).
- **Ajustes tras la primera prueba del usuario:** se quita la **pluma** (no se notaba); vida **3000 → 4200**; la tinta pasa a **rojo** `#ff4436` (cuerpo azul); los avisos muestran la silueta exacta en rojo que se intensifica, anillo que converge en compás y sello, y franja roja parpadeante antes de que se cierren los bordes. Probado por simulación: 3 fases sin errores.

### 2026-12-03 — Oleadas más cortas con forma de pico + respiro
- **Duración** (`waveDef`): oleada 1 **40 → 35 s**, oleada 2 **45 → 33 s**, resto **45 → 32 s**. Pausa entre oleadas normales **3 → 2 s** (`WAVE_BREAK`). Un acto de 3 oleadas pasa de ~2,4 min a ~1,7 min.
- **Forma** (`updateWaves`, constantes `WAVE_*`):
  - **Subida** (0-70 %): ritmo de `rate0` a `rate1`, como antes pero comprimido.
  - **Pico** (70 % → últimos 3 s): ritmo `rate1 × 1,5` + **enjambre garantizado** + aviso "¡OLEADA MÁXIMA!" (anillo rojo que converge, sonido `telegraph`, vibración leve) (`startSurge`).
  - **Respiro** (últimos 3 s, `WAVE_LULL`): no aparecen enemigos ni enjambres; el jugador limpia lo que queda y recoge gemas.
- **Compensación de XP:** ritmos de la oleada 2+ ×1,2 (`WAVE_RATE_COMP`). Oleada 4: ~117 enemigos de base por oleada frente a 126 antes (93 %), en un 30 % menos de tiempo. La oleada 1 no necesita compensación (mismos ~64).
- **Probado:** sí (técnico, en el navegador vía `window.__neon`, simulando frames). Oleada 4: subida 94 apariciones (incluye enjambres y la presentación del Detonador) → pico 52 → respiro 0 → pausa 0 → empieza la oleada 5. ✔ Sin errores en la consola.
  - **Pendiente:** partida real. Si el pico se hace excesivo, bajar `WAVE_SURGE_MULT` a 1,3; si se llega flojo al jefe, subir `WAVE_RATE_COMP` a 1,3.

### 2026-12-04 — Cartógrafo rediseñado como examen final del Mundo 1
- **Problema:** era el jefe más corto de los tres (4200 de vida en la oleada 11 → ~16 s en simulación), con ventanas de castigo muy generosas, ataques que nunca se combinaban y una escolta que no examinaba lo aprendido.
- **Qué se modificó (`js/enemies.js`, constantes `CARTO` y `CARTO_POOL`):**
  - **Fase 1:** igual, pero el plegado tras los meridianos dura **1,1 s** (antes 1,4).
  - **Fase 2:** **meridianos en dominó** (caen uno tras otro cada 0,25 s, en un sentido al azar) y **sello con puerta** (además del cuadrado, un círculo de tinta de radio 466 alrededor con **una sola puerta verde** y una flecha que la señala). El sello simple ya no se usa.
  - **Fase 3:** cuadrícula en dominó, sello con puerta, compás doble y **Rumbo**: 3 sellos de 380 px sobre tu posición, uno cada 0,9 s (aviso de 1 s cada uno).
  - **Última página** (por debajo del 10 %, una vez): borra toda la tinta, cubre la arena con una cuadrícula de 4×3 casillas **menos una casilla verde vecina a la tuya** (1,8 s para llegar; la tinta dura 2,2 s) y después se queda **3 s indefenso** (×1,5 de daño, banner "¡REMÁTALO!"). Sus tiempos no se aceleran con la fase.
  - Nuevo sistema de **formas pendientes** (`pending`): avisos con la silueta exacta que se secan más tarde (dominó, Rumbo, Última página).
- **Escolta por fase** (`worlds.js` → `bossEscortPhases.carto`, aplicada en `updateWaves`): fase 2 + **Francotiradores**; fase 3 + **Francotiradores y Detonadores**.
- **Vida:** `bossHp.carto` 4200 → **26000**.
- **Probado:** sí (técnico, en el navegador, piloto automático y build equivalente a la oleada 11: daño ×3,8 respecto a la de la oleada 3). Con 26000: **88 / 90 / 91 / 107 s**, pasando por las 3 fases, sellos con puerta, Rumbo y la Última página, y termina en la victoria del Mundo 1. Capturas del sello con puerta y de la Última página. Escolta comprobada por fases. Sin errores en la consola.
  - **Ojo:** el piloto automático no esquiva la tinta, así que no sirve para medir el peligro real. **Pendiente:** jugarlo; vigilar si Rumbo + Detonadores es demasiado en móvil y si 26000 se hace largo (bajar a 20000-22000).

### 2026-12-04 — Gemelos Binarios rediseñados: 3 fases, ataques conjuntos y más vida
- **Problema:** duraban poco (2 × 1600 de vida en la oleada 7) y se sentían lentos (cian a 150 px/s, ~2 s entre embestidas), con pocas balas y sin fases: solo cambiaba la furia.
- **Vida:** ahora en `worlds.js` → `bossHp` (`core` 2600, `twins` **6000 cada uno**, `carto` 4200). `spawnBoss` la aplica.
- **Clase `Twin` reescrita (`js/enemies.js`)**, con fases por la vida **conjunta** (constantes en `TWIN`, secuencias en `CHASER_PLAN` / `GUNNER_PLAN` / `FURY_PLAN`):
  - **Fase 1 · Sincronía:** cian a 220 px/s y 1,0-1,5 s entre embestidas. **Si choca contra la pared queda aturdido 1,2 s y recibe ×1,5 de daño** (anillo blanco giratorio). Magenta (210 px/s): abanico → **ráfaga de 3 disparos dirigidos** → anillo.
  - **Fase 2 · Tenaza** (banner "CAMPO BINARIO"): **Tenaza** (vuelan a lados opuestos en 0,45 s, carriles de aviso 0,9 s que se fijan 0,3 s antes, embisten a la vez; si chocan entre sí, los dos quedan aturdidos 1,1 s con "¡CHOQUE!") y **Rayo giratorio** (se colocan en una órbita de radio 420 en 1 s; el rayo gira 3 s y cambia de sentido a mitad, con flechas que parpadean en blanco antes del cambio). El magenta pasa al anillo doble desfasado.
  - **Fase 3 · Resonancia:** embestidas triples y **el rayo late** cada 3,2 s (parpadea 0,7 s en blanco con el hueco marcado en verde y suelta filas de balas perpendiculares a ambos lados).
  - **Furia mejorada:** ×1,5 (antes ×2) y **hereda un ataque**: el cian suelta un anillo al chocar contra la pared y el magenta empieza a embestir.
  - Los ataques conjuntos solo empiezan si el otro gemelo está libre; durante ellos el magenta no dispara (nunca más de 2 amenazas a la vez).
- **Rayo (`js/main.js`):** se **apaga** mientras se recolocan (línea discontinua de vista previa, nunca aparece encima del jugador) y **daña a los enemigos normales** (20 × hpMult cada 0,4 s: los Detonadores de la escolta explotan en él).
- **Probado:** sí (técnico, en el navegador, con un piloto automático que esquiva y builds equivalentes: daño ×1,9 respecto a la oleada 3):
  - Con 2800 de vida duraban ~32 s frente a ~62 s del Hipernúcleo → con **6000: 68 / 68 / 87 s**, con las 3 fases, Tenaza, Rayo giratorio, pulsos y furia en cada pelea.
  - Tenaza forzada: llegan a lados opuestos, fijan el mismo punto, chocan y quedan aturdidos. Capturas del rayo giratorio y del aviso del pulso. Sin errores en la consola.
  - **Pendiente:** jugarlo. Ajustes probables: `bossHp.twins` (5000-6500), `TWIN.chaseSpeed`, `TWIN.spinW` (velocidad de giro) y `TWIN.pulseEvery`.

### 2026-12-04 — Rework de la ult: de bomba a herramienta táctica (mejoras 5 y 6)
- **Problema:** la ult cargaba ~1 vez por minuto y casi nada durante los jefes (la fase 1 no tiene escolta), así que se guardaba desde la oleada anterior y quitaba el **30-70 % del Hipernúcleo** de un rayo (800 × daño en 2,5 s). Era un botón para saltarse al jefe.
- **Qué se modificó (`js/main.js`):**
  - **Carga:** por baja `ULT_PER_KILL` 0,3 → **0,75 × factor de combo** (`ultComboFactor`: ×1 sin combo → ×2 con multiplicador x5); por XP `ULT_PER_XP` 0,1 → **0,2**; se quita el +12 al vencer a un jefe. **Nuevo:** dañar a un jefe carga `ULT_PER_BOSS_PCT` = 3 % por cada 1 % de la vida total del encuentro (la pareja de Gemelos cuenta junta, `bossGroup.maxHp`) → **~1 ult por fase**. El daño del propio rayo no carga (opción `ult` en `damageEnemy`).
  - **Poder:** el rayo dura **1,2 s** (antes 2,5) y hace el **40 %** contra jefes (`LASER_BOSS_MULT`). Contra enemigos normales mantiene 320 de daño por segundo, el retroceso y el borrado de balas.
- **Probado:** sí (técnico, en el navegador, simulando las oleadas 4-6 con daño ×1,5 y Triple, 3 repeticiones):
  - Sin perder el combo: 13,5 / 23,6 / 19,3 s por ult · perdiéndolo cada 8 s: 19,2 / 16 / 28,8 s → **media ≈ 20 s** (antes ~60 s).
  - Quitar el 33 % al Hipernúcleo llena la barra (100 %). ✔
  - Rayo solo contra el Hipernúcleo con daño ×1,5: **269 de daño (10,3 %)**; antes ~1.200 (46 %). ✔ Sin errores en la consola.
  - **Pendiente:** jugarlo. Si se siente demasiado frecuente, bajar `ULT_PER_KILL` a 0,6; si el rayo se queda corto contra grupos, subir `LASER_TIME` a 1,5 s.

### 2026-12-04 — Mundos (paso 3): desbloqueos adaptados al mundo cerrado
- **Problema:** las condiciones venían del juego infinito. Superar la oleada 4 era lo mismo que vencer al primer jefe, el nivel 15 probablemente no se alcanza en 11 oleadas y el botón ◆ desbloqueaba todo en cualquier partida.
- **Qué se modificó:**
  - Cada jefe del Mundo 1 da una recompensa clara: **Hipernúcleo → TITÁN**, **Gemelos Binarios → TECNOMANTE**, **Cartógrafo → MUNDO 2**.
  - `js/main.js`: quitado el desbloqueo del Titán al empezar la oleada 5 (`startWave`) y el del Tecnomante al llegar al nivel 15 (`collectGem`). Solo desbloquea `unlockBossShip`.
  - `js/ships.js`: textos "Vence al Hipernúcleo (Mundo 1)" y "Vence a los Gemelos Binarios (Mundo 1)". `js/worlds.js`: el Mundo 2 pide "Vence al Cartógrafo (Mundo 1)".
  - **Botón ◆** (`btn-secret`): solo en modo de pruebas, con la dirección `?debug` (constante `DEBUG` en `main.js`). En una partida normal se elimina del menú. (Resuelve parte de la mejora 7.)
- **Probado:** sí (técnico, en el navegador): sin `?debug` no hay botón ◆; empezar la oleada 5 y llegar al nivel 15 no desbloquean nada; vencer al Hipernúcleo desbloquea el Titán y vencer a los Gemelos, el Tecnomante; con `?debug` el botón aparece y desbloquea las 3 naves. Sin errores en la consola. Se limpió el progreso de prueba.
- **Ideas para más adelante (no hechas):** ★ por nave (completar cada mundo con las 3 naves) y una nave nueva por mundo, para que la meta-progresión no se acabe con la primera victoria.

### 2026-12-04 — Mundos (paso 2): la configuración de cada mundo vive en `worlds.js`
- **Objetivo:** que crear un mundo nuevo sea escribir datos (y las clases de sus enemigos y jefes nuevos), sin tocar el motor.
- **Qué se movió de `js/main.js` a `WORLD_1` (`js/worlds.js`):** `BASE_MIX` → `baseMix` (+ `firstWaveMix` para la oleada 1), `NEW_TYPES` → `newTypes` (+ `introBoost` 1,6), calendario de jefes (`isBossWave`) → `bosses`, `BOSS_ESCORT` → `bossEscort` (+ `bossEscortMax` 24), `ESCORT_RATE` / `ESCORT_RATE_CARTO` → `escortRate.default` / `escortRate.carto`, `WAVE_KINDS` → `waveKinds` (+ `kindsFrom` 4), `HP_GROWTH` → `hpGrowth`, oleadas 1-2 → `fixedWaves`, fórmulas de ritmo y tope → `scaling`, límites de `typeCap` → `typeCaps` ([base, +1 cada N oleadas]), tipo de los enjambres → `swarmType`, muralla del Asedio → `waveKinds.siege.wall` (tipo, número y texto).
- **Motor (`js/main.js`):** `waveDef`, `waveKind`, `typeCap`, `isBossWave`, `hpMultFor`, `spawnSwarm`, `spawnWall`, `startSurge`, `startWave` y `updateWaves` leen `this.world`. `waveKind` calcula el inicio de cada acto a partir de los jefes del mundo (antes estaba fijo a "cada 4"). Se quedan en el motor las reglas comunes: forma de la oleada (`WAVE_*`), pausas, respiro del jefe, ult, combo, apuntado y la lista de nombres de jefes (`BOSS_TITLE`). Cambiar de mundo en el menú reinicia el fondo animado.
- **Probado:** sí (técnico, en el navegador). Con el mismo orden de tipos de oleada, `waveDef` de las oleadas 1-11, los límites por tipo y la vida de los enemigos dan **exactamente los mismos valores** que antes del cambio. Simulación: Asedio con muralla de 3 Bastiones, Enjambre con el estreno del Espectro y escolta del Cartógrafo por fases. Sin errores en la consola.
- **Notas:** los colores del fondo y la música todavía no dependen del mundo; se añadirán con el Mundo 2.

### 2026-12-04 — Mundos (paso 1): el Mundo 1 termina en el Cartógrafo
- **Decisión de diseño:** el juego pasa a tener **mundos**. Cada mundo es una **partida aparte** (se empieza en nivel 1) que termina al vencer a su último jefe. Mundo 1 = "LA SIMULACIÓN": oleadas 1–11, jefes Hipernúcleo (3), Gemelos (7) y Cartógrafo (11). Cubre la mejora 8 (condición de victoria).
- **Qué se modificó:**
  - Nuevo `js/worlds.js`: `WORLDS` (id, nombre, color, `lastWave`, `bosses` oleada→jefe, `ready`) y `worldProgress` (mundos completados en `neon.worlds`, récord por mundo en `neon.best.w<id>`; el Mundo 1 hereda el antiguo `neon.best`). El Mundo 2 existe como "PRÓXIMAMENTE" (`ready: false`).
  - `js/main.js`: fuera `BOSS_ROTATION`, `bossIndex` y `bossLevel` (sin MK-n; los jefes se crean siempre con nivel 1). `bossKind(n)` lee `world.bosses`. Al morir el último jefe → `winWorld()`: estado `victory` (4 s, `VICTORY_DELAY`), arena limpia (los restos sueltan gemas y el imán las atrae), sin daño al jugador, música fuera + fanfarria, banner "MUNDO 1 COMPLETADO" → `showGameOver(true)`. La primera victoria guarda el mundo como completado y anuncia el siguiente. Nuevos `savedWorld`, `renderWorlds`, `selectWorld` (`neon.world`) y `unlockBossShip`.
  - `js/ui.js`: `renderWorldSelect` (fichas de mundo con ★ si está completado y candado / "En construcción"), HUD de oleada como **n/11**, pantalla final "MUNDO n COMPLETADO" + aviso "MUNDO 2 DESBLOQUEADO · EN CONSTRUCCIÓN" y botón "JUGAR DE NUEVO".
  - `index.html` / `css/style.css`: `#world-select` sobre las naves (versión móvil a 2 columnas), `#over-unlock` y el texto del menú ("vence a los 3 jefes… oleada 11").
- **Probado:** sí (técnico, en el navegador vía `window.__neon`): los jefes salen en 3/7/11; vencer al Hipernúcleo pasa a la oleada 4; vencer al Cartógrafo → victoria, 0 enemigos, mundo guardado, récord del Mundo 1, título y botón correctos; morir sigue mostrando "SISTEMA DESTRUIDO". El menú se ve bien en escritorio y en móvil (375×812). Sin errores en la consola. Se restauró el `localStorage` de prueba.
  - **Pendiente:** jugar el Mundo 1 completo. El desbloqueo del Tecnomante "nivel 15" puede ser inalcanzable en 11 oleadas (paso 3 del plan de mundos). La configuración de oleadas y enemigos aún vive en `main.js` (paso 2: pasarla a `worlds.js`).

### 2026-12-03 — Tipos de oleada: Asalto, Enjambre y Asedio
- **Tipos** (`WAVE_KINDS` en `js/main.js`), cada uno con una pregunta distinta:
  | Tipo | Mezcla | Duración | Ritmo / tope | Pico | Pregunta |
  |---|---|---|---|---|---|
  | **Asalto** | La de siempre | 32 s | ×1 / ×1 | Enjambre de Dardos | ¿Gestionas el caos? |
  | **Enjambre** | Dardos 85 % + Fractales 15 % | 25 s | ×1,8 / ×1,3 | Enjambre; enjambres cada 5-7 s | ¿Te mueves sin parar? |
  | **Asedio** | Bastiones, Vigías, Francotiradores, Fractales, Nexo | 38 s | ×0,55 / ×0,6 | **Muralla**: fila de 3 Bastiones desde un lado (`spawnWall`) | ¿Priorizas y te posicionas? |
  - Asedio: sin enjambres, **XP ×1,5** por enemigo (`xpMult`, aplicado en `spawnEnemy`). Si un tipo llega a su tope (Francotirador, Fractal), sale un Bastión o un Vigía (`pickSpawnType` acepta un `fallback` en lista).
  - Solo aparecen los tipos de enemigo ya desbloqueados, y **el recién llegado de la oleada siempre se añade a la mezcla** (con su peso ×1,6), sea cual sea el tipo.
- **Sorteo por acto** (`waveKind`, `wavePlan`): desde la oleada 4, cada acto (3 oleadas entre jefes) baraja una **bolsa** con los tres tipos. No se repiten dentro de un acto y el orden cambia en cada partida (6 órdenes posibles). Las oleadas 1-2 son siempre Asalto. Se reinicia en `reset`.
- **Banner:** "OLEADA n · TIPO" (desde la 4) con la pista del tipo, o la de la amenaza nueva si hay estreno. Pico del Asedio: texto "¡MURALLA DE BASTIONES!".
- **Probado:** sí (técnico, en el navegador vía `window.__neon`, simulando frames):
  - En 20 partidas salen los 6 órdenes posibles en el acto 2; el estreno siempre está en la mezcla (p. ej. Detonador en un Enjambre, Pozo en un Asedio). ✔
  - Oleada 8 con build fuerte (daño ×12): Asalto 196 bajas en 32 s · Enjambre 275 en 25 s · Asedio 112 en 38 s → los tres acaban en un nivel parecido (5 / 5 / 6). La muralla del Asedio genera 3 Bastiones al empezar el pico. ✔
  - Banner: "OLEADA 4 · ASEDIO" + "NUEVA AMENAZA: DETONADOR INESTABLE…". ✔ Sin errores en la consola.
  - **Pendiente:** partida real. Vigilar que el Enjambre no se sienta demasiado fácil con builds de área, ni el Asedio demasiado lento (ajustar `rate` de cada tipo).


### 2026-12-07 — Mundo 2 "LA RED" completo (pasos 2-6 del plan, ver `MUNDO2.md`)
- **Qué es:** 12 oleadas y 3 jefes (Colmena Modular 4 · Sifón 8 · Coreógrafo Σ 12). Verbo nuevo: **cortar** hilos con el dash. Enemigos nuevos: Yunta, Tejedor, Ladrón, Reflejo, Pilón; los especiales del Mundo 1 vuelven en la ola 10. Tipos de oleada: ASALTO, RED, EXPOLIO, CERCO. Nave nueva: ENLACE (al vencer al Sifón). Cartas exclusivas: Filo Cortante y Rastro de Botín.
- **Código nuevo:** `js/hive.js`, `js/siphon.js`, `js/choreographer.js` (jefes); en `main.js` los hilos (`links`, `updateLinks`, `cutLink`), Ladrón/Pilones/Tejedor, la hoja de ENLACE y la fusión de números de daño (mejora 9); `worlds.js` → `WORLD_2` y `WORLD_3` (PRÓXIMAMENTE).
- **Balance medido (paso 6):** con un piloto automático que elige la primera carta (aiInput), el Mundo 1 se completa en ~585 s y el 2 en ~726 s (+24 %); nivel final 13 y 12; el ritmo de nivel por oleada es parecido (nv 5 en la oleada 4, nv 10 hacia la 7-9 del 1 y la 9-10 del 2). El daño recibido del piloto en oleadas normales es mayor en el Mundo 2 (los hilos), pero el piloto no esquiva hilos ni los corta: la dificultad real solo se juzga jugando.
- **Pendiente (tuyo):** jugar el Mundo 2 de principio a fin, en PC y en móvil. Orden de ajustes probables: duración y daño de los hilos (`LINK_*`), vida del Sifón y del Coreógrafo, escolta de cada jefe, y que ENLACE no sea demasiado fuerte.
