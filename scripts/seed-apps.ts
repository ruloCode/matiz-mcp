// pnpm seed:apps [--force] [--only=<categoría>] — captura las apps de data/seed-apps.json.
// Cada entrada está verificada a mano (nombre y desarrollador): si la App Store devuelve otra app,
// no se captura y queda en ~/.matiz/seed-apps-failures.json con el motivo.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOME } from "../src/db.js";
import { captureApp } from "../src/apps/capture.js";
import { appsDb } from "../src/apps/db.js";
import { closeDecoder } from "../src/apps/pixels.js";
import { closeBrowser } from "../src/capture/capture.js";
import { lookupApps } from "../src/apps/store.js";

interface Seed {
  name: string;
  store_id: number;
  developer: string;
  category: string;
  tags?: string[];
}
const seeds = JSON.parse(readFileSync("data/seed-apps.json", "utf8")) as Seed[];
const force = process.argv.includes("--force");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const have = new Set((appsDb().prepare("SELECT store_id FROM apps").all() as Array<{ store_id: number }>).map((r) => r.store_id));
const failures: Array<{ name: string; store_id: number; error: string }> = [];
let ok = 0;
const t0 = Date.now();
const todo = seeds.filter((s) => (!only || s.category === only) && (force || !have.has(s.store_id)));
// una consulta a Apple por cada 50 apps, no una por app
const store = await lookupApps(todo.map((s) => s.store_id));
for (const s of todo) {
  try {
    const found = store.get(s.store_id);
    if (!found) throw new Error("la App Store ya no tiene esta app (o no en la tienda us)");
    const r = await captureApp(String(s.store_id), { store: found, expect: { developer: s.developer }, tags: [s.category, "seed", ...(s.tags ?? [])] });
    ok++;
    const sum = r.app.summary;
    console.log(`✓ ${s.name.padEnd(22)} ${(r.ms / 1000).toFixed(1)}s · ${sum.measured}/${sum.total} medidas · ${sum.theme ?? "?"} · ${sum.elevation ?? "—"} · ${Object.entries(sum.screen_types).map(([k, v]) => `${k}:${v}`).join(" ")}`);
  } catch (e) {
    const error = (e as Error).message.split("\n")[0];
    failures.push({ name: s.name, store_id: s.store_id, error });
    console.log(`✗ ${s.name}: ${error}`);
  }
}
await closeDecoder();
await closeBrowser();
writeFileSync(join(HOME, "seed-apps-failures.json"), JSON.stringify(failures, null, 1));
console.log(`\n${ok} apps capturadas, ${failures.length} fallas en ${((Date.now() - t0) / 60000).toFixed(1)} min`);
