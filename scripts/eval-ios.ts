// pnpm eval:ios [ajuste|holdout] — exactitud de las medidas de iOS contra etiquetas a ciegas
// (research/eval/ios-labels-<set>.json: { ref_id, framing, type?, elevation? }).
// Puertas de design.md: enmarcado ≥ 85 %, elevación ≥ 80 % (si no, la elevación no se publica).
import { readFileSync, writeFileSync } from "node:fs";
import { allApps } from "../src/apps/db.js";

type Label = { ref_id: string; framing: string; type?: string | null; elevation?: string | null; note?: string };
const set = process.argv[2] === "holdout" ? "holdout" : "ajuste";
const labels = JSON.parse(readFileSync(`research/eval/ios-labels-${set}.json`, "utf8")) as Label[];
const screens = new Map(allApps().flatMap((a) => a.screens.map((s) => [s.id, s] as const)));

function score(name: string, rows: Array<{ gold: string; pred: string }>) {
  const n = rows.length;
  const ok = rows.filter((r) => r.gold === r.pred).length;
  const conf = new Map<string, number>();
  for (const r of rows) if (r.gold !== r.pred) conf.set(`${r.gold} → ${r.pred}`, (conf.get(`${r.gold} → ${r.pred}`) ?? 0) + 1);
  const types = [...new Set(rows.flatMap((r) => [r.gold, r.pred]))].sort();
  const per = types.map((t) => {
    const tp = rows.filter((r) => r.gold === t && r.pred === t).length;
    const g = rows.filter((r) => r.gold === t).length;
    const p = rows.filter((r) => r.pred === t).length;
    return { type: t, gold: g, predicted: p, precision: p ? +(tp / p).toFixed(2) : null, recall: g ? +(tp / g).toFixed(2) : null };
  });
  console.log(`${name}: ${ok}/${n} = ${n ? ((ok / n) * 100).toFixed(1) : "—"}%`);
  for (const x of per) console.log(`   ${x.type.padEnd(12)} gold ${String(x.gold).padStart(3)} pred ${String(x.predicted).padStart(3)}  P ${x.precision ?? "—"}  R ${x.recall ?? "—"}`);
  if (conf.size) console.log("   confusiones:", [...conf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} (${v})`).join(" · "));
  return { n, accuracy: n ? +(ok / n).toFixed(3) : null, per_type: per, top_confusions: [...conf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => ({ confusion: k, n: v })) };
}

const fr: Array<{ gold: string; pred: string }> = [];
const ty: Array<{ gold: string; pred: string }> = [];
const el: Array<{ gold: string; pred: string }> = [];
let missing = 0;
for (const l of labels) {
  const s = screens.get(l.ref_id);
  if (!s) {
    missing++;
    continue;
  }
  const m = s.measure;
  fr.push({ gold: l.framing, pred: m.framing });
  // tipo y elevación se evalúan solo donde las dos partes ven una pantalla de interfaz
  if (l.framing !== "promo" && m.framing !== "promo") {
    if (l.type) ty.push({ gold: l.type, pred: m.screenType ?? "other" });
    if (l.elevation) el.push({ gold: l.elevation, pred: m.elevation?.style ?? "none" });
  }
}
console.log(`[ios ${set}] ${labels.length} etiquetas, ${missing} sin pantalla en el corpus`);
const report = { set, date: new Date().toISOString().slice(0, 10), framing: score("enmarcado", fr), screen_type: score("tipo de pantalla", ty), elevation: score("elevación", el) };
writeFileSync(`research/eval/report-ios-${set}.json`, JSON.stringify(report, null, 1));
