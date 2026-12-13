// pnpm remeasure:apps [--only=<id>] — vuelve a medir cada app desde sus capturas locales (OCR +
// enmarcado + medida + tipo) con el análisis ACTUAL. Lo que no esté en disco se baja de la CDN.
import { allApps, saveApp } from "../src/apps/db.js";
import { ensureScreenFiles, measureShots } from "../src/apps/capture.js";
import { closeDecoder } from "../src/apps/pixels.js";
import { closeBrowser } from "../src/capture/capture.js";

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
let n = 0;
const t0 = Date.now();
for (const app of allApps()) {
  if (only && app.id !== only) continue;
  const slug = app.id.replace(/^app:/, "");
  const files = [];
  for (const s of app.screens) files.push({ ...(await ensureScreenFiles(slug, s.idx, s.imageUrl)), url: s.imageUrl });
  const { screens } = await measureShots(app.id, files);
  const { summary: _s, ...rec } = app;
  saveApp({ ...rec, screens });
  n++;
  const m = screens.filter((s) => s.measure.framing !== "promo").length;
  console.log(`${app.name.padEnd(28)} ${m}/${screens.length} medidas`);
}
await closeDecoder();
await closeBrowser();
console.log(`${n} apps re-medidas en ${((Date.now() - t0) / 60000).toFixed(1)} min`);
