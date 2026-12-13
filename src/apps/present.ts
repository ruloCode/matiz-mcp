// Cómo se entrega una app o una pantalla a un agente: lo medido, con su origen, sin ruido. Puro
// salvo appImage (que baja la miniatura de la CDN de Apple la primera vez).
import { deltaE, parseColor } from "../analysis/color.js";
import { ELEVATION_PUBLISHED } from "./types.js";
import type { StoredApp } from "./db.js";
import type { AppScreen } from "./types.js";
import { appIndustries } from "./find.js";

/** Tokens de una pantalla, en la misma forma que los de un sitio cuando se puede. */
export function screenTokens(s: AppScreen) {
  const m = s.measure;
  return {
    theme: m.theme,
    colors: m.palette && {
      background: m.palette.background,
      surface: m.palette.surface,
      text: m.palette.text,
      muted: m.palette.muted,
      accent: m.palette.accent,
    },
    contrast: m.palette?.contrast,
    elevation: ELEVATION_PUBLISHED && m.elevation ? {
      style: m.elevation.style,
      cards: m.elevation.cards,
      shadow_spread_pt: m.elevation.spread,
    } : undefined,
    radius_pt: m.radius,
    clean: m.metrics?.clean,
    metrics: m.metrics && {
      neutral_share: m.metrics.neutral_share,
      distinct_colors: m.metrics.distinct_colors,
      whitespace: m.metrics.whitespace,
      photo_share: m.metrics.photo_share,
    },
  };
}

export function screenBody(app: StoredApp, s: AppScreen) {
  const m = s.measure;
  return {
    ref_id: s.id,
    app: app.name,
    developer: app.developer,
    store_url: app.url,
    genre: app.genre,
    platform: "ios",
    screen_type: m.screenType,
    screen_type_reasons: m.reasons,
    framing: m.framing,
    caption: m.caption,
    text: m.text?.slice(0, 12),
    tokens: screenTokens(s),
    image_url: s.imageUrl,
  };
}

export function appBody(app: StoredApp) {
  const sum = app.summary;
  return {
    ref_id: app.id,
    app: app.name,
    developer: app.developer,
    store_url: app.url,
    genre: app.genre,
    industry: appIndustries(app),
    platform: "ios",
    rating: app.rating && { value: +app.rating.toFixed(1), count: app.ratingCount },
    captured_at: app.capturedAt,
    summary: {
      measured_screens: `${sum.measured}/${sum.total}`,
      theme: sum.theme,
      palette: sum.palette,
      clean_share: sum.clean_share,
      elevation: ELEVATION_PUBLISHED ? sum.elevation : undefined,
      radius_pt: sum.radius,
      screen_types: sum.screen_types,
    },
    screens: app.screens.map((s) => ({
      ref_id: s.id,
      framing: s.measure.framing,
      screen_type: s.measure.screenType,
      theme: s.measure.theme,
      clean: s.measure.metrics?.clean,
      elevation: ELEVATION_PUBLISHED ? s.measure.elevation?.style : undefined,
      caption: s.measure.caption,
    })),
    note: "Medido sobre las capturas públicas de la App Store; las 'promo' son montajes de marketing y no se miden.",
  };
}

/** Parecido entre dos apps por lo medido: tema, fondo, acento, elevación, radio, limpieza, categoría. */
export function appSimilarity(a: StoredApp, b: StoredApp): { score: number; parts: Record<string, number> } {
  const A = a.summary;
  const B = b.summary;
  const col = (x?: string, y?: string) => {
    const p = x ? parseColor(x) : null;
    const q = y ? parseColor(y) : null;
    return p && q ? Math.max(0, 1 - deltaE(p, q) / 0.3) : 0.4;
  };
  const parts: Record<string, number> = {
    theme: A.theme && A.theme === B.theme ? 1 : 0,
    background: col(A.palette.background, B.palette.background),
    accent: A.palette.accent || B.palette.accent ? col(A.palette.accent, B.palette.accent) : 0.6,
    elevation: !ELEVATION_PUBLISHED ? 0 : A.elevation && B.elevation ? (A.elevation === B.elevation ? 1 : 0) : 0.4,
    radius: A.radius !== undefined && B.radius !== undefined ? Math.max(0, 1 - Math.abs(A.radius - B.radius) / 16) : 0.4,
    clean: A.clean_share !== undefined && B.clean_share !== undefined ? 1 - Math.abs(A.clean_share - B.clean_share) : 0.4,
    category: appIndustries(a).some((i) => appIndustries(b).includes(i)) || a.genre === b.genre ? 1 : 0,
  };
  const w: Record<string, number> = ELEVATION_PUBLISHED
    ? { theme: 0.2, background: 0.15, accent: 0.2, elevation: 0.15, radius: 0.1, clean: 0.1, category: 0.1 }
    : { theme: 0.2, background: 0.2, accent: 0.25, elevation: 0, radius: 0.1, clean: 0.15, category: 0.1 };
  if (!ELEVATION_PUBLISHED) delete parts.elevation;
  const score = Object.entries(parts).reduce((s, [k, v]) => s + v * w[k], 0);
  for (const k of Object.keys(parts)) parts[k] = +parts[k].toFixed(2);
  return { score: +score.toFixed(3), parts };
}
