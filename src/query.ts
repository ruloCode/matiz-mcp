// Entender la consulta: lo que el usuario escribe en lenguaje natural (es/en) se vuelve filtros
// suaves (tema, industria, plataforma, estilo). Puro. Los parámetros explícitos mandan sobre esto.
import type { Dna } from "./types.js";

export type ShadowStyle = "none" | "subtle" | "heavy";
export type RadiusStyle = "sharp" | "soft" | "rounded" | "pill";
export type Density = "airy" | "balanced" | "dense";

export interface StyleFilter {
  shadows?: ShadowStyle;
  radius?: RadiusStyle;
  density?: Density;
  clean?: boolean;
  /** monochrome | colorful | vivid accent | tinted background | warm neutrals | cool neutrals */
  mood?: string;
  /** serif | sans | mono | display (contenido en el par tipográfico medido) */
  pairing?: string;
}

export interface Understood {
  theme?: "light" | "dark";
  industry?: string;
  platform?: "web" | "ios";
  style: StyleFilter;
  /** las frases de la consulta que se usaron, para decir qué se entendió */
  matched: string[];
}

const norm = (q: string) => ` ${q.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9+#]+/g, " ")} `;

type Pattern = [RegExp, (u: Understood) => void];

const P = (re: string): RegExp => new RegExp(` (${re}) `);

const PATTERNS: Pattern[] = [
  // plataforma: "app" sola es ambigua ("landing de mi app"): solo palabras inequívocas
  [P("ios|iphone|ipados|swiftui|uikit|app de iphone|apps de iphone|app de ios|apps de ios|app nativa de ios|ios app|iphone app"), (u) => (u.platform = "ios")],
  // tema
  [P("oscuro|oscura|oscuros|oscuras|dark|dark mode|modo oscuro|nocturno"), (u) => (u.theme = "dark")],
  [P("claro|clara|claros|claras|light mode|modo claro|fondo blanco|white background"), (u) => (u.theme = "light")],
  // industria
  [P("fintech|finanzas|finance|financiero|financiera|banco|bank|banking|pagos|payments|neobanco|neobank|wallet|billetera|cripto|crypto|inversiones|investing"), (u) => (u.industry = "fintech")],
  [P("ia|ai|inteligencia artificial|agentes|agents|llm|gpt|copiloto|copilot"), (u) => (u.industry = "ai")],
  [P("devtools|dev tools|developer tools|developers|desarrolladores|herramientas para desarrolladores|api|sdk|infraestructura|infrastructure"), (u) => (u.industry = "devtools")],
  [P("productividad|productivity|tareas|tasks|notas|notes|to do|todo|calendario|calendar"), (u) => (u.industry = "productivity")],
  [P("salud|health|fitness|wellness|bienestar|meditacion|meditation|ejercicio|workout|sleep|sueno"), (u) => (u.industry = "health")],
  [P("educacion|education|edtech|aprender|learning|cursos|courses|idiomas|languages"), (u) => (u.industry = "education")],
  [P("ecommerce|e commerce|tienda|tienda online|shop|store|retail|moda|fashion"), (u) => (u.industry = "ecommerce")],
  [P("viajes|travel|turismo|vuelos|flights|hoteles|hotels"), (u) => (u.industry = "travel")],
  [P("musica|music|podcast|podcasts|streaming|noticias|news|medios|media"), (u) => (u.industry = "media")],
  [P("agencia|agency|estudio creativo|portafolio de agencia"), (u) => (u.industry = "agency")],
  [P("marketing|crm|ventas|sales|analytics|analitica"), (u) => (u.industry = "marketing")],
  [P("recursos humanos|hr|reclutamiento|recruiting|hiring|nomina|payroll"), (u) => (u.industry = "hr")],
  [P("seguridad|security|ciberseguridad|cybersecurity|contrasenas|passwords"), (u) => (u.industry = "security")],
  [P("comida|food|restaurante|restaurantes|restaurant|delivery|domicilios|recetas|recipes|cafe|coffee"), (u) => (u.industry = "food")],
  [P("red social|social network|social|comunidad|community"), (u) => (u.industry = "social")],
  [P("hardware|dispositivo|device|wearable|gafas|glasses"), (u) => (u.industry = "hardware")],
  // estilo
  [P("limpio|limpia|limpios|limpias|clean|minimal|minimalista|minimalist|sobrio|sobria|simple"), (u) => (u.style.clean = true)],
  [P("sin sombras|sin sombra|flat|plano|plana|no shadows|shadowless"), (u) => (u.style.shadows = "none")],
  [P("sombras fuertes|sombras marcadas|sombra fuerte|heavy shadows|strong shadows|dramatic shadows|sombras dramaticas"), (u) => (u.style.shadows = "heavy")],
  [P("sombras suaves|sombra suave|sombras sutiles|soft shadows|soft shadow|subtle shadows|con sombras|con sombra|sombras|shadows|elevation|elevacion"), (u) => (u.style.shadows ??= "subtle")],
  [P("pill|pills|pildora|pildoras|botones pill"), (u) => (u.style.radius = "pill")],
  [P("redondeado|redondeada|redondeados|redondeadas|rounded|muy redondeado|curvas"), (u) => (u.style.radius ??= "rounded")],
  [P("cuadrado|cuadrada|cuadrados|sharp|esquinas rectas|square corners|brutalista|brutalist"), (u) => (u.style.radius = "sharp")],
  [P("aireado|aireada|airy|espacioso|espaciosa|mucho aire|mucho espacio|whitespace|spacious"), (u) => (u.style.density = "airy")],
  [P("denso|densa|dense|compacto|compacta|compact"), (u) => (u.style.density = "dense")],
  [P("colorido|colorida|colorful|vibrante|vibrant"), (u) => (u.style.mood = "colorful")],
  [P("monocromatico|monocromatica|monochrome|blanco y negro|black and white"), (u) => (u.style.mood = "monochrome")],
  [P("neutros calidos|tonos calidos|warm neutrals|calido|calida|warm"), (u) => (u.style.mood = "warm neutrals")],
  [P("neutros frios|tonos frios|cool neutrals|frio|fria|cool"), (u) => (u.style.mood = "cool neutrals")],
  [P("serif|con serifa|serifa|editorial"), (u) => (u.style.pairing = "serif")],
  [P("monospace|mono|monoespaciada|monoespaciado"), (u) => (u.style.pairing = "mono")],
];

export function understandQuery(q: string): Understood {
  const u: Understood = { style: {}, matched: [] };
  const t = norm(q);
  for (const [re, apply] of PATTERNS) {
    const m = t.match(re);
    if (!m) continue;
    apply(u);
    u.matched.push(m[1]);
  }
  return u;
}

/** El estilo medido de un sitio web, en las mismas categorías del filtro. */
export function webStyle(d: Dna): Required<Pick<StyleFilter, "shadows" | "radius" | "density" | "clean">> & { mood: string[]; pairing: string } {
  const r = d.shape.radius;
  const radius: RadiusStyle = r >= 999 ? "pill" : r <= 4 ? "sharp" : r <= 12 ? "soft" : "rounded";
  const heavyColor = d.palette.mood.includes("colorful") || d.palette.mood.includes("tinted background");
  const swatches = d.palette.swatches.filter((w) => w.weight >= 0.05).length;
  return {
    shadows: d.shape.shadows,
    radius,
    density: d.layout.density,
    // limpio = sin fondos de color ni paleta colorida, densidad no apretada y pocos colores con peso
    clean: !heavyColor && d.layout.density !== "dense" && swatches <= 5,
    mood: d.palette.mood,
    pairing: d.typography.pairing,
  };
}

/** Cuánto cumple un sitio un filtro de estilo: aciertos y fallos con su motivo. */
export function matchStyle(d: Dna, f: StyleFilter): { hits: string[]; misses: string[] } {
  const s = webStyle(d);
  const hits: string[] = [];
  const misses: string[] = [];
  const check = (ok: boolean, yes: string, no: string) => (ok ? hits.push(yes) : misses.push(no));
  if (f.shadows) check(s.shadows === f.shadows, `sombras ${f.shadows} medidas`, `sombras ${s.shadows}, no ${f.shadows}`);
  if (f.radius) check(s.radius === f.radius, `radio ${f.radius} (${d.shape.radius >= 999 ? "pill" : `${d.shape.radius}px`})`, `radio ${s.radius}, no ${f.radius}`);
  if (f.density) check(s.density === f.density, `densidad ${f.density}`, `densidad ${s.density}, no ${f.density}`);
  if (f.clean !== undefined) check(s.clean === f.clean, f.clean ? "limpia (pocos colores, sin fondos de color, densidad no apretada)" : "no minimalista", f.clean ? "no es limpia por lo medido" : "es limpia");
  if (f.mood) check(s.mood.includes(f.mood), `ánimo ${f.mood}`, `ánimo ${s.mood.filter((_, i) => i % 2 === 0).join(", ")}`);
  if (f.pairing) check(s.pairing.includes(f.pairing), `tipografía ${s.pairing}`, `tipografía ${s.pairing}, sin ${f.pairing}`);
  return { hits, misses };
}

export function styleIsEmpty(f?: StyleFilter): boolean {
  return !f || Object.values(f).every((v) => v === undefined);
}
