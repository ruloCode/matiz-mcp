// Industria curada por marca (2026-12-13): reemplaza la inferida por palabras clave, que fallaba
// (calendly y squarespace salían "ai + fintech"; 1password y mixpanel, "ai"). Actualiza la semilla
// y el corpus local (todas las páginas de cada marca) sin recapturar.
// pnpm tsx scripts/apply-industries.ts
import { readFileSync, writeFileSync } from "node:fs";
import { allSites, hostOf, saveSite } from "../src/db.js";

export const CURATED_INDUSTRY: Record<string, string[]> = {
  "evenrealities.com": ["hardware"], "mentraglass.com": ["hardware"], "cluely.com": ["ai", "productivity"],
  "omi.me": ["hardware", "ai"], "brilliant.xyz": ["hardware"], "tekerapp.com": ["health"], "xero.com": ["fintech"],
  "phantom.com": ["fintech"], "clickup.com": ["productivity"], "mural.co": ["productivity", "design"],
  "gofundme.com": ["nonprofit"], "dovetail.com": ["design"], "sequencehq.com": ["fintech"], "calendly.com": ["productivity"],
  "tines.com": ["security"], "wellfound.com": ["hr"], "oku.club": ["social", "media"], "pampam.city": ["travel"],
  "webflow.com": ["website-builder", "design"], "honeybook.com": ["productivity"], "incident.io": ["devtools"],
  "structured.app": ["productivity"], "givingli.com": ["ecommerce"], "current.com": ["fintech"], "sprig.com": ["marketing"],
  "titan.com": ["fintech"], "teachable.com": ["education"], "cakeequity.com": ["fintech"], "beside.com": ["ai"],
  "trawelt.com": ["travel"], "retool.com": ["devtools"], "amplemarket.com": ["marketing"], "monday.com": ["productivity"],
  "patreon.com": ["media"], "maximatherapy.com": ["health"], "squarespace.com": ["website-builder"], "grain.com": ["productivity"],
  "assemblycoffee.co.uk": ["food", "ecommerce"], "dub.co": ["marketing"], "fruitful.com": ["fintech"], "jasper.ai": ["ai", "marketing"],
  "featurebase.app": ["productivity"], "base44.com": ["ai", "devtools"], "atlassian.com": ["productivity", "devtools"],
  "shuttle.zip": ["productivity"], "vizcom.com": ["design"], "mixpanel.com": ["marketing"], "app.uniswap.org": ["fintech"],
  "laravel.com": ["devtools"], "shopify.com": ["ecommerce"], "squareup.com": ["fintech"], "dropbox.com": ["productivity"],
  "merchants.doordash.com": ["food"], "maze.co": ["design"], "hex.tech": ["devtools"], "aboard.com": ["agency", "ai"],
  "deel.com": ["hr"], "oysterhr.com": ["hr"], "1password.com": ["security"], "customer.io": ["marketing"],
  "robot.com": ["hardware"], "sanalabs.com": ["ai"], "raggededge.com": ["agency"], "passionfroot.me": ["marketing"],
  "theleap.co": ["ecommerce"], "base.org": ["fintech"], "incommonwith.com": ["ecommerce"], "paraform.com": ["hr"],
  "miro.com": ["productivity", "design"], "charma.io": ["ecommerce"], "paypal.com": ["fintech"], "refero.design": ["design"],
  "mobbin.com": ["design"], "klarna.com": ["fintech"],
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = "data/seed-sites.json";
  const seed = JSON.parse(readFileSync(path, "utf8")) as { note: string; sites: Array<{ url: string; industry?: string[]; tags?: string[] }> };
  let seedChanged = 0;
  for (const s of seed.sites) {
    const ind = CURATED_INDUSTRY[hostOf(s.url)];
    if (!ind || (s.tags ?? []).includes("curated")) continue;
    s.industry = ind;
    s.tags = [...new Set([...(s.tags ?? []), "curated-industry"])];
    seedChanged++;
  }
  writeFileSync(path, JSON.stringify(seed, null, 1) + "\n");
  let records = 0;
  const hosts = new Set<string>();
  for (const site of allSites()) {
    const ind = CURATED_INDUSTRY[site.host ?? hostOf(site.url)];
    if (!ind || site.tags.includes("curated")) continue;
    site.industry = ind;
    site.dna.industry = ind;
    site.tags = [...new Set([...site.tags, "curated-industry"])];
    saveSite(site);
    records++;
    hosts.add(site.host!);
  }
  const missing = Object.keys(CURATED_INDUSTRY).filter((h) => !hosts.has(h));
  console.log(`semilla: ${seedChanged} entradas · corpus: ${records} registros de ${hosts.size} marcas${missing.length ? ` · sin registros: ${missing.join(", ")}` : ""}`);
}
