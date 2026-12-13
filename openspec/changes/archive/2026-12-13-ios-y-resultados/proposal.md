# Propuesta: referencias de apps de iOS y resultados más finos (0.4.0)

## Por qué

1. **Matiz solo conoce la web.** Quien diseña una app de iPhone hoy no encuentra en Matiz ni una
   pantalla de iOS. Los 152 registros «móviles» son sitios web a 390 px, no apps. El dueño pidió
   referencias de apps de iOS «limpias, con sombras», al nivel de lo que da Mobbin, sin copiar a
   Mobbin.
2. **Los resultados de las tools fallan en cosas medibles** (revisión del 2026-12-13, detalle en
   `design.md`):
   - De 165 portadas, 74 tienen la industria **inferida** por palabras clave, y está mal en muchos
     casos: Calendly y Squarespace salen como «ai + fintech»; 1Password, Mixpanel e incident.io,
     como «ai». Otras 17 portadas no tienen industria. Por eso `search_references "fintech landing
     dark"` devuelve a Squarespace de primero.
   - La búsqueda no entiende la consulta: «oscuro», «fintech» o «pricing» escritos en el texto no
     se aplican como filtro; solo suman como palabras de BM25.
   - No hay forma de pedir un **estilo**: «limpio», «con sombras suaves», «muy redondeado»,
     «denso». El ADN ya mide sombras, radios, densidad y ánimo de la paleta, pero ninguna tool
     filtra por eso.
   - El clasificador de secciones acierta **48,5 %** en el set de prueba. Dos tipos explican casi
     un tercio del error: `blog` (18 casos, recall 0) y `comparison` (9 casos, recall 0).
   - El set de ajuste del clasificador quedó **inservible**: sus 140 etiquetas son de sitios
     recapturados después (`stale-sites.json`), así que hoy no se puede mejorar el clasificador sin
     hacer trampa contra el holdout.
   - El servidor declara la versión a mano (`"0.3.0"` en `server.ts`).

## Qué cambia

### A. Referencias de apps de iOS (capacidad nueva `referencias-ios`)
- Corpus de **apps de iPhone** desde la **API pública de Apple** (iTunes Search/Lookup, sin cuenta
  ni key): nombre, desarrollador, categoría, descripción y las capturas oficiales de iPhone.
- Cada captura se **mide**: se detecta si es la interfaz sola o un montaje de marketing (titular,
  fondo, marco del teléfono) y se mide **solo la zona de la pantalla**: paleta con roles, tema,
  limpieza (área neutra, colores distintos, aire), elevación (tarjetas con sombra, con borde o
  planas) y el texto de la pantalla.
- El texto (reconocimiento de texto nativo de macOS, Vision) permite **clasificar la pantalla**:
  onboarding, inicio de sesión, paywall, ajustes, lista, detalle, mapa, chat, perfil, búsqueda,
  checkout, tablero, etc. Se hace al curar el corpus; el resultado viaja en el paquete.
- Unas 120 apps curadas por categoría con su id de App Store en `data/seed-apps.json`.
- Tools: `search_references` con `platform: "ios"` (o inferido de la consulta), `get_reference` y
  `find_similar` para apps y pantallas, `suggest_palettes` con apps, `corpus_stats` con apps y una
  tool nueva, `capture_app`, para sumar cualquier app de la App Store.

### B. Sistema iOS para el Estudio (capacidad nueva `sistema-ios`)
- Marca base `ios` (clara) e `ios-dark`: tipografía Dynamic Type, colores del sistema, fondos
  agrupados, separadores, márgenes, barras y objetivo táctil, **cada valor con su fuente pública de
  Apple**. Sirve como `base_ref` en `create_board` y en `get_design_md`/`get_brand_kit`.
- Viewport `ios` (393 × 852 pt, con zonas seguras) en `put_screen` y `draft_wireframe`.
- `check_screen` con **reglas de iOS** en pantallas `ios`: objetivo táctil de 44 pt, texto de al
  menos 11 pt, nada bajo la barra de estado ni bajo el indicador de inicio, márgenes laterales, a
  lo más 5 pestañas, y comparación con las apps del corpus.

### C. Resultados más finos en las tools existentes (capacidad `calidad-resultados`)
- **Industria**: etiquetas curadas para las 74 portadas sin curar (sus páginas internas y móviles
  las heredan) y una inferencia más estricta para lo que capture el usuario.
- **Entender la consulta**: tema, industria, tipo de página, plataforma y estilo escritos en
  lenguaje natural se aplican como filtros suaves, y la respuesta dice qué entendió.
- **Filtros de estilo** en `search_references`, `find_similar` y `suggest_palettes`: sombras,
  radio, densidad, tema, ánimo de paleta y tipografía.
- **Clasificador**: set de ajuste nuevo etiquetado a ciegas, detección de `blog` y `comparison`, y
  la exactitud del holdout publicada tal como salga.
- Versión del servidor leída de `package.json`.

### D. Entrega
- 0.4.0: CHANGELOG, README, landing (sección iOS con salidas reales de las tools), tests de
  contrato, smoke del Estudio y publicación por tag.

## Qué no cambia / fuera de alcance

- **No se toca Mobbin** ni ningún catálogo de pago, ni siquiera para comparar resultados.
- **Las capturas de apps no se publican** en el explorador público ni viajan en el paquete de npm:
  el paquete lleva medidas y URLs de la CDN de Apple; la imagen se baja en la máquina del usuario.
- No hay capturas de iPad, Apple Watch ni Android en esta versión.
- No se mide una app instalada ni un simulador: la fuente son las capturas públicas de la App Store.
- Sin dependencias nuevas: el análisis de imagen corre en el Chromium que Matiz ya usa (canvas), y
  el reconocimiento de texto usa Vision de macOS solo al curar (en otras plataformas la captura de
  apps funciona sin tipo de pantalla).
- Matiz sigue sin llamar a ningún modelo.
