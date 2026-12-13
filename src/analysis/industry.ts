// Industria inferida del texto real del sitio (título, descripción, titulares).
// Es un respaldo: las etiquetas que pone el humano al capturar mandan.

const RULES: Array<[string, RegExp]> = [
  ["ai", /\b(ai|a\.i\.|artificial intelligence|llm|agents?|copilot|gpt|machine learning|inteligencia artificial|agentes?)\b/i],
  ["devtools", /\b(developers?|api|sdk|deploy|cli|open source|infrastructure|database|backend|frontend|code|desarrolladores)\b/i],
  ["fintech", /\b(payments?|banking|bank|card|invoice|invoicing|finance|treasury|spend|crypto|wallet|wealth|invest(ing|ment)?|pagos|banco|tarjeta|finanzas|facturación|inversi[oó]n)\b/i],
  ["productivity", /\b(notes?|docs|workspace|tasks?|projects?|calendar|scheduling|meetings?|productivity|collaborat|team|notas|tareas|productividad|equipos?|reuniones)\b/i],
  ["design", /\b(design|designers?|prototyp|figma|creative|user research|diseño|diseñadores|creativ)\b/i],
  ["ecommerce", /\b(shop now|add to cart|cart|free shipping|online store|ecommerce|e-commerce|gift cards?|tienda|carrito|envío gratis|compra ahora)\b/i],
  ["health", /\b(health|wellness|meditation|sleep|fitness|clinic|medical|therapy|salud|bienestar|clínica|médic|terapia)\b/i],
  ["education", /\b(learn|course|students?|education|lessons?|academy|aprende|cursos?|estudiantes|educación|academia)\b/i],
  ["marketing", /\b(marketing|seo|analytics|growth|campaigns?|crm|sales|surveys?|ventas|campañas|encuestas)\b/i],
  ["media", /\b(podcast|video|music|stream|news|magazine|editorial|creators?|música|noticias|revista|creadores)\b/i],
  ["travel", /\b(travel|hotel|flights?|booking|stays|trips?|viajes?|vuelos?|reservas?)\b/i],
  ["agency", /\b(agency|studio|we craft|we design|our work|consulting|agencia|estudio creativo|nuestro trabajo|consultor[ií]a)\b/i],
  ["hardware", /\b(device|hardware|headphones|speaker|wearable|glasses|ring|camera|robots?|dispositivo|gafas)\b/i],
  ["hr", /\b(hiring|recruit(ing|ers?)?|payroll|hr|human resources|employees|onboarding|jobs|talent|contrataci[oó]n|n[oó]mina|recursos humanos|empleados|talento)\b/i],
  ["security", /\b(security|password|passwords|secure|threat|compliance|vault|seguridad|contraseñas?|amenazas)\b/i],
  ["website-builder", /\b(website builder|build (a|your) website|templates|domain|hosting|no-code website|creador de sitios|sitio web|dominio)\b/i],
  ["social", /\b(friends|community|social|followers|share with|amigos|comunidad|seguidores)\b/i],
  ["food", /\b(coffee|restaurants?|food|recipes?|delivery|menu|grocer(y|ies)|café|restaurantes?|comida|recetas?|domicilios?)\b/i],
  ["nonprofit", /\b(donat(e|ion|ions)|fundrais(e|ing)|charity|nonprofit|causes?|donar|donaciones|recaudar|caridad|sin [aá]nimo de lucro)\b/i],
];

/** Etiquetas que se piden SOLO con evidencia en título, descripción o h1 (todo el mundo las menciona). */
const NEEDS_STRONG = new Set(["ai"]);

/**
 * Industria inferida: `strong` (título + descripción + h1) pesa ×3 y el resto ×1; se exige
 * puntaje ≥ 4, y una segunda etiqueta solo si tiene al menos la mitad del puntaje de la primera.
 */
export function inferIndustry(text: string, strong = ""): string[] {
  const count = (re: RegExp, t: string) => (t.match(new RegExp(re.source, "gi")) ?? []).length;
  const scores = RULES.map(([name, re]) => {
    const s = count(re, strong);
    return { name, s, n: 3 * s + count(re, text) };
  })
    .filter((x) => x.n >= 4 && (!NEEDS_STRONG.has(x.name) || x.s > 0))
    .sort((a, b) => b.n - a.n);
  if (!scores.length) return [];
  return scores.filter((x, i) => i === 0 || (i === 1 && x.n >= scores[0].n * 0.5)).map((x) => x.name);
}

/** La industria guardada manda si la puso un humano (semilla curada o `curated-industry`). */
export function curatedIndustry(s: { tags: string[]; industry?: string[] }): string[] | undefined {
  return s.tags.includes("curated") || s.tags.includes("curated-industry") ? s.industry : undefined;
}
