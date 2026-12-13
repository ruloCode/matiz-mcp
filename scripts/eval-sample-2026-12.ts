// Set de AJUSTE nuevo (2026-12): el anterior quedó inservible (sus 158 sitios se recapturaron
// después de etiquetar; ver stale-sites.json). Secciones de marcas que NO están en el holdout,
// estratificadas por tipo predicho y con más páginas de blog/precios/changelog (donde viven blog y
// comparison, los dos tipos con recall 0). Las hojas para etiquetar NO muestran la predicción.
// pnpm tsx scripts/eval-sample-2026-12.ts <dir-de-hojas>
import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { allSites, getSite } from "../src/db.js";
import { readFileSync } from "node:fs";

const holdout = JSON.parse(readFileSync("research/eval/holdout-sample.json", "utf8")) as Array<{ ref_id: string }>;
const holdoutHosts = new Set(holdout.map((h) => getSite(h.ref_id.split("#")[0])?.host).filter(Boolean));
let seed = 2026;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
type Item = { ref_id: string; thumb: string; predicted: string; page: string };
const pool = new Map<string, Item[]>();
const special: Item[] = [];
for (const s of allSites()) {
  if ((s.viewport ?? "desktop") !== "desktop" || holdoutHosts.has(s.host)) continue;
  for (const sec of s.dna.sections) {
    if (!sec.thumb || !existsSync(sec.thumb)) continue;
    const it = { ref_id: `${s.id}#${sec.idx}`, thumb: sec.thumb, predicted: sec.type, page: s.page ?? "home" };
    (pool.get(sec.type) ?? pool.set(sec.type, []).get(sec.type)!).push(it);
    if (["blog", "pricing", "changelog"].includes(it.page) && !["navbar", "footer", "banner"].includes(sec.type)) special.push(it);
  }
}
const pick = <T,>(xs: T[], n: number) => xs.map((x) => ({ x, r: rand() })).sort((a, b) => a.r - b.r).slice(0, n).map((y) => y.x);
const out = new Map<string, Item>();
for (const [type, items] of pool) for (const it of pick(items, type === "content" ? 14 : 4)) out.set(it.ref_id, it);
for (const it of pick(special, 160 - out.size)) out.set(it.ref_id, it);
const list = [...out.values()].sort(() => rand() - 0.5);
writeFileSync("research/eval/sample-2026-12.json", JSON.stringify(list.map(({ ref_id, predicted }) => ({ ref_id, predicted })), null, 1));
const dir = process.argv[2];
if (dir) {
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < list.length; i += 12) {
    const cells = list.slice(i, i + 12).map((it, k) => `<figure style="margin:0;background:#fff;border:1px solid #999"><figcaption style="font:bold 22px sans-serif;background:#000;color:#ff0;padding:2px 6px">${i + k}</figcaption><img src="file://${it.thumb}" style="width:100%;display:block;max-height:420px;object-fit:contain;object-position:top"></figure>`).join("");
    writeFileSync(`${dir}/sheet-${String(i / 12).padStart(2, "0")}.html`, `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:6px;width:1800px">${cells}</body>`);
  }
}
console.log(`${list.length} secciones · fuera del holdout: ${holdoutHosts.size} marcas excluidas`);
