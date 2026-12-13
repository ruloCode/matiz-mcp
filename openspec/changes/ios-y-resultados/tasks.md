# Tareas: referencias de apps de iOS y resultados más finos (0.4.0)

Reglas: rama `feat/ios-y-resultados`; `main` solo recibe el merge final. Sin dependencias nuevas.
Cada bloque termina con `pnpm typecheck && pnpm test` en verde. Las cifras que se publiquen salen de
la salida real de las tools o de los scripts de evaluación, nunca escritas a mano.

## 0. Especificación
- [x] 0.1 `openspec/project.md` + este cambio (proposal, design, tasks, specs) y `openspec validate --strict`

## 1. Captura y medida de apps de iOS
- [ ] 1.1 `src/apps/store.ts`: cliente de iTunes Search/Lookup (id, URL de App Store o nombre), con
      tamaño de imagen por URL y país configurable; tests con respuestas guardadas
- [ ] 1.2 `src/apps/ocr.swift` + compilación perezosa a `~/.matiz/bin/matiz-ocr` (solo macOS con
      `swiftc`); `src/apps/ocr.ts` devuelve cajas de texto o `null` si no hay OCR
- [ ] 1.3 `src/apps/frame.ts` + `frame.browser.js`: detección de `raw | framed | promo` y de la zona
      de pantalla (con reloj y sin él); tests de contrato con casos sintéticos
- [ ] 1.4 `src/apps/measure.browser.js` + `measure.ts`: paleta con roles (fotos excluidas),
      tema, limpieza, elevación, radio aproximado; tests con imágenes sintéticas dibujadas en canvas
- [ ] 1.5 `src/apps/screen-type.ts`: tipos de pantalla por reglas con motivos (es/en); tests
- [ ] 1.6 `src/apps/capture.ts`: lookup → bajar → enmarcar → medir → OCR → tipo → guardar; imágenes
      en `~/.matiz/apps/<slug>/` con miniatura
- [ ] 1.7 Migración aditiva en `db.ts`: `apps`, `app_screens`, filas FTS `app` y `app-screen`
- [ ] 1.8 `data/seed-apps.json`: ~120 apps curadas por categoría con `store_id` verificado (nombre y
      desarrollador coinciden) y `scripts/seed-apps.ts`
- [ ] 1.9 Correr la semilla completa en esta Mac; anotar fallos en `~/.matiz/seed-apps-failures.json`

## 2. Calidad de la medida de iOS (puertas)
- [ ] 2.1 Set de ajuste: 40 capturas para `framing` y 80 para tipo de pantalla, etiquetadas a ciegas
      desde la imagen (`research/eval/ios-*.json`)
- [ ] 2.2 Ajustar umbrales de enmarcado, limpieza y reglas de tipo SOLO contra el set de ajuste
- [ ] 2.3 Puerta de elevación: 30 pantallas revisadas a ojo; si `style` acierta < 80 %, no se publica
- [ ] 2.4 Holdout de 60 pantallas, corrido una vez; cifras en README y CHANGELOG tal como salgan
- [ ] 2.5 `pnpm eval:ios [ajuste|holdout]`

## 3. Tools para apps
- [ ] 3.1 `search_references`: `platform: web | ios` (inferido de la consulta), filtro `screen_type`,
      resultados de pantallas con imagen, app, tipo, paleta, limpieza y elevación
- [ ] 3.2 `get_reference` para `app:<slug>` (app con paleta agregada y pantallas) y `app:<slug>#n`
- [ ] 3.3 `find_similar` para apps y pantallas (paleta, tema, limpieza, elevación, radio, categoría)
- [ ] 3.4 `suggest_palettes` con `platform: "ios"`
- [ ] 3.5 `corpus_stats` con apps, categorías, tipos de pantalla y enmarcado
- [ ] 3.6 Tool nueva `capture_app` (URL, id o nombre de la App Store)
- [ ] 3.7 Imágenes de apps bajo demanda desde la CDN de Apple
- [ ] 3.8 Paquete: `export-pack` incluye apps; `importPack` importa apps si la tabla está vacía

## 4. Sistema iOS en el Estudio
- [ ] 4.1 Verificar contra las páginas de Apple (HIG Typography, Color, Layout, Buttons, Tab bars)
      cada valor de `src/studio/ios-system.ts`; lo no confirmado no entra
- [ ] 4.2 `base_ref: "ios" | "ios-dark" | "app:<slug>"` en `create_board`; `get_design_md` y
      `get_brand_kit` aceptan `ios`
- [ ] 4.3 Viewport `ios` (393 × 852) en `put_screen`, `draft_wireframe` y el lienzo; barra de estado e
      indicador de inicio dibujados en el render; variables `--safe-top`/`--safe-bottom`
- [ ] 4.4 Reglas iOS en `check_screen` (44 pt, 11 pt, zonas seguras, márgenes, ≤ 5 pestañas) y
      comparación con la mediana de apps de su categoría
- [ ] 4.5 `smoke:studio` con una pantalla iOS de punta a punta

## 5. Resultados más finos en la web
- [ ] 5.1 Industria curada para las 74 portadas sin curar (+ taxonomía ampliada) y propagación a sus
      páginas internas y móviles sin recapturar
- [ ] 5.2 `inferIndustry` más estricto + tests con textos reales de las portadas mal etiquetadas
- [ ] 5.3 `understandQuery` (puro) + tests; integrado en `search_references` con `understood`
- [ ] 5.4 Filtro `style` en `search_references`, `find_similar`, `suggest_palettes`
- [ ] 5.5 Set de ajuste nuevo del clasificador web (160 secciones fuera del holdout, a ciegas)
- [ ] 5.6 Reglas de `blog` y `comparison`; `pnpm reanalyze`; `pnpm eval` (ajuste) mejora
- [ ] 5.7 `pnpm eval holdout` una sola vez al final; cifra publicada tal como salga
- [ ] 5.8 Versión del servidor leída de `package.json`

## 6. Entrega
- [ ] 6.1 `pnpm export-pack`, `pnpm build`, `pnpm test`, `pnpm smoke`, `pnpm smoke:studio`
- [ ] 6.2 README (tools, iOS, cifras), CHANGELOG 0.4.0, `package.json` 0.4.0
- [ ] 6.3 Landing: sección iOS con salidas reales de las tools; explorador regenerado (sin apps);
      deploy en Vercel
- [ ] 6.4 Merge a `main`, tag `v0.4.0`, workflow de publicación en verde
- [ ] 6.5 HOME limpio: `npx -y matiz-mcp@0.4.0` importa sitios y apps; búsqueda iOS con imagen;
      `check_screen` de una pantalla iOS
- [ ] 6.6 Archivar el cambio en `openspec/changes/archive/` y mover specs a `openspec/specs/`
