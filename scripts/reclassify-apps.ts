// pnpm reclassify:apps — vuelve a clasificar el tipo de cada pantalla de app con las reglas ACTUALES,
// desde el texto ya reconocido (sin bajar ni medir de nuevo). Re-guarda cada app (resumen + índice).
import { allApps, saveApp } from "../src/apps/db.js";
import { classifyScreen } from "../src/apps/screen-type.js";

let changed = 0;
let n = 0;
for (const app of allApps()) {
  const { summary: _s, ...rec } = app;
  for (const s of rec.screens) {
    const m = s.measure;
    if (m.framing === "promo" || !m.ocr || !m.text) continue;
    n++;
    const st = classifyScreen(m.text, m.metrics);
    if (st.type !== m.screenType) changed++;
    m.screenType = st.type;
    m.confidence = st.confidence;
    m.reasons = st.reasons;
  }
  saveApp(rec);
}
console.log(`${n} pantallas re-clasificadas, ${changed} cambiaron de tipo`);
