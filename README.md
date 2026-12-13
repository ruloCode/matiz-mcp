# Matiz

> El tono y el matiz: referencias de diseño medidas, no solo imágenes.

Matiz es un servidor MCP de **referencias de diseño como datos**. Mobbin y similares le dan al agente una imagen y un link. Matiz le da, además de la imagen, lo que necesita para construir:

- tokens medidos: colores con rol, tipografía real, radios, espaciado y botones,
- la estructura de la página, con cada sección clasificada y el motivo de esa clasificación,
- un DESIGN.md con el formato estándar.

Además responde preguntas que ninguna galería responde:

- *¿Qué secciones lleva un landing de devtools y en qué orden?* Lo saca de N sitios reales.
- *¿Qué par tipográfico usan los sitios oscuros?* Lo saca del uso real, no de una lista curada.
- *¿Mi build se parece a la referencia? ¿Qué le falta?* Lo mide sobre tu `localhost`.
- *¿Qué me gustó en este proyecto?* Guarda una memoria de gusto que reordena las búsquedas.

También tiene **apps de iOS**: pantallas reales de la App Store, medidas igual que los sitios (paleta con rol, si la pantalla es limpia, el radio) y clasificadas por tipo (paywall, onboarding, ajustes, lista…). Así el agente puede pedir *«ajustes de iOS oscuros y limpios»* y recibir pantallas que lo cumplen por medida, no por etiqueta. Las sombras de las apps todavía no se publican: el detector no pasó su puerta de exactitud (ver abajo).

Y tiene un **Estudio**: un lienzo tipo Figma donde tu agente diseña las pantallas *antes* de tocar el código del proyecto, con el sistema de una marca medida, y donde tú comentas sobre cualquier elemento. Matiz no diseña ni llama a ningún modelo: diseña el modelo que ya usas, con los datos de Matiz.

El corpus se arma con **sitios públicos que capturas tú** (Playwright) y con **DESIGN.md de repos con licencia MIT**. No copia catálogos de servicios pagos.

## Instalar

Requisitos: **Node.js 22.13 o superior**. No hace falta cuenta ni API key.

| Cliente | Cómo |
|---|---|
| Claude Code (recomendado: plugin) | `/plugin install matiz --marketplace ruloCode/matiz-mcp` — trae el servidor y la skill `mejorar-interfaz` |
| Claude Code (solo el servidor) | `claude mcp add matiz --scope user -- npx -y matiz-mcp` |
| Codex | `codex mcp add matiz -- npx -y matiz-mcp` (en `~/.codex/config.toml` sube `startup_timeout_sec = 60`) |
| VS Code (Copilot) | `code --add-mcp '{"name":"matiz","command":"npx","args":["-y","matiz-mcp"]}'` |
| Claude Desktop, Cursor, Gemini CLI, Windsurf | `{"mcpServers":{"matiz":{"command":"npx","args":["-y","matiz-mcp"]}}}` en su archivo de configuración |
| Zed | `{"context_servers":{"matiz":{"command":"npx","args":["-y","matiz-mcp"]}}}` en `settings.json` |

### «Mejora mi interfaz»: sin buscar referencias

El caso para el que está hecho Matiz es el pedido vago: *«mejora mi interfaz»*, *«quiero que mi sitio se vea bien»*. El agente no te pide referencias: lee tu proyecto, busca y elige referencias medidas del corpus, mide lo que tienes contra ellas, diseña en el Estudio, implementa y te entrega un antes y después con cifras. Ese flujo llega por tres vías, según tu cliente:

- **Claude Code con el plugin:** la skill `mejorar-interfaz` se activa sola con esas frases (o con `/matiz:mejorar-interfaz`).
- **Cualquier cliente MCP:** las instrucciones del servidor le indican al agente que siga ese flujo, y el prompt `mejorar_interfaz` lo trae completo (en Claude Code: `/mcp__matiz__mejorar_interfaz`).
- **Cursor, Codex u otros agentes con archivo de reglas:** `npx -y matiz-mcp playbook >> AGENTS.md` (o a `.cursor/rules/matiz.md`) deja el flujo fijo en el proyecto.

Las rutas exactas de cada archivo de configuración están en [matiz-mcp.vercel.app](https://matiz-mcp.vercel.app/#instalar). El catálogo completo, con el ADN de cada marca, se puede recorrer en [matiz-mcp.vercel.app/explorar](https://matiz-mcp.vercel.app/explorar/).

**Qué pasa la primera vez:**
- El servidor importa el corpus empaquetado (DNA de las marcas, sin imágenes) en `~/.matiz`, en menos de un segundo.
- La primera imagen que pidas instala Chromium solo (~100 MB, una vez) y captura ese sitio.
- La primera búsqueda en DESIGN.md los indexa (~5 s, necesita `git`).

### Galería

`npx -y matiz-mcp gallery` abre `http://localhost:4040` con el corpus de tu máquina:
- "Destacadas" ordena por tipo de sección, calidad y marcas curadas, una marca por vuelta.
- Filtros por sección, página, industria, tema y escritorio/móvil.
- Ficha con paleta por rol, tipografía y alternativa libre, motivos, la página completa y similares.
- Botones para copiar el blueprint o el DESIGN.md.
- Escucha solo en `127.0.0.1`: las capturas no salen de tu máquina.

### Estudio: diseñar antes del código

Pídele a tu agente algo como *"diseña en el Estudio de Matiz la landing de mi producto"* (o usa el prompt `design_in_studio`). Matiz no diseña ni llama a ningún modelo: diseña el modelo que ya usas, con los datos de Matiz. El flujo:

1. **Estructura primero.** `draft_wireframe` dibuja la página en bloques grises con la secuencia de secciones que el corpus mide para tu industria (o la que pidas), para acordar qué va y en qué orden antes del detalle.
2. **Sistema medido.** `create_board` fija el sistema del tablero. Con `base_ref` toma la marca medida de un sitio del corpus (colores con rol, tipografías con alternativa libre, radio, ancho) y verifica que se lea: si un rol medido no pasa AA, no se distingue del texto principal o falta, lo deriva y lo anota. Devuelve la guía de clases (`bg-background`, `text-muted`, `bg-primary`, `font-heading`, `rounded-brand`, `max-w-content`…) con el contraste real de cada combinación y la lista de tratamientos por defecto que conviene decidir antes de dibujar.
3. **Referencias a la vista.** `pin_reference` pone en el lienzo las referencias del corpus que vas a usar, con una nota de qué tomas de cada una, como un moodboard.
4. **Pantallas.** `put_screen` recibe el `<body>` en HTML + Tailwind v4 y lo renderiza en Chromium (escritorio 1440, tablet 834 o móvil 390). Devuelve la **miniatura** para que el agente vea lo que hizo, y lo que se rompió: desborde horizontal con el elemento culpable, textos encimados, contraste texto por texto, imágenes rotas, fuentes que no cargaron, botones táctiles chicos. Cada llamada es una **versión** nueva; `variant_of` pone variantes debajo de la original. `data-go="Otra pantalla"` en un botón dibuja la flecha del flujo y vuelve el lienzo un prototipo navegable.
5. **Medición.** `check_screen` mide la pantalla como si fuera un sitio del corpus: colores fuera del sistema del tablero (el `text-gray-500` de siempre), tipografías y radio que no son los del tablero, la crítica contra la marca de referencia, el mismo HTML a 390 px y **16 señales de plantilla** (degradados de adorno, etiquetas en mayúsculas sobre cada título, contenido picado en tarjetas idénticas, emoji de ícono, flechas al final de cada botón, líneas de más de 85 caracteres…), cada una con dónde está. Puntaje 0–100.
6. **El humano decide.** `open_board` abre el lienzo: zoom y desplazamiento, capas, referencias, variantes lado a lado, flechas de flujo, vista en vivo interactiva, historial de versiones, **Aprobar / Descartar**, y comentarios con **C**: haces clic sobre un elemento y el agente recibe con `get_board` qué elemento señalaste (etiqueta, texto, clases y selector).
7. **A código.** `export_board` entrega HTML autónomo por pantalla (con el flujo navegable entre archivos), capturas, `theme.css` con el `@theme` de Tailwind v4 y `handoff.md` con tokens, pantallas, notas y comentarios.

**Dentro del chat:** en los clientes que soportan [MCP Apps](https://modelcontextprotocol.io/extensions/apps/build) (Claude web y Desktop), `put_screen`, `check_screen`, `draft_wireframe`, `pin_reference` y `get_board` se muestran como una tarjeta interactiva con la captura, los hallazgos y los botones *Medir* y *Abrir el lienzo*. En los demás clientes llegan como texto e imagen, igual que siempre.

`npx -y matiz-mcp studio` abre el lienzo sin pasar por el agente. Todo vive en `~/.matiz` (tableros en la misma SQLite, capturas en `~/.matiz/studio/`). Las pantallas se renderizan sin red salvo Google Fonts e imágenes https, y la vista en vivo corre aislada (iframe con sandbox y CSP sin `connect-src`).

### CLI

```bash
npx -y matiz-mcp            # servidor MCP (stdio)
npx -y matiz-mcp init       # prepara todo de una vez (corpus, Chromium, DESIGN.md)
npx -y matiz-mcp init --images   # además baja las capturas de todo el corpus (~15 min)
npx -y matiz-mcp doctor     # diagnóstico
npx -y matiz-mcp capture https://ejemplo.com
npx -y matiz-mcp capture https://ejemplo.com --deep   # + componentes con hover real, ritmo y movimiento
npx -y matiz-mcp seed --pages --mobile   # páginas internas y versión móvil
npx -y matiz-mcp studio     # el lienzo del Estudio
```

### Desarrollo

```bash
pnpm install && pnpm test
pnpm smoke                 # las tools de referencias por MCP real
pnpm build && pnpm smoke:studio   # el Estudio de punta a punta (MATIZ_HOME aislado; --keep deja el lienzo arriba)
pnpm build && npx tsx scripts/studio-demo.ts <dir>   # el tablero de demostración del sitio, hecho con las tools
pnpm eval                  # exactitud del clasificador contra research/eval
pnpm ask <tool> '<json>'   # llama una tool y guarda sus imágenes en .ask/
pnpm export-pack           # empaqueta el corpus actual para distribuir
pnpm build:site            # regenera la landing con las cifras reales del corpus
pnpm build:plugin          # regenera el plugin de Claude Code (skill) desde src/playbook.ts
```

## Tools

| Tool | Para qué |
|---|---|
| `search_references` | Busca sitios o secciones (hero, pricing, faq…) en español o inglés. Trae tokens, secuencia y miniatura. **Entiende la consulta**: tema, industria y estilo («limpio», «con sombras suaves», «pill», «mucho aire») se aplican y la respuesta dice qué entendió (`understood`). `style` filtra duro por lo medido. Con `platform: "ios"` (o «app de iPhone» en la consulta) busca pantallas de apps por `screen_type`, tema y estilo. Máximo 2 resultados por sitio o app. |
| `get_reference` | Todo lo medido de un sitio o sección: paleta con roles, niveles tipográficos, escalas y el porqué de cada sección. Con `app:<id>` o `app:<id>#n`, el resumen de una app o una pantalla (enmarcado, tipo y motivo, paleta, radio). |
| `get_brand_kit` | Todo para replicar una marca: variables CSS que el sitio declara (con su nombre), roles de color con contraste y su variable de origen, escala tipográfica real, fuentes con alternativa libre, logo, botones, tarjeta, input, link, movimiento y qué la hace única frente al corpus. Con el análisis profundo suma cada variante de botón, tarjeta, pill e input con su CSS y su **hover medido en vivo**, la jerarquía h1–h4, la unidad base y el ritmo de secciones, las sombras, las curvas y lo que entra al hacer scroll. Exporta a CSS, Tailwind v4, DTCG o DESIGN.md. Ver [docs/brand-dna.md](docs/brand-dna.md). |
| `get_section_blueprint` | El esqueleto de una sección (rejilla, columnas, gaps, padding, jerarquía tipográfica, bloques repetidos) + un componente React/Tailwind con las medidas reales. Texto de relleno: toma la estructura, no el copy. |
| `open_gallery` | Abre la galería local (estilo Mobbin) en el navegador. |
| `get_design_md` | Exporta el sistema visual como DESIGN.md (spec de `google-labs-code/design.md`) o tokens W3C DTCG. |
| `find_similar` | Vecinos por ADN de diseño, con el desglose de en qué se parecen. También entre apps de iOS. Acepta `style`. |
| `get_composition` | Qué secciones aparecen, su frecuencia, su posición típica, el orden típico, las transiciones y las aperturas. |
| `suggest_type_pairings` | Pares de títulos y texto que se usan de verdad, con tamaños, tracking y los sitios que los usan. |
| `suggest_palettes` | Paletas reales con roles y la escala 50–950 del acento. `platform: "ios"` da las de apps (lo que se repite entre sus pantallas). Acepta `style`. |
| `search_design_md` | Busca en los DESIGN.md abiertos indexados. |
| `capture_site` | Agrega cualquier sitio público al corpus (~10 s). Con `deep: true` hace además el análisis profundo (~20 s más). |
| `capture_app` | Agrega una app de iPhone desde la App Store (nombre, id o URL): separa pantallas reales de montajes de marketing, mide y clasifica (~10 s; el tipo de pantalla usa el OCR de macOS). |
| `critique_against_reference` | Mide tu página, incluso en localhost, contra una referencia: contraste WCAG, paleta, tipografía, forma, layout y secciones faltantes. |
| `remember_taste` / `get_taste` | Memoria de gusto por proyecto: like, dislike y reglas propias. |
| `corpus_stats` | Qué hay en el corpus: sitios, secciones, apps de iOS y pantallas por tipo. |

**Estudio**

| Tool | Para qué |
|---|---|
| `create_board` | Crea o actualiza un tablero con su sistema: marca medida (`base_ref`) y/o tema a mano. `base_ref: "ios"` / `"ios-dark"` usa el sistema de Apple (escala Dynamic Type como `text-ios-*`, colores del sistema, 44 pt) y `"app:<id>"` una app medida. Devuelve la guía de clases con contrastes reales y los tratamientos por defecto que hay que decidir. |
| `draft_wireframe` | La estructura en baja fidelidad, desde la composición medida del corpus o una secuencia a mano. |
| `pin_reference` | Fija una referencia del corpus en el lienzo, con la nota de qué se toma de ella. |
| `put_screen` | Dibuja una pantalla (HTML + Tailwind v4) en desktop, tablet, móvil o `ios` (393×852; `check_screen` pide 44 pt por objetivo y 11 pt de texto mínimo). Devuelve la miniatura y los problemas medidos. Cada llamada = versión nueva; `data-go` une pantallas en un flujo. |
| `get_screen` | El HTML de una pantalla (actual o anterior), su historial y sus comentarios abiertos. |
| `check_screen` | Mide la pantalla contra el sistema del tablero, una referencia del corpus, el mismo HTML a 390 px y 16 señales de plantilla. Puntaje 0–100 con dónde y qué cambiar. |
| `get_board` | Pantallas, estados que marcó el humano y comentarios con el elemento exacto; vista general en una imagen. |
| `open_board` | Abre el lienzo en el navegador. |
| `manage_screen` | Aprobar, descartar, restaurar una versión, mover o borrar. |
| `resolve_comment` | Cierra un comentario con la respuesta de qué cambió. |
| `export_board` | Entrega a código: HTML por pantalla, capturas, `theme.css` y `handoff.md`. |

También trae dos prompts: `design_from_references` (composición → referencias → identidad → DESIGN.md → construir → criticar) y `design_in_studio` (lo mismo, pero diseñando primero en el lienzo y entregando a código al final).

## Cómo funciona

```text
URL pública ──Playwright──► extract.browser.js ──► RawPage ──► buildDna() ──► SQLite (FTS5)
                 (mide estilos computados,          │            │                │
                  parte la página en secciones)     │            ├─ paleta + roles (OKLab)
                                                     │            ├─ tipografía + escala
                                                     │            ├─ secciones clasificadas
                                                     │            └─ secuencia / botones / motion
                                                     └─► raw.json (pnpm reanalyze recalcula sin navegar)
```

- **Nada se inventa.** Todo valor sale de `getComputedStyle` del sitio en vivo. Los colores se agrupan en OKLab, y el contraste se mide con la fórmula de WCAG.
- **Clasificación explicable.** Cada sección lleva `reasons` (p. ej. "3 precios con periodo", "titular de 64px en el primer pantallazo").
- **Local.** El corpus vive en `~/.matiz` (`MATIZ_HOME`), nunca en el repo.
- **Cero dependencias nativas.** Usa `node:sqlite` con FTS5, que viene en Node ≥ 22.5.

### Exactitud

Se mide contra etiquetas puestas a ciegas desde la imagen, con un set para ajustar y un holdout que el ajuste nunca vio y que se corre una sola vez.

| Qué | Ajuste | Holdout |
|---|---|---|
| Tipo de sección web (`pnpm eval`) | 70 % (160 secciones) | 59,2 % |
| Enmarcado de capturas de iOS: interfaz, teléfono en montaje o arte (`pnpm eval:ios`) | 85,0 % (80) | 76,6 % (64) |
| Tipo de pantalla de iOS | 35,9 % | 18,5 % |
| Elevación de iOS (sombra / borde / plano) | 36 % | 21 %: **no se publica** (la puerta pide 80 %) |

Más detalle en [docs/arquitectura.md](docs/arquitectura.md). El estudio de qué hay en el ecosistema está en [docs/panorama.md](docs/panorama.md), y la ingeniería inversa del contrato de Mobbin en [research/](research/).

## Scripts

| Script | Qué hace |
|---|---|
| `pnpm capture <url…> [--tags a,b] [--industry x] [--dry]` | Captura sitios sueltos (`--dry` solo mide). |
| `pnpm seed [--only fintech] [--limit 20] [--force]` | Siembra desde `data/seed-sites.json`. |
| `pnpm reanalyze` | Recalcula el DNA de todo el corpus con el análisis actual. |
| `pnpm seed:apps [--only finance] [--force]` | Captura las apps de iOS verificadas de `data/seed-apps.json`. |
| `pnpm reclassify:apps` | Vuelve a clasificar el tipo de cada pantalla de app con las reglas actuales (sin bajar nada). |
| `pnpm eval [holdout]` · `pnpm eval:ios [holdout]` | Exactitud del clasificador de secciones y de las medidas de iOS contra etiquetas a ciegas. |
| `pnpm test` | Contratos de comportamiento con páginas sintéticas, sin datos de terceros. |

## Legal y ética

- Captura solo páginas públicas, a ritmo humano y con un navegador normal.
- Los screenshots son material de referencia **local**: no se redistribuyen y el repo no los incluye.
- Las respuestas citan siempre la URL original.
- Las apps de iOS salen de la API pública de Apple (iTunes Search/Lookup, sin cuenta ni scraping de la tienda). El paquete trae las medidas y la URL pública de cada captura en la CDN de Apple; las imágenes se bajan en tu máquina cuando las pides. Cada respuesta enlaza la ficha de la App Store.
- Los DESIGN.md indexados vienen de repos con licencia MIT y se cita la fuente de cada uno.
- Mobbin se estudió solo a través de su MCP oficial, para entender su contrato. Ver [research/mobbin-contract.md](research/mobbin-contract.md).
- El corpus empaquetado trae medidas (tokens, estructura, textos cortos de títulos y botones), nunca capturas. ¿Es tu sitio y quieres que lo retiremos? Escríbenos en [github.com/ruloCode](https://github.com/ruloCode) y lo quitamos en la siguiente versión.

Licencia MIT.
