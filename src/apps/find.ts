// Búsqueda sobre las apps de iOS: FTS5 (BM25) sobre el texto de cada pantalla + re-ranking con lo
// medido (tipo de pantalla, tema, limpio, elevación, radio). Diversidad: máximo 2 pantallas por app.
import { buildFtsQuery } from "../search.js";
import { understandQuery, type StyleFilter } from "../query.js";
import { allApps, appsDb, type StoredApp } from "./db.js";
import { SCREEN_SYNONYMS } from "./screen-type.js";
import { ELEVATION_PUBLISHED, SCREEN_TYPES, type AppScreen, type ScreenType } from "./types.js";

/** Género de la App Store → industria de Matiz (las mismas de los sitios). */
export const GENRE_INDUSTRY: Record<string, string> = {
  finance: "fintech",
  productivity: "productivity",
  business: "productivity",
  "health & fitness": "health",
  medical: "health",
  education: "education",
  reference: "education",
  "food & drink": "food",
  travel: "travel",
  navigation: "travel",
  music: "media",
  entertainment: "media",
  news: "media",
  "photo & video": "media",
  magazines: "media",
  "magazines & newspapers": "media",
  books: "media",
  "social networking": "social",
  shopping: "ecommerce",
  "developer tools": "devtools",
  "graphics & design": "design",
  utilities: "productivity",
  lifestyle: "lifestyle",
  sports: "health",
  weather: "lifestyle",
};

export function appIndustries(app: Pick<StoredApp, "genre" | "genres">): string[] {
  const out = new Set<string>();
  for (const g of [app.genre, ...(app.genres ?? [])]) {
    const i = GENRE_INDUSTRY[(g ?? "").toLowerCase()];
    if (i) out.add(i);
  }
  return [...out];
}

/** Tipo de pantalla mencionado en la consulta (gana la mención más temprana). */
export function screenTypeFromQuery(q: string): ScreenType | undefined {
  const t = ` ${q.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")} `;
  let best: { type: ScreenType; at: number; len: number } | undefined;
  for (const type of SCREEN_TYPES) {
    if (type === "other") continue;
    for (const syn of [type, ...SCREEN_SYNONYMS[type]]) {
      const s = syn.normalize("NFKD").replace(/[̀-ͯ]/g, "");
      const re = new RegExp(`[^\\p{L}]${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\p{L}]`, "u");
      const m = re.exec(t);
      if (!m) continue;
      if (!best || m.index < best.at || (m.index === best.at && s.length > best.len)) best = { type, at: m.index, len: s.length };
    }
  }
  return best?.type;
}

const radiusClass = (r?: number) => (r === undefined ? undefined : r <= 4 ? "sharp" : r <= 12 ? "soft" : r >= 40 ? "pill" : "rounded");

/** Cuánto cumple una pantalla un filtro de estilo. Lo que en apps no se mide (tipografía, densidad) no cuenta. */
export function matchScreenStyle(s: AppScreen, f: StyleFilter): { hits: string[]; misses: string[]; unmeasured: string[] } {
  const m = s.measure;
  const hits: string[] = [];
  const misses: string[] = [];
  const unmeasured: string[] = [];
  const el = m.elevation?.style;
  if (f.shadows) {
    if (!ELEVATION_PUBLISHED) unmeasured.push("sombras (en apps la elevación no se publica: no pasó su puerta de exactitud)");
    else if (!el || el === "none") unmeasured.push("sombras");
    else if (f.shadows === "none") (el === "flat" || el === "border" ? hits.push(`sin sombras (tarjetas ${el === "flat" ? "planas" : "con borde"})`) : misses.push(`tarjetas con ${el}`));
    else (el === "shadow" ? hits.push(`tarjetas con sombra medida${m.elevation?.spread ? ` (~${m.elevation.spread} pt)` : ""}`) : misses.push(`tarjetas ${el}, sin sombra`));
  }
  if (f.clean !== undefined) {
    if (!m.metrics) unmeasured.push("limpio");
    else if (m.metrics.clean === f.clean)
      hits.push(f.clean ? `limpia (${Math.round(m.metrics.neutral_share * 100)} % neutro, ${m.metrics.distinct_colors} colores)` : "no minimalista");
    else misses.push(f.clean ? "no es limpia por lo medido" : "es limpia");
  }
  if (f.radius) {
    const rc = radiusClass(m.radius);
    if (!rc) unmeasured.push("radio");
    else (rc === f.radius ? hits.push(`radio ${f.radius} (~${m.radius} pt)`) : misses.push(`radio ${rc}, no ${f.radius}`));
  }
  if (f.mood === "monochrome" || f.mood === "colorful") {
    if (!m.metrics) unmeasured.push("ánimo");
    else {
      const colorful = m.metrics.distinct_colors >= 8 || m.metrics.neutral_share < 0.6;
      const mono = !m.palette?.accent && m.metrics.neutral_share >= 0.9;
      const ok = f.mood === "colorful" ? colorful : mono;
      (ok ? hits : misses).push(f.mood === "colorful" ? (ok ? "colorida" : "poco color") : ok ? "monocromática" : "tiene acento de color");
    }
  }
  if (f.density) unmeasured.push("densidad");
  if (f.pairing) unmeasured.push("tipografía (las apps usan la fuente del sistema)");
  return { hits, misses, unmeasured };
}

export interface AppSearchOptions {
  query: string;
  screenType?: ScreenType;
  theme?: "light" | "dark";
  industry?: string;
  /** filtro de estilo explícito: duro */
  style?: StyleFilter;
  limit?: number;
  offset?: number;
  /** pantallas por app (diversidad) */
  perApp?: number;
  literal?: boolean;
}

export interface AppHit {
  refId: string;
  app: StoredApp;
  screen: AppScreen;
  score: number;
  why: string[];
}

export function searchAppScreens(o: AppSearchOptions) {
  const db = appsDb();
  const u = o.literal ? { style: {} as StyleFilter, matched: [] as string[], theme: undefined, industry: undefined } : understandQuery(o.query);
  const screenType = o.screenType ?? screenTypeFromQuery(o.query);
  const theme = o.theme ?? u.theme;
  const industry = o.industry ?? u.industry;
  const hard = o.style ?? {};
  const soft: StyleFilter = {};
  for (const [k, v] of Object.entries(u.style)) if (v !== undefined && (hard as Record<string, unknown>)[k] === undefined) (soft as Record<string, unknown>)[k] = v;
  const unmeasured = new Set<string>();

  const fts = buildFtsQuery(o.query);
  const rank = new Map<string, number>();
  if (fts) {
    const rows = db
      .prepare(
        `SELECT ref_id, kind, bm25(refs_fts, 0, 0, 4.0, 3.0, 1.0, 2.0) AS rank FROM refs_fts
         WHERE refs_fts MATCH ? AND kind IN ('app', 'app-screen') ORDER BY rank LIMIT 800`,
      )
      .all(fts) as Array<{ ref_id: string; kind: string; rank: number }>;
    const min = Math.min(0, ...rows.map((r) => r.rank));
    for (const r of rows) {
      const v = min < 0 ? r.rank / min : 0.5;
      // un acierto en la ficha de la app vale para todas sus pantallas, a la mitad
      if (r.kind === "app") rank.set(`${r.ref_id}#*`, v * 0.5);
      else rank.set(r.ref_id, v);
    }
  }

  const hits: AppHit[] = [];
  for (const app of allApps()) {
    const inds = appIndustries(app);
    for (const s of app.screens) {
      const m = s.measure;
      if (m.framing === "promo" || !m.palette) continue;
      const why: string[] = [];
      let score = (rank.get(s.id) ?? 0) + (rank.get(`${app.id}#*`) ?? 0);
      if (fts && score === 0 && !screenType && !theme && !industry && Object.keys(soft).length === 0 && Object.keys(hard).length === 0) continue;
      if (screenType) {
        if (m.screenType === screenType) {
          score += 1 + (m.confidence ?? 0.5) * 0.3;
          why.push(`pantalla ${screenType} (${(m.reasons ?? []).slice(0, 2).join("; ") || "por su texto"})`);
        } else if (o.screenType) continue;
        else score -= 0.6;
      }
      if (theme) {
        if (m.theme === theme) {
          score += 0.3;
          why.push(`tema ${theme}`);
        } else if (o.theme) continue;
        else score -= 0.5;
      }
      if (industry) {
        if (inds.includes(industry) || app.tags.includes(industry)) {
          score += 0.4;
          why.push(`categoría ${app.genre}`);
        } else if (o.industry) continue;
        else score -= 0.3;
      }
      const h = matchScreenStyle(s, hard);
      h.unmeasured.forEach((x) => unmeasured.add(x));
      if (h.misses.length) continue;
      score += 0.25 * h.hits.length;
      why.push(...h.hits);
      const sm = matchScreenStyle(s, soft);
      sm.unmeasured.forEach((x) => unmeasured.add(x));
      score += 0.3 * sm.hits.length - 0.3 * sm.misses.length;
      why.push(...sm.hits);
      // a igualdad, la pantalla cruda (sin marco de marketing) se mide mejor
      if (m.framing === "raw") score += 0.05;
      hits.push({ refId: s.id, app, screen: s, score, why });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  const per = new Map<string, number>();
  const diverse = hits.filter((h) => {
    const n = per.get(h.app.id) ?? 0;
    per.set(h.app.id, n + 1);
    return n < (o.perApp ?? 2);
  });
  const offset = o.offset ?? 0;
  const limit = Math.min(30, Math.max(1, o.limit ?? 6));
  const understood: Record<string, unknown> = { platform: "ios" };
  if (screenType) understood.screen_type = { value: screenType, from: o.screenType ? "parámetro" : "consulta" };
  if (theme) understood.theme = { value: theme, from: o.theme ? "parámetro" : "consulta" };
  if (industry) understood.industry = { value: industry, from: o.industry ? "parámetro" : "consulta" };
  const style: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(hard)) if (v !== undefined) style[k] = { value: v, from: "parámetro" };
  for (const [k, v] of Object.entries(soft)) style[k] = { value: v, from: "consulta" };
  if (Object.keys(style).length) understood.style = style;
  if (unmeasured.size) understood.not_measured_in_apps = [...unmeasured];
  return { hits: diverse.slice(offset, offset + limit), total: diverse.length, understood };
}
