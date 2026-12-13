// Sistema de iOS para el Estudio: SOLO valores que Apple publica en las Human Interface Guidelines
// (verificados el 2026-12-13 en developer.apple.com/design/human-interface-guidelines):
//   - Typography → «iOS, iPadOS Dynamic Type sizes», pestaña Large (default)
//   - Color → tabla de colores del sistema (claro y oscuro, versión por defecto)
//   - Accessibility → tamaño mínimo de control en iOS: 44×44 pt (mínimo absoluto 28×28)
//   - Layout → iPhone 16 / 15 Pro: 393×852 pt
// Lo que Apple no publica como número (alturas de barras, márgenes de área segura) NO se inventa:
// las pantallas usan env(safe-area-inset-*) y el radio sale de las apps medidas del corpus.
import type { BoardTheme } from "./theme.js";
import { ensureLegible, onColor } from "./theme.js";
import { allApps, type StoredApp } from "../apps/db.js";

export const HIG_SOURCE = "Apple Human Interface Guidelines (Typography, Color, Accessibility, Layout), leído el 2026-12-13";

/** Dynamic Type, tamaño por defecto (Large). pt = px en CSS a 1×. */
export const IOS_TYPE = [
  { style: "large-title", name: "Large Title", size: 34, leading: 41, weight: 400, emphasized: 700 },
  { style: "title-1", name: "Title 1", size: 28, leading: 34, weight: 400, emphasized: 700 },
  { style: "title-2", name: "Title 2", size: 22, leading: 28, weight: 400, emphasized: 700 },
  { style: "title-3", name: "Title 3", size: 20, leading: 25, weight: 400, emphasized: 600 },
  { style: "headline", name: "Headline", size: 17, leading: 22, weight: 600, emphasized: 600 },
  { style: "body", name: "Body", size: 17, leading: 22, weight: 400, emphasized: 600 },
  { style: "callout", name: "Callout", size: 16, leading: 21, weight: 400, emphasized: 600 },
  { style: "subhead", name: "Subhead", size: 15, leading: 20, weight: 400, emphasized: 600 },
  { style: "footnote", name: "Footnote", size: 13, leading: 18, weight: 400, emphasized: 600 },
  { style: "caption-1", name: "Caption 1", size: 12, leading: 16, weight: 400, emphasized: 600 },
  { style: "caption-2", name: "Caption 2", size: 11, leading: 13, weight: 400, emphasized: 600 },
] as const;

/** Tamaño mínimo de texto en iOS según la HIG (Typography: default 17 pt, mínimo 11 pt). */
export const IOS_MIN_TEXT = 11;
/** Tamaño mínimo recomendado de un control táctil en iOS (Accessibility). */
export const IOS_MIN_TARGET = 44;
export const IOS_VIEWPORT = { width: 393, height: 852 };

const rgb = (r: number, g: number, b: number) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase()}`;

/** Colores del sistema (HIG, versión por defecto): [claro, oscuro]. */
export const IOS_COLORS: Record<string, [string, string]> = {
  red: [rgb(255, 56, 60), rgb(255, 66, 69)],
  orange: [rgb(255, 141, 40), rgb(255, 146, 48)],
  yellow: [rgb(255, 204, 0), rgb(255, 214, 0)],
  green: [rgb(52, 199, 89), rgb(48, 209, 88)],
  mint: [rgb(0, 200, 179), rgb(0, 218, 195)],
  teal: [rgb(0, 195, 208), rgb(0, 210, 224)],
  cyan: [rgb(0, 192, 232), rgb(60, 211, 254)],
  blue: [rgb(0, 136, 255), rgb(0, 145, 255)],
  indigo: [rgb(97, 85, 245), rgb(109, 124, 255)],
  purple: [rgb(203, 48, 224), rgb(219, 52, 242)],
  pink: [rgb(255, 45, 85), rgb(255, 55, 95)],
  brown: [rgb(172, 127, 94), rgb(183, 138, 102)],
  gray: [rgb(142, 142, 147), rgb(142, 142, 147)],
  gray2: [rgb(174, 174, 178), rgb(99, 99, 102)],
  gray3: [rgb(199, 199, 204), rgb(72, 72, 74)],
  gray4: [rgb(209, 209, 214), rgb(58, 58, 60)],
  gray5: [rgb(229, 229, 234), rgb(44, 44, 46)],
  gray6: [rgb(242, 242, 247), rgb(28, 28, 30)],
};

/**
 * Tema de tablero con el sistema de iOS. Fondo blanco/negro (las bases claro/oscuro de la HIG),
 * superficie systemGray6, borde systemGray4, texto secundario systemGray (si no pasa AA, el
 * ajuste queda escrito), acento systemBlue. Fuente: SF Pro no se puede cargar en una página → Inter.
 * `radius` viene de las apps medidas; sin ellas, el de Matiz por defecto con la nota.
 */
export function iosTheme(scheme: "light" | "dark", radius?: { value: number; from: string }): BoardTheme {
  const i = scheme === "dark" ? 1 : 0;
  const t: BoardTheme = {
    scheme,
    colors: {
      background: scheme === "dark" ? "#000000" : "#FFFFFF",
      surface: IOS_COLORS.gray6[i],
      foreground: scheme === "dark" ? "#FFFFFF" : "#000000",
      muted: IOS_COLORS.gray[i],
      primary: IOS_COLORS.blue[i],
      "on-primary": "#FFFFFF",
      border: IOS_COLORS.gray4[i],
    },
    fonts: { heading: "Inter", body: "Inter", mono: "JetBrains Mono" },
    fontsOriginal: { heading: "SF Pro", body: "SF Pro" },
    radius: radius?.value ?? 12,
    contentWidth: IOS_VIEWPORT.width,
    source: { ref_id: scheme === "dark" ? "ios-dark" : "ios", name: `iOS (${scheme === "dark" ? "oscuro" : "claro"})`, url: "https://developer.apple.com/design/human-interface-guidelines" },
    platform: "ios",
  };
  const out = ensureLegible(t);
  out.adjusted = [...(out.adjusted ?? []), radius ? `radio ${radius.value}px: ${radius.from}` : "radio 12px: el de Matiz por defecto (no hay apps medidas en este corpus)"];
  return out;
}

/** CSS extra de un tablero iOS: la escala Dynamic Type como clases (text-ios-body…) y el área segura. */
export function iosCss(): string {
  const lines = ["@theme {"];
  for (const s of IOS_TYPE) lines.push(`  --text-ios-${s.style}: ${s.size}px;`, `  --text-ios-${s.style}--line-height: ${s.leading}px;`);
  lines.push("}");
  return lines.join("\n");
}

export function iosGuide() {
  return {
    source: HIG_SOURCE,
    type_scale: Object.fromEntries(IOS_TYPE.map((s) => [`text-ios-${s.style}`, `${s.name}: ${s.size}/${s.leading} pt, peso ${s.weight} (énfasis ${s.emphasized})`])),
    min_text_pt: IOS_MIN_TEXT,
    min_target_pt: `${IOS_MIN_TARGET}×${IOS_MIN_TARGET}`,
    viewport: `ios = ${IOS_VIEWPORT.width}×${IOS_VIEWPORT.height} pt (iPhone 16)`,
    safe_area: "Usa pt-[var(--safe-top)] y pb-[var(--safe-bottom)] (env(safe-area-inset-*)); Matiz no inventa alturas de barras que Apple no publica.",
    system_colors: Object.fromEntries(Object.entries(IOS_COLORS).map(([k, v]) => [k, { light: v[0], dark: v[1] }])),
    font: "SF Pro no se puede cargar en la web: Inter es la alternativa libre; en el código nativo usa la fuente del sistema.",
  };
}

/** Radio típico de tarjeta en las apps medidas del corpus (mediana de las medianas por app). */
export function measuredAppRadius(): { value: number; from: string } | undefined {
  const r = allApps()
    .map((a) => a.summary.radius)
    .filter((x): x is number => typeof x === "number" && x > 0)
    .sort((a, b) => a - b);
  if (r.length < 5) return undefined;
  return { value: Math.round(r[Math.floor(r.length / 2)]), from: `mediana del radio de tarjeta medido en ${r.length} apps de iOS del corpus` };
}

/** Tema de tablero desde una app medida: sus roles repetidos + la escala Dynamic Type de iOS. */
export function themeFromApp(app: StoredApp, fallbackRadius?: { value: number; from: string }): BoardTheme {
  const p = app.summary.palette;
  const scheme = app.summary.theme === "dark" ? "dark" : "light";
  const base = iosTheme(scheme, fallbackRadius);
  const primary = p.accent ?? base.colors.primary;
  const t: BoardTheme = {
    ...base,
    colors: {
      background: p.background ?? base.colors.background,
      surface: p.surface ?? base.colors.surface,
      foreground: p.text ?? base.colors.foreground,
      muted: p.muted ?? base.colors.muted,
      primary,
      "on-primary": onColor(primary),
      border: base.colors.border,
    },
    radius: app.summary.radius ?? fallbackRadius?.value ?? 12,
    source: { ref_id: app.id, name: app.name, url: app.url },
    adjusted: undefined,
  };
  const out = ensureLegible(t);
  const notes = out.adjusted ?? [];
  if (!p.accent) notes.push(`sin acento repetido en ${app.name} → systemBlue de iOS`);
  if (!p.surface) notes.push(`sin superficie repetida → systemGray6`);
  notes.push(app.summary.radius ? `radio ${app.summary.radius}px medido en ${app.name}` : fallbackRadius ? `radio ${fallbackRadius.value}px: ${fallbackRadius.from}` : "radio 12px: el de Matiz por defecto");
  out.adjusted = notes;
  return out;
}

/** DESIGN.md del sistema de iOS (misma forma que el de un sitio: YAML de tokens + prosa), solo con valores de la HIG. */
export function iosDesignMd(scheme: "light" | "dark"): string {
  const t = iosTheme(scheme, measuredAppRadius());
  const yaml = [
    "---",
    `name: iOS (${scheme === "dark" ? "oscuro" : "claro"})`,
    "source: https://developer.apple.com/design/human-interface-guidelines",
    "colors:",
    ...Object.entries(t.colors).map(([k, v]) => `  ${k}: "${v}"`),
    "system_colors:",
    ...Object.entries(IOS_COLORS).map(([k, v]) => `  ${k}: "${v[scheme === "dark" ? 1 : 0]}"`),
    "typography:",
    "  family: SF Pro (web: Inter)",
    ...IOS_TYPE.map((s) => `  ${s.style}: { size: ${s.size}pt, line_height: ${s.leading}pt, weight: ${s.weight}, emphasized: ${s.emphasized} }`),
    "rounded:",
    `  card: ${t.radius}px`,
    "layout:",
    `  viewport: ${IOS_VIEWPORT.width}x${IOS_VIEWPORT.height}pt`,
    `  min_target: ${IOS_MIN_TARGET}pt`,
    `  min_text: ${IOS_MIN_TEXT}pt`,
    "---",
  ];
  const prose = [
    `# iOS (${scheme === "dark" ? "oscuro" : "claro"})`,
    "",
    `Valores tomados de ${HIG_SOURCE}. Lo que Apple no publica como número (alturas de barras, márgenes de área segura) no está: usa \`env(safe-area-inset-*)\` y los componentes del sistema.`,
    "",
    "## Tipografía",
    "Dynamic Type en su tamaño por defecto (Large). Body es 17 pt; nada por debajo de 11 pt (Caption 2). SF Pro no se puede cargar en una página: en la web, Inter; en código nativo, la fuente del sistema.",
    "",
    "## Color",
    `Fondo ${t.colors.background}, superficies agrupadas en systemGray6 (${t.colors.surface}), separadores en systemGray4 (${t.colors.border}) y acento systemBlue (${t.colors.primary}). Los colores del sistema cambian entre claro y oscuro: usa el par, no un hex suelto.`,
    ...(t.adjusted?.length ? ["", "Ajustes para que se lea: " + t.adjusted.join("; ") + "."] : []),
    "",
    "## Forma y toque",
    `Controles de al menos ${IOS_MIN_TARGET}×${IOS_MIN_TARGET} pt. Radio de tarjeta ${t.radius}px (${t.adjusted?.find((x) => x.startsWith("radio")) ?? "por defecto"}). En iPhone, una barra de pestañas con 5 o menos.`,
  ];
  return [...yaml, "", ...prose, ""].join("\n");
}
