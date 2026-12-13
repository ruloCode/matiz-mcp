# Cambios

## 0.5.0 — 2026-12-13

«Quiero mejorar mi interfaz» basta: con Matiz instalado ya no hay que buscar referencias.

- **Plugin de Claude Code.** `/plugin install matiz --marketplace ruloCode/matiz-mcp` instala el servidor y la skill `mejorar-interfaz`, que se activa sola con pedidos vagos en español o inglés («quiero que mi sitio se vea mejor», «make my UI look better»). La skill es el playbook completo: leer el proyecto y el gusto guardado, criticar lo que hay contra una referencia, elegir composición, buscar referencias por sección, fijar paleta y tipografía con evidencia, diseñar y medir en el Estudio (también a 390 px), implementar, volver a criticar y reportar antes/después con números. Reglas: no pedir referencias al usuario, mejorar sin reemplazar la marca, citar la URL de cada decisión y no inventar el producto (precios, clientes, cifras o promesas salen del proyecto o quedan marcados para confirmar).
- **El servidor enruta solo.** Las instrucciones del servidor, que ve cualquier cliente MCP, traen el flujo resumido, y hay un prompt nuevo `mejorar_interfaz` (`/mcp__matiz__mejorar_interfaz` en Claude Code) con `target` y `scope` opcionales.
- **Otros agentes.** `npx -y matiz-mcp playbook` imprime el mismo playbook para pegarlo en `AGENTS.md` o en `.cursor/rules/`.
- Prueba de punta a punta, sin decirle al agente que usara Matiz: «quiero que mi sitio se vea mejor, se ve muy básico» sobre una landing mediocre activó la skill, usó 11 tools y bajó los hallazgos de la crítica de 7 a 3 (ninguno alto), conservando el violeta de la marca.
- Un test exige que el playbook nombre solo tools registradas y que los archivos del plugin coincidan con los generados (`pnpm build:plugin`).

## 0.4.0 — 2026-12-13

Apps de iOS medidas y resultados más finos en todas las tools.

- **Apps de iOS.** `capture_app` agrega una app de iPhone desde la API pública de Apple (nombre, id o URL). Las capturas de la App Store son marketing, así que primero se separa la interfaz del montaje: pantalla cruda, teléfono dentro de un montaje (se recorta a la pantalla) o arte promocional (no se mide). Dentro de la pantalla se mide la paleta con rol sin las fotos, si es limpia y el radio, y en macOS el tipo de pantalla por su texto (paywall, onboarding, ajustes, lista…), siempre con el motivo. El paquete trae 153 apps verificadas a mano (727 pantallas de interfaz medidas): solo datos y la URL pública de cada captura; las imágenes se bajan al pedirlas.
- **Exactitud de iOS, contra capturas etiquetadas a ciegas.** Holdout de 64 capturas, corrido una vez: enmarcado 76,6 % (ajuste: 85,0 %), tipo de pantalla 18,5 % (ajuste: 35,9 %). La meta de enmarcado era 85 % y en el holdout no se cumple: 11 de los 15 errores son montajes con tarjetas grandes encima del teléfono que se miden como interfaz. El tipo es un indicio con su motivo, no una verdad: cuando no hay señal clara queda `other`. **La elevación (sombra, borde o plano) no se publica**: acertó 36 % en el ajuste y 21 % en el holdout, y la puerta pide 80 %; se sigue midiendo por dentro y el filtro de sombras en apps responde que no está medido.
- **Búsqueda de apps.** `search_references` con `platform: "ios"` (o «app de iPhone» en la consulta) devuelve pantallas por tipo, tema, industria y estilo medido, máximo 2 por app. `get_reference app:<id>[#n]`, `find_similar` entre apps, `suggest_palettes platform: "ios"` y `corpus_stats` con apps.
- **Sistema de iOS en el Estudio.** `create_board base_ref: "ios"` / `"ios-dark"`: escala Dynamic Type como clases (`text-ios-body`…), colores del sistema, 44×44 pt y 393×852, todo verificado en las Human Interface Guidelines; lo que Apple no publica como número no se inventa. `base_ref: "app:<id>"` toma el sistema de una app medida. `put_screen` con `viewport: "ios"`; `check_screen` marca objetivos de menos de 44 pt, texto de menos de 11 pt y barras de más de 5 pestañas.
- **La consulta se entiende.** «pricing oscuro de fintech, limpio y con sombras suaves» aplica tema, industria y estilo (sombras, radio, densidad, limpieza, ánimo de color, tipografía) y la respuesta dice qué entendió y de dónde (`understood`). `style` filtra duro en `search_references`, `find_similar` y `suggest_palettes`.
- **Industria más fiel.** Inferencia estricta (título y descripción pesan triple; «ai» solo con evidencia fuerte) y 74 marcas con industria curada a mano: 40 % → 53 % de acierto en la primera etiqueta sobre 165 portadas.
- **Secciones.** El blog se reconoce por la fecha de publicación, las filas de la tabla de planes son `comparison`, una tabla llena de precios es `pricing` y el encabezado de una página interior es su `hero`. Set de ajuste nuevo a ciegas (160 secciones, sin marcas del holdout): 38 % → 70 %. **Holdout, corrido una vez al final: 48,5 % → 59,2 %** (con secundaria 53,8 % → 63,8 %); recall de blog 0 → 0,56 y de comparison 0 → 0,33.
- La versión que anuncia el servidor sale de `package.json`.

## 0.3.0 — 2026-11-10

El Estudio deja de ser solo un lienzo: ahora ayuda a que la interfaz no salga genérica y se puede usar dentro del chat.

- **Señales de plantilla.** `check_screen` cuenta en la página renderizada 16 tratamientos que los modelos ponen por defecto (degradados de adorno y su tono, etiquetas en mayúsculas sobre los títulos, una palabra del titular en otro color, contenido en tarjetas idénticas, un solo radio y una sola sombra, emoji de ícono, flechas al final de los botones, 01/02/03 sin secuencia, metadatos con «·», vidrio, líneas de más de 85 caracteres, tamaños de letra sin escala, todo centrado, animación en cada bloque, fuente por defecto) y dice dónde. En una landing genérica de prueba encontró 13; en una hecha con decisiones, 2. `create_board` devuelve la misma lista ANTES de diseñar.
- **Responsive y textos encimados.** `check_screen` vuelve a medir el mismo HTML a 390 px. La sonda detecta textos que se pisan (los desbordes no los ven) y mide el desborde contra el ancho pedido: con emulación móvil Chromium agrandaba el viewport y lo escondía.
- **`draft_wireframe`**: la estructura en bloques grises desde la composición medida del corpus.
- **`pin_reference`**: referencias del corpus en el lienzo, como moodboard, con su nota.
- **Flujos y prototipo**: `data-go="Otra pantalla"` dibuja la flecha en el lienzo, navega en la vista en vivo y entre los HTML exportados.
- **Vista en el chat (MCP Apps)**: las tools del Estudio declaran `ui://matiz/studio.html`; en Claude web y Desktop se ven como tarjeta con la captura, los hallazgos y los botones *Medir* y *Abrir el lienzo*. Sin dependencias nuevas: la vista habla el protocolo directo.
- **Temas más legibles**: el texto secundario medido se deriva si no se distingue del principal o no pasa AA sobre la superficie.
- `check_screen` funciona aunque la pantalla no tenga bloques de texto (antes se rendía).
- Correcciones: la crítica decía "escala de referencia: —px" y "Sombras: subtle vs none" con los dos valores en "none".
- Sitio: sección del Estudio con capturas de un tablero real hecho con las tools (`scripts/studio-demo.ts`).

## 0.2.0 — 2026-11-09

El **Estudio**: diseñar pantallas antes de tocar el código.

- 9 tools nuevas: `create_board`, `put_screen`, `get_screen`, `check_screen`, `get_board`, `open_board`, `manage_screen`, `resolve_comment` y `export_board`, más el prompt `design_in_studio`.
- Diseña el modelo del usuario (HTML + Tailwind v4 con los tokens del tablero); Matiz pone el lienzo, el render en Chromium, la medición y la memoria. No llama a ningún modelo ni pide API key.
- Tablero con el sistema de una marca medida del corpus. Si un rol medido no se lee (texto secundario igual al fondo, borde que grita) o falta, se deriva uno legible y queda anotado.
- `put_screen` devuelve la miniatura y los problemas medidos: desborde horizontal con el elemento culpable, contraste texto por texto contra su fondo real, imágenes rotas, fuentes que no cargaron y objetivos táctiles chicos.
- `check_screen` mide la pantalla con el mismo extractor del corpus: colores fuera del sistema, tipografía y radio fuera del tablero y la crítica contra la referencia.
- Lienzo local (`/studio`, o `npx -y matiz-mcp studio`): zoom, capas, variantes, versiones, vista en vivo interactiva, aprobar/descartar y comentarios que señalan el elemento exacto.
- Tailwind v4 para navegador va dentro del paquete: funciona sin internet (salvo las fuentes).

## 0.1.0 — 2026-10-09

Primera versión pública.

- 16 tools por MCP: búsqueda de referencias, ADN de marca (`get_brand_kit`), blueprint de secciones, composición, pares tipográficos, paletas, DESIGN.md, crítica contra tu `localhost`, memoria de gusto y captura de sitios nuevos.
- Corpus empaquetado: 954 registros de 163 marcas (158 portadas, 644 páginas internas y 152 versiones móviles), con el análisis profundo de 157 de ellas: componentes con su hover medido en vivo, ritmo de espaciado, sombras, movimiento y entradas al hacer scroll.
- Galería local (`matiz-mcp gallery`) y catálogo público en https://matiz-mcp.vercel.app/explorar/.
- Sin cuenta ni API key. Requiere Node.js 22.13 o superior; Chromium se instala solo la primera vez que hace falta.
