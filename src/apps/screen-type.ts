// Tipo de pantalla de iOS por reglas sobre el texto reconocido (es/en), con puntaje y motivos
// visibles, igual que el clasificador de secciones web. Sin texto no hay tipo: no se adivina.
import type { OcrLine, ScreenType } from "./types.js";

/** Sinónimos es/en para buscar por tipo de pantalla en lenguaje natural. */
export const SCREEN_SYNONYMS: Record<ScreenType, string[]> = {
  onboarding: ["onboarding", "welcome", "bienvenida", "intro", "primeros pasos", "tutorial"],
  auth: ["auth", "login", "log in", "sign in", "sign up", "signup", "registro", "inicio de sesión", "iniciar sesión", "crear cuenta"],
  paywall: ["paywall", "subscription", "suscripción", "premium", "upgrade", "pro plan", "free trial", "prueba gratis", "planes"],
  home: ["home", "feed", "inicio", "dashboard home", "pantalla principal", "today"],
  list: ["list", "lista", "inbox", "tasks", "tareas", "items"],
  detail: ["detail", "detalle", "product page", "ficha", "item detail"],
  search: ["search", "búsqueda", "buscar", "explore", "explorar", "discover"],
  map: ["map", "mapa", "directions", "ubicación", "location", "nearby"],
  chat: ["chat", "messages", "mensajes", "conversation", "conversación", "inbox de mensajes"],
  profile: ["profile", "perfil", "account", "cuenta", "user page"],
  settings: ["settings", "ajustes", "configuración", "preferences", "preferencias"],
  checkout: ["checkout", "cart", "carrito", "payment", "pago", "pagar", "order", "pedido"],
  calendar: ["calendar", "calendario", "schedule", "agenda", "planner"],
  stats: ["stats", "statistics", "estadísticas", "analytics", "métricas", "dashboard", "tablero", "progress", "progreso", "charts", "gráficas"],
  player: ["player", "reproductor", "now playing", "music player", "podcast player", "video player"],
  editor: ["editor", "compose", "create", "crear", "new post", "write", "escribir", "edit", "editar"],
  empty: ["empty state", "estado vacío", "vacío", "nothing here"],
  other: ["other", "otra"],
};

interface Rule {
  type: ScreenType;
  re: RegExp;
  w: number;
  why: string;
  /** veces mínimas que debe aparecer */
  min?: number;
}

const RULES: Rule[] = [
  { type: "paywall", re: /\b(free trial|start (your )?(free )?trial|try (it )?free|subscribe|subscription|restore purchases?|unlock (all|everything|premium|pro)|upgrade to|go premium|premium|pro plan|cancel anytime|prueba gratis|suscr[ií]bete|suscripci[oó]n|restaurar compras|desbloquea)\b/i, w: 1.2, why: "frases de suscripción" },
  { type: "paywall", re: /([$€£]\s?\d+[.,]?\d*\s?(\/|per|a|al|por)\s?(mo|month|week|wk|yr|year|mes|semana|año))|(\b\d+[.,]\d{2}\s?(\/|per)\s?(mo|month|yr|year))/i, w: 1, why: "precio con periodo" },
  { type: "auth", re: /\b(sign in|log in|login|sign up|create (an )?account|continue with (apple|google|email|facebook)|forgot (your )?password|password|iniciar sesi[oó]n|inicia sesi[oó]n|reg[ií]strate|crear cuenta|contraseña|continuar con (apple|google))\b/i, w: 1, why: "acceso a la cuenta", min: 1 },
  { type: "onboarding", re: /\b(get started|welcome( to)?|let'?s (go|begin|start)|skip|continue|next|empezar|comenzar|bienvenid[oa]|siguiente|omitir|saltar)\b/i, w: 0.6, why: "frases de bienvenida o avance" },
  { type: "settings", re: /\b(settings|notifications?|privacy|appearance|account|about|help|support|language|sign out|log out|dark mode|ajustes|notificaciones|privacidad|apariencia|cuenta|ayuda|idioma|cerrar sesi[oó]n|acerca de)\b/i, w: 0.45, why: "filas de ajustes", min: 3 },
  // una barra «Search» está en casi toda pantalla: sola pesa poco; «recientes» o «tendencias» sí dicen búsqueda
  { type: "search", re: /\b(recent searches|recent|trending|popular searches|suggestions|búsquedas recientes|recientes|tendencias|sugerencias)\b/i, w: 0.6, why: "búsqueda con recientes o tendencias" },
  { type: "search", re: /\b(search|explore|discover|buscar|búsqueda|explorar|descubre)\b/i, w: 0.4, why: "búsqueda" },
  { type: "map", re: /\b(directions|nearby|route|miles? away|km away|map|search the map|c[oó]mo llegar|cerca de ti|ruta|mapa)\b/i, w: 0.8, why: "mapa o rutas" },
  { type: "chat", re: /\b(message|send|type a message|delivered|read \d|typing|reply|you (sent|received)|mensaje|enviar|escribe un mensaje|entregado|visto|enviaste|recibiste)\b/i, w: 0.7, why: "mensajería" },
  { type: "profile", re: /\b(followers|following|edit profile|posts|my profile|joined|seguidores|siguiendo|editar perfil|publicaciones|mi perfil)\b/i, w: 0.9, why: "perfil de usuario" },
  { type: "checkout", re: /\b(checkout|cart|subtotal|total|apple pay|pay now|place order|add to (cart|bag)|delivery fee|shipping|carrito|pagar|realizar pedido|envío|domicilio)\b/i, w: 0.55, why: "compra o pago" /* una palabra sola («total», «pagar») no basta: hacen falta dos */ },
  { type: "calendar", re: /\b(mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lun|mar|mi[eé]|jue|vie|s[aá]b|dom|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i, w: 0.3, why: "días o meses", min: 4 },
  { type: "stats", re: /(\b\d+[.,]?\d*\s?(%|kcal|cal|bpm|km|mi|hrs?|min|steps|pasos|h)\b)|\b(average|avg|total|this week|this month|trend|streak|progress|promedio|esta semana|este mes|racha|progreso)\b/i, w: 0.35, why: "cifras con unidad o resumen", min: 3 },
  { type: "player", re: /\b(now playing|playing from|up next|lyrics|episode|queue|shuffle|repeat|reproduciendo|a continuaci[oó]n|letra|episodio|cola)\b/i, w: 0.9, why: "reproducción" },
  { type: "editor", re: /\b(new (note|post|entry|document|task)|compose|draft|untitled|write something|what'?s on your mind|nueva (nota|entrada|tarea)|borrador|sin t[ií]tulo|escribe algo)\b/i, w: 0.9, why: "crear o escribir" },
  { type: "empty", re: /\b(no (items|results|tasks|messages|notes) yet|nothing (here|yet)|all caught up|you'?re all set|a[uú]n no hay|nada por aqu[ií]|todo al d[ií]a)\b/i, w: 1.2, why: "estado vacío" },
  { type: "home", re: /\b(good (morning|afternoon|evening)|today|for you|home|feed|recently viewed|jump back in|my balance|buenos d[ií]as|buenas (tardes|noches)|hoy|para ti|inicio|vistos recientemente)\b/i, w: 0.5, why: "saludo o inicio" },
  { type: "detail", re: /\b(add to (cart|bag|library|list)|book now|reserve|buy|get directions|overview|details|reviews|description|ingredients|reservar|comprar|detalles|reseñas|descripci[oó]n|ingredientes)\b/i, w: 0.55, why: "acciones de detalle" },
];

export interface ScreenTypeResult {
  type: ScreenType;
  confidence: number;
  reasons: string[];
}

const THRESHOLD = 0.7;

export function classifyScreen(lines: string[] | OcrLine[], metrics?: { photo_share?: number; text_density?: number }): ScreenTypeResult {
  const raw = (lines as Array<string | OcrLine>).map((l) => (typeof l === "string" ? l : l.t));
  // el teclado abierto llega como decenas de letras sueltas: es ruido para las reglas, pero dice algo
  const keys = raw.filter((t) => /^\s*[\p{L}\d]\s*$/u.test(t)).length;
  const keyboard = keys >= 8;
  const texts = keyboard ? raw.filter((t) => !/^\s*[\p{L}\d]\s*$/u.test(t) && !/^(123|space|return|espacio|intro|ABC)$/i.test(t.trim())) : raw;
  if (!texts.length) return { type: "other", confidence: 0, reasons: ["sin texto reconocido"] };
  // pestañas de vista («List · Map · Calendar»): nombran vistas, no son la pantalla; se quitan
  const TAB = /^(list|lista|map|mapa|calendar|calendario|media|grid|photos?|fotos|all|todo|todos|audio|video|pdf|timeline)$/i;
  const tabs = texts.filter((t) => TAB.test(t.trim()));
  const body = tabs.length >= 3 ? texts.filter((t) => !TAB.test(t.trim())) : texts;
  const all = body.join(" \n ");
  const score = new Map<ScreenType, { s: number; why: string[] }>();
  const add = (t: ScreenType, s: number, why: string) => {
    const e = score.get(t) ?? { s: 0, why: [] };
    e.s += s;
    e.why.push(why);
    score.set(t, e);
  };
  for (const r of RULES) {
    const g = new RegExp(r.re.source, "gi");
    const hits = all.match(g) ?? [];
    if (hits.length < (r.min ?? 1)) continue;
    const uniq = [...new Set(hits.map((h) => h.toLowerCase().trim()))];
    add(r.type, r.w * Math.min(3, 1 + (uniq.length - 1) * 0.5), `${r.why}: «${uniq.slice(0, 3).join("», «")}»`);
  }
  if (keyboard) add("editor", 0.6, `teclado abierto (${keys} teclas reconocidas)`);
  if (tabs.length >= 3) add("list", 0.4, `pestañas de vista: ${tabs.slice(0, 4).join(", ")}`);
  // forma: muchas filas cortas = lista; poco texto y titular = bienvenida
  const lens = body.map((t) => t.trim().length).sort((a, b) => a - b);
  const medLen = lens[Math.floor(lens.length / 2)] ?? 0;
  if (body.length >= 9 && medLen <= 22) add("list", 0.6, `${body.length} líneas cortas (mediana ${medLen} caracteres): filas`);
  const chevrons = body.filter((t) => /^\s*[>›»]\s*$|\s[>›]\s*$/.test(t)).length;
  if (chevrons >= 2) add("list", 0.5, `${chevrons} filas con flecha de detalle`);
  // conversación: «Nombre 11:32» encima de cada mensaje
  const authors = body.filter((t) => /^[\p{Lu}][\p{L}.'-]+( [\p{Lu}][\p{L}.'-]+)?,? \d{1,2}[:.]\d{2}( ?[ap]\.? ?m\.?)?$/iu.test(t.trim())).length;
  if (authors >= 1) add("chat", 0.5 + 0.3 * Math.min(2, authors - 1), `${authors} mensaje(s) con autor y hora`);
  // calendario: los días de la semana como celdas sueltas, o una rejilla de números de día
  const dayCells = body.filter((t) => /^(mo|tu|we|th|fr|sa|su|mon|tue|wed|thu|fri|sat|sun|lu|ma|mi|ju|vi|s[aá]|do|l|m|x|j|v|s|d)$/i.test(t.trim())).length;
  const dayNums = body.filter((t) => /^([1-9]|[12]\d|3[01])$/.test(t.trim())).length;
  if (dayCells >= 5 || dayNums >= 10) add("calendar", 1.2, `rejilla de calendario (${dayCells} días de la semana, ${dayNums} números de día)`);
  // prosa: párrafos de texto corrido = detalle o artículo
  const prose = body.filter((t) => t.trim().length >= 28).length;
  if (body.length >= 5 && prose >= 4 && medLen >= 24) add("detail", 0.7, `${prose} líneas de texto corrido`);
  if (texts.length <= 6 && metrics?.text_density !== undefined && metrics.text_density < 1.2) add("onboarding", 0.4, "poco texto en pantalla");
  if ((metrics?.photo_share ?? 0) > 0.35) add("detail", 0.3, "foto grande");
  if ((metrics?.photo_share ?? 0) > 0.35 && texts.length >= 6) add("home", 0.3, "fotos y varias secciones");
  // un paywall necesita precio Y frase de suscripción
  const pw = score.get("paywall");
  if (pw && !(pw.why.some((w) => w.startsWith("precio")) && pw.why.some((w) => w.startsWith("frases")))) pw.s *= 0.5;

  const ranked = [...score.entries()].sort((a, b) => b[1].s - a[1].s);
  const [best, second] = ranked;
  if (!best || best[1].s < THRESHOLD) return { type: "other", confidence: best ? +(best[1].s / 3).toFixed(2) : 0, reasons: best ? [...best[1].why, "no llega al umbral"] : ["ninguna regla aplica"] };
  const margin = second ? best[1].s - second[1].s : best[1].s;
  return { type: best[0], confidence: +Math.min(1, (best[1].s / 3) * (0.6 + Math.min(0.4, margin / 2))).toFixed(2), reasons: best[1].why };
}
