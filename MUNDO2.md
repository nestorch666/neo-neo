# MUNDO 2 — "LA RED" (diseño congelado, aprobado 2026-12-07)

Nada de este documento está implementado todavía. Cambios de diseño solo con acuerdo explícito y anotándolos aquí.

## Decisiones aprobadas
1. Base del Mundo 1 reutilizada (Dardo, Vigía, Bastión, Fractal); los especiales del Mundo 1 vuelven como callback en la ola 10.
2. 12 oleadas, jefes en 4, 8 y 12.
3. Jefes: Colmena Modular, Sifón, Coreógrafo Σ. (Metrónomo y Eco quedan para el Mundo 3.)
4. Tema "LA RED"; hilos blanco-plata.
5. Nave nueva ENLACE al vencer a Sifón.
6. 2 cartas exclusivas del Mundo 2 (cortables si hace falta).
7. Evoluciones de mejoras (4b) fuera del Mundo 2: paso global posterior.

## Pilares
1. **Cortar con intención**: el dash es un bisturí (nuevo verbo).
2. **Leer la red**: vínculos legibles de un vistazo.
3. **Cada jefe ataca algo distinto**: qué rompes primero (Colmena), tu economía de XP (Sifón), examen final (Coreógrafo).

## Reglas heredadas del Mundo 1
- Un enemigo nuevo por oleada de enseñanza, nunca en oleada de jefe.
- Acto = enseñar → enseñar → combinar → jefe.
- Cada jefe hace una pregunta distinta, con avisos legibles.
- Jefe final = examen de lo aprendido.
- Vida de jefes calibrada por simulación y luego jugada.

## Estructura
| Acto | Ola 1 / 5 / 9 | Ola 2 / 6 / 10 | Ola 3 / 7 / 11 | Ola 4 / 8 / 12 |
|---|---|---|---|---|
| I | Yunta | Tejedor | Combinar | JEFE Colmena Modular |
| II | Ladrón | Reflejo | Combinar | JEFE Sifón |
| III | Pilón | Veteranos del Mundo 1 | Combinar | JEFE Coreógrafo Σ |

Escalado inicial: `hpGrowth` 1,18 (a recalibrar). Duración objetivo de la partida ≈ 15 min.

## Enemigos nuevos
| Enemigo | Comportamiento | Contrajuego | Pregunta |
|---|---|---|---|
| Yunta (ola 1) | Dos Dardos unidos por un hilo que daña al cruzarlo. Si matas a uno, el otro se suelta y gana velocidad 3 s. | Cortar el hilo con el dash: desprogramados (quietos 1,5 s, XP extra). | ¿Cortas o matas? |
| Tejedor (ola 2) | Lento. Une hasta 3 aliados; los enlazados reciben −40 % de daño. | Un corte aísla a un enemigo. | ¿Priorizas? |
| Ladrón (ola 5) | Roba gemas del suelo y huye; si muere las devuelve. | Matarlo rápido. | ¿Proteges tu economía? |
| Reflejo (ola 6) | Copia tu posición en espejo respecto al centro y dispara hacia dentro. | Tu movimiento lo controla. | ¿Controlas tu rastro? |
| Pilón (ola 9) | Fijo; forma vallas de hilo con otros pilones. | Cortar la valla o rodearla. | ¿Lees el terreno? |

### Reglas de justicia de los hilos
- Nace atenuado; no daña hasta que termina el anillo de aparición (0,65 s).
- Daño bajo (~8, con la invulnerabilidad de 1 s); longitud máx. ~320 px; tope de hilos activos.
- Siempre debe existir un hueco alcanzable a pie o con dash.
- Las balas del jugador NO cortan hilos; solo el dash.

## Tipos de oleada
| Tipo | Pregunta | Desde |
|---|---|---|
| ASALTO | ¿Gestionas el caos? | ola 1 |
| RED (Yuntas y Tejedores) | ¿Cortas con intención? | ola 2 |
| EXPOLIO (Ladrones) | ¿Proteges tu XP? | ola 5 |
La bolsa por acto solo baraja los tipos ya desbloqueados (propiedad `from` por tipo).

## Jefes
- **Colmena Modular (ola 4)** — ¿Qué rompes primero? Núcleo + 5 módulos orbitando (escudo, cañón, invocador, imán, motor). F1: 3 módulos activos. F2: los 5, unidos al núcleo por hilos cortables con el dash. F3: núcleo expuesto y módulos fusionados. El objetivo se elige con la posición (auto-apuntado al más cercano; pesos `AIM_W` para módulos).
- **Sifón (ola 8)** — ¿Persigues o proteges? Absorbe gemas del suelo, crece y se cura; al golpearlo las suelta. Ataca el bucle de XP. No usar dorado (reservado a las gemas). Aviso claro antes de cada absorción.
- **Coreógrafo Σ (ola 12)** — examen final. Diseño en `JEFES.md` §1, con colores distintos al Cartógrafo (no azul cobalto) y una "Última página" equivalente (indefenso unos segundos al final). Escolta por fases con veteranos.

Duraciones objetivo: Colmena 70-80 s · Sifón 80-95 s · Coreógrafo 110-130 s. Vida: calibrar por simulación (no fijada).

## Progresión
- Nave ENLACE (dos drones unidos por un hilo que daña) al vencer a Sifón.
- Colmena: sin desbloqueo (+1 reroll de siempre). Coreógrafo: completa el mundo, ★ y anuncia el Mundo 3 (PRÓXIMAMENTE).
- Cartas exclusivas (`worlds:[2]`): **Filo Cortante** (cada corte con dash lanza una chispa que daña) y **Rastro de Botín** (gemas robadas marcadas y más atraídas). Opcionales.

## Fase 0 — preparación del motor (antes de crear contenido)
| Punto | Dónde | Cambio |
|---|---|---|
| Nombres de jefe | `main.js:32` (`BOSS_TITLE`) | A datos del mundo |
| Clase que crea cada jefe | `main.js:1488-1497` | Registro clase-por-jefe |
| `bossKind` con valor por defecto `'core'` | `main.js:1517` | Sin valor fijo |
| Recompensa por jefe | `main.js:1604-1605` | `bossReward` en `worlds.js` |
| Color del jugador, fondo, música | `main.js:51`, `audio.js` | Que lean el mundo |
| Banner "ALERTA" fijo a Gemelos | `main.js:1772` | Genérico |
| Tipos de oleada "desde la ola N" | `worlds.js` | Propiedad `from` |
| Cartas de un solo mundo | `upgrades.js` | Filtro por mundo en `rollChoices` |
| Ruido visual de números de daño (mejora 9) | `main.js`, `particles.js` | Hacerlo ahora |
| Tabla de colores | todo | Lista de colores usados para evitar choques |
Sistemas nuevos: **Hilo** (entidad con dos extremos: daña, se corta, se dibuja) y **corte por dash** (segmento del dash por frame vs. hilos, con `distSeg2`).

## Tabla de colores (inventario del Mundo 1 y reservas)
Regla: todo color nuevo del Mundo 2 se valida contra esta tabla al crear la entidad (pasos 2-5); si choca, se distingue por forma y brillo.

| Uso | Color |
|---|---|
| Jugador / Vanguardia · Gemelo cian | `#00f0ff` |
| Dardo · Gemelo magenta · borde de arena | `#ff2bd6` |
| Bastión | `#ff9100` |
| Vigía · cura | `#39ff14` |
| Fractal | `#00e5ff` |
| Francotirador | `#ff3355` |
| Detonador | `#ff7a00` |
| Nexo de Escudo | `#00ffc8` |
| Espectro | `#c77dff` |
| Pozo Gravitacional | `#9d4dff` |
| Hipernúcleo | `#ff2b5e` |
| Cartógrafo (cuerpo) · tinta · zona segura | `#4d7cff` · `#ff4436` · `#7dff5a` |
| Titán · Tecnomante | `#ff9100` · `#b44dff` |
| Mundo 2 · familia lima (Tejedor, Colmena y sus módulos) | `#c3ff4d` · `#b9ff3a` |
| Mundo 2 · Ladrón · Reflejo · Sifón (índigo) · nave ENLACE | `#ff8fb1` · `#8ad1ff` · `#6c63ff` · `#4d9bff` |
| **Reservado: gemas (dorado)** | `#fff2b3` `#ffc400` `#ffe45c` — ningún enemigo ni jefe |
| **Reservado Mundo 2: hilos** | blanco-plata `#e8f0ff` — nada más lo usa |

## Orden de trabajo y puertas
| Paso | Qué | Puerta |
|---|---|---|
| 0 | Congelar diseño (este documento) | ✅ aprobado |
| 1 | Fase 0: motor y datos | El Mundo 1 se comporta idéntico |
| 2 | Hilos, corte con dash, Yunta, olas 1-2 | Juegas y confirmas que cortar es divertido y legible |
| 3 | Acto I: Tejedor, ola 3, Colmena | Prueba real |
| 4 | Acto II: Ladrón, Reflejo, Sifón, nave Enlace | Prueba real |
| 5 | Acto III: Pilón, veteranos, Coreógrafo Σ | Prueba real |
| 6 | Balance completo, textos, Mundo 3 "PRÓXIMAMENTE", registro en MEJORAS/JEFES | Partida completa de ~15 min |

## Riesgos
- Hilos tapan la telegrafía → finos y blancos, tope de activos, mejora 9 antes.
- Dash en móvil sin apuntar → el corte depende del recorrido; probar en 375×812 desde el paso 2.
- Colmena vs. auto-apuntado → pesos para módulos y prueba temprana.
- Sifón frustra → gemas al golpearlo y aviso previo.
- Duración del mundo → objetivos y recalibrado por simulación en el paso 6.

## Registro
<!-- ### AAAA-MM-DD — Paso N: qué se hizo / probado / notas -->

### 2026-12-07 — Paso 1: Fase 0, motor preparado (sin contenido nuevo)
- **Jefes a datos:** `BOSS_BUILDERS` (main.js) construye cada jefe por id; `world.bossInfo[kind]` = `{ alert, ship }` (texto del aviso y nave que desbloquea). Fuera `BOSS_TITLE`, el `if` de los Gemelos y los desbloqueos fijos; `bossKind()` ya no devuelve `'core'` por defecto.
- **Tema por mundo:** `worlds.js` → `worldTheme(world)` (fondo, estrellas, rejilla, borde/esquinas de la arena, anillo de oleada, música por modo). Los valores por defecto son los del Mundo 1. `main.js` lee `this.theme` y la música pasa por `this.music(mode)`. Falta definir el tema real del Mundo 2 y sus canciones (en `audio.js` solo existen `normal` y `boss`).
- **Tipos de oleada:** propiedad opcional `from` en `waveKinds` (entra en la bolsa del primer acto que empieza en esa oleada o después).
- **Cartas por mundo:** `rollChoices(p, n, worldId)` respeta `worlds: [ids]` en una carta.
- **Mejora 9 (ruido de números de daño):** los golpes a un mismo enemigo se fusionan en un número cada 0,12 s (`NUM_MERGE`); el primero, los críticos y el golpe mortal salen al instante.
- **Tabla de colores:** arriba.
- **Probado:** sí (técnico, en el navegador, sin errores en la consola). Jefes 3/7/11 aparecen con el mismo nombre y vida (2600 · 6000×2 · 26000) y sus alertas; vencer al Hipernúcleo desbloquea el Titán y a los Gemelos el Tecnomante; el Cartógrafo lleva a la victoria sin desbloquear nave. `waveDef` 1-11 sin cambios (jefes en 3/7/11, estrenos en 2/4/5/6/8). Carta con `worlds:[2]` solo sale en el Mundo 2. `from` filtra la bolsa. Diez golpes de 3 → "3" al instante y "27" a los 0,12 s; crítico inmediato. Partida de 20 s sin errores. Progreso de prueba restaurado.
- **Pendiente:** que juegues el Mundo 1 un rato para confirmar que se siente igual (la única diferencia visible son los números de daño fusionados).

### 2026-12-07 — Paso 2: hilos, corte con dash y Yunta (olas 1-3 jugables)
- **Cómo probarlo:** abre `http://127.0.0.1:8080/?debug` (`node server.js`) y elige MUNDO 2 "LA RED". Sin `?debug` el Mundo 2 sigue bloqueado hasta el paso 6.
- **Hilos** (`main.js`: `links`, `updateLinks`, `cutLink`, `drawLinks`): daño 8 al cruzarlos (con la invulnerabilidad de 1 s), largo máximo 340 (se arrastran si se alejan), inofensivos y tenues mientras alguno aún aparece, pulsos blancos que viajan por el hilo cuando están activos. Solo el **dash** corta (el tramo recorrido en el frame contra el hilo, `segsIntersect` en `utils.js`; las balas no).
- **Corte:** ambos quedan **desprogramados** 1,5 s (grises, con una cruz, quietos e inofensivos); matarlos así da el triple de XP; +50 puntos; texto "CORTE". Si uno muere sin cortar, el otro se suelta y gana ×1,3 de velocidad 3 s.
- **Yunta** (`spawnYunta`): dos Dardos unidos; cada uno se coloca a un lado del jugador para tender el hilo por delante. Se cuenta como un solo spawn (`typeCaps.yunta` = parejas vivas). Anclajes con anillo plata.
- **Mundo 2 en datos** (`worlds.js` → `WORLD_2`): 12 oleadas, tema propio (fondo, estrellas, rejilla en azul-plata), mezcla base del Mundo 1 + Yunta desde la ola 1, tipos de oleada ASALTO y RED (pico: cortina de 3 Yuntas, `wall.gap`). Jefes, resto de enemigos y EXPOLIO: pasos 3-5. Banner "NUEVA AMENAZA: YUNTA ENLAZADA" también en la oleada 1.
- **Probado:** sí (técnico, en el navegador, sin errores en la consola): daño del hilo = 8; el dash que lo cruza lo corta y deja a los dos 1,5 s inertes; un dash paralelo no corta; matar uno suelta al otro (furia 3 s); matar a un desprogramado da 3 de XP (Dardo = 1); la cortina RED crea 3 hilos. Simulación de 100 s con un piloto que corta hilos: 40 cortes, 156 bajas, hasta 3 hilos a la vez. Captura: hilos legibles con anclajes. El Mundo 1 sigue igual (tema, sin hilos).
- *(Ver más abajo el registro del paso 3.)*
- **Puerta del paso 2 (pendiente, es tuya):** ¿cortar con el dash es divertido y legible? Mira sobre todo: si el hilo se ve a tiempo para decidir, si la Yunta rodea al jugador de forma justa, y si en móvil el corte sale "solo" al esquivar. Ajustes probables: `LINK_DMG`, `LINK_MAX`, `LINK_STUN`, la distancia lateral (170) y el tope `typeCaps.yunta`.

### 2026-12-07 — Paso 3: Tejedor y Colmena Modular (acto I completo, olas 1-4)
- **Cómo probarlo:** `http://127.0.0.1:8080/?debug` → MUNDO 2. Ola 2 estrena el Tejedor; la 3 es de combinar; la 4 es el jefe. Tras vencerlo la partida sigue en la ola 5 (aún sin más contenido).
- **Tejedor** (`ENEMY_TYPES.weaver`, `main.js` → `weavePicks`/`weave`): lento, mantiene ~380 px. Cada 6,5 s se detiene 0,8 s (aviso: hilos tenues y discontinuos hacia sus víctimas) y enlaza hasta 3 aliados cercanos. Los enlazados reciben **-40 % de daño** (`WEAVE_MULT`, anillo plata). Cortar el hilo (o matar al Tejedor, o que se estire a más de 620 px) los libera; el corte aturde también al Tejedor. Los hilos del Tejedor convergen en él, así que un dash cerca de él puede cortar varios a la vez.
- **Hilos genéricos** (`updateLinks`): ahora admiten `noTension`, `maxLen` y `onEnd`; la furia al soltarse es solo de las Yuntas (`pair`); `pairCount()` cuenta solo Yuntas para el tope.
- **Colmena Modular** (`js/hive.js`, nuevo; `BOSS_BUILDERS.colmena`): núcleo lima con 5 módulos hexagonales en órbita, cada uno con su rol: **Escudo** (núcleo -60 % de daño mientras trabaje), **Cañón** (ráfaga de 3 con línea de mira que se fija 0,3 s antes), **Invocador** (cada 7 s una Yunta, con aviso de 0,9 s), **Imán** (tira de la nave hacia el núcleo; el dash lo ignora) y **Motor** (órbita ×1,8 y el núcleo embiste cada 7,5 s con carril de aviso).
  - **Fase 1:** 3 módulos despiertos al azar (siempre hay un Cañón o un Invocador); los otros 2 duermen como casillas vacías.
  - **Fase 2** (<66 %): despiertan los 2 restantes (banner "LA COLMENA SE DESPLIEGA") y **todos se atan al núcleo con hilos**; cortar uno con el dash aísla al módulo (aturdido 2,2 s, ×1,5 de daño; se vuelve a atar a los 4 s).
  - **Fase 3** (<33 %, o antes si rompes todos los despiertos): "NÚCLEO EXPUESTO": los módulos que queden estallan y el núcleo ataca él mismo (anillo de balas, embestida, Yuntas).
  - El auto-apuntado trata a los módulos casi como al núcleo (peso 1,4 frente a 1,5): decide tu posición. Los módulos también cargan la ult (el 100 % es núcleo + 5 módulos). Al morir el núcleo caen los módulos; +1 reroll.
- **Vida:** núcleo 1600 (`worlds.js` → `bossHp.colmena`) + 320 por módulo (`HIVE.moduleHp`). Escolta: Dardos 70 % + Vigías 30 % desde la fase 2.
- **Probado:** sí (técnico, en el navegador, sin errores en la consola). Tejedor: se detiene, enlaza 3, el daño a un enlazado es 60 de 100, un dash corta los hilos y los libera, y su muerte libera a todos. Colmena: 14 combates simulados con un piloto que orbita y dispara (build ×1,15 ≈ oleada 4 del Mundo 1): con 3000 + 700 duraba 150-160 s, con 2400 + 450 unos 115 s, y con **1600 + 320: 92 / 74 / 67 s** (objetivo 70-80 s); con ×1,6 de daño, 61 s. Recorre las 3 fases, los módulos caen con el núcleo, quedan 0 módulos y 0 hilos, +1 reroll y empieza la ola 5. Captura de la fase 2 (hilos en estrella, burbuja del Escudo, barra lima). Mundo 1 sin cambios.
  - **Ojo:** el piloto no esquiva bien; no mide el peligro real. Las 3 fases tardan lo previsto, pero el ritmo de daño recibido solo se juzga jugando.
- *(Registro del paso 4 más abajo.)*
- **Puerta del paso 3 (pendiente, es tuya):** ¿el orden en que rompes los módulos cambia la pelea? ¿Se entienden los roles de un vistazo (glifos)? ¿El Imán + Motor es demasiado en fase 2? ¿Los hilos de los módulos se pueden cortar con naturalidad? Ajustes probables: `HIVE.moduleHp`, `bossHp.colmena`, `HIVE.cannonCd`/`summonCd`/`chargeCd`, el tirón del Imán y `LINK_DMG` en los radios del núcleo.


### 2026-12-07 — Paso 4: Ladrón, Reflejo, Sifón, nave ENLACE y 2 cartas (acto II, olas 5-8)
- **Cómo probarlo:** `?debug` → MUNDO 2. Ola 5 estrena el Ladrón (y entra el tipo de oleada EXPOLIO), la 6 el Reflejo, la 7 es de combinar y la 8 es el **Sifón**. Al vencerlo: +1 reroll y se desbloquea la nave ENLACE (en el menú, 4 naves).
- **Ladrón** (`ENEMY_TYPES.thief`): va a por la gema más cercana (la marca con un anillo), con 4 de botín huye (a ~195 px/s, hacia el borde más lejano) y si llega al borde **se escapa con las gemas**; si muere, las devuelve (`+BOTÍN`). Si no quedan gemas y lleva algo, se marcha. Sin gemas ni botín ronda lejos. Cap 2 (+1 cada 4 olas).
- **Reflejo** (`ENEMY_TYPES.mirror`): se coloca en tu imagen especular respecto al centro de la arena (nunca a menos de 240 de ti) y dispara hacia ti con aviso de 0,5 s. Medido: con el jugador en (700,500) se coloca en (1700,1100); en el centro se queda a 240.
- **EXPOLIO** (`waveKinds.expolio`, desde la ola 5): muchos Ladrones; XP ×1,15. La bolsa del acto II reparte ASALTO / RED / EXPOLIO.
- **Sifón** (`js/siphon.js`, `BOSS_BUILDERS.sifon`): anillo índigo con boca y espirales; las gemas que guarda giran a su alrededor. 
  - **Aspiración:** cada pocos segundos (aviso de 1 s con anillos que convergen) aspira las gemas del suelo en un radio (440/560 px) a 320 px/s; la ventosa del jugador es más rápida de cerca. Cada XP aspirado le **cura 1** y le engorda. Lo que ha comido lo **escupe** en un anillo de balas (más gemas = más balas, hasta 36).
  - **Golpearlo suelta gemas** (1 XP por cada 12 de daño, mientras le quede reserva): hay que recogerlas antes de que las vuelva a aspirar → "perseguir o proteger".
  - **Fase 2 · Suministro:** embestida e invoca Ladrones que llegan **con botín** (huyen hacia él, no al borde): matarlos devuelve las gemas; si llegan, lo curan.
  - **Fase 3 · Hambre:** tira de las gemas de toda la arena (1000 px, 90 px/s) y suelta el doble al ser golpeado.
  - Vida 5000 (`bossHp.sifon`), escolta Dardos/Vigías/Bastiones a 0,22/s (fase 2) y 0,35/s (fase 3) (`escortRate.sifon`).
- **Nave ENLACE** (`ships.js`, `main.js` → `updateBlade`/`drawBlade`): dos nodos unidos por un hilo azul (`#4d9bff`) giran a 2,1 rad/s alrededor de la nave (largo 250); el hilo daña 13 × daño a lo que cruza (cada 0,22 s por enemigo) y **frena las balas enemigas**. Tarjeta del menú en 4 columnas en móvil.
- **Cartas exclusivas del Mundo 2** (`worlds: [2]`): **Filo Cortante** (cada hilo cortado con dash lanza una descarga de 22 × nivel en 150 px) y **Rastro de Botín** (Ladrones +25 % de daño recibido y +50 % de botín devuelto por nivel). No salen en el Mundo 1.
- **Probado:** sí (técnico, en el navegador, sin errores en la consola): Ladrón roba 4, huye y se escapa; matarlo devuelve 10 XP (2 suelo + 4 botín + 4 propio); Reflejo; cartas (solo en el Mundo 2; descarga de 22); ENLACE (117 de daño en 3 s a un Bastión quieto, bloquea una bala); Sifón recorre las 3 fases, invoca Ladrones y desbloquea ENLACE. Calibración con el piloto (daño ×2,0 ≈ oleada 8): con 6500 de vida duraba 200-300 s (se curaba con las gemas que no recogía el piloto, el escolta se acumulaba y le robaba el apuntado); tras bajar la cura (3→1 por XP), el radio y el tirón de aspiración, y la escolta, con **5000: 66 / 76 / 84 / 85 s** (objetivo 80-95 s). Mundo 1 sin cambios (jefes en 3/7/11).
  - **Ojo:** el tiempo del Sifón varía mucho según cuánto escolta se acumule (con 3400 bajaba a 38-59 s). Es la parte que más depende de cómo juegues. En F3 la vida puede subir de nuevo a la fase 2 por la cura; no repite el banner.
- **Puerta del paso 4 (pendiente, es tuya):** ¿se entiende "persigo o protejo"? ¿Es justo el Ladrón (4 de botín, ~5 s para cazarlo)? ¿El Reflejo es molesto o interesante? ¿ENLACE se siente bien en móvil? Ajustes probables: `SIPHON.healPerXp`/`suckR`/`suckPull`, `bossHp.sifon`, `escortRate.sifon`, `BLADE_*`, velocidad de huida del Ladrón.


### 2026-12-07 — Paso 5: Pilón, veteranos y Coreógrafo Σ (acto III, olas 9-12) — Mundo 2 completo
- **Cómo probarlo:** `?debug` → MUNDO 2; ola 9 estrena el Pilón (y entra el tipo de oleada CERCO), la 10 trae a los veteranos, la 11 combina y la 12 es el **Coreógrafo Σ**. Al vencerlo: victoria "MUNDO 2 COMPLETADO" (queda guardado como completado).
- **Pilón** (`ENEMY_TYPES.pylon`, `main.js` → `spawnPylons`/`addFence`): 2 pilones (25 %: 3 en triángulo) fijos y sin daño al tacto, unidos por vallas de hilo. Cortar una valla con el dash la abre **5 s** y se vuelve a tender; matar un pilón la quita para siempre. Cap 4 pilones.
- **CERCO** (`waveKinds.cerco`, desde la ola 9): muchos pilones. La bolsa del acto III reparte ASALTO / RED / EXPOLIO / CERCO (3 de 4).
- **Veteranos** (`world.veterans`, ola 10+): Francotirador, Detonador, Nexo, Espectro y Pozo vuelven a la mezcla (también en los tipos de oleada), con banner "LOS VETERANOS REGRESAN"; los topes del Mundo 1 se copian a `typeCaps`.
- **Coreógrafo Σ** (`js/choreographer.js`, `BOSS_BUILDERS.coreografo`): cuerpo lavanda (`#e3d4ff`) con 4 batutas que giran en pares opuestos. **Dash cruzando un hilo unido al jefe** = *¡DESPROGRAMADO!*: aturdido 1 s (×1,5 de daño) y -3 % de vida (cooldown 4 s).
  - **Formación en línea:** columna de Dardos atados entre sí que cruza la arena con **un hueco** (chevrones rojos en el borde y carril verde de 0,9 s); se puede pasar por el hueco o cortar un hilo.
  - **Lanzamiento:** hilo hasta un punto que se fija 0,3 s antes (círculo de 120), cae un Detonador y el jefe queda al descubierto 1,2 s (×1,5).
  - **Coraza (fase 1+):** 2 Bastiones frágiles (40 % de vida) orbitan atados al jefe: **-50 % de daño**; se retiran solos a los 12 s o cuando los cortas/matas.
  - **Escudo prestado (fase 2+):** un Nexo atado, -50 %, 12 s. **Coro (fase 2+):** 4 cantantes alrededor, líneas de mira que se fijan 0,3 s antes y abanicos de 5 balas a la vez.
  - **La Red (fase 3):** ata a los enemigos vivos (hasta 12); cada hilo -2 % de daño recibido (máx. -25 %), contador "RED n · -x %"; un dash que cruce varios los corta. **Ovación (fase 3):** 3 formaciones escalonadas con hueco.
  - **¡TELÓN! (<8 %):** se purga la arena y queda indefenso 3 s (×1,5), banner "¡REMÁTALO!".
  - Nunca empieza un ataque grande mientras otro sigue en pantalla. Escolta: Dardos/Vigías/Bastiones; fase 2 + Yuntas y Francotiradores; fase 3 + Tejedores y Detonadores. Vida **6000**.
- **Probado:** sí (técnico, en el navegador, sin errores en la consola). Pilones: 2 pilones/1 valla, el dash la corta, se rearma a los 5 s y matar un pilón la deja abierta. `waveDef` 9-12: expolio+pilón, red, cerco, jefe. Coreógrafo con el piloto (daño ×2,6 ≈ oleada 12): **sin cortar nunca 154 s; cortando una vez cada 8 s ≈ 100 s**; con ×3,0 y cortando 77 s, con ×2,2 sin cortar 200 s. Con la vida inicial de 9000 duraba 188-312 s (sin cortar no terminaba en 400 s: la Coraza y la Red lo dejaban casi invulnerable), así que se bajó a 6000, se hizo frágil y temporal la Coraza/Nexo y se limitó la Red al -25 %. Recorre las 3 fases, el TELÓN y termina en la pantalla de victoria del Mundo 2 (sin aviso de Mundo 3). Mundo 1 sin cambios.
  - **Ojo:** el diseño premia cortar (un dash a tiempo recorta el combate un tercio). Si juegas sin cortar, el combate se alarga a propósito; vigila que no resulte injusto.
- **Puerta del paso 5 (pendiente, es tuya):** ¿se entienden la Formación, la Coraza y la Red de un vistazo? ¿Cortar con el dash se siente como la respuesta natural? ¿El TELÓN cierra bien el mundo? Ajustes probables: `CHORE.hp`, `shieldLife`, `redCap`/`redMax`, `cutStun`/`cutDmgPct`, `lineSpeed`/`lineStep`, escolta del jefe, y el cap de pilones.


### 2026-12-07 — Paso 6: balance de la partida completa y Mundo 2 abierto
- **Abierto:** `WORLD_2.ready = true`. Sin `?debug` se desbloquea al vencer al Cartógrafo (Mundo 1); con `?debug` se puede elegir siempre. Añadido el **Mundo 3 "PRÓXIMAMENTE"** (`WORLD_3`, se desbloquea al vencer al Coreógrafo; sin diseñar). El texto del menú ya no dice "oleada 11". El menú móvil tiene 3 mundos y 4 naves en una fila (comprobado a 375×812).
- **Medido** (simulación con un piloto automático que elige la primera carta, sin esquivar hilos): partida completa **Mundo 1 ≈ 585 s · Mundo 2 ≈ 726 s** (+24 %, dentro del objetivo "algo más larga"); nivel final 13 y 12. Duraciones de jefe (build equivalente a su oleada): Colmena 67-92 s · Sifón 66-85 s · Coreógrafo ~100 s cortando hilos / ~154 s sin cortar (objetivo 70-130 s).
- **Sin cambios de balance** más allá de los hechos en los pasos 3-5: no hay evidencia, con ese piloto, de que haya que mover `hpGrowth` (1,18) ni los ritmos. El daño en oleadas normales del Mundo 2 sale ~1,5-2× el del Mundo 1 por los hilos que el piloto no evita; se vigilará al jugar.
- **Pendiente (tuyo):** las puertas de prueba de los pasos 2-5 y una partida completa del Mundo 2 en PC y en móvil.
