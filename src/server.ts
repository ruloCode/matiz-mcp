#!/usr/bin/env node
// Servidor MCP (stdio). Lo que lo separa de Mobbin: cada referencia trae DATOS para construir
// (tokens, tipografía medida, secuencia de secciones, DESIGN.md) además de la imagen, y hay
// tools para composición, pares tipográficos, paletas con evidencia, crítica y gusto.
import { ELEVATION_PUBLISHED } from "./apps/types.js";
import { iosDesignMd } from "./studio/ios-system.js";
import { ROUTING, improvePlaybook } from "./playbook.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { HOME, allSites, findSite, homeSites, openDb } from "./db.js";
import { PAGE_TYPES } from "./pages.js";
import { fontAvailability } from "./analysis/fonts.js";
import { corpusIsEmpty, importPack, importPackApps } from "./pack.js";
import { designDocCount, seedDesignDocs } from "./design-docs.js";
import { search, searchDesignDocs } from "./search.js";
import { captureSite, extractSectionTree } from "./capture/capture.js";
import { similarity } from "./analysis/similarity.js";
import { aggregateComposition } from "./analysis/composition.js";
import { critique } from "./analysis/critique.js";
import { blueprint, type TreeNode } from "./analysis/blueprint.js";
import { toDesignMd, toDtcg } from "./analysis/designmd.js";
import { contrastRatio, nameColor, parseColor, tonalScale } from "./analysis/color.js";
import { distinctiveTraits } from "./analysis/uniqueness.js";
import { toCssVariables, toTailwindTheme } from "./analysis/exports.js";
import { deepForAgent, loadDeep } from "./analysis/deep.js";
import { deepAnalyze } from "./capture/deep.js";
import { SECTION_TYPES } from "./analysis/sections.js";
import { remember, forget, tasteProfile } from "./taste.js";
import type { Dna, SectionType, SiteRecord } from "./types.js";
import { registerStudioPrompt, registerStudioTools } from "./studio/tools.js";

import { existsSync } from "node:fs";
import { fail, guard, image, ok, text, type Content } from "./mcp-util.js";
import { curatedIndustry } from "./analysis/industry.js";
import { matchStyle, understandQuery, type StyleFilter } from "./query.js";
import { searchAppScreens } from "./apps/find.js";
import { allApps, appCount, getApp } from "./apps/db.js";
import { captureApp, ensureThumb } from "./apps/capture.js";
import { appBody, appSimilarity, screenBody } from "./apps/present.js";
import { SCREEN_TYPES, type ScreenType } from "./apps/types.js";
import { readFileSync } from "node:fs";

/** Resumen compacto del DNA: lo que un agente necesita para construir, sin ruido. */
function tokens(d: Dna) {
  const t = d.typography;
  return {
    theme: d.theme,
    colors: {
      background: d.palette.background,
      surface: d.palette.surface,
      text: d.palette.text,
      muted: d.palette.mutedText,
      accent: d.palette.accent,
      accent2: d.palette.accent2,
      border: d.palette.border,
    },
    mood: d.palette.mood.filter((_, i) => i % 2 === 0),
    type: {
      pairing: t.pairing,
      heading: t.heading && `${t.heading.family} ${Math.round(t.heading.size)}px/${t.heading.weight}`,
      body: t.body && `${t.body.family} ${t.body.size}px/${t.body.weight} lh${t.body.lineHeight}`,
      display: t.display && `${Math.round(t.display.size)}px ls${t.display.letterSpacing}em`,
      base: t.baseSize,
      ratio: t.scaleRatio,
    },
    radius: d.shape.radius >= 999 ? "pill" : d.shape.radius,
    shadows: d.shape.shadows,
    contentWidth: d.layout.contentWidth,
    density: d.layout.density,
    primaryButton: d.buttons.find((b) => b.kind === "primary"),
  };
}

const MAX_IMAGES = 8;

/** Versión del paquete (una sola fuente: package.json). */
const VERSION: string = (() => {
  try {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  } catch {
    return "0.0.0";
  }
})();

const styleShape = z
  .object({
    shadows: z.enum(["none", "subtle", "heavy"]).optional(),
    radius: z.enum(["sharp", "soft", "rounded", "pill"]).optional(),
    density: z.enum(["airy", "balanced", "dense"]).optional(),
    clean: z.boolean().optional().describe("limpio = pocos colores, sin fondos de color, densidad no apretada (apps: ≥ 80 % neutro, ≤ 6 colores)"),
    mood: z.enum(["monochrome", "colorful", "vivid accent", "tinted background", "warm neutrals", "cool neutrals"]).optional(),
    pairing: z.string().optional().describe("serif | sans | mono | display"),
  })
  .optional()
  .describe("Filtro DURO de estilo medido (lo que no cumple queda fuera). Lo que digas en la consulta ('limpio', 'con sombras suaves') se aplica solo como preferencia.");

/** Miniatura de una pantalla de app (se baja de la CDN de Apple la primera vez, no viene en el paquete). */
async function appImage(s: Parameters<typeof ensureThumb>[0], full = false): Promise<Content[]> {
  if (full && s.shot && existsSync(s.shot)) return image(s.shot);
  const t = await ensureThumb(s);
  if (full && s.shot && existsSync(s.shot)) return image(s.shot);
  return t ? image(t) : [];
}

const server = new McpServer(
  { name: "matiz", version: VERSION },
  {
    instructions:
      "Referencias de diseño como datos. " +
      ROUTING +
      "Flujo recomendado para diseñar algo nuevo: " +
      "1) get_composition para decidir qué secciones y en qué orden; 2) search_references por cada sección clave " +
      "(mira las imágenes: los tokens dicen el qué, la imagen el cómo); 3) suggest_palettes y suggest_type_pairings " +
      "para fijar la identidad con evidencia; 4) get_design_md de la referencia elegida como base de tokens; " +
      "5) al terminar, critique_against_reference con la URL local del build. Cita siempre la URL original del sitio. " +
      "Si el corpus no cubre lo que necesitas, capture_site agrega cualquier sitio público. " +
      "APPS DE iOS: search_references con platform 'ios' (o 'app de iphone' en la consulta) busca pantallas reales de la " +
      "App Store por tipo (paywall, onboarding, settings…), tema y estilo medido (limpio, radio; las sombras de apps no se publican aún); capture_app agrega una app. " +
      "Para diseñar una app, create_board con base_ref 'ios' o 'ios-dark' (sistema de Apple) o 'app:<id>' (una app medida). " +
      "ESTUDIO (diseñar pantallas antes del código, como en Figma): create_board fija el sistema (base_ref = marca medida), " +
      "put_screen dibuja cada pantalla en HTML + Tailwind con esos tokens y te devuelve la miniatura, check_screen la mide " +
      "contra el sistema y la referencia, open_board la muestra al humano en un lienzo, get_board trae sus comentarios " +
      "(con el elemento exacto) y export_board entrega a código. Matiz no diseña: diseñas tú con sus datos.",
  },
);

// ---------------------------------------------------------------- búsqueda
server.registerTool(
  "search_references",
  {
    title: "Buscar referencias",
    description:
      "Busca sitios o secciones (hero, pricing, faq, footer…) en el corpus con lenguaje natural (es/en). " +
      "Cada resultado trae tokens medidos (colores con rol, tipografía, radio, botón primario), la secuencia de secciones " +
      "y una miniatura. Describe UNA cosa por búsqueda. Usa section_type para fijar el tipo y theme/industry para filtrar. " +
      "La consulta se entiende: 'pricing oscuro de fintech, limpio y con sombras suaves' aplica tema, industria y estilo " +
      "(la respuesta dice qué entendió en 'understood'). platform 'ios' busca pantallas de apps de iPhone (screen_type: " +
      `${SCREEN_TYPES.filter((t) => t !== "other").join(", ")}).`,
    inputSchema: {
      query: z.string().min(1).max(400).describe("Qué buscas, p. ej. 'pricing con 3 planes y toggle anual' o 'hero oscuro con tipografía serif grande'"),
      kind: z.enum(["site", "section", "any"]).optional().describe("site = páginas completas; section = bloques sueltos. Por defecto se infiere de la consulta."),
      section_type: z.enum(SECTION_TYPES as [SectionType, ...SectionType[]]).optional(),
      theme: z.enum(["light", "dark"]).optional(),
      industry: z.string().optional().describe("ai, devtools, fintech, productivity, design, ecommerce, health, education, marketing, media, travel, agency, hardware, hr, security, website-builder, social, food, nonprofit"),
      platform: z.enum(["web", "ios"]).optional().describe("web = sitios; ios = pantallas de apps de iPhone. Por defecto web, salvo que la consulta pida iOS/iPhone"),
      screen_type: z.enum(SCREEN_TYPES as unknown as [ScreenType, ...ScreenType[]]).optional().describe("Solo con platform ios: tipo de pantalla. Es un INDICIO por reglas sobre el texto (acierta 19–36 % contra etiquetas a ciegas; cada pantalla trae su motivo): mira las imágenes antes de confiar"),
      style: styleShape,
      project: z.string().optional().describe("Aplica la memoria de gusto de este proyecto al ranking"),
      page: z.enum(PAGE_TYPES).optional().describe("Solo esta clase de página (pricing, signup, about…). Sin filtro busca en todas"),
      viewport: z.enum(["desktop", "mobile"]).default("desktop").describe("mobile = capturas a 390 px"),
      limit: z.number().int().min(1).max(20).default(6),
      offset: z.number().int().min(0).default(0),
      images: z.boolean().default(true).describe("Incluir miniaturas inline"),
    },
  },
  guard(async (a) => {
    const platform = a.platform ?? (a.screen_type ? "ios" : understandQuery(a.query).platform) ?? "web";
    if (platform === "ios") {
      const r = searchAppScreens({ query: a.query, screenType: a.screen_type, theme: a.theme, industry: a.industry, style: a.style as StyleFilter | undefined, limit: a.limit, offset: a.offset });
      if (!r.hits.length)
        return ok([text({ query: a.query, understood: r.understood, results: [], note: `Sin pantallas que cumplan eso entre ${appCount()} apps de iOS. Afloja un filtro o agrega apps con capture_app.` })]);
      const content: Content[] = [text({ query: a.query, understood: r.understood, total: r.total, offset: a.offset, results: r.hits.map((h) => ({ ...screenBody(h.app, h.screen), why: h.why })) })];
      if (a.images)
        for (const h of r.hits.slice(0, MAX_IMAGES)) {
          const imgs = await appImage(h.screen);
          if (imgs.length) content.push(text(`↓ ${h.refId} — ${h.app.name}${h.screen.measure.screenType ? ` · ${h.screen.measure.screenType}` : ""}`), ...imgs);
        }
      return ok(content);
    }
    const { hits, total, inferredType, understood } = search({
      query: a.query,
      kind: a.kind,
      sectionType: a.section_type,
      theme: a.theme,
      industry: a.industry,
      project: a.project,
      page: a.page,
      viewport: a.viewport,
      limit: a.limit,
      offset: a.offset,
      style: a.style as StyleFilter | undefined,
    });
    if (!hits.length)
      return ok([text({ query: a.query, understood, results: [], note: `Sin resultados en un corpus de ${allSites().length} sitios. Prueba otra formulación, afloja el filtro de estilo o captura sitios con capture_site.` })]);
    const content: Content[] = [];
    const results = hits.map((h) => {
      const sec = h.sectionIdx !== undefined ? h.site.dna.sections.find((s) => s.idx === h.sectionIdx) : undefined;
      return {
        ref_id: h.refId,
        site: h.name,
        url: h.url,
        page: h.site.page,
        viewport: h.site.viewport,
        section_type: h.sectionType,
        heading: h.heading,
        section: sec && { columns: sec.columns, dark: sec.dark, bg: sec.bg, height: sec.height, reasons: sec.reasons },
        why: h.why,
        tokens: tokens(h.site.dna),
        sequence: h.kind === "site" ? h.site.dna.sequence : undefined,
        image_path: sec?.shot ?? h.site.shots.hero,
      };
    });
    content.push(text({ query: a.query, inferred_section_type: inferredType, understood, total, offset: a.offset, results }));
    if (a.images) {
      for (const h of hits.slice(0, MAX_IMAGES)) {
        const sec = h.sectionIdx !== undefined ? h.site.dna.sections.find((s) => s.idx === h.sectionIdx) : undefined;
        const imgs = image(sec?.thumb ?? h.site.shots.heroThumb);
        if (imgs.length) content.push(text(`↓ ${h.refId} — ${h.name}${h.sectionType ? ` · ${h.sectionType}` : ""}`), ...imgs);
      }
      if (!content.some((c) => c.type === "image"))
        content.push(text("(Sin miniaturas en esta máquina todavía: get_reference las captura al pedirlas, o corre `npx -y matiz-mcp init --images`.)"));
    }
    return ok(content);
  }),
);

server.registerTool(
  "get_reference",
  {
    title: "Detalle de una referencia",
    description:
      "Todo lo medido de un sitio o sección: paleta completa con roles, niveles tipográficos, escala de radios y espaciado, " +
      "botones, cada sección con su tipo y POR QUÉ se clasificó así. image: thumb (ligera), full (resolución completa) o none.",
    inputSchema: {
      ref_id: z.string().describe("ref_id de search_references (sitio 'linear.app', sección 'linear.app#3', app 'app:things-3' o pantalla 'app:things-3#2'), o una URL ya capturada"),
      image: z.enum(["thumb", "full", "none"]).default("thumb"),
    },
  },
  guard(async (a) => {
    if (a.ref_id.startsWith("app:") || a.ref_id.includes("apps.apple.com")) {
      const app = getApp(a.ref_id.startsWith("app:") ? a.ref_id : String(a.ref_id.match(/id(\d+)/)?.[1] ?? a.ref_id));
      if (!app) return fail(`No está en el corpus: ${a.ref_id}. Agrégala con capture_app.`);
      const idx = a.ref_id.includes("#") ? +a.ref_id.split("#")[1] : undefined;
      const scr = idx !== undefined ? app.screens.find((s) => s.idx === idx) : undefined;
      if (idx !== undefined && !scr) return fail(`${app.name} no tiene la pantalla #${idx} (tiene ${app.screens.length}).`);
      if (scr) {
        const body = { ...screenBody(app, scr), notes: scr.measure.notes, screen_box: scr.measure.screen, app_summary: appBody(app).summary };
        return ok([text(body), ...(a.image === "none" ? [] : await appImage(scr, a.image === "full"))]);
      }
      const content: Content[] = [text(appBody(app))];
      if (a.image !== "none")
        for (const s of app.screens.filter((x) => x.measure.framing !== "promo").slice(0, 4)) {
          const imgs = await appImage(s, a.image === "full");
          if (imgs.length) content.push(text(`↓ ${s.id}`), ...imgs);
        }
      return ok(content);
    }
    let site = findSite(a.ref_id);
    if (!site) return fail(`No está en el corpus: ${a.ref_id}. Captúralo con capture_site.`);
    const idx = a.ref_id.includes("#") ? +a.ref_id.split("#")[1] : undefined;
    // corpus importado sin imágenes: la primera vez que se pide una, se captura el sitio aquí (~10 s)
    const wanted = a.image === "none" ? undefined : site.shots.heroThumb;
    if (a.image !== "none" && (!wanted || !existsSync(wanted))) {
      const s0 = site;
      await serial(() => captureSite(s0.url, { name: s0.name, tags: s0.tags, industry: curatedIndustry(s0) })).catch(() => undefined);
      site = findSite(site.id) ?? site;
    }
    const sec = idx !== undefined ? site.dna.sections.find((s) => s.idx === idx) : undefined;
    const d = site.dna;
    const body = {
      ref_id: sec ? `${site.id}#${sec.idx}` : site.id,
      site: site.name,
      url: site.url,
      captured_at: site.capturedAt,
      tags: site.tags,
      industry: site.industry,
      section: sec,
      palette: d.palette,
      typography: { ...d.typography, families: d.typography.families },
      shape: d.shape,
      spacing: d.spacing,
      layout: d.layout,
      buttons: d.buttons,
      sequence: d.sequence,
      sections: sec ? undefined : d.sections.map((s) => ({ idx: s.idx, type: s.type, confidence: s.confidence, heading: s.heading, columns: s.columns, dark: s.dark, height: s.height })),
      tech: d.tech,
      motion: d.motion,
      files: sec ? { shot: sec.shot } : site.shots,
    };
    const img =
      a.image === "none" ? [] : a.image === "full" ? image(sec?.shot ?? site.shots.full) : image(sec?.thumb ?? site.shots.heroThumb);
    return ok([text(body), ...img]);
  }),
);

server.registerTool(
  "get_design_md",
  {
    title: "DESIGN.md / tokens de una referencia",
    description:
      "Exporta el sistema visual medido de un sitio como DESIGN.md (spec google-labs-code/design.md: YAML de tokens + prosa) " +
      "y/o tokens W3C DTCG en JSON. Úsalo como punto de partida del sistema de diseño, no como copia de la marca.",
    inputSchema: {
      ref_id: z.string().describe("Sitio del corpus, o 'ios' / 'ios-dark' para el sistema de Apple (HIG)"),
      format: z.enum(["design.md", "dtcg", "both"]).default("design.md"),
      name: z.string().optional().describe("Nombre del sistema resultante (por defecto el del sitio)"),
    },
  },
  guard(async (a) => {
    if (a.ref_id === "ios" || a.ref_id === "ios-dark") {
      if (a.format !== "design.md") return fail("Para iOS solo hay DESIGN.md (format: 'design.md'): los tokens de la HIG no se exportan como DTCG.");
      return ok([text(iosDesignMd(a.ref_id === "ios-dark" ? "dark" : "light"))]);
    }
    const site = findSite(a.ref_id);
    if (!site) return fail(`No está en el corpus: ${a.ref_id}`);
    const name = a.name ?? site.name;
    const out: Content[] = [];
    if (a.format !== "dtcg") out.push(text(toDesignMd(name, site.url, site.dna)));
    if (a.format !== "design.md") out.push(text(toDtcg(name, site.dna)));
    return ok(out);
  }),
);

server.registerTool(
  "get_brand_kit",
  {
    title: "Kit de marca para replicar",
    description:
      "Todo lo necesario para replicar la identidad visual de un sitio: tokens que el sitio DECLARA (variables CSS con sus " +
      "nombres, escalas de color, espaciado, radios, sombras) + lo MEDIDO (roles de color con contraste, escala tipográfica " +
      "real, pesos, fuentes con alternativa libre, logo, botones, tarjeta, input, link, movimiento) + qué la hace única " +
      "frente al corpus. Con el análisis profundo (deep) suma: cada variante de botón/tarjeta/pill/input con su CSS y su " +
      "HOVER o FOCUS medido de verdad, jerarquía h1–h4 real, unidad base y ritmo de secciones, escalera de sombras, " +
      "curvas y duraciones, qué aparece al hacer scroll, imágenes, breakpoints y stack. " +
      "format: summary | css (variables) | tailwind (@theme v4) | dtcg | design.md | all.",
    inputSchema: {
      ref_id: z.string().describe("Sitio del corpus (p. ej. 'stripe.com') o URL ya capturada"),
      format: z.enum(["summary", "css", "tailwind", "dtcg", "design.md", "all"]).default("summary"),
    },
    annotations: { readOnlyHint: true },
  },
  guard(async (a) => {
    const site = findSite(a.ref_id.split("#")[0]);
    if (!site) return fail(`No está en el corpus: ${a.ref_id}. Captúralo con capture_site.`);
    const d = site.dna;
    const sys = d.system;
    const corpus = homeSites().map((s) => s.dna);
    const bg = parseColor(d.palette.background);
    const contrast = (hex?: string) => (hex && bg ? +contrastRatio(parseColor(hex)!, bg).toFixed(2) : undefined);
    const summary = {
      ref_id: site.id,
      site: site.name,
      url: site.url,
      measured_at: site.capturedAt.slice(0, 10),
      unique: distinctiveTraits(d, corpus).map((t) => t.text),
      identity: {
        logo: sys?.logo ? (sys.logo.type === "svg" ? { type: "svg", size: `${sys.logo.w}×${sys.logo.h}`, color: sys.logo.color } : { type: "img", src: sys.logo.src }) : null,
        favicon: sys?.favicon,
        fonts: sys?.fonts.map((f) => ({ family: f.family, class: f.class, weights: f.weights, share: f.share, free: f.free ? f.freeAs : undefined, alternative: f.free ? undefined : f.alternatives?.[0], source: f.source })),
      },
      color: {
        theme: d.theme,
        roles: { background: d.palette.background, surface: d.palette.surface, text: d.palette.text, muted: d.palette.mutedText, accent: d.palette.accent, accent2: d.palette.accent2, border: d.palette.border },
        contrast_vs_background: { text: contrast(d.palette.text), muted: contrast(d.palette.mutedText), accent: contrast(d.palette.accent) },
        gradients: sys?.gradients,
      },
      typography: { scale: sys?.typeScale, weights: sys?.weights, base: d.typography.baseSize, ratio: d.typography.scaleRatio, pairing: d.typography.pairing },
      shape: { radius: d.shape.radius >= 999 ? "pill" : d.shape.radius, radius_scale: d.shape.scale, pill: d.shape.pill, shadows: d.shape.shadowSamples, border_width: sys?.borderWidth },
      spacing: d.spacing,
      layout: { content_width: d.layout.contentWidth, density: d.layout.density, sequence: d.sequence },
      components: { buttons: d.buttons, card: sys?.card, input: sys?.input, link: sys?.link },
      motion: sys?.motion,
      declared_tokens: sys
        ? {
            total: sys.tokens.total,
            semantic_colors: sys.tokens.colors.filter((c) => c.role).slice(0, 24),
            scales: sys.tokens.scales.map((s) => ({ name: s.name, steps: s.steps.length, from: s.steps[0]?.hex, to: s.steps.at(-1)?.hex })),
            sizes: sys.tokens.sizes.slice(0, 24),
            fonts: sys.tokens.fonts,
            shadows: sys.tokens.shadows,
          }
        : "Captura anterior al extractor de marca: recaptura con capture_site para ver los tokens declarados.",
      deep: (() => {
        const dp = loadDeep(site.id);
        return dp ? deepForAgent(dp) : "Sin análisis profundo para este sitio: capture_site con deep: true lo mide (componentes con hover real, ritmo, movimiento).";
      })(),
    };
    const out: Content[] = [];
    if (a.format === "summary" || a.format === "all") out.push(text(summary));
    if (a.format === "css" || a.format === "all") out.push(text(toCssVariables(site.name, d)));
    if (a.format === "tailwind" || a.format === "all") out.push(text(toTailwindTheme(site.name, d)));
    if (a.format === "dtcg" || a.format === "all") out.push(text(toDtcg(site.name, d)));
    if (a.format === "design.md" || a.format === "all") out.push(text(toDesignMd(site.name, site.url, d)));
    return ok(out);
  }),
);

server.registerTool(
  "get_section_blueprint",
  {
    title: "Blueprint de una sección",
    description:
      "Convierte una sección de referencia en su esqueleto: rejilla, columnas, gaps, padding, ancho máximo, jerarquía " +
      "tipográfica y bloques repetidos, más un componente React + Tailwind con esas medidas. El texto es de relleno: " +
      "toma la estructura, no el copy. La primera vez mide la sección en vivo (~8 s); después sale de caché.",
    inputSchema: {
      ref_id: z.string().describe("Sección, p. ej. 'linear.app#3' (los ref_id de search_references)"),
      format: z.enum(["outline", "jsx", "both"]).default("both"),
      component_name: z.string().regex(/^[A-Z][A-Za-z0-9]*$/).default("Seccion"),
      refresh: z.boolean().default(false).describe("Volver a medir aunque haya caché"),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  guard(async (a) => {
    if (!a.ref_id.includes("#")) return fail("Pasa el ref_id de una SECCIÓN (sitio#índice); usa get_reference para ver las secciones de un sitio.");
    const site = findSite(a.ref_id);
    if (!site) return fail(`No está en el corpus: ${a.ref_id}`);
    const idx = +a.ref_id.split("#")[1];
    const sec = site.dna.sections.find((s) => s.idx === idx);
    if (!sec) return fail(`${site.id} no tiene la sección ${idx}. Secciones: ${site.dna.sections.map((s) => `#${s.idx} ${s.type}`).join(", ")}`);
    const key = `${site.id}#${idx}`;
    const db = openDb();
    let tree: TreeNode | null = null;
    const cached = !a.refresh && (db.prepare("SELECT tree FROM trees WHERE ref_id = ?").get(key) as { tree: string } | undefined);
    if (cached) tree = JSON.parse(cached.tree);
    else {
      tree = (await serial(() => extractSectionTree(site.url, { top: sec.top, height: sec.height }, site.viewport ?? "desktop"))) as TreeNode | null;
      if (!tree) return fail(`No pude ubicar la sección en la página en vivo (¿el sitio cambió desde ${site.capturedAt.slice(0, 10)}?). Recaptúralo con capture_site y vuelve a intentar.`);
      db.prepare("INSERT INTO trees (ref_id, tree, captured_at) VALUES (?,?,?) ON CONFLICT(ref_id) DO UPDATE SET tree=excluded.tree, captured_at=excluded.captured_at").run(key, JSON.stringify(tree), new Date().toISOString());
    }
    if (!tree) return fail("Sin árbol para esa sección.");
    const bp = blueprint(tree, a.component_name);
    const out: Content[] = [
      text({ ref_id: key, site: site.name, url: site.url, section_type: sec.type, tokens: tokens(site.dna), note: "Medidas reales; texto de relleno. Ajusta colores y fuentes a tu marca (o usa get_design_md)." }),
    ];
    if (a.format !== "jsx") out.push(text(bp.outline));
    if (a.format !== "outline") out.push(text(bp.jsx));
    return ok(out);
  }),
);

server.registerTool(
  "find_similar",
  {
    title: "Sitios parecidos",
    description:
      "Vecinos de una referencia por ADN de diseño (tema, fondo, acento, tipografía, escala, radios, sombras, densidad, " +
      "orden de secciones), con el desglose de en qué se parecen. Sirve para ampliar un moodboard o encontrar alternativas. " +
      "Con una app ('app:<id>') compara apps de iOS por tema, fondo, acento, radio y limpieza.",
    inputSchema: {
      ref_id: z.string(),
      limit: z.number().int().min(1).max(15).default(6),
      same_industry: z.boolean().default(false),
      style: styleShape,
      images: z.boolean().default(true),
    },
  },
  guard(async (a) => {
    if (a.ref_id.startsWith("app:")) {
      const baseApp = getApp(a.ref_id);
      if (!baseApp) return fail(`No está en el corpus: ${a.ref_id}`);
      const rankedApps = allApps()
        .filter((x) => x.id !== baseApp.id && x.summary.measured > 0)
        .filter((x) => !a.same_industry || x.genre === baseApp.genre)
        .map((x) => ({ x, sim: appSimilarity(baseApp, x) }))
        .sort((p, q) => q.sim.score - p.sim.score)
        .slice(0, a.limit);
      const content: Content[] = [
        text({ base: { ref_id: baseApp.id, app: baseApp.name }, similar: rankedApps.map(({ x, sim }) => ({ ref_id: x.id, app: x.name, store_url: x.url, score: sim.score, parts: sim.parts, summary: appBody(x).summary })) }),
      ];
      if (a.images)
        for (const { x } of rankedApps.slice(0, MAX_IMAGES)) {
          const s = x.screens.find((y) => y.measure.framing === "raw") ?? x.screens.find((y) => y.measure.framing !== "promo");
          if (s) content.push(text(`↓ ${s.id}`), ...(await appImage(s)));
        }
      return ok(content);
    }
    const base = findSite(a.ref_id);
    if (!base) return fail(`No está en el corpus: ${a.ref_id}`);
    const ranked = homeSites()
      .filter((s) => s.id !== base.id && s.host !== base.host)
      .filter((s) => !a.same_industry || s.industry.some((i) => base.industry.includes(i)))
      .filter((s) => !a.style || matchStyle(s.dna, a.style as StyleFilter).misses.length === 0)
      .map((s) => ({ s, sim: similarity(base.dna, s.dna) }))
      .sort((x, y) => y.sim.score - x.sim.score)
      .slice(0, a.limit);
    const content: Content[] = [
      text({
        base: { ref_id: base.id, site: base.name },
        similar: ranked.map(({ s, sim }) => ({ ref_id: s.id, site: s.name, url: s.url, score: sim.score, parts: sim.parts, tokens: tokens(s.dna) })),
      }),
    ];
    if (a.images) for (const { s } of ranked.slice(0, MAX_IMAGES)) content.push(text(`↓ ${s.id}`), ...image(s.shots.heroThumb));
    return ok(content);
  }),
);

// ---------------------------------------------------------------- composición e identidad
function pickSites(a: { query?: string; industry?: string; theme?: "light" | "dark"; tags?: string[]; page?: string; viewport?: "desktop" | "mobile" }): SiteRecord[] {
  // por defecto una referencia por marca: su portada de escritorio
  const page = a.page ?? "home";
  const viewport = a.viewport ?? "desktop";
  let sites = allSites().filter((s) => (s.page ?? "home") === page && (s.viewport ?? "desktop") === viewport);
  if (a.query) {
    const ids = new Set(search({ query: a.query, kind: "site", limit: 30 }).hits.map((h) => h.siteId));
    sites = sites.filter((s) => ids.has(s.id));
  }
  if (a.industry) sites = sites.filter((s) => s.industry.includes(a.industry!.toLowerCase()) || s.tags.includes(a.industry!.toLowerCase()));
  if (a.theme) sites = sites.filter((s) => s.dna.theme === a.theme);
  if (a.tags?.length) sites = sites.filter((s) => a.tags!.every((t) => s.tags.includes(t.toLowerCase())));
  return sites;
}

const filterShape = {
  query: z.string().optional().describe("Acota el conjunto de sitios con una búsqueda"),
  industry: z.string().optional(),
  theme: z.enum(["light", "dark"]).optional(),
  tags: z.array(z.string()).optional(),
  page: z.enum(PAGE_TYPES).optional().describe("Tipo de página (home por defecto): pricing, signup, about, customers, features, blog, changelog…"),
  viewport: z.enum(["desktop", "mobile"]).optional().describe("desktop por defecto; mobile = versión de 390 px"),
};

server.registerTool(
  "get_composition",
  {
    title: "Composición típica",
    description:
      "La composición como dato: para un conjunto de sitios (por industria, tema, búsqueda o todo el corpus) devuelve qué " +
      "secciones aparecen y con qué frecuencia, su posición típica, el orden típico, las transiciones más comunes y las " +
      "aperturas (lo que va justo después del navbar). Cada cifra sale de sitios reales que se listan como ejemplo.",
    inputSchema: { ...filterShape, min_presence: z.number().min(0).max(1).default(0.25) },
  },
  guard(async (a) => {
    const sites = pickSites(a);
    if (sites.length < 2) return fail(`Solo ${sites.length} sitio(s) con ese filtro; amplía el filtro o captura más sitios.`);
    const report = aggregateComposition(
      sites.map((s) => ({ id: s.id, name: s.name, sequence: s.dna.sequence })),
      a.min_presence,
    );
    return ok([text({ filter: a, ...report })]);
  }),
);

server.registerTool(
  "suggest_type_pairings",
  {
    title: "Pares tipográficos con evidencia",
    description:
      "Combinaciones títulos/texto que se usan de verdad en el corpus (filtrable), con cuántos sitios las usan, " +
      "tamaños y tracking medidos y los sitios de ejemplo. No es una lista curada: es uso real.",
    inputSchema: {
      ...filterShape,
      pairing: z.string().optional().describe("Solo esta combinación de clases, p. ej. 'serif+sans', 'sans+mono', 'display+sans' o 'sans'"),
      free_only: z.boolean().default(false).describe("Solo pares cuyas dos familias son libres (Google Fonts/Fontsource)"),
      limit: z.number().int().min(1).max(20).default(8),
    },
  },
  guard(async (a) => {
    let sites = pickSites(a);
    if (a.pairing) sites = sites.filter((s) => s.dna.typography.pairing === a.pairing!.toLowerCase().replace(/\s+/g, ""));
    const pairs = new Map<string, { heading: string; body: string; pairing: string; sites: string[]; display: number[]; tracking: number[]; base: number[] }>();
    for (const s of sites) {
      const t = s.dna.typography;
      const h = t.heading?.family ?? t.body?.family;
      const b = t.body?.family ?? h;
      if (!h || !b) continue;
      const k = `${h}|${b}`;
      const e = pairs.get(k) ?? { heading: h, body: b, pairing: t.pairing, sites: [], display: [], tracking: [], base: [] };
      e.sites.push(s.name);
      if (t.display) {
        e.display.push(Math.round(t.display.size));
        e.tracking.push(t.display.letterSpacing);
      }
      e.base.push(t.baseSize);
      pairs.set(k, e);
    }
    const classes = new Map<string, number>();
    for (const s of sites) classes.set(s.dna.typography.pairing, (classes.get(s.dna.typography.pairing) ?? 0) + 1);
    const avg = (xs: number[]) => (xs.length ? +(xs.reduce((x, y) => x + y, 0) / xs.length).toFixed(3) : undefined);
    return ok([
      text({
        sites: sites.length,
        pairing_classes: [...classes.entries()].sort((x, y) => y[1] - x[1]).map(([pairing, n]) => ({ pairing, sites: n })),
        pairs: [...pairs.values()]
          .filter((p) => !a.free_only || (fontAvailability(p.heading).free && fontAvailability(p.body).free))
          .sort((x, y) => y.sites.length - x.sites.length)
          .slice(0, a.limit)
          .map((p) => ({
            heading: p.heading,
            body: p.body,
            pairing: p.pairing,
            heading_font: fontAvailability(p.heading),
            body_font: fontAvailability(p.body),
            used_by: p.sites,
            avg_display_px: avg(p.display),
            avg_display_tracking_em: avg(p.tracking),
            avg_base_px: avg(p.base),
          })),
        note: "heading_font/body_font dicen si la familia es libre (Google Fonts/Fontsource) y, si no, sus equivalentes libres.",
      }),
    ]);
  }),
);

server.registerTool(
  "suggest_palettes",
  {
    title: "Paletas con evidencia",
    description:
      "Paletas reales con roles (fondo, superficie, texto, acento, borde) de sitios del corpus que cumplan el filtro, " +
      "más la escala tonal 50–950 del acento lista para usar. accent_family filtra por tono (blue, green, orange, purple…).",
    inputSchema: {
      ...filterShape,
      accent_family: z.string().optional(),
      platform: z.enum(["web", "ios"]).default("web").describe("ios = paletas medidas de apps de iPhone (lo que se repite entre sus pantallas)"),
      style: styleShape,
      limit: z.number().int().min(1).max(15).default(6),
    },
  },
  guard(async (a) => {
    if (a.platform === "ios") {
      const fam = (hex?: string) => {
        const c = hex ? parseColor(hex) : null;
        return c ? nameColor(c).family : undefined;
      };
      let apps = allApps().filter((x) => x.summary.measured > 0 && x.summary.palette.background);
      if (a.query) {
        const ids = new Set(searchAppScreens({ query: a.query, limit: 30, perApp: 1 }).hits.map((h) => h.app.id));
        apps = apps.filter((x) => ids.has(x.id));
      }
      if (a.theme) apps = apps.filter((x) => x.summary.theme === a.theme);
      if (a.industry) apps = apps.filter((x) => appBody(x).industry.includes(a.industry!.toLowerCase()));
      if (a.accent_family) apps = apps.filter((x) => fam(x.summary.palette.accent) === a.accent_family!.toLowerCase());
      const st = a.style as StyleFilter | undefined;
      if (st?.clean !== undefined) apps = apps.filter((x) => ((x.summary.clean_share ?? 0) >= 0.5) === st.clean);
      if (st?.shadows && ELEVATION_PUBLISHED) apps = apps.filter((x) => (st.shadows === "none" ? x.summary.elevation === "flat" || x.summary.elevation === "border" : x.summary.elevation === "shadow"));
      const palettes = apps.slice(0, a.limit).map((x) => {
        const p = x.summary.palette;
        const acc = p.accent && parseColor(p.accent);
        return {
          ref_id: x.id,
          app: x.name,
          store_url: x.url,
          theme: x.summary.theme,
          roles: p,
          clean_share: x.summary.clean_share,
          elevation: ELEVATION_PUBLISHED ? x.summary.elevation : undefined,
          accent_scale: acc ? tonalScale(acc) : undefined,
        };
      });
      return ok([text({ platform: "ios", apps: apps.length, palettes, note: "Roles que se repiten entre las pantallas de interfaz de cada app (el acento exige ≥ 2 pantallas)." + (st?.shadows && !ELEVATION_PUBLISHED ? " El filtro de sombras no se aplicó: en apps la elevación no se publica (no pasó su puerta de exactitud)." : "") })]);
    }
    let sites = pickSites(a);
    if (a.style) sites = sites.filter((x) => matchStyle(x.dna, a.style as StyleFilter).misses.length === 0);
    if (a.accent_family) sites = sites.filter((s) => s.dna.palette.swatches.find((w) => w.role === "accent")?.family === a.accent_family!.toLowerCase());
    const palettes = sites.slice(0, a.limit).map((s) => {
      const p = s.dna.palette;
      const acc = p.accent && parseColor(p.accent);
      return {
        ref_id: s.id,
        site: s.name,
        theme: s.dna.theme,
        roles: { background: p.background, surface: p.surface, text: p.text, muted: p.mutedText, accent: p.accent, accent2: p.accent2, border: p.border },
        mood: p.mood.filter((_, i) => i % 2 === 0),
        accent_scale: acc ? tonalScale(acc) : undefined,
      };
    });
    return ok([text({ sites: sites.length, palettes })]);
  }),
);

server.registerTool(
  "search_design_md",
  {
    title: "Buscar en DESIGN.md abiertos",
    description: "Busca en ~140 DESIGN.md de sistemas de marca con licencia abierta (MIT). La primera llamada los indexa.",
    inputSchema: { query: z.string().min(1), limit: z.number().int().min(1).max(10).default(4) },
  },
  guard(async (a) => {
    // primera vez en una máquina: se indexan los DESIGN.md abiertos (git clone superficial, ~10 s)
    if (designDocCount() === 0) seedDesignDocs();
    const docs = searchDesignDocs(a.query, a.limit);
    if (!docs.length) return ok([text("Sin resultados en los DESIGN.md indexados.")]);
    return ok([text(docs.map((d) => ({ id: d.id, name: d.name, source: d.source, path: d.path, tokens: JSON.parse(d.tokens), excerpt: d.excerpt })))]);
  }),
);

// ---------------------------------------------------------------- captura y crítica
let queue = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

server.registerTool(
  "capture_site",
  {
    title: "Capturar un sitio",
    description:
      "Agrega un sitio público al corpus: lo abre en Chromium, mide tokens y estructura, clasifica sus secciones y guarda " +
      "screenshots locales (~10–20 s). Etiquétalo (tags/industry) para poder filtrarlo después.",
    inputSchema: {
      url: z.string().min(3),
      name: z.string().optional(),
      tags: z.array(z.string()).optional(),
      industry: z.array(z.string()).optional(),
      deep: z.boolean().default(false).describe("Además, análisis profundo (~20 s más): hover real de cada componente, ritmo de espaciado, sombras, movimiento y scroll. Luego se lee con get_brand_kit."),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  },
  guard(async (a) => {
    const { record, ms } = await serial(() => captureSite(a.url, { name: a.name, tags: a.tags, industry: a.industry }));
    let deep: string | undefined;
    if (a.deep) {
      const dr = await serial(() => deepAnalyze(record.url, record.id)).catch((e: Error) => e);
      deep = dr instanceof Error ? `falló: ${dr.message.split("\n")[0]}` : `${(dr.buttons as unknown[])?.length ?? 0} variantes de botón, ${dr.states.length} estados medidos, ${dr.reveal.revealed} entradas al hacer scroll · léelo con get_brand_kit`;
    }
    return ok([
      text({ ref_id: record.id, site: record.name, url: record.url, seconds: +(ms / 1000).toFixed(1), tokens: tokens(record.dna), sequence: record.dna.sequence, deep }),
      ...image(record.shots.heroThumb),
    ]);
  }),
);

server.registerTool(
  "capture_app",
  {
    title: "Capturar una app de iOS",
    description:
      "Agrega una app de iPhone al corpus desde la App Store (nombre, id o URL de apps.apple.com): baja sus capturas públicas, " +
      "separa pantallas reales de montajes de marketing, mide paleta, limpieza y radio, y " +
      "clasifica cada pantalla por su texto (en macOS, con el OCR del sistema). ~10–20 s.",
    inputSchema: {
      app: z.string().min(2).describe("Nombre ('Things 3'), id numérico o URL de apps.apple.com"),
      country: z.string().length(2).default("us").describe("Tienda (us, co, mx, es…): cambia el idioma de las capturas"),
      tags: z.array(z.string()).optional(),
      max_screens: z.number().int().min(1).max(10).default(8),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  },
  guard(async (a) => {
    const { app, ms, ocr } = await serial(() => captureApp(a.app, { country: a.country.toLowerCase(), tags: a.tags, maxScreens: a.max_screens }));
    const content: Content[] = [text({ ...appBody(app), seconds: +(ms / 1000).toFixed(1), ocr: ocr ? "Vision (macOS)" : "sin OCR: sin tipo de pantalla ni texto" })];
    for (const s of app.screens.filter((x) => x.measure.framing !== "promo").slice(0, 3)) content.push(text(`↓ ${s.id}`), ...(await appImage(s)));
    return ok(content);
  }),
);

server.registerTool(
  "critique_against_reference",
  {
    title: "Criticar contra una referencia",
    description:
      "Mide una página (tu build, incluso en localhost) y la compara con una referencia del corpus: contraste WCAG, paleta, " +
      "tipografía, radios, sombras, ancho, densidad y secciones que faltan. Cada hallazgo trae el valor tuyo, el de la " +
      "referencia y qué cambiar. No guarda tu página en el corpus.",
    inputSchema: {
      url: z.string().describe("Página a evaluar, p. ej. http://localhost:3000"),
      ref_id: z.string(),
      images: z.boolean().default(true),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  guard(async (a) => {
    const ref = findSite(a.ref_id);
    if (!ref) return fail(`No está en el corpus: ${a.ref_id}`);
    const { record } = await serial(() => captureSite(a.url, { store: false }));
    const result = critique(record.dna, ref.dna, ref.name);
    const content: Content[] = [
      text({ target: { url: record.url, tokens: tokens(record.dna), sequence: record.dna.sequence }, reference: { ref_id: ref.id, tokens: tokens(ref.dna), sequence: ref.dna.sequence }, ...result }),
    ];
    if (a.images) content.push(text(`↓ referencia: ${ref.name}`), ...image(ref.shots.heroThumb));
    return ok(content);
  }),
);

// ---------------------------------------------------------------- gusto
server.registerTool(
  "remember_taste",
  {
    title: "Guardar gusto",
    description:
      "Memoria de gusto por proyecto: like/dislike sobre una referencia (mueve el ranking de search_references con project) " +
      "o una regla propia en texto (verdict 'rule', p. ej. 'sin gradientes'). Para borrar una entrada pasa forget_id.",
    inputSchema: {
      project: z.string().min(1),
      verdict: z.enum(["like", "dislike", "rule"]).optional(),
      ref_id: z.string().optional(),
      note: z.string().max(500).optional(),
      forget_id: z.number().int().optional(),
    },
    annotations: { readOnlyHint: false },
  },
  guard(async (a) => {
    if (a.forget_id !== undefined) {
      forget(a.forget_id);
      return ok([text(`Entrada ${a.forget_id} borrada.`)]);
    }
    if (!a.verdict) return fail("Falta verdict (like | dislike | rule).");
    if (a.verdict !== "rule" && !a.ref_id) return fail("like/dislike necesitan ref_id.");
    if (a.verdict === "rule" && !a.note) return fail("Una regla necesita note.");
    if (a.ref_id && !findSite(a.ref_id)) return fail(`No está en el corpus: ${a.ref_id}`);
    const id = remember(a.project, a.verdict, a.ref_id, a.note);
    return ok([text({ id, saved: a })]);
  }),
);

server.registerTool(
  "get_taste",
  {
    title: "Perfil de gusto",
    description: "Reglas, referencias aprobadas/descartadas y los rasgos que se repiten en lo aprobado de un proyecto.",
    inputSchema: { project: z.string().min(1) },
  },
  guard(async (a) => ok([text(tasteProfile(a.project))])),
);

server.registerTool(
  "open_gallery",
  {
    title: "Abrir la galería",
    description:
      "Abre la galería local de Matiz (estilo Mobbin) en el navegador del usuario: grilla de secciones y páginas con " +
      "filtros, ficha de datos, blueprint y DESIGN.md por referencia. Úsala cuando el usuario quiera VER referencias.",
    inputSchema: { query: z.string().optional().describe("Búsqueda inicial (opcional)") },
    annotations: { readOnlyHint: true },
  },
  guard(async () => {
    const { ensureGallery } = await import("./gallery/server.js");
    const galleryUrl = await ensureGallery();
    const { spawn } = await import("node:child_process");
    const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
    spawn(opener, [galleryUrl], { stdio: "ignore", detached: true }).unref();
    return ok([text(`Galería abierta en ${galleryUrl}`)]);
  }),
);

server.registerTool(
  "corpus_stats",
  {
    title: "Qué hay en el corpus",
    description: "Cuántos sitios hay, por industria, tema y tipo de sección, y cuántas apps de iOS y pantallas por tipo. Úsalo para saber qué se puede pedir.",
    inputSchema: {},
  },
  guard(async () => {
    const db = openDb();
    const sites = allSites();
    const count = (vals: string[]) => {
      const m = new Map<string, number>();
      for (const v of vals) m.set(v, (m.get(v) ?? 0) + 1);
      return Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]));
    };
    const types = db.prepare("SELECT type, count(*) AS n FROM sections GROUP BY type ORDER BY n DESC").all();
    const apps = allApps();
    const screens = apps.flatMap((x) => x.screens);
    const ui = screens.filter((x) => x.measure.framing !== "promo");
    const docs = db.prepare("SELECT count(*) AS n FROM design_docs").get() as { n: number };
    return ok([
      text({
        sites: sites.length,
        sections: types,
        design_docs: docs.n,
        industries: count(sites.flatMap((s) => s.industry)),
        tags: count(sites.flatMap((s) => s.tags)),
        themes: count(sites.map((s) => s.dna.theme)),
        brands: new Set(sites.map((s) => s.host)).size,
        pages: count(sites.map((s) => s.page ?? "home")),
        viewports: count(sites.map((s) => s.viewport ?? "desktop")),
        latest: sites.slice(0, 10).map((s) => s.id),
        ios: {
          apps: apps.length,
          screens: screens.length,
          measured_screens: ui.length,
          framing: count(screens.map((x) => x.measure.framing)),
          screen_types: count(ui.map((x) => x.measure.screenType ?? "sin texto")),
          themes: count(ui.map((x) => x.measure.theme ?? "?")),
          clean: ui.filter((x) => x.measure.metrics?.clean).length,
          ...(ELEVATION_PUBLISHED ? { elevation: count(ui.map((x) => x.measure.elevation?.style ?? "?")) } : {}),
          genres: count(apps.map((x) => x.genre)),
        },
      }),
    ]);
  }),
);

registerStudioTools(server);
registerStudioPrompt(server);

// ---------------------------------------------------------------- prompts
server.registerPrompt(
  "mejorar_interfaz",
  {
    title: "Mejorar mi interfaz",
    description:
      "Para un pedido vago («mejora mi interfaz», «que mi sitio se vea bien»): el agente entiende el proyecto, busca y elige " +
      "referencias medidas, mide lo que hay, diseña en el Estudio, implementa y entrega un antes y después con cifras.",
    argsSchema: {
      target: z.string().optional().describe("Qué mejorar: URL local, página o pantalla (por defecto, la principal)"),
      scope: z.string().optional().describe("Alcance: 'pulir sin cambiar la marca', 'rediseño completo'…"),
    },
  },
  ({ target, scope }) => ({
    messages: [{ role: "user", content: { type: "text", text: improvePlaybook({ target, scope }) } }],
  }),
);

server.registerPrompt(
  "design_from_references",
  {
    title: "Diseñar con referencias",
    description: "Guía al agente para diseñar una página desde el corpus en vez de desde cero.",
    argsSchema: {
      product: z.string().describe("Qué es el producto y para quién"),
      page: z.string().default("landing").describe("Tipo de página: landing, pricing, dashboard…"),
      mood: z.string().optional().describe("Tono buscado, p. ej. 'sobrio y editorial'"),
    },
  },
  ({ product, page, mood }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text:
            `Voy a construir una ${page} para: ${product}.${mood ? ` Tono: ${mood}.` : ""}\n\n` +
            "Antes de escribir código, usa Matiz (tools mcp__matiz__*):\n" +
            "1. corpus_stats para ver qué hay.\n" +
            "2. get_composition (filtra por la industria más cercana) y propón la secuencia de secciones justificándola con las cifras.\n" +
            "3. Por cada sección clave, search_references y elige 1–2 referencias; explica qué tomas de cada una mirando la imagen.\n" +
            "4. suggest_palettes y suggest_type_pairings: fija paleta y tipografías con evidencia (y alternativas libres si son comerciales).\n" +
            "5. get_design_md de la referencia base y adáptalo a la marca (no la copies).\n" +
            "6. Construye. Al final corre critique_against_reference con la URL local y corrige lo de severidad alta.\n" +
            "Cita la URL original de cada referencia que uses.",
        },
      },
    ],
  }),
);

// primera ejecución en una máquina: el corpus empaquetado entra antes de aceptar llamadas
if (corpusIsEmpty()) {
  const r = importPack();
  process.stderr.write(`[matiz] corpus inicial: ${r.imported} sitios y ${r.apps} apps de iOS importados en ${HOME}\n`);
} else {
  // una instalación de una versión anterior: le llegan las apps de iOS del paquete nuevo
  const n = importPackApps();
  if (n) process.stderr.write(`[matiz] ${n} apps de iOS importadas del paquete\n`);
}

const transport = new StdioServerTransport();
await server.connect(transport);
