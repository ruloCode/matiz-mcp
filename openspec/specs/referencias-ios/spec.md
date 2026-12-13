# referencias-ios Specification

## Purpose
TBD - created by archiving change ios-y-resultados. Update Purpose after archive.

## Requirements

### Requirement: Corpus de apps desde la API pública de Apple
Matiz MUST obtener las apps de iOS y sus capturas de iPhone solo desde la API pública de Apple, sin
cuenta ni API key, y MUST NOT usar catálogos de pago.

#### Scenario: Semilla curada
- **WHEN** se corre `scripts/seed-apps.ts`
- **THEN** cada app de `data/seed-apps.json` se resuelve por su `store_id`, y si el nombre o el
  desarrollador no coinciden con la semilla la app se salta y queda anotada como fallo

#### Scenario: App sin capturas de iPhone
- **WHEN** la API devuelve una app sin `screenshotUrls`
- **THEN** la app no entra al corpus y el motivo queda en el reporte de la corrida

### Requirement: Enmarcado de cada captura
Cada captura MUST clasificarse como `raw`, `framed` o `promo`, y las medidas de interfaz MUST salir
solo de la zona de pantalla detectada.

#### Scenario: Montaje con titular y teléfono
- **WHEN** la captura tiene un titular de marketing arriba y el iPhone con la app debajo
- **THEN** queda `framed`, la paleta sale de la zona de pantalla y el titular se guarda como `caption`

#### Scenario: Arte promocional sin interfaz
- **WHEN** no se encuentra una zona de pantalla válida (tamaño, proporción o bordes rectos)
- **THEN** queda `promo`, se puede ver como imagen y no aporta a paletas, métricas ni tipos

#### Scenario: Captura de interfaz sola
- **WHEN** la barra de estado está en el borde superior y la interfaz ocupa toda la imagen
- **THEN** queda `raw` y se mide la imagen completa menos la barra de estado y el indicador de inicio

### Requirement: Medidas de la pantalla
Para cada captura `raw` o `framed`, Matiz MUST medir la paleta con roles, el tema, la limpieza
(`neutral_share`, `distinct_colors`, `whitespace`, `photo_share`, `text_density`, `clean`), la
elevación de las tarjetas y su radio aproximado, sin dependencias nuevas.

#### Scenario: Fotos en la pantalla
- **WHEN** la pantalla tiene fotos (p. ej. alojamientos)
- **THEN** las celdas de foto se excluyen de la paleta y su área queda en `photo_share`

#### Scenario: Radio aproximado
- **WHEN** se mide el radio de una tarjeta
- **THEN** se informa en pt con la marca de aproximado, calculado con el ancho de la pantalla detectada

### Requirement: Puerta de calidad de la elevación
La elevación (`shadow`, `border`, `flat`) MUST publicarse solo si acierta al menos 80 % en 30
pantallas revisadas a ojo.

#### Scenario: Puerta no superada
- **WHEN** la revisión da menos de 80 %
- **THEN** las tools no devuelven elevación ni aceptan el filtro de sombras para iOS, y el CHANGELOG
  lo dice

### Requirement: Tipo de pantalla por reglas
Matiz MUST clasificar cada pantalla con texto reconocido en un tipo (onboarding, auth, paywall, home,
list, detail, search, map, chat, profile, settings, checkout, calendar, stats, player, editor, empty,
other) con confianza y motivos visibles, y MUST dejar `other` cuando ninguna regla supere el umbral.

#### Scenario: Paywall
- **WHEN** la pantalla muestra un precio con periodo y «Start free trial»
- **THEN** el tipo es `paywall` y los motivos citan el precio y la frase

#### Scenario: Sin reconocimiento de texto
- **WHEN** la captura se hace fuera de macOS o sin `swiftc`
- **THEN** la pantalla no tiene tipo ni `caption`, el resto de las medidas sí, y la respuesta lo dice

### Requirement: Búsqueda y detalle de apps
`search_references` MUST aceptar `platform: "ios"` y `screen_type`, e inferir la plataforma iOS de la
consulta solo con palabras inequívocas («ios», «iphone», «app de iphone», «swiftui»). `get_reference`
MUST aceptar `app:<slug>` y `app:<slug>#n`.

#### Scenario: Búsqueda de paywalls limpios
- **WHEN** se busca «paywall de app de iphone limpio»
- **THEN** los resultados son pantallas iOS de tipo `paywall`, primero las `clean`, cada una con
  imagen, app, categoría, paleta con roles y URL de la App Store

#### Scenario: «app» sola no cambia de plataforma
- **WHEN** se busca «landing de mi app de finanzas»
- **THEN** la búsqueda sigue en la web

#### Scenario: Detalle de una app
- **WHEN** se pide `get_reference { ref_id: "app:things-3" }`
- **THEN** llega la app con su paleta agregada de las pantallas de interfaz y la lista de pantallas
  con enmarcado, tipo y métricas, más miniaturas

### Requirement: Captura de apps por el usuario
La tool `capture_app` MUST agregar al corpus local cualquier app de la App Store dada por URL, id o
nombre.

#### Scenario: Por nombre
- **WHEN** se pide `capture_app { app: "Flighty" }`
- **THEN** se resuelve la app con la API de búsqueda, se miden sus capturas y se devuelve su ref_id
  con un resumen y miniaturas

### Requirement: Imágenes fuera del paquete
El paquete de npm MUST llevar las medidas y las URLs de la CDN de Apple, MUST NOT llevar las
capturas, y las tools MUST bajar cada imagen en la máquina del usuario la primera vez que la piden.

#### Scenario: Usuario que actualiza desde 0.3
- **WHEN** arranca la 0.4.0 con un corpus de la 0.3 (tabla `apps` vacía)
- **THEN** se importan las apps del paquete sin tocar los sitios existentes ni el gusto guardado
