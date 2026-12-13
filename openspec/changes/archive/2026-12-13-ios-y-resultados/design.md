# Diseño: referencias de apps de iOS y resultados más finos (0.4.0)

Todas las cifras de este documento se midieron el 2026-12-13 sobre el corpus local (`~/.matiz`,
978 registros, 165 portadas) y el repo en `226aa18`.

## 1. Fuente de las apps de iOS

**Decisión:** API pública de Apple, iTunes Search/Lookup
(`https://itunes.apple.com/lookup?id=<id>&country=us` y `/search?entity=software`).

**Evidencia:**
- Sin cuenta ni key. Para Things 3 devolvió 8 capturas de iPhone (`screenshotUrls`), categoría
  (`primaryGenreName`), desarrollador, descripción, versión y calificación. Todoist: 7 de iPhone y
  7 de iPad.
- Las URLs de la CDN (`is1-ssl.mzstatic.com/image/thumb/.../<W>x<H>bb.jpg`) aceptan el tamaño en
  el nombre: `600x0w.png` dio 600 × 1300 y `1290x0w.png` dio 1290 × 2796 (tamaño nativo).
- Es la misma imagen que Apple muestra en la App Store pública: no es un catálogo de pago.

**Descartado:** Mobbin y Refero (catálogos de pago, regla 3); simuladores o apps instaladas
(no escala, requiere Xcode y cuentas).

**Uso:** se guardan las URLs y las medidas; la imagen se baja a `~/.matiz/apps/<app>/` en la máquina
de quien la pide (regla 4). Para medir se baja a 886 px de ancho (`886x0w.jpg`, ~150 KB):
suficiente para el reconocimiento de texto y liviano para ~700 capturas.

## 2. El problema del montaje de marketing

Muestra revisada a ojo (Things 3, Flighty, Airbnb, Revolut; 12 capturas):

| App | Lo que es la captura |
|---|---|
| Things 3 | Titular arriba sobre fondo azul + iPhone con la app, cortado abajo |
| Flighty | Arte promocional (sin UI), premios, teléfono **girado** |
| Airbnb | Titular sobre fondo beige + iPhone con marco fino, cortado abajo |
| Revolut | Una sin teléfono (tarjeta), dos con la UI sin marco sobre foto |

Medir la imagen entera mediría el fondo de marketing (azul de Things), no la app (blanca).

**Decisión:** cada captura se clasifica en `framing`:
- `raw`: la imagen es la interfaz (barra de estado arriba, de borde a borde).
- `framed`: la interfaz está dentro de un montaje; se mide **solo** la zona de pantalla detectada.
- `promo`: no se encontró una pantalla confiable. Se guarda como imagen de referencia, pero **no
  entra** en paletas, métricas ni tipos de pantalla.

**Cómo se detecta la pantalla** (en este orden):
1. **Con texto reconocido** (Vision): el reloj de la barra de estado (`^\d{1,2}:\d{2}$`, en la mitad
   de arriba, alto pequeño) marca el borde superior de la pantalla. Se probó con la captura de
   Things a 1290 px: Vision devolvió `9:41` en y = 0,212 y el titular de marketing en y = 0,035–0,097,
   separado. Los bordes izquierdo/derecho salen de recorrer en píxeles, desde el reloj, la fila
   hasta el cambio sostenido de color (marco o fondo de marketing); el inferior, igual hacia abajo
   o el borde de la imagen (teléfono cortado).
2. **Sin texto** (otras plataformas, o sin reloj): el fondo de marketing se estima con el color
   dominante del borde de la imagen; el componente más grande que difiere de él es el teléfono, y se
   recorta hacia adentro hasta salir del marco.
3. **Validación**: la zona debe medir ≥ 25 % del área, tener proporción de pantalla de teléfono
   (ancho/alto entre 0,40 y 0,60, o más alta si está cortada abajo, con ancho ≥ 45 % de la imagen),
   y no estar girada (los bordes detectados son rectos en ≥ 90 % de su largo). Si falla → `promo`.

El texto **sobre** la pantalla se guarda aparte como `caption` (el titular de marketing): sirve para
buscar («plan ahead», «send money») pero no describe la interfaz.

**Meta verificable:** en 40 capturas etiquetadas a ojo, `framing` acierta ≥ 85 % y la zona de
pantalla de las `framed` cubre la interfaz real con error de borde ≤ 3 % del ancho.

## 3. Qué se mide de cada pantalla

Todo en el Chromium que Matiz ya usa: la imagen se dibuja en un `<canvas>` y se lee con
`getImageData`. **Cero dependencias nuevas.**

- **Zonas excluidas:** barra de estado (alto del reloj + margen) e indicador de inicio (5 % inferior
  si la pantalla no está cortada).
- **Fotos fuera de la paleta:** la imagen se divide en celdas de 8 × 8; las de varianza de color alta
  son foto/ilustración (`photo_share`) y no votan en la paleta. Sin esto, Airbnb tendría como
  «acento» el color de una piscina.
- **Paleta con roles:** cuantización a 5 bits por canal, histograma por área.
  - `background`: el color más frecuente.
  - `surface`: el siguiente color casi neutro con ≥ 5 % del área y diferencia de luminosidad ≥ 2
    con el fondo (celdas sobre fondo agrupado, tarjetas).
  - `text`: con texto reconocido, el color más oscuro (tema claro) o más claro (oscuro) dentro de
    las cajas de texto grandes; sin texto, el grupo de mayor contraste con ≥ 0,5 % del área.
  - `muted`: el mismo cálculo en cajas de texto pequeñas, si se distingue del texto.
  - `accent`: el grupo cromático (croma alta) más frecuente con área entre 0,1 % y 15 %.
  - Contraste WCAG de cada rol contra el fondo, con el mismo `color.ts` del corpus web.
- **Tema:** luminancia del fondo.
- **Limpieza (para pedir «limpias»):** `neutral_share` (área sin croma, fuera de fotos),
  `distinct_colors` (grupos con ≥ 1 % del área), `whitespace` (área del color de fondo),
  `photo_share`, `text_density` (líneas de texto por cada 100 pt de alto). `clean` = verdadero
  cuando `neutral_share ≥ 0,8`, `distinct_colors ≤ 6` y `photo_share ≤ 0,25`; los umbrales se fijan
  con el set de ajuste (§7) y se documentan.
- **Elevación (para pedir «con sombras»):** se buscan tarjetas (regiones rectangulares de un color
  ≠ fondo, ≥ 2 % del área). Para cada una se mira la luminosidad por fuera de su borde inferior y
  laterales, de 1 a 16 px:
  - caída gradual hacia el fondo de ≥ 2 % de luminosidad en ≥ 4 px → `shadow` (`soft` si se extiende
    ≥ 8 px, `tight` si no);
  - línea de 1–2 px distinta y luego fondo → `border`;
  - nada de eso → `flat` (separada solo por color).
  Resultado por pantalla: `{ cards, shadow, border, flat, style }`. **Puerta de calidad:** si en 30
  pantallas revisadas a ojo `style` acierta < 80 %, la elevación NO se publica (regla 1) y la spec
  lo registra.
- **Radio de las tarjetas:** en la esquina superior izquierda de cada tarjeta, la distancia entre la
  esquina del rectángulo y el primer píxel de su color en las filas 1–4; con eso se ajusta el radio
  del arco. Se convierte a pt con el ancho de la pantalla detectada (`pt = px × 393 / ancho_px`) y se
  marca como aproximado (`≈`): los iPhone miden entre 375 y 440 pt.
- **Texto:** Vision (`VNRecognizeTextRequest`, nivel `accurate`) con cajas normalizadas. Se guarda el
  texto de la interfaz (dentro de la pantalla) y el `caption` (fuera).

## 4. Tipo de pantalla (sin modelo)

Reglas con puntaje y motivos visibles, igual que el clasificador de secciones web. Entrada: texto
de la interfaz, posiciones, métricas. Tipos:

`onboarding`, `auth` (inicio de sesión/registro), `paywall`, `home` (inicio/feed), `list`,
`detail`, `search`, `map`, `chat`, `profile`, `settings`, `checkout` (carrito/pago), `calendar`,
`stats` (tablero/métricas), `player` (audio/video), `editor` (crear/escribir), `empty`, `other`.

Ejemplos de reglas: `paywall` = precio (`$`, `/mo`, `per year`) + (`free trial` | `subscribe` |
`restore purchases` | `unlock`); `auth` = `sign in|log in|continue with apple|create account|
password`; `settings` = ≥ 3 filas de `notifications|privacy|account|appearance|help|about`;
`calendar` = ≥ 4 nombres de día o mes; `chat` = burbujas (cajas de texto alternadas a izquierda y
derecha) o `message|send`. Inglés y español.

**Meta verificable:** set de ajuste de 80 pantallas etiquetado a ciegas (§7); se publica la
exactitud del holdout de 60 pantallas, la que salga. Si una pantalla no supera el umbral de
confianza, queda `other` y no se inventa tipo.

**Sin macOS** (o sin `swiftc`): no hay texto → no hay tipo de pantalla ni `caption`; el resto de la
medida funciona igual y la respuesta lo dice. El corpus empaquetado se cura en macOS, así que
siempre trae los tipos.

## 5. Almacenamiento, búsqueda y paquete

- Tablas nuevas (migración aditiva, regla 7):
  - `apps(id, store_id, name, developer, genre, genres, url, description, rating, captured_at,
    tags, data)`; `id` = `app:<slug>` (p. ej. `app:things-3`).
  - `app_screens(id, app_id, idx, framing, screen_type, confidence, theme, clean, data, image_url,
    shot, thumb)`; `id` = `app:<slug>#<n>`.
  - `data` guarda en JSON lo medido (paleta, métricas, elevación, radio, texto, caption, motivos).
- FTS: filas `kind = 'app'` (nombre, desarrollador, categoría, descripción) y `kind = 'app-screen'`
  (tipo + sinónimos es/en, texto de la interfaz, caption, tema, familia del acento, `clean`,
  estilo de elevación).
- Paquete (`data/corpus-pack.json.gz`): suma `apps` con sus pantallas, sin imágenes. Hoy el paquete
  solo se importa si el corpus está vacío; se agrega **importación de apps si la tabla `apps` está
  vacía**, para que quien ya tiene la 0.3 reciba las apps al actualizar.
- Imágenes bajo demanda: si una tool necesita la miniatura y no existe, se baja de `image_url`
  (CDN de Apple, ~1 s, sin Chromium).

## 6. Sistema iOS (Estudio)

Marca base `ios` / `ios-dark` en `src/studio/ios-system.ts`, con la URL de Apple de cada grupo de
valores. Se verifican contra las páginas de Apple al implementar (tarea 4.1); si un valor no se
puede confirmar en una fuente de Apple, no entra.

- **Tipografía** (Dynamic Type, tamaño por defecto *Large*): Large Title 34/41, Title 1 28/34,
  Title 2 22/28, Title 3 20/25, Headline 17/22 semibold, Body 17/22, Callout 16/21, Subheadline
  15/20, Footnote 13/18, Caption 1 12/16, Caption 2 11/13. Familia SF Pro (comercial, solo para
  plataformas de Apple) → en el Estudio `-apple-system, "SF Pro Text"` con **Inter** como
  alternativa libre cargada.
- **Color:** colores del sistema (claro/oscuro), fondos (`systemBackground`,
  `secondarySystemBackground`, `systemGroupedBackground`…), `label`/`secondaryLabel`, `separator`.
- **Medidas:** objetivo táctil 44 × 44 pt; margen lateral 16 pt (20 pt en los modelos grandes);
  barra de navegación 44 pt; barra de pestañas 49 pt + zona segura inferior 34 pt; zona segura
  superior 59 pt en iPhone con Dynamic Island.
- **Lo que Apple no publica como número** (sombras, radio de tarjetas): no se inventa. El sistema
  devuelve, en su lugar, lo **medido en las apps del corpus** (mediana y ejemplos citados), y
  `base_ref` también acepta una app medida (`app:things-3`): colores de la app + tipografía de iOS.

**Viewport `ios`:** 393 × 852 pt (iPhone 15 Pro / 16). El render del Estudio dibuja encima la barra
de estado y el indicador de inicio, para que la miniatura se lea como un iPhone y el agente no tenga
que dibujarlos. Variables CSS `--safe-top: 59px` y `--safe-bottom: 34px` disponibles en el HTML.

**`check_screen` en pantallas `ios`** (además de lo que ya mide):
- objetivos táctiles < 44 × 44 pt (botones, enlaces, controles);
- texto < 11 pt;
- texto o controles en la zona de la barra de estado (0–59 pt) o del indicador de inicio (últimos
  34 pt del viewport), salvo `position: fixed` de barras propias marcadas `data-ios-bar`;
- contenido a menos de 16 pt del borde lateral;
- más de 5 pestañas en una barra inferior;
- comparación con las apps del corpus: tema, limpieza y radio frente a la mediana de su categoría.

## 7. Clasificador de secciones web

**Evidencia** (`pnpm eval holdout`, n = 130): exactitud 48,5 %; `blog` gold 18 / predicho 0;
`comparison` gold 9 / predicho 0; confusiones principales `comparison → content` (4), `blog → cta`
(4), `blog → content` (4), `comparison → pricing` (4), `blog → team` (3). `pnpm eval` (ajuste) da
n = 0: los 140 casos son de sitios en `stale-sites.json` (158 sitios recapturados).

**Decisión:**
1. Set de ajuste nuevo: 160 secciones de sitios **que no están en el holdout**, muestreadas por tipo
   predicho y sobre-muestreando páginas `blog`, `pricing` y `compare`. Se etiquetan **a ciegas** desde
   la miniatura (sin ver la predicción), en `research/eval/labels-2026-12-*.json`.
2. Reglas nuevas para `blog` (tarjetas repetidas con fecha/`<time>`/autor/tiempo de lectura,
   `article`, «read more», «latest posts») y `comparison` (filas repetidas con ✓/✗ o «—», columnas
   ≥ 3 de celdas cortas, «compare», «vs», tablas hechas con `div`).
3. El holdout se corre **una vez al final** y se publica la cifra que salga, aunque baje.

## 8. Industria

**Evidencia:** 74 de 165 portadas tienen industria inferida; ejemplos mal etiquetados: calendly
(`ai, fintech`), squarespace (`ai, fintech`), 1password (`ai`), mixpanel (`ai`), incident.io (`ai`),
webflow (`ai, design`), retool (`ai, devtools`). 17 portadas sin industria (xero, gofundme, deel,
dropbox…).

**Decisión:**
- Etiquetas curadas para las 74 en `data/seed-sites.json` (con `curated-industry`), heredadas por
  sus páginas internas y móviles. Taxonomía ampliada con `hr`, `security`, `website-builder`,
  `social`, `food`, `nonprofit` (hoy caen en «ai» o en nada).
- `inferIndustry` (para lo que capture el usuario): título, descripción y h1 pesan ×3; se exige
  puntaje ≥ 4; `ai` solo si aparece en título, descripción o h1 (hoy cualquier página dice «AI»);
  segunda etiqueta solo si tiene ≥ 50 % del puntaje de la primera. Tests de contrato con textos
  reales de las portadas mal etiquetadas.

## 9. Entender la consulta y filtros de estilo

**Evidencia:** `search_references { query: "fintech landing dark" }` devolvió `squarespace.com#1`
de primero (industria mal + «dark» sin aplicar como tema).

**Decisión:** `understandQuery(q)` (puro, con tests) extrae del texto, en español e inglés:
tema, industria, tipo de página, plataforma (`ios` solo con «ios», «iphone», «app de iphone/ios»,
«swiftui»; «app» sola es ambigua), tipo de sección/pantalla y estilo. Se aplican como **filtros
suaves** (suman o restan puntaje, con motivo en `why`), y la respuesta trae `understood` con lo que
se aplicó. Los parámetros explícitos mandan sobre lo inferido.

Filtro `style` (en `search_references`, `find_similar`, `suggest_palettes`):
- `shadows`: `none | subtle | heavy` (web: `dna.shape.shadows`; iOS: elevación medida);
- `radius`: `sharp` (≤ 4) | `soft` (5–12) | `rounded` (13–24) | `pill`;
- `density`: `airy | balanced | dense`;
- `clean`: web = tema claro u oscuro con ánimo neutro/monocromo, densidad no `dense` y ≤ 6 colores
  con peso; iOS = la métrica `clean`;
- `mood` y `pairing` (serif, sans, mono…), con los valores que el ADN ya mide.

Palabras que se entienden como estilo: «limpio/clean/minimal», «sombras suaves/soft shadows»,
«sin sombras/flat», «redondeado/rounded», «pill», «cuadrado/sharp», «aireado/airy», «denso/dense».

## 10. Versión y entrega

- `server.ts` lee la versión de `package.json` (hoy está escrita a mano).
- 0.4.0 publicada por tag `v0.4.0` (workflow `publish.yml`, Trusted Publishing).
- Verificación de punta a punta en un HOME limpio con `npx -y matiz-mcp@0.4.0`: arranca, importa
  sitios **y apps**, y responde una búsqueda iOS con imagen.
- El explorador público se regenera con las 172 marcas (sin apps, regla 4); el deploy sube solo los
  archivos nuevos (Vercel gratis corta en 5.000 subidas por día).
