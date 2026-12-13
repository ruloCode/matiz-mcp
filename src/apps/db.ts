// Apps de iOS en el corpus local: tablas aditivas junto a las de sitios (corpus.db).
import { openDb } from "../db.js";
import { ELEVATION_PUBLISHED } from "./types.js";
import { nameColor, parseColor } from "../analysis/color.js";
import { SCREEN_SYNONYMS } from "./screen-type.js";
import { summarizeApp } from "./aggregate.js";
import type { AppRecord, AppScreen } from "./types.js";

let readyFor: ReturnType<typeof openDb> | undefined;

export function appsDb() {
  const d = openDb();
  if (readyFor === d) return d;
  d.exec(`
    CREATE TABLE IF NOT EXISTS apps (
      id TEXT PRIMARY KEY,
      store_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      developer TEXT,
      genre TEXT,
      url TEXT NOT NULL,
      captured_at TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS apps_store ON apps(store_id);
    CREATE TABLE IF NOT EXISTS app_screens (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      idx INTEGER NOT NULL,
      framing TEXT NOT NULL,
      screen_type TEXT,
      theme TEXT,
      clean INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL,
      image_url TEXT NOT NULL,
      shot TEXT,
      thumb TEXT
    );
    CREATE INDEX IF NOT EXISTS app_screens_type ON app_screens(screen_type);
  `);
  readyFor = d;
  return d;
}

const family = (hex?: string) => {
  const c = hex ? parseColor(hex) : null;
  return c ? nameColor(c) : undefined;
};

export function screenTags(s: AppScreen): string {
  const m = s.measure;
  const t = m.screenType && m.screenType !== "other" ? [m.screenType, ...SCREEN_SYNONYMS[m.screenType]] : [];
  const acc = family(m.palette?.accent);
  return [
    "ios iphone app móvil mobile",
    ...t,
    m.theme === "dark" ? "dark oscuro" : m.theme === "light" ? "light claro" : "",
    acc && !acc.neutral ? `${acc.family} ${acc.en} ${acc.es} accent acento` : "",
    m.metrics?.clean ? "clean limpio limpia minimal minimalista" : "",
    ELEVATION_PUBLISHED && m.elevation?.style === "shadow" ? "shadow shadows sombras sombra elevation tarjetas cards" : "",
    ELEVATION_PUBLISHED && m.elevation?.style === "border" ? "border bordes hairline separadores" : "",
    ELEVATION_PUBLISHED && m.elevation?.style === "flat" ? "flat plano" : "",
    (m.metrics?.photo_share ?? 0) > 0.3 ? "photos fotos imágenes" : "",
    m.framing,
  ].join(" ");
}

export function saveApp(rec: AppRecord) {
  const d = appsDb();
  d.exec("BEGIN");
  try {
    d.prepare("DELETE FROM refs_fts WHERE ref_id = ? OR ref_id LIKE ?").run(rec.id, `${rec.id}#%`);
    d.prepare("DELETE FROM app_screens WHERE app_id = ?").run(rec.id);
    const { screens, ...meta } = rec;
    const summary = summarizeApp(screens);
    d.prepare(
      `INSERT INTO apps (id, store_id, name, developer, genre, url, captured_at, tags, data) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET store_id=excluded.store_id, name=excluded.name, developer=excluded.developer,
         genre=excluded.genre, url=excluded.url, captured_at=excluded.captured_at, tags=excluded.tags, data=excluded.data`,
    ).run(rec.id, rec.storeId, rec.name, rec.developer, rec.genre, rec.url, rec.capturedAt, JSON.stringify(rec.tags), JSON.stringify({ ...meta, summary }));
    const ins = d.prepare(
      "INSERT INTO app_screens (id, app_id, idx, framing, screen_type, theme, clean, data, image_url, shot, thumb) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    );
    const fts = d.prepare("INSERT INTO refs_fts (ref_id, kind, name, heading, body, tags) VALUES (?,?,?,?,?,?)");
    const appTags = [rec.genre, ...rec.genres, ...rec.tags, "ios iphone app", summary.theme ?? "", summary.clean_share && summary.clean_share >= 0.5 ? "clean limpio" : ""].join(" ");
    fts.run(rec.id, "app", `${rec.name} ${rec.developer}`, rec.genre, rec.description.slice(0, 800), appTags);
    for (const s of screens) {
      const m = s.measure;
      ins.run(s.id, rec.id, s.idx, m.framing, m.screenType ?? null, m.theme ?? null, m.metrics?.clean ? 1 : 0, JSON.stringify(m), s.imageUrl, s.shot ?? null, s.thumb ?? null);
      if (m.framing === "promo") continue;
      fts.run(s.id, "app-screen", rec.name, [m.screenType, m.caption].filter(Boolean).join(" · "), (m.text ?? []).join(" ").slice(0, 1500), `${screenTags(s)} ${rec.genre} ${rec.genres.join(" ")}`);
    }
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

interface AppRow {
  id: string;
  store_id: number;
  name: string;
  developer: string;
  genre: string;
  url: string;
  captured_at: string;
  tags: string;
  data: string;
}
interface ScreenRow {
  id: string;
  app_id: string;
  idx: number;
  framing: string;
  screen_type: string | null;
  theme: string | null;
  clean: number;
  data: string;
  image_url: string;
  shot: string | null;
  thumb: string | null;
}

export type StoredApp = AppRecord & { summary: ReturnType<typeof summarizeApp> };

function rowToScreen(r: ScreenRow): AppScreen {
  return { id: r.id, appId: r.app_id, idx: r.idx, imageUrl: r.image_url, shot: r.shot ?? undefined, thumb: r.thumb ?? undefined, measure: JSON.parse(r.data) };
}

function rowToApp(r: AppRow, screens: AppScreen[]): StoredApp {
  const data = JSON.parse(r.data);
  return { ...data, id: r.id, storeId: r.store_id, name: r.name, developer: r.developer, genre: r.genre, url: r.url, capturedAt: r.captured_at, tags: JSON.parse(r.tags), screens };
}

export function getApp(idOrName: string): StoredApp | undefined {
  const d = appsDb();
  const id = idOrName.split("#")[0];
  const r = (d.prepare("SELECT * FROM apps WHERE id = ?").get(id.startsWith("app:") ? id : `app:${id}`) ??
    d.prepare("SELECT * FROM apps WHERE lower(name) = lower(?) OR store_id = ? LIMIT 1").get(id.replace(/^app:/, ""), Number(id.replace(/\D/g, "")) || -1)) as AppRow | undefined;
  if (!r) return undefined;
  const screens = (d.prepare("SELECT * FROM app_screens WHERE app_id = ? ORDER BY idx").all(r.id) as unknown as ScreenRow[]).map(rowToScreen);
  return rowToApp(r, screens);
}

export function allApps(): StoredApp[] {
  const d = appsDb();
  const rows = d.prepare("SELECT * FROM apps ORDER BY name").all() as unknown as AppRow[];
  const screens = d.prepare("SELECT * FROM app_screens ORDER BY app_id, idx").all() as unknown as ScreenRow[];
  const by = new Map<string, AppScreen[]>();
  for (const s of screens) by.set(s.app_id, [...(by.get(s.app_id) ?? []), rowToScreen(s)]);
  return rows.map((r) => rowToApp(r, by.get(r.id) ?? []));
}

export function appCount(): number {
  return (appsDb().prepare("SELECT count(*) AS n FROM apps").get() as { n: number }).n;
}

export function setScreenFiles(id: string, shot: string, thumb: string) {
  appsDb().prepare("UPDATE app_screens SET shot = ?, thumb = ? WHERE id = ?").run(shot, thumb, id);
}
