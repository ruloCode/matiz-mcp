// Resumen de una app a partir de sus pantallas de interfaz (raw/framed): lo que se repite, no lo
// que sale en una sola. Puro.
import { deltaE, parseColor, toHex, type Rgb } from "../analysis/color.js";
import type { AppScreen, Elevation } from "./types.js";

export interface AppSummary {
  /** pantallas medidas (raw + framed) / total */
  measured: number;
  total: number;
  theme?: "light" | "dark" | "mixed";
  palette: { background?: string; surface?: string; text?: string; muted?: string; accent?: string };
  /** parte de las pantallas medidas que son limpias */
  clean_share?: number;
  elevation?: Elevation["style"];
  radius?: number;
  screen_types: Record<string, number>;
}

/** El color que más se repite entre pantallas (agrupando parecidos); exige `min` pantallas. */
export function recurring(hexes: Array<string | undefined>, min = 1): string | undefined {
  const groups: Array<{ rgb: Rgb; n: number }> = [];
  for (const h of hexes) {
    const c = h ? parseColor(h) : null;
    if (!c) continue;
    const g = groups.find((x) => deltaE(x.rgb, c) < 0.05);
    if (g) g.n++;
    else groups.push({ rgb: c, n: 1 });
  }
  const best = groups.sort((a, b) => b.n - a.n)[0];
  return best && best.n >= min ? toHex(best.rgb) : undefined;
}

export function summarizeApp(screens: AppScreen[]): AppSummary {
  const ui = screens.filter((s) => s.measure.framing !== "promo" && s.measure.palette);
  const types: Record<string, number> = {};
  for (const s of ui) if (s.measure.screenType) types[s.measure.screenType] = (types[s.measure.screenType] ?? 0) + 1;
  if (!ui.length) return { measured: 0, total: screens.length, palette: {}, screen_types: types };
  const light = ui.filter((s) => s.measure.theme === "light").length;
  const theme = light === ui.length ? "light" : light === 0 ? "dark" : light / ui.length >= 0.75 ? "light" : light / ui.length <= 0.25 ? "dark" : "mixed";
  // los colores se resumen dentro del tema dominante (mezclar claro y oscuro no dice nada)
  const pool = theme === "mixed" ? ui : ui.filter((s) => s.measure.theme === theme);
  const p = (k: "background" | "surface" | "text" | "muted" | "accent", min = 1) => recurring(pool.map((s) => s.measure.palette?.[k]), min);
  const styles = new Map<string, number>();
  for (const s of ui) if (s.measure.elevation) styles.set(s.measure.elevation.style, (styles.get(s.measure.elevation.style) ?? 0) + 1);
  const topStyle = [...styles.entries()].sort((a, b) => b[1] - a[1])[0];
  const radii = ui.map((s) => s.measure.radius).filter((r): r is number => typeof r === "number" && r > 0).sort((a, b) => a - b);
  return {
    measured: ui.length,
    total: screens.length,
    theme,
    palette: {
      background: p("background"),
      surface: p("surface", 2),
      text: p("text"),
      muted: p("muted", 2),
      // un acento de una sola pantalla puede ser un resto de foto: se exige que se repita
      accent: p("accent", Math.min(2, pool.length)),
    },
    clean_share: +(ui.filter((s) => s.measure.metrics?.clean).length / ui.length).toFixed(2),
    elevation: topStyle && topStyle[1] >= Math.max(2, ui.length * 0.4) ? (topStyle[0] as Elevation["style"]) : undefined,
    radius: radii.length >= 2 ? radii[Math.floor(radii.length / 2)] : undefined,
    screen_types: types,
  };
}
