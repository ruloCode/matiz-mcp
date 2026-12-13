// Contratos de las apps de iOS: tienda, enmarcado, medida, tipo de pantalla, resumen, búsqueda.
// Imágenes sintéticas (nada de capturas de terceros en el repo) y respuestas de la API simuladas.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { useMemoryDb } from "../src/db.js";
import { appSlug, countryFrom, lookupApp, screenshotUrl, storeIdFrom } from "../src/apps/store.js";
import { detectFrame, measureScreen, type Img } from "../src/apps/analyze.js";
import { classifyScreen } from "../src/apps/screen-type.js";
import { recurring, summarizeApp } from "../src/apps/aggregate.js";
import { saveApp, getApp } from "../src/apps/db.js";
import { matchScreenStyle, screenTypeFromQuery, searchAppScreens, appIndustries } from "../src/apps/find.js";
import { appSimilarity } from "../src/apps/present.js";
import type { AppRecord, AppScreen, OcrLine, ScreenMeasure } from "../src/apps/types.js";

// ------------------------------------------------------------------ imágenes sintéticas
type RGB = [number, number, number];
function canvas(w: number, h: number, bg: RGB): Img {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...bg, 255], i * 4);
  return { w, h, data };
}
function rect(img: Img, x0: number, y0: number, w: number, h: number, c: RGB) {
  for (let y = Math.max(0, y0); y < Math.min(img.h, y0 + h); y++)
    for (let x = Math.max(0, x0); x < Math.min(img.w, x0 + w); x++) img.data.set([...c, 255], (y * img.w + x) * 4);
}
const line = (t: string, x: number, y: number, w = 0.3, h = 0.02): OcrLine => ({ t, x, y, w, h, c: 1 });

test("tienda: id, país, slug y tamaño de la CDN salen de la URL", () => {
  assert.equal(storeIdFrom("https://apps.apple.com/us/app/things-3/id904237743"), 904237743);
  assert.equal(storeIdFrom("904237743"), 904237743);
  assert.equal(storeIdFrom("Things 3"), undefined);
  assert.equal(countryFrom("https://apps.apple.com/co/app/nequi/id1075378688"), "co");
  assert.equal(screenshotUrl("https://is1-ssl.mzstatic.com/image/thumb/a/b/iPhone_1.png/392x696bb.jpg", 886), "https://is1-ssl.mzstatic.com/image/thumb/a/b/iPhone_1.png/886x0w.jpg");
  assert.equal(appSlug("Headspace: Sleep & Meditation"), "headspace");
});

test("tienda: lookup usa la respuesta de Apple y reintenta un error del servidor", async () => {
  let calls = 0;
  const fake = (async () => {
    calls++;
    if (calls === 1) return new Response("", { status: 500 });
    return new Response(JSON.stringify({ resultCount: 1, results: [{ trackId: 1, trackName: "Demo", artistName: "Dev", primaryGenreName: "Productivity", trackViewUrl: "https://apps.apple.com/us/app/demo/id1" }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const app = await lookupApp(1, "us", fake);
  assert.equal(app?.trackName, "Demo");
  assert.equal(calls, 2);
});

test("enmarcado: con el reloj arriba a la izquierda es la interfaz cruda", () => {
  const img = canvas(120, 260, [255, 255, 255]);
  const f = detectFrame(img, [line("9:41", 0.08, 0.02, 0.1, 0.02), line("Inbox", 0.05, 0.1)]);
  assert.equal(f.framing, "raw");
  assert.deepEqual(f.screen, { x: 0, y: 0, w: 1, h: 1 });
});

test("enmarcado: un teléfono claro sobre fondo de color con titular arriba es 'framed'", () => {
  const img = canvas(300, 600, [233, 220, 200]);
  rect(img, 45, 140, 210, 440, [255, 255, 255]);
  for (let i = 0; i < 6; i++) rect(img, 65, 200 + i * 50, 150, 10, [30, 30, 30]);
  const ocr = [line("Plan your week", 0.2, 0.06, 0.6, 0.04), line("9:41", 0.2, 0.245, 0.08, 0.015)];
  const f = detectFrame(img, ocr);
  assert.equal(f.framing, "framed", f.notes.join("; "));
  assert.ok(f.screen && f.screen.x > 0.1 && f.screen.x < 0.2 && f.screen.w > 0.6 && f.screen.w < 0.75, JSON.stringify(f.screen));
});

test("enmarcado: un montaje de ruido sin teléfono es 'promo'", () => {
  const img = canvas(200, 420, [0, 0, 0]);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) img.data.set([(x * 7 + y * 3) % 256, (x * 13) % 256, (y * 11) % 256, 255], (y * img.w + x) * 4);
  assert.equal(detectFrame(img, []).framing, "promo");
});

test("medida: pantalla clara y sobria = tema light, fondo blanco, limpia", () => {
  const img = canvas(200, 430, [255, 255, 255]);
  const ocr: OcrLine[] = [];
  for (let i = 0; i < 6; i++) {
    rect(img, 16, 60 + i * 50, 120, 9, [20, 20, 20]);
    ocr.push(line(`Fila ${i}`, 16 / 200, (60 + i * 50) / 430, 120 / 200, 9 / 430));
  }
  const f = detectFrame(img, [line("9:41", 0.08, 0.01, 0.1, 0.02), ...ocr]);
  const m = measureScreen(img, f, ocr);
  assert.equal(m.theme, "light");
  assert.equal(m.palette?.background, "#FFFFFF");
  assert.equal(m.metrics?.clean, true);
  assert.equal(m.metrics?.photo_share, 0);
});

test("medida: pantalla oscura = tema dark", () => {
  const img = canvas(200, 430, [12, 12, 14]);
  rect(img, 16, 80, 140, 10, [235, 235, 235]);
  const f = detectFrame(img, [line("9:41", 0.08, 0.01, 0.1, 0.02)]);
  assert.equal(measureScreen(img, f, []).theme, "dark");
});

test("tipo de pantalla: paywall pide precio Y suscripción; sin texto no se adivina", () => {
  const pw = classifyScreen(["Unlock Premium", "Start your free trial", "$9.99 / month", "Restore purchases"]);
  assert.equal(pw.type, "paywall");
  assert.ok(pw.reasons.length >= 2);
  assert.notEqual(classifyScreen(["Premium"]).type, "paywall");
  assert.equal(classifyScreen([]).type, "other");
  assert.equal(classifyScreen(["Settings", "Notifications", "Privacy", "Appearance", "Language", "Sign out"]).type, "settings");
  assert.equal(classifyScreen(["Sign in", "Email", "Password", "Forgot password?", "Continue with Apple"]).type, "auth");
});

test("resumen: el acento de una sola pantalla no cuenta; el que se repite sí", () => {
  assert.equal(recurring(["#FF0000", undefined, "#00FF00"], 2), undefined);
  assert.equal(recurring(["#FF0000", "#FE0101", "#00FF00"], 2), "#FF0000");
});

// ------------------------------------------------------------------ corpus de apps
function measure(p: Partial<ScreenMeasure>): ScreenMeasure {
  return {
    framing: "raw", imageWidth: 600, imageHeight: 1300, theme: "light", ocr: true,
    palette: { background: "#FFFFFF", surface: "#F2F2F7", text: "#111111", accent: "#0A84FF", swatches: [], contrast: {} },
    metrics: { neutral_share: 0.95, distinct_colors: 3, whitespace: 0.7, photo_share: 0, clean: true },
    elevation: { cards: 3, shadow: 3, border: 0, flat: 0, style: "shadow", spread: 6 },
    radius: 14,
    ...p,
  };
}
function app(id: string, name: string, genre: string, screens: Array<Partial<ScreenMeasure>>): AppRecord {
  return {
    id: `app:${id}`, storeId: id.length, name, developer: "Dev", genre, genres: [genre], url: `https://apps.apple.com/us/app/${id}/id${id.length}`,
    description: `${name} app`, country: "us", capturedAt: "2026-12-13T00:00:00Z", tags: [],
    screens: screens.map((m, idx): AppScreen => ({ id: `app:${id}#${idx}`, appId: `app:${id}`, idx, imageUrl: `https://cdn.example/${id}/${idx}.png/392x696bb.jpg`, measure: measure(m) })),
  };
}

before(() => {
  useMemoryDb();
  saveApp(app("calmo", "Calmo", "Health & Fitness", [
    { screenType: "paywall", text: ["Start your free trial", "$59.99 / year"], theme: "dark", palette: { background: "#0B0B0F", text: "#FFFFFF", accent: "#7C5CFF", swatches: [], contrast: {} } },
    { screenType: "home", text: ["Good morning", "Today"], theme: "dark", palette: { background: "#0B0B0F", text: "#FFFFFF", accent: "#7C5CFF", swatches: [], contrast: {} } },
    { framing: "promo", palette: undefined, metrics: undefined },
  ]));
  saveApp(app("lista", "Lista", "Productivity", [
    { screenType: "list", text: ["Inbox", "Today", "Upcoming"], elevation: { cards: 0, shadow: 0, border: 4, flat: 0, style: "border" } },
    { screenType: "settings", text: ["Settings", "Notifications"], elevation: { cards: 0, shadow: 0, border: 4, flat: 0, style: "border" } },
    { screenType: "paywall", text: ["Upgrade to Pro", "$4.99 / month"] },
  ]));
});

test("corpus de apps: se guarda, se lee y se resume sin las promo", () => {
  const a = getApp("app:calmo")!;
  assert.equal(a.screens.length, 3);
  assert.equal(a.summary.measured, 2);
  assert.equal(a.summary.theme, "dark");
  assert.equal(a.summary.palette.accent, "#7C5CFF");
  assert.deepEqual(appIndustries(a), ["health"]);
  assert.equal(summarizeApp(a.screens).screen_types.paywall, 1);
});

test("búsqueda de apps: tipo y tema salen de la consulta; máx. 2 pantallas por app", () => {
  const r = searchAppScreens({ query: "paywall oscuro" });
  assert.equal(r.hits[0].refId, "app:calmo#0");
  assert.equal((r.understood.screen_type as { value: string }).value, "paywall");
  assert.equal((r.understood.theme as { value: string }).value, "dark");
  const all = searchAppScreens({ query: "app", limit: 30 });
  const per = new Map<string, number>();
  for (const h of all.hits) per.set(h.app.id, (per.get(h.app.id) ?? 0) + 1);
  assert.ok([...per.values()].every((n) => n <= 2));
});

test("búsqueda de apps: el filtro de estilo duro deja fuera lo que no cumple y dice qué no se mide", () => {
  const r = searchAppScreens({ query: "pantalla", style: { clean: true }, limit: 30 });
  assert.ok(r.hits.length > 0 && r.hits.every((h) => h.screen.measure.metrics?.clean === true));
  // la elevación de apps no pasó su puerta: el filtro de sombras se reporta como no medido
  const sh = searchAppScreens({ query: "pantalla", style: { shadows: "none" } });
  assert.ok((sh.understood.not_measured_in_apps as string[]).some((x) => x.startsWith("sombras")));
  const t = searchAppScreens({ query: "settings", style: { pairing: "serif" } });
  assert.ok((t.understood.not_measured_in_apps as string[]).some((x) => x.startsWith("tipografía")));
});

test("consulta → tipo de pantalla (es/en) y estilo de una pantalla", () => {
  assert.equal(screenTypeFromQuery("pantalla de ajustes limpia"), "settings");
  assert.equal(screenTypeFromQuery("onboarding with soft shadows"), "onboarding");
  assert.equal(screenTypeFromQuery("algo bonito"), undefined);
  const s = getApp("app:calmo")!.screens[0];
  assert.deepEqual(matchScreenStyle(s, { clean: true }).misses, []);
  assert.equal(matchScreenStyle(s, { clean: false }).misses.length, 1);
  assert.equal(matchScreenStyle(s, { shadows: "none" }).misses.length, 0);
  assert.ok(matchScreenStyle(s, { shadows: "none" }).unmeasured[0].startsWith("sombras"));
});

test("parecido entre apps: misma app = 1 en tema; distinta categoría no suma", () => {
  const a = getApp("app:calmo")!;
  const b = getApp("app:lista")!;
  const sim = appSimilarity(a, b);
  assert.equal(sim.parts.theme, 0);
  assert.equal(sim.parts.category, 0);
  assert.ok(appSimilarity(a, a).score > sim.score);
});
