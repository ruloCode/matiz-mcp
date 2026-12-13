// Captura de una app de iOS: API pública de Apple → capturas de iPhone → OCR (macOS) → enmarcado
// → medida → tipo de pantalla → corpus. Las imágenes quedan en ~/.matiz/apps/<slug>/.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOME } from "../db.js";
import { detectFrame, measureScreen, splitText } from "./analyze.js";
import { decodeImage } from "./pixels.js";
import { ocrImages } from "./ocr.js";
import { classifyScreen } from "./screen-type.js";
import { appSlug, resolveApp, screenshotUrl, type StoreApp } from "./store.js";
import { appsDb, getApp, saveApp, setScreenFiles, type StoredApp } from "./db.js";
import type { AppRecord, AppScreen, ScreenMeasure } from "./types.js";

export const APPS_DIR = join(HOME, "apps");
/** Ancho al que se baja cada captura para medir (OCR legible, ~150 KB). */
const MEASURE_W = 886;
/** Ancho al que se decodifica para la medida de píxeles. */
const ANALYZE_W = 600;
const THUMB_W = 300;

async function download(url: string, file: string): Promise<void> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`CDN de Apple respondió ${r.status}`);
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) {
      last = e;
      await new Promise((res) => setTimeout(res, 700 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Baja la captura (para medir) y su miniatura si faltan. */
export async function ensureScreenFiles(appSlugDir: string, idx: number, imageUrl: string): Promise<{ shot: string; thumb: string }> {
  const dir = join(APPS_DIR, appSlugDir);
  mkdirSync(dir, { recursive: true });
  const shot = join(dir, `${idx}.jpg`);
  const thumb = join(dir, `${idx}.thumb.jpg`);
  if (!existsSync(shot)) await download(screenshotUrl(imageUrl, MEASURE_W), shot);
  if (!existsSync(thumb)) await download(screenshotUrl(imageUrl, THUMB_W), thumb);
  return { shot, thumb };
}

/** Miniaturas de pantallas importadas del paquete (sin imágenes): se bajan al pedirlas. */
export async function ensureThumb(s: AppScreen): Promise<string | undefined> {
  if (s.thumb && existsSync(s.thumb)) return s.thumb;
  try {
    const slug = s.appId.replace(/^app:/, "");
    const f = await ensureScreenFiles(slug, s.idx, s.imageUrl);
    setScreenFiles(s.id, f.shot, f.thumb);
    return f.thumb;
  } catch {
    return undefined;
  }
}

export interface CaptureAppOptions {
  country?: string;
  tags?: string[];
  /** máximo de capturas de iPhone por app */
  maxScreens?: number;
  /** id fijo (semilla); si no, se deriva del nombre */
  id?: string;
  /** si se da, la app debe coincidir (semilla verificada) */
  expect?: { name?: string; developer?: string };
  /** respuesta de la tienda ya consultada (semilla: lookup por lotes) */
  store?: StoreApp;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

export function matchesExpectation(app: StoreApp, expect?: CaptureAppOptions["expect"]): string | undefined {
  if (!expect) return undefined;
  if (expect.name && !norm(app.trackName).includes(norm(expect.name)) && !norm(expect.name).includes(norm(app.trackName).split(" ")[0]))
    return `el nombre en la App Store es «${app.trackName}», no «${expect.name}»`;
  if (expect.developer && !norm(`${app.artistName} ${app.sellerName ?? ""}`).includes(norm(expect.developer)))
    return `el desarrollador es «${app.artistName}», no «${expect.developer}»`;
  return undefined;
}

/** Mide capturas ya bajadas (OCR + enmarcado + medida + tipo). Sirve a la captura y a pnpm remeasure:apps. */
export async function measureShots(id: string, files: Array<{ shot: string; thumb: string; url: string }>): Promise<{ screens: AppScreen[]; ocr: boolean }> {
  const ocr = ocrImages(files.map((f) => f.shot));
  const urls = files.map((f) => f.url);
  const screens: AppScreen[] = [];
  for (let i = 0; i < files.length; i++) {
    const lines = ocr?.get(files[i].shot) ?? null;
    const img = await decodeImage(files[i].shot, ANALYZE_W);
    const frame = detectFrame(img, lines);
    const measure: ScreenMeasure = { framing: frame.framing, screen: frame.screen, imageWidth: img.w, imageHeight: img.h, notes: frame.notes.length ? frame.notes : undefined, ocr: !!ocr };
    const split = splitText(lines, frame);
    measure.caption = split.caption;
    if (frame.framing !== "promo" && frame.screen) {
      const m = measureScreen(img, frame, lines);
      Object.assign(measure, { theme: m.theme, palette: m.palette, metrics: m.metrics, elevation: m.elevation, radius: m.radius });
      measure.text = split.text;
      if (ocr) {
        const st = classifyScreen(split.text, m.metrics);
        measure.screenType = st.type;
        measure.confidence = st.confidence;
        measure.reasons = st.reasons;
      }
    }
    screens.push({ id: `${id}#${i}`, appId: id, idx: i, imageUrl: urls[i], shot: files[i].shot, thumb: files[i].thumb, measure });
  }
  return { screens, ocr: !!ocr };
}

export async function captureApp(input: string, o: CaptureAppOptions = {}): Promise<{ app: StoredApp; ms: number; ocr: boolean }> {
  const t0 = Date.now();
  const country = o.country ?? "us";
  const store = o.store ?? (await resolveApp(input, country));
  if (!store) throw new Error(`No encontré «${input}» en la App Store (${country}).`);
  const bad = matchesExpectation(store, o.expect);
  if (bad) throw new Error(`La app no coincide con la semilla: ${bad}.`);
  const urls = (store.screenshotUrls ?? []).slice(0, o.maxScreens ?? 8);
  if (!urls.length) throw new Error(`${store.trackName} no tiene capturas de iPhone en la App Store (${country}).`);

  // id estable; si el nombre choca con otra app, se le suma el id de la tienda
  let id = o.id ?? `app:${appSlug(store.trackName)}`;
  const clash = appsDb().prepare("SELECT store_id FROM apps WHERE id = ?").get(id) as { store_id: number } | undefined;
  if (clash && clash.store_id !== store.trackId) id = `${id}-${store.trackId}`;
  const slug = id.replace(/^app:/, "");

  const files = [];
  for (let i = 0; i < urls.length; i++) files.push(await ensureScreenFiles(slug, i, urls[i]));
  const { screens, ocr } = await measureShots(id, files.map((f, i) => ({ ...f, url: urls[i] })));

  const rec: AppRecord = {
    id,
    storeId: store.trackId,
    name: store.trackName,
    developer: store.artistName,
    genre: store.primaryGenreName,
    genres: store.genres ?? [store.primaryGenreName],
    url: store.trackViewUrl.split("?")[0],
    description: (store.description ?? "").slice(0, 2000),
    rating: store.averageUserRating,
    ratingCount: store.userRatingCount,
    iconUrl: store.artworkUrl512,
    country,
    capturedAt: new Date().toISOString(),
    tags: o.tags ?? [],
    screens,
  };
  saveApp(rec);
  return { app: getApp(id)!, ms: Date.now() - t0, ocr: !!ocr };
}
