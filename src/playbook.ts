// El flujo para un pedido VAGO de diseño («mejora mi interfaz», «que mi sitio se vea bien»).
// Una sola fuente: lo usan las instrucciones del servidor, el prompt MCP `mejorar_interfaz`, la
// skill del plugin de Claude Code (plugin/skills/mejorar-interfaz/SKILL.md, generada por
// `pnpm build:plugin`) y `matiz-mcp playbook` (para AGENTS.md o reglas de Cursor).

/** Frases que deben disparar el flujo (es/en). Van en la descripción de la skill. */
export const TRIGGERS = [
  "mejora mi interfaz",
  "mejora la UI",
  "que mi sitio se vea bien",
  "que se vea más profesional",
  "rediseña",
  "se ve feo",
  "dale estilo",
  "pulir el diseño",
  "improve my UI",
  "make it look better",
  "redesign",
  "polish the design",
];

/** Resumen para las instrucciones del servidor (todo cliente MCP las ve). */
export const ROUTING =
  "PEDIDO VAGO («mejora mi interfaz», «que mi sitio se vea bien», «rediséñalo», «make it look better»): NO le pidas " +
  "referencias al usuario ni diseñes de memoria. Sigue el flujo del prompt 'mejorar_interfaz': 1) lee el proyecto " +
  "(producto, industria, plataforma, marca actual) y get_taste; 2) mide lo que hay: levanta la app y corre " +
  "critique_against_reference contra una referencia cercana; 3) get_composition de su industria y tipo de página; " +
  "4) search_references (y platform 'ios' si es app de iPhone) hasta elegir 2–3 referencias mirando las imágenes; " +
  "5) suggest_palettes / suggest_type_pairings respetando la marca; 6) diseña en el Estudio (create_board, put_screen, " +
  "check_screen sin severidad alta ni señales de plantilla sin justificar) y muéstralo con open_board; 7) implementa y " +
  "vuelve a medir con critique_against_reference; 8) remember_taste con lo decidido. Cita la URL de cada referencia. ";

/** El flujo completo, en Markdown, para el agente. `target` = URL o pantalla si el usuario la dio. */
export function improvePlaybook(o: { target?: string; scope?: string } = {}): string {
  return `# Mejorar una interfaz con Matiz

El usuario pidió algo vago${o.target ? ` sobre ${o.target}` : ""}${o.scope ? ` (alcance: ${o.scope})` : ""}. Tu trabajo es que no tenga que buscar referencias en ningún otro lado: Matiz tiene ~1.000 sitios y ~150 apps de iOS **medidos** (colores con rol, tipografía, composición, radios) y un Estudio para diseñar y medir antes de tocar el código. Diseñas tú; Matiz pone la evidencia y la medición.

## Reglas
- **No le pidas referencias al usuario.** Encuéntralas tú en Matiz. Pregunta como máximo UNA cosa, y solo si después de leer el proyecto no sabes qué es el producto o para quién.
- **Mejorar ≠ reemplazar.** Si hay marca (logo, color, tipografía propios), consérvala y mejora jerarquía, espaciado, contraste, composición y consistencia. Solo cambia la identidad si es genérica (fuente por defecto, azul de plantilla, degradado morado) o si el usuario lo pide.
- **Cada decisión con evidencia.** «Títulos a 56 px porque las 3 referencias de fintech usan 52–64 px» y no «se ve mejor». Cita la URL original de cada referencia.
- **No inventes el producto.** Precios, clientes, cifras, testimonios, promesas («sin tarjeta de crédito») y enlaces a páginas que no existen salen del proyecto o no van. Si el diseño pide un dato que no tienes, pon un marcador evidente y al final lista lo que el usuario debe confirmar.
- **No muestres nada roto.** Nada sale con hallazgos de severidad alta de \`check_screen\` o \`critique_against_reference\`.

## 1. Entiende el proyecto (sin preguntar)
- Lee el repo: framework y estilos (Tailwind, CSS, componentes), páginas o pantallas, textos (de qué es el producto y para quién), colores y fuentes actuales.
- Decide: **industria** (fintech, devtools, salud, e-commerce…), **plataforma** (web o app de iPhone) y **qué pantallas** importan (la portada, precios, el dashboard…). Si es web, levanta el servidor de desarrollo y anota la URL local.
- \`get_taste\` con el nombre del proyecto: puede haber reglas y referencias ya aprobadas o descartadas.

## 2. Encuentra referencias
- \`get_composition\` filtrando por la industria y el tipo de página: qué secciones lleva y en qué orden, con su frecuencia real. Compáralo con lo que tiene el proyecto: lo que falta y lo que sobra.
- \`search_references\` con una consulta que describa lo que quieres lograr, en lenguaje natural («portada de fintech clara, sobria, serif»; «ajustes de app de iPhone oscura y limpia»). Lee \`understood\` para ver qué entendió. Busca por cada sección clave (hero, pricing, features…). Si es una app de iPhone, usa \`platform: "ios"\`.
- **Mira las imágenes**: los tokens dicen el qué; la imagen, el cómo. Elige **2–3 referencias** y escribe qué tomas de cada una. \`find_similar\` sirve para ampliar desde una que te guste.
- Si el corpus no tiene algo, \`capture_site\` (o \`capture_app\`) con una URL pública.

## 3. Mide lo que hay
- \`critique_against_reference\` con la URL local y la referencia principal: da cada diferencia con tu valor y el de la referencia (escala tipográfica, paleta, contraste, radios, ancho, densidad, secciones que faltan). Ese es el diagnóstico; resúmelo en 3–5 problemas concretos.

## 4. Fija el sistema
- \`suggest_palettes\` (filtra por industria y tema) y \`suggest_type_pairings\` (\`free_only: true\` si no hay licencias): elige con las cifras. Si hay marca, deriva la paleta desde su color.
- \`get_design_md\` o \`get_brand_kit\` de la referencia principal como base de tokens: adáptalos, no los copies.
- Para una app de iPhone: \`get_design_md\` con \`ios\` (o \`ios-dark\`) da la escala Dynamic Type y los colores del sistema verificados en las guías de Apple.

## 5. Diseña en el Estudio antes del código
- \`create_board\` con \`base_ref\` (la referencia, \`ios\` o \`app:<id>\`) o con tu tema. Antes de dibujar, lee \`avoid_by_default\`: lo genérico se cambia ya.
- Si la estructura cambia, \`draft_wireframe\` primero.
- \`put_screen\` por cada pantalla importante (en iOS con \`viewport: "ios"\`). Mira la miniatura que vuelve y corrige.
- \`check_screen\` en cada una: corrige toda severidad alta y decide cada señal de plantilla (quítala o justifícala). Incluye el ancho de 390 px.
- \`open_board\` y muéstraselo al usuario: **es el único punto de aprobación**. Si comenta, \`get_board\`, corrige y \`resolve_comment\`. Si no puedes esperar respuesta (modo no interactivo), sigue y deja el tablero abierto para que comente después.

## 6. Implementa y verifica
- \`export_board\` e implementa en el código real del proyecto, con los tokens en su sistema (variables CSS o el tema de Tailwind), no valores sueltos.
- Vuelve a correr \`critique_against_reference\` contra la URL local. Entrega un antes y después con cifras: qué problemas había, cuáles quedaron resueltos y qué referencias usaste (con su URL).
- \`remember_taste\` con lo que el usuario aprobó o descartó y las reglas que salieron, para la próxima vez.
`;
}
