# sistema-ios Specification

## Purpose
TBD - created by archiving change ios-y-resultados. Update Purpose after archive.

## Requirements

### Requirement: Marca base iOS con fuente
Matiz MUST ofrecer las marcas base `ios` e `ios-dark` con tipografía Dynamic Type, colores del
sistema, fondos, etiquetas, separadores y medidas de layout, y cada grupo de valores MUST citar su
página pública de Apple. Lo que Apple no publique como número MUST NOT inventarse.

#### Scenario: Tablero con base iOS
- **WHEN** se llama `create_board { base_ref: "ios" }`
- **THEN** el tablero usa la escala de Dynamic Type, los colores del sistema en claro y la familia
  `-apple-system` con Inter como alternativa libre, y la respuesta trae las fuentes de Apple

#### Scenario: Sombras y radios
- **WHEN** el agente pide el radio de tarjeta o la sombra del sistema iOS
- **THEN** recibe lo medido en las apps del corpus (mediana y apps de ejemplo), no un valor inventado

#### Scenario: Base desde una app medida
- **WHEN** se llama `create_board { base_ref: "app:things-3" }`
- **THEN** el tablero toma la paleta medida de la app y la tipografía de iOS

### Requirement: Viewport iOS
`put_screen` y `draft_wireframe` MUST aceptar `viewport: "ios"` (393 × 852 pt), y el render MUST
dibujar la barra de estado y el indicador de inicio sobre la pantalla.

#### Scenario: Pantalla iOS
- **WHEN** el agente dibuja una pantalla con `viewport: "ios"`
- **THEN** la miniatura se ve como un iPhone con barra de estado e indicador de inicio, y el HTML
  dispone de `--safe-top` y `--safe-bottom`

### Requirement: Reglas de iOS en check_screen
Para pantallas `ios`, `check_screen` MUST señalar objetivos táctiles menores a 44 × 44 pt, texto
menor a 11 pt, texto o controles en las zonas de la barra de estado o del indicador de inicio,
contenido a menos de 16 pt del borde lateral y barras con más de 5 pestañas, cada hallazgo con su
elemento y su fuente de Apple.

#### Scenario: Botón pequeño
- **WHEN** la pantalla tiene un botón de 32 × 32 pt
- **THEN** sale un hallazgo con el selector del botón, su tamaño y el mínimo de 44 pt

#### Scenario: Contenido bajo la barra de estado
- **WHEN** un título queda en los primeros 59 pt
- **THEN** sale un hallazgo que pide respetar la zona segura superior

#### Scenario: Comparación con apps reales
- **WHEN** el tablero tiene categoría o una app como base
- **THEN** `check_screen` compara tema, limpieza y radio con la mediana de las apps de esa categoría
  y cita las apps
