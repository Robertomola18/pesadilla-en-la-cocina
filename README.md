# Pesadilla en la Cocina — Restaurante en la azotea

Un simulador de gestión de restaurantes en 3D que se juega en el navegador. Construye un bistró al atardecer en una azotea cuadriculada, contrata y forma a una brigada animal autónoma, fija los precios de la carta y observa cómo llegan los clientes, piden, comen, dejan propina y se van. Después reinvierte las ganancias, jornada a jornada.

Creado con **React 19**, **React Three Fiber**, **Three.js**, **TypeScript** y **Vite**. En el despliegue, el progreso se guarda por usuario en el servidor y se accede mediante inicio de sesión; el motor de simulación sigue siendo determinista y no inventa cifras.

<p align="center">
  <img src="docs/screenshot.png" alt="Pesadilla en la Cocina: restaurante isométrico en una azotea con clientes y personal animal, rodeado de una ciudad al atardecer con tráfico, tarjetas de hitos y desafíos diarios, y una barra inferior de Construir, Equipo, Carta y Registro" width="100%" />
</p>

> Cada cifra del juego procede de una simulación determinista: ingresos, propinas, nóminas, número de clientes, valoración y ganancias mientras estás ausente. El juego nunca muestra estimaciones ni números inventados.

---

## Índice

- [Características](#características)
- [Cómo jugar](#cómo-jugar)
- [Inicio rápido](#inicio-rápido)
- [Scripts](#scripts)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Arquitectura](#arquitectura)
- [Reglas del juego y economía](#reglas-del-juego-y-economía)
- [Pruebas](#pruebas)
- [Accesibilidad](#accesibilidad)
- [Recursos](#recursos)
- [Contribuir](#contribuir)
- [Ideas para el futuro](#ideas-para-el-futuro)
- [Licencia](#licencia)

---

## Características

### Construye y decora
- **Construcción por casillas** en una azotea de 10×10, ampliable a 14×10 con la terraza este.
- **Tienda de interiores** con categorías Comedor, Decoración y Cocina, precios reales, huellas, ventajas y número de artículos comprados.
- **Vista previa antes de comprar:** fantasmita con huella verde/roja, guías de alineación doradas, lectura de columna/fila y validación de pasillos. Solo pagas al pulsar **Confirmar**.
- Reubicar muebles es gratis. Vender devuelve el 70 % del precio.
- **Validación de recorridos:** se rechaza una distribución si bloquea la ruta de cualquier cliente o empleado.

### Un restaurante autónomo
- El personal y los clientes encuentran su camino por sí solos. Los **cocineros** preparan ensaladas en encimeras y hamburguesas en parrillas. Los **camareros** sirven y recogen las mesas.
- Cuatro especies animales originales generadas por código: ratón, cocodrilo, conejo y oso. Esqueletos, caras y animaciones se crean en el código.
- **Medidores de satisfacción** sobre cada cliente (verde azulado → dorado → tomate) según su temporizador real de paciencia.
- Pausa y velocidades 1×, 2× y 3×.

### Gestiona el negocio
- **Equipo:** contrata cocineros o camareros (hasta 6). La formación los hace más rápidos y sube su nómina diaria.
- **Carta:** activa o desactiva platos y ajusta precios. Cobrar por encima del precio justo hace que algunos clientes se vayan.
- **Jornadas continuas:** el servicio pasa automáticamente al día siguiente y cada día guarda un resumen inmutable.
- **Resumen diario:** ingresos totales (ventas + propinas), ingredientes, nóminas, alquiler, devoluciones de préstamo, beneficio neto, margen, número de clientes, valoración y cambio respecto al día anterior.
- **Registro:**
  - **gráfico de ingresos semanales** por semanas de juego de 7 días
  - comparación de crecimiento con el mismo periodo de la semana anterior
  - explorador de días que abre cualquiera de los últimos 20 resúmenes
- **Desafíos diarios:** tres objetivos con semilla por jornada, como clientes estrella, ventas de platos, servicio rápido, ingresos o propinas. Las recompensas se abonan una sola vez, aparte del beneficio del servicio.
- **Hitos** y un **préstamo de recuperación** sin intereses para propietarios en apuros.
- **Aviso de capital bajo:** aparece una banda roja cuando el efectivo no cubre con seguridad las cuentas del cierre. Incluye un botón **Cerrar por obras** que termina antes con los clientes actuales.

### Progreso mientras no estás, fiable
- Al salir se guarda la hora de salida. Al volver, el juego **reproduce el tiempo transcurrido a 1× con el mismo paso de simulación**, por bloques y con puntos de control.
- Una pausa explícita, un cierre por obras o efectivo insuficiente para empezar detiene la simulación fuera de línea, para que no amanezcas con deudas infinitas.
- Un resumen «Mientras no estabas» muestra los días completados, los clientes atendidos y el cambio real de caja.

### Una ciudad viva
- Un barrio miniature al atardecer con tiendas, apartamentos, jardines, paseo junto al agua y un bulevard circular.
- **Tráfico:** seis coches con audio estéreo del motor según la cercanía y un claxon suave ocasional.
- Peatones animales y un **parque de bolsillo** donde los visitantes descansan en bancos.
- **Clima cosmético:** hora dorada → sol brillante → lluvia ligera, con charcos y ondas.
- Las farolas se encienden al oscurecer y las cornisas de neón brillan.
- Un **panel de noticias callejero** con el número real de clientes en el restaurante y noticias reales del local.
- Vistas de cámara del restaurante, de todo el barrio y de cada zona, con zoom y cuatro rotaciones.

---

## Cómo jugar

1. **Hazlo tuyo:** abre **Construir → Interiores**, compra mesas (cada una con dos sillas), plantas, farolillos o biombos y colócalos en la cuadrícula.
2. **Prepara tu equipo y tu carta:** necesitas una encimera para ensaladas y una parrilla para hamburguesas. Empieza con precios cercanos a los sugeridos.
3. **Abre el restaurante.** Tu equipo se encarga. Cada día dura unos 2½ minutos a 1×, más el tiempo para terminar con los clientes que queden.
4. **Lee el resumen** en la tarjeta de novedades o en el **Registro**. El servicio sigue funcionando mientras lo lees.
5. **Reinvierte:** para cambiar muebles, personal o carta, usa **Construir → Cerrar por obras**. El restaurante deja de admitir clientes, termina los actuales y permanece cerrado hasta que lo vuelvas a abrir.

### Controles

| Acción | Ratón / táctil | Teclado |
|---|---|---|
| Colocar o mover muebles | Toca una casilla | Flechas |
| Girar la colocación | Botón Girar | `R` |
| Cancelar / cerrar panel | Botón ✕ | `Esc` |
| Pausar / reanudar servicio | Botón Pausa | `Espacio` |
| Cámara | Botones de zoom, giro, reinicio y barrio | — |

---

## Inicio rápido

### Requisitos
- [Bun](https://bun.sh) 1.1 o superior (gestor de paquetes del proyecto)
- Un navegador con WebGL 2

### Instalar y ejecutar

```bash
git clone <your-repo-url>
cd <repo>/web-kitchen-rush
bun install
bun run dev
```

Abre luego http://localhost:8080.

### Compilación de producción

```bash
bun run build      # genera web-kitchen-rush/dist
bun run preview    # sirve la compilación localmente
```

La salida es un sitio estático, así que puede desplegarse en cualquier alojamiento estático (Netlify, Vercel, GitHub Pages, Cloudflare Pages, …). La app usa una única ruta comodín: configura el alojamiento para servir `index.html` en rutas desconocidas. En despliegue, el servidor gestiona el guardado por usuario y el inicio de sesión.

No se requieren variables de entorno.

---

## Scripts

Ejecuta estos comandos desde `web-kitchen-rush/`:

| Comando | Descripción |
|---|---|
| `bun run dev` | Servidor de desarrollo Vite en el puerto 8080 |
| `bun run build` | Compilación de producción |
| `bun run preview` | Vista previa de la compilación |
| `bun run lint` | ESLint |
| `bun run test` | Pruebas unitarias y luego pruebas de navegador |
| `bun run test:watch` | Pruebas unitarias en modo observación |
| `bun run test:browser` | Pruebas de navegador en modo observación |
| `bun run test:browser:run` | Pruebas de navegador una sola vez |
| `bunx tsc -p tsconfig.app.json --noEmit` | Comprobación de tipos |

---

## Estructura del proyecto

```text
web-kitchen-rush/
├── public/                 # icono, favicon, robots.txt y recursos vendorizados
├── scripts/                # verificadores end-to-end de Playwright + WebGL (verify-*.mjs) e inspectores de escena
├── src/
│   ├── management/         # ★ El simulador de restaurantes (juego actual)
│   │   ├── engine.ts       # Simulación determinista: economía, rutas, jornadas, replay y guardados
│   │   ├── types.ts        # Esquema Zod del guardado, catálogo, platos y constantes
│   │   ├── layout.ts       # Reglas de colocación, colisiones y pathfinding A*
│   │   ├── ManagementGame.tsx  # Interfaz del propietario: cabecera, barra, paneles, diálogos
│   │   ├── RestaurantScene.tsx # Escena R3F: restaurante, agentes, ciudad
│   │   ├── Panels.tsx / InteriorsPanel.tsx / DailyReport.tsx / WeeklyRevenue.tsx
│   │   ├── daily-challenges.ts, weekly-revenue.ts, capital-warning.ts, report.ts
│   │   └── City*.tsx, weather.ts, traffic-audio.ts, bulletin.ts, park-motion.ts
│   ├── scene/              # Esqueletos, caras, comida y modelos de estaciones procedurales
│   ├── game/               # Modo arcade antiguo + recursos compartidos y ayudas de animación
│   ├── components/         # Interfaz compartida (shadcn/ui en components/ui)
│   ├── hooks/              # useReducedMotion, useMobile
│   ├── pages/Index.tsx     # Entrada → ManagementGame
│   └── test/               # Pruebas Vitest unitarias (*.test.ts) y de navegador (*.browser.test.tsx)
├── vitest.config.ts
└── vitest.browser.config.ts
```

> **Sobre `src/game`:** Pesadilla en la Cocina empezó como un juego de cocina cooperativo local y después se reconstruyó como simulador de gestión. Se conserva el código arcade porque reutiliza los cocineros, modelos de comida y sistemas de animación procedurales, pero no se monta desde la página de entrada.

---

## Arquitectura

### La simulación es la única fuente de verdad
`RestaurantEngine` (`src/management/engine.ts`) posee todo el estado y el dinero. Avanza en **pasos fijos de 0,1 segundos**, con un generador aleatorio con semilla para llegadas, especies y platos. El renderizado nunca cambia los resultados.

```text
requestAnimationFrame ──► engine.update(dt × velocidad) ──► paso fijo(0,1 s) × N
                                                           │
React (useSyncExternalStore) ◄── notify() ◄───────────────┘
La escena R3F lee engine.state (posiciones, fases) en cada fotograma
```

- **Determinismo:** la misma semilla y las mismas entradas producen siempre las mismas jornadas. Las pruebas lo usan para demostrar que el replay fuera de línea coincide exactamente con el juego en directo.
- **Recuperación fuera de línea:** `resume()` reproduce `(ahora - lastActiveAt) / 100 ms` pasos en bloques de 1.000, guarda puntos de control y cede turno entre bloques. Nunca abona ingresos dos veces y puede cancelarse con `reset()`.
- **Persistencia:** un guardado versionado bajo `localStorage["kitchen-rush-restaurant-v1"]` (clave histórica, conservada por compatibilidad) se valida con Zod al cargar. Los guardados antiguos migran sin problemas. Un guardado ilegible nunca se sobrescribe salvo que tú lo elijas. En despliegue, el servidor guarda el estado por usuario y el cliente lo hidrata tras iniciar sesión.
- **Historial limitado:** solo se conservan los últimos 20 resúmenes diarios. El gráfico semanal muestra los días que ya no están guardados como «no disponibles», no como `$0`.

### Interfaz
- Las vistas derivadas son **puras y de solo lectura**, por ejemplo `buildRevenueWeeks`, `getCapitalWarning` y `summarizeReport`, para que sean fáciles de probar.
- Las proyecciones caras se memoízan con datos estables como el historial de resúmenes, no con cada fotograma de simulación.
- Tailwind con una paleta reducida de tokens: crema `#FFF2D7`, tinta `#233D3B`, verde azulado profundo `#224F4A`, tomate `#DC533C`, dorado `#F2B743`. Tipografías: Fredoka (titulares) y Nunito (interfaz).

### 3D
- React Three Fiber con una cámara ortográfica de tres cuartos que encaja la cuadrícula editable en cualquier tamaño de pantalla.
- Los animales son **esqueletos procedurales**: articulaciones con nombre, IK de dos huesos y expresiones faciales por morph targets. No descargan clips de animación.
- La ciudad usa mallas instanciadas y pools de partículas fijos. El brillo es local en lugar de bloom de pantalla completa, para ir rápido en GPUs modestas.
- La vida ambiental (coches, peatones, clima) se pausa con el juego, con la pestaña oculta, en las pantallas de informe y con las preferencias de movimiento reducido.

---

## Reglas del juego y economía

| Concepto | Valor |
|---|---|
| Efectivo inicial | $1.250 |
| Duración del día | 150 s de servicio, más tiempo para terminar a los clientes restantes (hasta 90 s) |
| Alquiler | $30/día ($50 tras ampliar) |
| Nóminas | Cocinero $34, camarero $26, +$12 por nivel de formación |
| Contratación | $150 (máx. 6 empleados; al menos 1 cocinero y 1 camarero) |
| Formación | $180 × nivel actual (nivel máx. 3) |
| Ensalada verde | $7 de ingredientes, precio justo $24, 6 s de cocción, necesita encimera |
| Hamburguesa atardecer | $12 de ingredientes, precio justo $38, 10 s de cocción, necesita parrilla |
| Muebles | Mesa $180 · Encimera $240 · Parrilla $360 · Jardinera $65 · Biombo $80 · Farolillo $110 |
| Terraza este | $900, se desbloquea tras 3 jornadas de servicio |
| Préstamo de recuperación | $600 al 0 % cuando el efectivo < $200, se devuelve a $30 por día |
| Reserva de apertura | Nóminas diarias + alquiler + $30 para ingredientes |

- **Beneficio neto** = ventas + propinas − ingredientes − nóminas − alquiler − devolución del préstamo.
- Las **recompensas de desafío**, los hitos, los préstamos y las devoluciones por muebles suman efectivo pero **no** cuentan como ingresos ni beneficio.
- Las propinas crecen con el ambiente (acogedor gracias a la decoración) y bajan con la espera.
- La paciencia de un cliente es 48 s + 0,18 × ambiente.

---

## Pruebas

El proyecto tiene dos suites de Vitest, que se ejecutan juntas con `bun run test`:

- **Pruebas unitarias** (`src/test/*.test.ts`) cubren:
  - simulación y economía
  - jornadas continuas y un replay fuera de línea de 8 horas
  - migración de guardados
  - desafíos, ingresos semanales, avisos de capital, pathfinding, clima, audio de tráfico y matemáticas de animación
- **Pruebas de navegador** (`src/test/*.browser.test.tsx`) se ejecutan en Chromium real mediante Playwright. Cubren:
  - diseños adaptativos a 320, 390, 768 y 1280 px
  - objetivos táctiles de 44 px
  - flujos de teclado
  - comprobaciones de que los paneles no se solapan

  La escena 3D se simula para que estas pruebas sigan siendo deterministas.

Configuración inicial del navegador:

```bash
bunx playwright install chromium
```

### Verificadores WebGL end-to-end (opcionales)
`scripts/verify-*.mjs` inician Vite en el puerto 5173 y manejan la **escena WebGL real** con SwiftShader. Hacen cosas como colocar muebles por raycast, simular jornadas reales y tomar capturas. Execútalos uno a uno:

```bash
node scripts/verify-ledger.mjs            # escritorio
node scripts/verify-ledger.mjs mobile     # 390×844 táctil
node scripts/verify-capital-warning.mjs no-shots
```

Cuando un verificador termina, es esperable una línea `error: "vite" exited with code 143` de limpieza.

---

## Accesibilidad

- Todos los controles miden al menos 44×44 px, con anillos de foco dorados visibles.
- La colocación, la cámara, la pausa y los selectores nativos funcionan con teclado.
- `prefers-reduced-motion` se respeta en directo: sin rebotes, partículas ni lluvia; expresiones estáticas y luces estables.
- Regiones semánticas, medidores etiquetados y descripciones accesibles de los gráficos.
- El color nunca es la única señal: los medidores de satisfacción también muestran caras y los avisos usan iconos y texto.

---

## Recursos

- **Personajes, muebles, ciudad, clima e iluminación** son procedurales y están creados en este repositorio.
- **Algunos modelos 3D y audios generados con IA** están incluidos localmente en `public/assets` y se cargan con `import.meta.env.BASE_URL`, de modo que funcionan bajo la ruta base `/pesadilla/`:
  - `src/game/assets.ts`: quiosco de noticias, banco del parque, cuchillo, hamburguesa, ensalada, tomate, lechuga, parrilla, música y efectos de sonido
  - `src/management/CityLife.tsx`: coche de la ciudad
- Tipografías: [Fredoka](https://fonts.google.com/specimen/Fredoka) y [Nunito](https://fonts.google.com/specimen/Nunito) vía `@fontsource` (SIL Open Font License).
- Iconos: [Lucide](https://lucide.dev) (ISC).

---

## Contribuir

Las contribuciones son bienvenidas.

1. Haz un fork y crea una rama de características.
2. Mantén la simulación como fuente de verdad. La interfaz y el renderizado no deben cambiar el estado ni el dinero salvo mediante métodos del motor.
3. Nunca muestres cifras que la simulación no haya producido.
4. Añade o actualiza pruebas cerca de tu cambio y comprueba que pasan estos comandos:
   ```bash
   bun run lint
   bunx tsc -p tsconfig.app.json --noEmit
   bun run test
   bun run build
   ```
5. Revisa la distribución en móvil (≈390 px) y escritorio, con y sin movimiento reducido.
6. Abre un pull request describiendo el cambio y cómo lo has probado. Añade capturas para cambios de interfaz.

**Convenciones:** TypeScript con tipos explícitos, Tailwind para estilos, primitivas shadcn/ui, iconos Lucide y solo Bun (sin lockfiles de npm/yarn). El proyecto no usa React Compiler, así que usa `memo`, `useMemo` y `useCallback` de forma deliberada.

---

## Ideas para el futuro

- Más platos, estaciones y temas de muebles
- Rasgos y moral del personal
- Exportación e importación de guardados
- Eventos de ciudad por temporadas derivados del juego real
- Localización a otros idiomas

---

## Créditos

Basado en [rork-restaurant-tycoon](https://github.com/alexngdev99/rork-restaurant-tycoon), de `alexngdev99`. Algunos modelos 3D y audios se generaron con Rork y se guardan en este repositorio. Consulta [`pesadilla/CREDITOS.md`](pesadilla/CREDITOS.md) para la atribución completa.

## Licencia

MIT. Consulta [`LICENSE`](LICENSE). El repositorio original no tiene `LICENSE`; se mantiene explícitamente la atribución. Las tipografías e iconos de terceros conservan sus propias licencias (consulta [Recursos](#recursos)).

---

<p align="center">Hecho con cariño, una mesa a la vez.</p>
