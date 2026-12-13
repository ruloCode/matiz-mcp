# calidad-resultados Specification

## Purpose
TBD - created by archiving change ios-y-resultados. Update Purpose after archive.

## Requirements

### Requirement: Industria confiable
Toda portada del corpus empaquetado MUST tener industria curada, sus páginas internas y móviles MUST
heredarla, y la inferencia para capturas nuevas MUST exigir evidencia fuerte.

#### Scenario: Calendly
- **WHEN** se consulta la industria de calendly.com
- **THEN** es `productivity` y no incluye `ai` ni `fintech`

#### Scenario: «AI» en cualquier página
- **WHEN** una página nueva menciona «AI» solo en el cuerpo
- **THEN** la inferencia no le pone `ai`; solo lo hace si aparece en título, descripción o h1

### Requirement: La búsqueda entiende la consulta
`search_references` MUST extraer de la consulta en lenguaje natural (es/en) tema, industria, tipo de
página, plataforma, tipo de sección o pantalla y estilo, aplicarlos como filtros suaves con motivo,
y devolver `understood`. Los parámetros explícitos MUST mandar sobre lo inferido.

#### Scenario: Fintech oscuro
- **WHEN** se busca «fintech landing dark»
- **THEN** `understood` trae `industry: fintech` y `theme: dark`, y los primeros resultados son
  portadas oscuras de fintech

#### Scenario: Parámetro explícito
- **WHEN** se busca «hero oscuro» con `theme: "light"`
- **THEN** manda `light` y `understood` lo dice

### Requirement: Filtro de estilo
`search_references`, `find_similar` y `suggest_palettes` MUST aceptar `style` con `shadows`,
`radius`, `density`, `clean`, `mood` y `pairing`, calculado desde lo que el ADN ya mide.

#### Scenario: Limpias con sombras suaves
- **WHEN** se busca con `style: { clean: true, shadows: "subtle" }`
- **THEN** todos los resultados tienen sombras sutiles medidas y cumplen la definición de limpio, y
  `why` lo dice

### Requirement: Clasificador con set de ajuste vigente
El clasificador de secciones MUST tener un set de ajuste etiquetado a ciegas sobre sitios fuera del
holdout, y la exactitud publicada MUST ser la del holdout, corrido una vez al final.

#### Scenario: Blog y comparativas
- **WHEN** se corre `pnpm eval` sobre el set de ajuste nuevo
- **THEN** `blog` y `comparison` tienen recall mayor que 0

#### Scenario: Cifra publicada
- **WHEN** se publica la 0.4.0
- **THEN** README y CHANGELOG traen la exactitud del holdout tal como salió, aunque sea menor que la
  anterior

### Requirement: Versión del servidor
El servidor MUST declarar la versión de `package.json`.

#### Scenario: Cliente MCP
- **WHEN** un cliente hace `initialize`
- **THEN** `serverInfo.version` es la del paquete instalado
