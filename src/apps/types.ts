// Contratos de las referencias de apps de iOS (fuente: API pública de Apple + medida propia).

export type Framing = "raw" | "framed" | "promo";

export const SCREEN_TYPES = [
  "onboarding", "auth", "paywall", "home", "list", "detail", "search", "map", "chat", "profile",
  "settings", "checkout", "calendar", "stats", "player", "editor", "empty", "other",
] as const;
export type ScreenType = (typeof SCREEN_TYPES)[number];

/** Caja normalizada 0..1 sobre la imagen. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Línea de texto reconocida (Vision), caja normalizada con y desde arriba. */
export interface OcrLine extends Box {
  t: string;
  c: number;
}

export interface AppPalette {
  background: string;
  surface?: string;
  text?: string;
  muted?: string;
  accent?: string;
  /** colores con más área (fotos excluidas), con su parte del área medida */
  swatches: Array<{ hex: string; share: number }>;
  contrast: { text?: number; muted?: number; accent?: number };
}

export interface ScreenMetrics {
  /** área sin croma, fuera de fotos (0..1) */
  neutral_share: number;
  /** grupos de color con ≥ 1 % del área */
  distinct_colors: number;
  /** área del color de fondo (0..1) */
  whitespace: number;
  /** área de foto/ilustración (0..1) */
  photo_share: number;
  /** líneas de texto por cada 100 pt de alto (si hay texto reconocido) */
  text_density?: number;
  clean: boolean;
}

/**
 * Puerta de design.md: la elevación (sombra / borde / plano) se publica solo si su estilo acierta
 * ≥ 80 % contra pantallas etiquetadas a ojo. En 0.4.0 acertó 36 % en el set de ajuste
 * (research/eval/report-ios-ajuste.json): se sigue midiendo, pero ninguna tool la expone ni filtra
 * por ella.
 */
export const ELEVATION_PUBLISHED = false;

export interface Elevation {
  cards: number;
  shadow: number;
  border: number;
  flat: number;
  /** estilo dominante de separación de las tarjetas */
  style: "shadow" | "border" | "flat" | "mixed" | "none";
  /** alcance típico de la sombra en pt (si hay sombras) */
  spread?: number;
}

export interface ScreenMeasure {
  framing: Framing;
  /** zona de pantalla dentro de la imagen (raw = casi toda) */
  screen?: Box;
  /** ancho real de la imagen medida en px */
  imageWidth: number;
  imageHeight: number;
  theme?: "light" | "dark";
  palette?: AppPalette;
  metrics?: ScreenMetrics;
  elevation?: Elevation;
  /** radio típico de tarjeta, aproximado, en pt */
  radius?: number;
  /** texto de la interfaz (dentro de la pantalla) */
  text?: string[];
  /** titular de marketing (fuera de la pantalla) */
  caption?: string;
  screenType?: ScreenType;
  confidence?: number;
  reasons?: string[];
  /** por qué quedó promo, o notas de la medida */
  notes?: string[];
  ocr: boolean;
}

export interface AppScreen {
  id: string; // app:<slug>#<n>
  appId: string;
  idx: number;
  imageUrl: string;
  shot?: string;
  thumb?: string;
  measure: ScreenMeasure;
}

export interface AppRecord {
  id: string; // app:<slug>
  storeId: number;
  name: string;
  developer: string;
  genre: string;
  genres: string[];
  url: string;
  description: string;
  rating?: number;
  ratingCount?: number;
  iconUrl?: string;
  country: string;
  capturedAt: string;
  tags: string[];
  screens: AppScreen[];
}
