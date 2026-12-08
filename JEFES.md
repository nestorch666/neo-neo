# JEFES — Ideas y seguimiento (NEON OVERDRIVE)

Banco de ideas de jefes nuevos. Marca `[x]` según se vayan implementando o ajustando.
Contexto: jefes en las oleadas 3, 7, **11 (hueco reservado para el tercer jefe)**, 15… Los jefes actuales son **Hipernúcleo Ω** (un cuerpo + patrones de balas) y **Gemelos Binarios** (dos cuerpos coordinados). Cada jefe nuevo debe hacer una **pregunta distinta** al jugador y funcionar en móvil (auto-apuntado: la habilidad está en moverse y en el timing del dash).

## Estado general

| # | Jefe | Concepto | Estado |
|---|---|---|---|
| 1 | Coreógrafo Σ | Usa a los enemigos normales como marionetas | 🧪 **Implementado como jefe final del Mundo 2** (ola 12, `js/choreographer.js`), adaptado: ver `MUNDO2.md` (pasos 5-6) |
| 2 | Cartógrafo | Cambia la arena | 🧪 Rediseñado como examen final (2026-12-04), falta probarlo jugando |
| 3 | Eco | Te copia el rastro y las mejoras | 💡 Idea (candidato Mundo 3) |
| 4 | Sifón | Roba gemas | 🧪 **Implementado como jefe 2 del Mundo 2** (ola 8, `js/siphon.js`) |
| 5 | Colmena Modular | Piezas destructibles | 🧪 **Implementado como jefe 1 del Mundo 2** (ola 4, `js/hive.js`) |
| 6 | Metrónomo | Dash como recurso, ritmo | 💡 Idea (candidato Mundo 3) |

> **Mundos:** desde 2026-12-04 los jefes viven en `worlds.js` (jefes por mundo, sin MK-n). Los jefes 1, 4 y 5 de esta tabla ya no son ideas: su diseño vigente y las pruebas están en `MUNDO2.md`. Las secciones de abajo conservan el diseño original en papel; donde difieran, manda `MUNDO2.md` (p. ej. el Coreógrafo final usa lavanda `#e3d4ff` en vez de azul cobalto, fases al 66/33 % y "¡TELÓN!" por debajo del 8 %).

Leyenda: 💡 idea · 🛠️ en desarrollo · 🧪 en pruebas · ✅ terminado

---

## 1. Coreógrafo Σ

**Fantasía:** el director de la simulación. El caos de enemigos no era caos: alguien lo coordinaba.
**Pone a prueba:** leer formaciones, usar el dash con intención (cortar, no solo esquivar) y priorizar objetivos.
**Forma:** círculo con 4 batutas finas que giran por parejas en sentidos opuestos. Color azul cobalto `#3d8bff` (⚠ muy parecido al azul tinta `#4d7cff` del Cartógrafo: elegir otro color al implementarlo). Hilos finos de ese color hacia cada enemigo controlado.
**Arena:** normal; en fase 3 se oscurecen los bordes para que se lean los avisos que vienen de fuera de pantalla.

**Mecánica central — cortar hilos:** si la trayectoria del dash cruza un hilo:
- El enemigo queda **desprogramado** (gris, quieto 1,5 s, XP extra si muere en ese estado).
- El jefe pierde un 3 % de su vida máxima y queda **aturdido 1 s** (ventana de castigo).

### Fase 1 — Enseñar (100 %–70 %)
- **Formación en línea:** 6 Dardos en fila barren la arena como una pared con un hueco. Aviso: siluetas fantasma 0,9 s. Respuesta: pasar por el hueco o cortar un hilo.
- **Lanzamiento:** agarra un Detonador con un hilo y lo lanza a tu posición. Aviso: círculo de caída 0,8 s. Después se queda quieto 1,2 s (castigo).
- **Coraza:** 2 Bastiones orbitan como escudos. Cortar el hilo de uno lo detiene y abre la defensa.

### Fase 2 — Combinar (70 %–35 %)
Transición: 2 s de respiro (`BOSS_LULL`) y se apropia del aura de un Nexo de Escudo.
- **Escudo prestado:** Nexo unido por hilo → el jefe recibe un 50 % menos de daño mientras exista. Marcado con la mira de objetivo prioritario.
- **Coro de Vigías:** 4 Vigías disparan a la vez un anillo con huecos. Aviso: carga sincronizada 0,7 s.
- Combina formación + lanzamiento, nunca más de 2 amenazas activas a la vez.

### Fase 3 — Examen (35 %–0 %)
- **Red:** une con hilos a todos los enemigos vivos; cada hilo = 2 % menos de daño recibido (máx. 30 %), con contador visible. Un dash que cruza varios hilos los corta todos.
- **Ovación:** 3 formaciones entran por los bordes (flechas de aviso en el borde 1,2 s) y se cruzan en el centro dejando huecos marcados.

**Justicia y riesgos:**
- Ninguna formación se cierra sin un hueco alcanzable a 330 px/s o con dash.
- Riesgo de que dure demasiado porque el auto-apuntado dispara a los esbirros → subir el peso `AIM_W` solo para este jefe si hace falta.
- Ruido visual (mejora 9): hilos de 1 px con poco brillo, máx. 8 a la vez fuera de la fase 3.
- Vida inicial ~3200 (Hipernúcleo 2600), escalado MK normal. Ajustar probando.

**Recompensa:** como un jefe más (+1 reroll). Opcional: bonus "MAESTRO DE HILOS" por cortar 10+ hilos.

### Checklist
- [ ] Clase `Choreographer` en `js/enemies.js` (`isBoss`, `maxHp`, `barColor`, getter `phase`)
- [ ] Dibujo: cuerpo + batutas + hilos
- [ ] Detección de dash cruzando hilos (intersección de segmentos) + aturdimiento
- [ ] Estado "desprogramado" en `Enemy`
- [ ] Fase 1: Formación en línea
- [ ] Fase 1: Lanzamiento de Detonador
- [ ] Fase 1: Coraza de Bastiones
- [ ] Fase 2: Escudo prestado (Nexo)
- [ ] Fase 2: Coro de Vigías
- [ ] Fase 3: Red
- [ ] Fase 3: Ovación (avisos en el borde)
- [ ] Avisos sonoros de cada ataque
- [ ] Integrar en la rotación (oleada 11) en `js/main.js`
- [ ] Bonus "MAESTRO DE HILOS" (opcional)
- [ ] Partida de prueba y ajuste de vida / tiempos
- [ ] Anotar en `MEJORAS.md` (registro de cambios)

---

## 2. Cartógrafo

**Pone a prueba:** ¿sabes no quedarte quieto en una zona?
**Gancho:** deja paredes y zonas de suelo que dañan; la arena se encoge. Puedes guiarlo para que "dibuje" donde menos te molesta.
**Forma:** rosa de los vientos (4 puntas largas, 4 cortas) con un anillo graduado que gira al revés. Cuerpo azul `#4d7cff`; **tinta roja** `#ff4436`. Vida 4200 (MK-n escala igual que los otros).
**Código:** clase `Cartographer` en `js/enemies.js`; rotación en `js/main.js` (`BOSS_ROTATION`, `bossKind`, `bossLevel`).

**Tinta (la mecánica central):**
- **Aviso antes de aparecer:** la silueta exacta de cada forma se ve antes en rojo tenue que se intensifica y parpadea, con borde discontinuo. El compás y el sello además lanzan un anillo que converge en el punto.
- La tinta daña 12 (con 1 s de invulnerabilidad). El dash la atraviesa sin daño.
- **También daña a los enemigos normales**: llevarlos a la tinta es parte de la pelea.

### Fase 1 — Enseñar (100 %–66 %)
- Orbita a tu alrededor a media distancia (ya no deja rastro: se quitó la "pluma" tras la primera prueba).
- **Meridianos:** aviso 1,1 s (franja discontinua). Líneas paralelas cada 280 px que cruzan la arena. Después "pliega el mapa": 1,4 s quieto y recibe **×1,5 de daño** (anillo blanco = ventana de castigo).
- **Compás:** aviso 0,95 s; el círculo sigue tu posición hasta 0,3 s antes y se dibuja como un arco que crece. Círculo de tinta de radio 210.

### Fase 2 — Combinar (66 %–33 %)
Banner "TERRITORIO SELLADO", 2 s de respiro.
- **Sello:** aviso 1,3 s (cuadrado rayado con esquinas que se cierran). Cuadrado de 560 px donde estás; sal antes de que se seque.
- Compás doble (radios 210 y 380).

### Fase 3 — Examen (33 %–0 %)
Banner "EL MAPA SE CIERRA".
- Los bordes se cubren de tinta (230 px por lado, con línea discontinua que muestra hasta dónde llegarán).
- Meridianos en cuadrícula (los dos ejes a la vez).

**Escolta:** Dardos 50 % + Bastiones 30 % + Fractales 20 %. A diferencia de los otros jefes, hay enemigos **desde la fase 1** (0,4/s → 0,6 → 0,85), después de la purga de entrada.

### Checklist
- [x] Desarrollar fases y ataques
- [x] Clase `Cartographer` (cuerpo, tinta, avisos)
- [x] ~~Pluma (rastro de tinta)~~ quitada tras probarla: no aportaba
- [x] Tinta en rojo + avisos con la silueta exacta antes de aparecer
- [x] Vida 3000 → 4200
- [x] Meridianos + ventana de castigo ×1,5
- [x] Compás (simple / doble)
- [x] Sello (fase 2+)
- [x] Fase 3: el mapa se cierra
- [x] La tinta daña a los enemigos normales
- [x] Escolta propia desde la fase 1
- [x] Integrar en la rotación (oleada 11)
- [x] Anotar en `MEJORAS.md`
- [ ] Partida real en móvil: ¿el sello es demasiado justo? (subir su aviso a 1,5 s)
- [ ] Ajustar vida y ritmo de la escolta según las pruebas
- [ ] Sonido propio para la tinta (ahora usa sonidos existentes)

---

## 3. Eco

**Pone a prueba:** ¿controlas tu propio rastro?
**Gancho:** un fantasma repite tu trayectoria con 3 s de retraso y daña donde estuviste. Copia tus 2 últimas mejoras (si elegiste Triple, él dispara triple). Te enfrentas a tus propias decisiones.

### Checklist
- [ ] Desarrollar fases y ataques
- [ ] Implementar
- [ ] Probar y ajustar

---

## 4. Sifón

**Pone a prueba:** ¿persigues o proteges?
**Gancho:** absorbe las gemas del suelo, crece y se cura con ellas; al golpearlo las suelta. Carrera por el botín. **No usar dorado** (reservado a las gemas).

### Checklist
- [ ] Desarrollar fases y ataques
- [ ] Implementar
- [ ] Probar y ajustar

---

## 5. Colmena Modular

**Pone a prueba:** ¿eliges qué romper primero?
**Gancho:** núcleo con 5 módulos orbitando (escudo, cañón, invocador, imán, motor). Eliges objetivo con tu **posición** (el auto-apuntado dispara al más cercano). El orden en que los rompes cambia la pelea.

### Checklist
- [ ] Desarrollar fases y ataques
- [ ] Implementar
- [ ] Probar y ajustar

---

## 6. Metrónomo

**Pone a prueba:** ¿administras el dash?
**Gancho:** ataca al ritmo de un sonido marcado. Los pulsos dobles obligan a esquivar uno con dash y el otro moviéndote (el dash recarga en 1,4 s).

### Checklist
- [ ] Desarrollar fases y ataques
- [ ] Implementar
- [ ] Probar y ajustar

---

## Registro de cambios

<!-- Formato: ### AAAA-MM-DD — Jefe: qué se hizo -->

### 2026-12-04 — Gemelos Binarios: rediseño en 3 fases
- Fases por vida conjunta: **Sincronía** (embestidas rápidas, aturdidos al chocar contra la pared), **Tenaza** (embestida simultánea desde lados opuestos + rayo giratorio) y **Resonancia** (embestidas triples, el rayo late con filas de balas y un hueco).
- Furia: el superviviente hereda un ataque del otro. El rayo daña a los enemigos normales y se apaga mientras se recolocan.
- Vida 1600 → 6000 cada uno (`worlds.js` → `bossHp`). Detalle y pruebas en `MEJORAS.md`.
- Siguiente: el Cartógrafo como examen final (combinaciones, Rumbo, escolta con Francotiradores y Detonadores, "Última página").

### 2026-12-04 — Cartógrafo: examen final del Mundo 1
- Fase 2: meridianos en dominó + sello con puerta (círculo de tinta con una sola salida verde). Fase 3: Rumbo (3 sellos que te persiguen) y cuadrícula en dominó.
- "Última página" por debajo del 10 %: toda la arena se cubre menos una casilla verde; después, 3 s indefenso.
- Escolta por fases (Francotiradores en la 2, + Detonadores en la 3). Plegado tras meridianos 1,4 → 1,1 s.
- Vida 4200 → 26000 (~90-105 s en simulación). Detalle en `MEJORAS.md`.

### 2026-12-03 — Cartógrafo: implementado
- Tercer jefe de la rotación (oleada 11; MK-2 en la 23). Pluma, Meridianos, Compás, Sello y bordes que se cierran en la fase 3.
- Escolta desde la fase 1 porque la tinta también daña a los enemigos.
- Probado por simulación (las 3 fases, sin errores). Falta jugarlo de verdad.

### 2026-12-03 — Cartógrafo: ajustes tras la primera prueba
- Quitada la pluma (el rastro detrás del jefe no se notaba).
- Vida 3000 → 4200.
- Tinta en rojo (`#ff4436`); el cuerpo sigue azul. Avisos más visibles: silueta exacta en rojo que se intensifica + anillo que converge (compás y sello) + franja roja parpadeante en los bordes antes de que se cierren.
