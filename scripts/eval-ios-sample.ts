// Muestras a ciegas para las puertas de calidad de iOS (enmarcado, elevación, tipo de pantalla).
// pnpm tsx scripts/eval-ios-sample.ts <dir-de-hojas> — escribe research/eval/ios-sample.json con
// { ref_id, set } (set = ajuste | holdout, por APP: una app nunca cae en los dos) y hojas HTML de
// 12 capturas numeradas SIN la predicción. Las etiquetas van en research/eval/ios-labels-<set>.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { allApps } from "../src/apps/db.js";

let seed = 41;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const apps = allApps().filter((a) => a.screens.length).sort((a, b) => a.id.localeCompare(b.id));
const shuffled = apps.map((a) => ({ a, r: rand() })).sort((x, y) => x.r - y.r).map((x) => x.a);
// 55 % de las apps para ajustar, 45 % para el holdout
const cut = Math.round(shuffled.length * 0.55);
const sets = { ajuste: shuffled.slice(0, cut), holdout: shuffled.slice(cut) };
const out: Array<{ ref_id: string; set: string; thumb: string }> = [];
for (const [set, list] of Object.entries(sets)) {
  // dos capturas por app al azar (todas las capturas, también las promo: el enmarcado se evalúa sobre todo)
  for (const a of list) for (const s of a.screens.map((s) => ({ s, r: rand() })).sort((x, y) => x.r - y.r).slice(0, 2)) if (s.s.thumb) out.push({ ref_id: s.s.id, set, thumb: s.s.thumb });
}
const dir = process.argv[2];
writeFileSync("research/eval/ios-sample.json", JSON.stringify(out.map(({ ref_id, set }) => ({ ref_id, set })), null, 1));
if (dir) {
  mkdirSync(dir, { recursive: true });
  for (const set of ["ajuste", "holdout"]) {
    const xs = out.filter((x) => x.set === set);
    for (let i = 0; i < xs.length; i += 12) {
      const cells = xs.slice(i, i + 12).map((x, k) => `<figure style="margin:0;background:#fff"><figcaption style="font:bold 20px sans-serif;background:#000;color:#ff0;padding:2px 6px">${set[0]}${i + k}</figcaption><img src="file://${x.thumb}" style="width:100%;display:block"></figure>`).join("");
      writeFileSync(`${dir}/${set}-${String(i / 12).padStart(2, "0")}.html`, `<body style="margin:0;background:#777;display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:6px;width:1500px">${cells}</body>`);
    }
  }
}
console.log(`${out.length} capturas (${out.filter((x) => x.set === "ajuste").length} ajuste · ${out.filter((x) => x.set === "holdout").length} holdout) de ${apps.length} apps`);
