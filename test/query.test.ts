// Contratos de entender la consulta, la industria estricta, las reglas nuevas de secciones y el
// sistema de iOS del Estudio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { understandQuery, matchStyle } from "../src/query.js";
import { inferIndustry } from "../src/analysis/industry.js";
import { classifySections } from "../src/analysis/sections.js";
import { buildDna } from "../src/analysis/dna.js";
import { IOS_TYPE, IOS_COLORS, iosTheme, iosCss, iosDesignMd } from "../src/studio/ios-system.js";
import { themeCss } from "../src/studio/theme.js";
import { contrastRatio, parseColor } from "../src/analysis/color.js";
import { page, sec } from "./helpers.js";

test("consulta: tema, industria, plataforma y estilo en español", () => {
  const u = understandQuery("pricing oscuro de fintech, limpio y con sombras suaves");
  assert.equal(u.theme, "dark");
  assert.equal(u.industry, "fintech");
  assert.equal(u.style.clean, true);
  assert.equal(u.style.shadows, "subtle");
  assert.equal(u.platform, undefined);
});

test("consulta: iOS solo con palabras inequívocas ('landing de mi app' es web)", () => {
  assert.equal(understandQuery("paywall de app de iphone").platform, "ios");
  assert.equal(understandQuery("settings screen ios").platform, "ios");
  assert.equal(understandQuery("landing de mi app").platform, undefined);
});

test("consulta: 'sin sombras' gana a 'sombras'; radio y densidad", () => {
  assert.equal(understandQuery("cards sin sombras").style.shadows, "none");
  assert.equal(understandQuery("botones pill, mucho aire").style.radius, "pill");
  assert.equal(understandQuery("botones pill, mucho aire").style.density, "airy");
});

test("estilo: un sitio con sombras sutiles cumple 'subtle' y no 'none'", () => {
  const d = buildDna(page());
  const shadows = d.shape.shadows;
  assert.deepEqual(matchStyle(d, { shadows }).misses, []);
  const other = shadows === "none" ? "heavy" : "none";
  assert.equal(matchStyle(d, { shadows: other }).misses.length, 1);
});

test("industria: 'ai' exige evidencia en título/descripción, no una mención suelta", () => {
  assert.ok(!inferIndustry("Project management for teams. Now with AI summaries", "Project management for teams").includes("ai"));
  assert.ok(inferIndustry("LLM agents platform", "AI agents for support teams").includes("ai"));
});

test("secciones: entrada de blog por la fecha de publicación (aunque parezca un CTA)", () => {
  const sections = [
    sec({ tag: "header", top: 0, height: 64, text: "Blog Docs Pricing Log in", counts: { link: 4 } }),
    sec({ top: 64, height: 300, headings: ["Blog"], headingSizes: [48], text: "Blog Updates and stories", counts: { heading: 1 } }),
    sec({ top: 400, height: 90, headings: ["Introducing Evals"], text: "Introducing Evals PRODUCT Published 31 Jul 2026", counts: { heading: 1, link: 1, img: 1 } }),
    sec({ top: 500, height: 500, text: "Sep 16, 2026 Release notes Aug 25, 2026 Payments", columns: 2, cards: 2, counts: { img: 2 } }),
  ];
  const r = classifySections(sections, 900, 1200, "https://example.com/blog");
  assert.equal(r[1].type, "hero", r[1].reasons.join("; "));
  assert.equal(r[2].type, "blog", r[2].reasons.join("; "));
  assert.equal(r[3].type, "blog");
});

test("secciones: fila de la tabla de planes en la página de precios = comparison; tabla de precios = pricing", () => {
  const sections = [
    sec({ tag: "header", top: 0, height: 64, text: "Product Pricing Log in", counts: { link: 3 } }),
    sec({ top: 64, height: 400, headings: ["Pricing"], headingSizes: [56], text: "Pricing", counts: { heading: 1 } }),
    sec({ top: 1500, height: 80, text: "Logs retention 1 Day 1 Week Unlimited Custom", columns: 5, cards: 5 }),
    sec({ top: 1600, height: 700, text: "GPU T4 $0.40 A10 $1.05 A100 $2.50 H100 $4.50 L4 $0.80", counts: { table: 1 } }),
  ];
  const r = classifySections(sections, 900, 3000, "https://example.com/pricing");
  assert.equal(r[2].type, "comparison", r[2].reasons.join("; "));
  assert.equal(r[3].type, "pricing", r[3].reasons.join("; "));
});

test("iOS (HIG): Dynamic Type por defecto y colores del sistema verificados", () => {
  const body = IOS_TYPE.find((t) => t.style === "body")!;
  assert.deepEqual([body.size, body.leading], [17, 22]);
  const lt = IOS_TYPE.find((t) => t.style === "large-title")!;
  assert.deepEqual([lt.size, lt.leading], [34, 41]);
  assert.equal(IOS_TYPE.at(-1)!.size, 11);
  assert.deepEqual(IOS_COLORS.blue, ["#0088FF", "#0091FF"]);
  assert.deepEqual(IOS_COLORS.gray6, ["#F2F2F7", "#1C1C1E"]);
});

test("iOS: el tema del tablero se lee (AA) y cada ajuste queda escrito", () => {
  for (const scheme of ["light", "dark"] as const) {
    const t = iosTheme(scheme);
    const cr = (a: string, b: string) => contrastRatio(parseColor(a)!, parseColor(b)!);
    assert.ok(cr(t.colors.foreground, t.colors.background) >= 4.5);
    assert.ok(cr(t.colors.muted!, t.colors.background) >= 4.5, `${scheme}: muted ${t.colors.muted}`);
    assert.ok(t.adjusted?.some((a) => a.includes("radio")));
    assert.equal(t.platform, "ios");
  }
  assert.match(iosCss(), /--text-ios-body: 17px;/);
  assert.match(themeCss(iosTheme("light")), /--text-ios-large-title--line-height: 41px;/);
});

test("DESIGN.md de iOS: solo valores de la HIG, con la escala Dynamic Type y los colores del sistema", () => {
  const md = iosDesignMd("dark");
  assert.match(md, /body: \{ size: 17pt, line_height: 22pt/);
  assert.match(md, /caption-2: \{ size: 11pt/);
  assert.match(md, /blue: "#0091FF"/);
  assert.match(md, /min_target: 44pt/);
});
