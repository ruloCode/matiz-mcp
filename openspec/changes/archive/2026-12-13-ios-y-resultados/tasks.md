# Tareas: referencias de apps de iOS y resultados más finos (0.4.0)

Reglas: rama `feat/ios-y-resultados`; `main` solo recibe el merge final. Sin dependencias nuevas.
Cada bloque termina con `pnpm typecheck && pnpm test` en verde. Las cifras que se publiquen salen de
la salida real de las tools o de los scripts de evaluación, nunca escritas a mano.

## 0. Especificación
- [x] 0.1 `openspec/project.md` + este cambio (proposal, design, tasks, specs) y `openspec validate --strict`

## 1. Captura y medida de apps de iOS
- [x] 1.1 `src/apps/store.ts`: cliente de iTunes Search/Lookup (id, URL de App Store o nombre), con
      tamaño de imagen por URL y país configurable; tests con respuestas guardadas
- [x] 1.2 `src/apps/ocr.swift` + compilación perezosa a `~/.matiz/bin/matiz-ocr` (solo macOS con
      `swiftc`); `src/apps/ocr.ts` devuelve cajas de texto o `null` si no hay OCR
- [x] 1.3 Enmarcado `raw | framed | promo` y zona de pantalla (con reloj y sin él), con tests sintéticos.
      _Hecho en TS puro (`src/apps/analyze.ts`) sobre el RGBA que decodifica Chromium, no en un
      `frame.browser.js`: así se ajusta sin navegador._
- [x] 1.4 Paleta con roles (fotos fuera), tema, limpieza, elevación y radio, con tests sintéticos.
      _También en `src/apps/analyze.ts`. La elevación se mide pero no se publica (ver 2.3)._
- [x] 1.5 `src/apps/screen-type.ts`: tipos de pantalla por reglas con motivos (es/en); tests
- [x] 1.6 `src/apps/capture.ts`: lookup → bajar → enmarcar → medir → OCR → tipo → guardar; imágenes
      en `~/.matiz/apps/<slug>/` con miniatura
- [x] 1.7 Migración aditiva en `db.ts`: `apps`, `app_screens`, filas FTS `app` y `app-screen`
- [x] 1.8 `data/seed-apps.json` con `store_id` verificado (nombre y desarrollador coinciden) y
      `scripts/seed-apps.ts`. _~150 apps: 72 primero y luego 79 más, resueltas con lookup y
      revisadas a ojo (10 descartadas: no eran la app buscada o eran de un tercero)._
- [x] 1.9 Correr la semilla completa en esta Mac; fallos en `~/.matiz/seed-apps-failures.json`

## 2. Calidad de la medida de iOS (puertas)
- [x] 2.1 Set de ajuste: 40 capturas para `framing` y 80 para tipo de pantalla, etiquetadas a ciegas
      desde la imagen (`research/eval/ios-*.json`)
- [x] 2.2 Ajustar umbrales de enmarcado, limpieza y reglas de tipo SOLO contra el set de ajuste
- [x] 2.3 Puerta de elevación: 36 pantallas del ajuste revisadas a ojo (+23 del holdout). El estilo
      acertó **36 %** (< 80 %) → **no se publica**: `ELEVATION_PUBLISHED = false` en
      `src/apps/types.ts`; ninguna tool la expone ni filtra por ella.
- [x] 2.4 Holdout de 64 capturas, corrido una vez (`research/eval/report-ios-holdout.json`):
      enmarcado **76,6 %** (la meta era 85 %: NO se cumple; 11 de 15 errores son montajes con
      tarjetas grandes encima del teléfono), tipo **18,5 %**, elevación 20,8 % (no se publica).
      Cifras en README y CHANGELOG tal como salieron; el tipo queda documentado como indicio.
- [x] 2.5 `pnpm eval:ios [ajuste|holdout]`

## 3. Tools para apps
- [x] 3.1 `search_references`: `platform: web | ios` (inferido de la consulta), filtro `screen_type`,
      resultados de pantallas con imagen, app, tipo, paleta, limpieza y elevación
- [x] 3.2 `get_reference` para `app:<slug>` (app con paleta agregada y pantallas) y `app:<slug>#n`
- [x] 3.3 `find_similar` para apps y pantallas (paleta, tema, limpieza, elevación, radio, categoría)
- [x] 3.4 `suggest_palettes` con `platform: "ios"`
- [x] 3.5 `corpus_stats` con apps, categorías, tipos de pantalla y enmarcado
- [x] 3.6 Tool nueva `capture_app` (URL, id o nombre de la App Store)
- [x] 3.7 Imágenes de apps bajo demanda desde la CDN de Apple
- [x] 3.8 Paquete: `export-pack` incluye apps; `importPack` importa apps si la tabla está vacía

## 4. Sistema iOS en el Estudio
- [x] 4.1 Verificar contra las páginas de Apple (HIG Typography, Color, Layout, Buttons, Tab bars)
      cada valor de `src/studio/ios-system.ts`; lo no confirmado no entra
- [x] 4.2 `base_ref: "ios" | "ios-dark" | "app:<slug>"` en `create_board`; `get_design_md` acepta
      `ios` / `ios-dark`. _`get_brand_kit` no: el kit es de un sitio capturado (botones, hover,
      variables CSS) y la HIG no tiene ese material medible._
- [x] 4.3 Viewport `ios` (393 × 852) en `put_screen`, `draft_wireframe` y el lienzo; variables
      `--safe-top`/`--safe-bottom` con `env()`. _La barra de estado y el indicador de inicio NO se
      dibujan: Apple no publica sus medidas como número y la regla es no inventarlas._
- [x] 4.4 Reglas iOS en `check_screen`: 44 pt, 11 pt y barra de más de 5 pestañas (HIG, Tab bars).
      _Zonas seguras y márgenes no: Apple no publica esos números. La comparación con la mediana
      de su categoría queda para otra versión._
- [x] 4.5 `smoke:studio` con una pantalla iOS de punta a punta

## 5. Resultados más finos en la web
- [x] 5.1 Industria curada para las 74 portadas sin curar (+ taxonomía ampliada) y propagación a sus
      páginas internas y móviles sin recapturar
- [x] 5.2 `inferIndustry` más estricto + tests con textos reales de las portadas mal etiquetadas
- [x] 5.3 `understandQuery` (puro) + tests; integrado en `search_references` con `understood`
- [x] 5.4 Filtro `style` en `search_references`, `find_similar`, `suggest_palettes`
- [x] 5.5 Set de ajuste nuevo del clasificador web (160 secciones fuera del holdout, a ciegas)
- [x] 5.6 Reglas de `blog` y `comparison`; `pnpm reanalyze`; `pnpm eval` (ajuste) mejora
- [x] 5.7 `pnpm eval holdout` una sola vez al final; cifra publicada tal como salga
- [x] 5.8 Versión del servidor leída de `package.json`

## 6. Entrega
- [x] 6.1 `pnpm export-pack`, `pnpm build`, `pnpm test`, `pnpm smoke`, `pnpm smoke:studio`
- [x] 6.2 README (tools, iOS, cifras), CHANGELOG 0.4.0, `package.json` 0.4.0
- [x] 6.3 Landing: sección iOS con salidas reales de las tools; explorador regenerado (sin apps);
      deploy en Vercel
- [ ] 6.4 Merge a `main`, tag `v0.4.0`, workflow de publicación en verde
- [ ] 6.5 HOME limpio: `npx -y matiz-mcp@0.4.0` importa sitios y apps; búsqueda iOS con imagen;
      `check_screen` de una pantalla iOS
- [x] 6.6 Archivar el cambio en `openspec/changes/archive/` y mover specs a `openspec/specs/`
