// Prueba de punta a punta del Estudio contra el servidor MCP COMPILADO (dist/cli.js), por stdio,
// como lo usa un agente. Usa un MATIZ_HOME aislado (no toca tu corpus) y deja el tablero para
// mirarlo en el lienzo. Uso: pnpm build && pnpm smoke:studio [--keep]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const home = process.env.MATIZ_HOME_SMOKE || mkdtempSync(join(tmpdir(), "matiz-studio-"));
const port = Number(process.env.MATIZ_GALLERY_PORT ?? 4047);
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["dist/cli.js"],
  env: { ...(process.env as Record<string, string>), MATIZ_HOME: home, MATIZ_GALLERY_PORT: String(port) },
  stderr: "pipe",
});
const client = new Client({ name: "studio-smoke", version: "1" });
await client.connect(transport);

let fails = 0;
const check = (cond: unknown, msg: string) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) fails++;
};
async function call(name: string, args: Record<string, unknown>) {
  const r = (await client.callTool({ name, arguments: args })) as { content: Array<{ type: string; text?: string; data?: string }>; isError?: boolean };
  const t = r.content.find((c) => c.type === "text")?.text ?? "";
  let json: any;
  try {
    json = JSON.parse(t);
  } catch {
    json = t;
  }
  return { json, text: t, images: r.content.filter((c) => c.type === "image").length, isError: r.isError };
}

const tools = (await client.listTools()).tools.map((t) => t.name);
for (const t of ["create_board", "put_screen", "get_screen", "check_screen", "get_board", "open_board", "manage_screen", "resolve_comment", "export_board", "draft_wireframe", "pin_reference"]) check(tools.includes(t), `tool ${t}`);
const listed = (await client.listTools()).tools;
check((listed.find((t) => t.name === "put_screen")?._meta as any)?.ui?.resourceUri === "ui://matiz/studio.html", "put_screen anuncia la vista en el chat (MCP Apps)");
const resList = await client.listResources();
check(resList.resources.some((r) => r.uri === "ui://matiz/studio.html" && r.mimeType === "text/html;profile=mcp-app"), "recurso ui://matiz/studio.html");
const view = await client.readResource({ uri: "ui://matiz/studio.html" });
check(/ui\/initialize/.test(String((view.contents[0] as any).text)), "la vista habla el protocolo de MCP Apps");

const base = (await call("search_references", { query: "fintech payments", kind: "site", limit: 1, images: false })).json.results?.[0]?.ref_id ?? "stripe.com";
const b = await call("create_board", { name: "Smoke Nube", brief: "Landing de un SaaS de agentes de IA para pymes", base_ref: base });
check(!b.isError && b.json.board === "smoke-nube", `create_board con base_ref=${base}`);
check(b.json.class_guide?.colors?.primary, "guía de clases con el rol primary");

const HERO = `
<header class="mx-auto max-w-content px-6 py-5 flex items-center justify-between">
  <b class="font-heading text-lg">Nube</b>
  <nav class="hidden md:flex gap-8 text-sm text-muted"><a href="#">Producto</a><a href="#">Precios</a><a href="#">Clientes</a></nav>
  <a class="bg-primary text-on-primary rounded-brand px-4 py-2.5 text-sm font-semibold" href="#">Empezar gratis</a>
</header>
<section class="mx-auto max-w-content px-6 pt-20 pb-24 grid md:grid-cols-2 gap-12 items-center">
  <div>
    <p class="text-sm font-semibold text-primary">Agentes para pymes</p>
    <h1 class="mt-3 text-5xl md:text-6xl font-semibold tracking-tight">Tus procesos, hechos por agentes mientras duermes</h1>
    <p class="mt-6 text-lg text-muted max-w-xl">Conecta tu correo, tu ERP y WhatsApp. Nube aprende cómo trabajas y ejecuta las tareas repetitivas con tu aprobación.</p>
    <div class="mt-8 flex flex-wrap gap-3">
      <a class="bg-primary text-on-primary rounded-brand px-5 py-3 font-semibold" href="#">Probar 14 días</a>
      <a class="border border-border rounded-brand px-5 py-3 font-semibold" href="#">Ver demo</a>
    </div>
  </div>
  <div class="aspect-[4/3] rounded-brand bg-surface border border-border p-6 grid gap-3 content-start">
    <div class="h-3 w-24 rounded-full bg-primary/30"></div>
    <div class="rounded-brand bg-background p-4 shadow-sm"><p class="text-sm font-semibold">Factura #2041 conciliada</p><p class="text-xs text-muted">hace 2 min · aprobado por Ana</p></div>
    <div class="rounded-brand bg-background p-4 shadow-sm"><p class="text-sm font-semibold">12 pedidos respondidos en WhatsApp</p><p class="text-xs text-muted">hace 9 min</p></div>
  </div>
</section>
<section class="bg-surface"><div class="mx-auto max-w-content px-6 py-20 grid md:grid-cols-3 gap-6">
  ${["Conecta", "Enseña", "Delega"].map((t, i) => `<div class="rounded-brand bg-background border border-border p-6"><p class="text-primary font-semibold">0${i + 1}</p><h3 class="mt-2 text-xl font-semibold">${t}</h3><p class="mt-2 text-muted">Paso ${i + 1} del flujo: sin código y con permisos claros.</p></div>`).join("")}
</div></section>`;

const p1 = await call("put_screen", { board: "smoke-nube", name: "Home", html: HERO, note: "primera versión" });
check(!p1.isError && p1.json.version === 1 && p1.images === 1, `put_screen Home v1 con miniatura (${p1.json.render_ms} ms)`);
check(p1.json.problems === "ninguno medible" || Array.isArray(p1.json.problems), `problemas: ${JSON.stringify(p1.json.problems).slice(0, 160)}`);

const p2 = await call("put_screen", { board: "smoke-nube", name: "Home", html: HERO + `<div class="w-[1700px] h-8 bg-primary-100"></div><p class="text-gray-400">gris por defecto</p>` });
check(p2.json.version === 2, "segunda versión de Home");
const probs = JSON.stringify(p2.json.problems);
check(/Desborde horizontal/.test(probs), "detecta el desborde horizontal de la v2");

const m = await call("put_screen", { board: "smoke-nube", name: "Home móvil", viewport: "mobile", html: HERO });
check(m.json.viewport?.startsWith("mobile"), `pantalla móvil (${m.json.height}px de alto)`);
const v = await call("put_screen", { board: "smoke-nube", name: "Home · B", variant_of: "Home", html: HERO.replace("Tus procesos, hechos por agentes mientras duermes", "Deja de copiar y pegar entre sistemas"), note: "titular más concreto" });
check(!v.isError, "variante B de Home");

const c = await call("check_screen", { board: "smoke-nube", screen: "Home", image: true });
check(typeof c.json.score === "number" && c.json.findings?.some((f: any) => f.area === "palette" || f.area === "contrast"), `check_screen Home: ${c.json.summary}`);
check(c.json.reference?.ref_id, `crítica contra la referencia ${c.json.reference?.name}`);

// wireframe desde la composición medida del corpus
const wf = await call("draft_wireframe", { board: "smoke-nube", name: "Estructura", industry: "ai" });
check(!wf.isError && wf.json.sequence?.includes("hero") && wf.images === 1, `draft_wireframe: ${wf.json.sequence?.join(" → ")} (${wf.json.evidence?.sites} sitios)`);

// referencia fijada en el lienzo
const pin = await call("pin_reference", { board: "smoke-nube", ref_id: base, note: "la marca base" });
check(!pin.isError && pin.json.pinned === base, `pin_reference ${base}: ${pin.json.image}`);

// flujo: un botón lleva a otra pantalla
const flow = await call("put_screen", { board: "smoke-nube", name: "Precios", html: '<section class="mx-auto max-w-content px-6 py-24"><h1 class="font-heading text-5xl">Precios</h1><a data-go="Home" class="mt-6 inline-block bg-primary text-on-primary rounded-brand px-5 py-3">Volver</a></section>' });
check(flow.json.links?.[0] === "home", "data-go se reporta como flujo");

// señales de plantilla: una página "de IA" a propósito vs. una hecha con decisiones
const SLOP = `
<section class="bg-gradient-to-br from-purple-600 to-indigo-700 text-white py-24 text-center">
  <p class="text-xs uppercase tracking-widest">Plataforma de IA</p>
  <h1 class="text-6xl font-bold">El futuro del <span class="text-pink-300">trabajo</span></h1>
  <p class="mt-4">Potencia tu equipo con agentes inteligentes.</p>
  <a class="mt-6 inline-block bg-white text-purple-700 rounded-xl px-6 py-3">Empezar →</a> <a class="inline-block rounded-xl px-6 py-3">Ver demo →</a>
</section>
<section class="py-20 text-center"><p class="text-xs uppercase tracking-widest">Funciones</p><h2 class="text-4xl font-bold">Todo lo que necesitas</h2>
  <div class="mt-10 grid grid-cols-3 gap-6 max-w-5xl mx-auto">${["🚀 Rápido", "🔒 Seguro", "✨ Mágico"].map((t, i) => `<div class="rounded-xl shadow-md p-6 bg-white"><p>0${i + 1}</p><p class="text-3xl">${t.split(" ")[0]}</p><h3 class="font-bold">${t.split(" ")[1]}</h3><p>Descripción de la función con texto de relleno.</p></div>`).join("")}</div></section>
<section class="py-20 text-center"><p class="text-xs uppercase tracking-widest">Testimonios</p><h2 class="text-4xl font-bold">Lo que dicen</h2>
  <div class="mt-10 grid grid-cols-3 gap-6 max-w-5xl mx-auto">${[1, 2, 3].map(() => `<div class="rounded-xl shadow-md p-6 bg-white"><p>“Increíble producto, cambió todo.”</p><p class="text-sm">Ana · CEO · Startup</p></div>`).join("")}</div></section>
<section class="py-16 text-center"><p class="text-lg">${"Este es un párrafo muy largo que ocupa todo el ancho de la pantalla sin ningún límite de medida, así que cada línea termina teniendo muchísimos caracteres y se vuelve cansado de leer para cualquier persona que llegue hasta aquí. ".repeat(3)}</p></section>`;
await call("create_board", { name: "Smoke Slop" });
await call("put_screen", { board: "smoke-slop", name: "Slop", html: SLOP });
const slop = await call("check_screen", { board: "smoke-slop", screen: "Slop", responsive: false });
const tellAreas = (slop.json.findings ?? []).filter((f: any) => f.area.startsWith("tell:")).map((f: any) => f.area.slice(5));
console.log("  señales en la página genérica:", tellAreas.join(", "));
for (const t of ["gradient", "eyebrow", "accent-word", "card-kit", "emoji-icon", "arrow-suffix", "numbered", "long-lines"]) check(tellAreas.includes(t), `detecta ${t}`);
check((slop.json.findings ?? []).some((f: any) => f.area === "tell:gradient" && /morado/.test(f.message)), "el degradado se reconoce como morado");
const clean = await call("check_screen", { board: "smoke-nube", screen: "Home · B", responsive: true });
const cleanTells = (clean.json.findings ?? []).filter((f: any) => f.area.startsWith("tell:")).map((f: any) => f.area.slice(5));
console.log("  señales en la página con decisiones:", cleanTells.join(", ") || "ninguna");
check(cleanTells.length < tellAreas.length - 4, `la página cuidada tiene muchas menos señales (${cleanTells.length} vs ${tellAreas.length})`);
const wide = await call("put_screen", { board: "smoke-slop", name: "Ancha", html: '<div class="flex gap-6 p-6">' + [1,2,3,4].map(() => '<div class="w-[320px] shrink-0 h-40 bg-surface rounded-brand"></div>').join("") + "</div>" });
const wideCheck = await call("check_screen", { board: "smoke-slop", screen: "Ancha" });
check((wideCheck.json.findings ?? []).some((f: any) => f.area === "overflow@390"), "check_screen responsive caza el desborde a 390 px");

// el humano comenta en el lienzo: POST como lo hace la página
const gallery = String(b.json.canvas ?? "").replace(/\/studio\/.*$/, "") || `http://localhost:${port}`;
const page = await fetch(`${gallery}/studio/smoke-nube`).then((r) => r.status);
check(page === 200, "el lienzo responde /studio/smoke-nube");
const boardData = await fetch(`${gallery}/studio/api/board/smoke-nube`).then((r) => r.json());
check(boardData.screens?.length === 5 && boardData.screens.every((s: any) => s.thumb), `API del lienzo: ${boardData.screens?.length} pantallas con captura`);
check(boardData.refs?.length === 1 && boardData.refs[0].img, "API del lienzo: la referencia fijada con su imagen");
check(boardData.screens.find((s: any) => s.slug === "precios")?.links?.[0]?.exists, "API del lienzo: la flecha Precios → Home");
const live = await fetch(`${gallery}/studio/s/smoke-nube/home`);
check(live.status === 200 && /content-security-policy/i.test([...live.headers.keys()].join(" ")), "vista en vivo con CSP");
const noHeader = await fetch(`${gallery}/studio/api/board/smoke-nube/comments`, { method: "POST", body: "{}" });
check(noHeader.status === 403, "un POST sin x-matiz se rechaza");
const cm = await fetch(`${gallery}/studio/api/board/smoke-nube/comments`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-matiz": "1" },
  body: JSON.stringify({ slug: "home", x: 230, y: 420, text: "Este titular es muy largo, dejalo en dos líneas" }),
}).then((r) => r.json());
check(cm.target?.tag, `el comentario señala <${cm.target?.tag}> «${cm.target?.text?.slice(0, 40)}»`);

const g = await call("get_board", { board: "smoke-nube" });
check(g.json.comments?.length === 1 && g.json.comments[0].on?.tag, "get_board trae el comentario con su elemento");
check(g.images === 1, "get_board trae la vista general");
const r = await call("resolve_comment", { board: "smoke-nube", comment_id: cm.id, reply: "Titular recortado a 6 palabras" });
check(r.json.resolved === cm.id, "resolve_comment");

const s = await call("get_screen", { board: "smoke-nube", screen: "Home", version: 1 });
check(s.json.html?.includes("Tus procesos") && s.json.versions?.length === 2, "get_screen v1 con historial");
const res = await call("manage_screen", { board: "smoke-nube", screen: "Home", action: "restore", version: 1 });
check(res.json.version === 3, "restore v1 → v3");
await call("manage_screen", { board: "smoke-nube", screen: "Home · B", action: "approve" });

const ex = await call("export_board", { board: "smoke-nube", dir: join(home, "entrega") });
const out = ex.json.dir;
check(out && existsSync(join(out, "handoff.md")) && existsSync(join(out, "theme.css")) && existsSync(join(out, "__matiz", "tailwind.js")), "export_board: handoff + theme + tailwind");
check(out && readFileSync(join(out, "screens", "home.html"), "utf8").includes("../__matiz/tailwind.js"), "HTML exportado apunta a su Tailwind local");

// ---- iOS: sistema de Apple (HIG) como base, viewport ios y reglas de 44 pt / 11 pt
const ib = await call("create_board", { name: "Smoke iOS", brief: "App de hábitos para iPhone", base_ref: "ios" });
check(!ib.isError && ib.json.theme && ib.json.class_guide?.ios?.type_scale?.["text-ios-body"]?.startsWith("Body: 17/22"), "create_board base_ref=ios trae la escala Dynamic Type");
const IOS = `
<main class="min-h-screen bg-background pt-[var(--safe-top)]">
  <h1 class="px-4 pt-3 text-ios-large-title font-bold">Hoy</h1>
  <ul class="mx-4 mt-4 rounded-brand bg-surface divide-y divide-border">
    <li class="flex items-center justify-between px-4 min-h-11"><span class="text-ios-body">Leer 20 min</span><button class="text-primary text-ios-body px-2 min-h-11">Hecho</button></li>
    <li class="flex items-center justify-between px-4 min-h-11"><span class="text-ios-body">Caminar</span><button class="text-primary text-[9px] px-1 py-0.5">ok</button></li>
  </ul>
  <nav class="fixed bottom-0 inset-x-0 flex justify-around bg-surface pb-[var(--safe-bottom)]">
    <a class="min-h-11 px-2 text-ios-caption-1">Hoy</a><a class="min-h-11 px-2 text-ios-caption-1">Racha</a><a class="min-h-11 px-2 text-ios-caption-1">Diario</a>
    <a class="min-h-11 px-2 text-ios-caption-1">Retos</a><a class="min-h-11 px-2 text-ios-caption-1">Amigos</a><a class="min-h-11 px-2 text-ios-caption-1">Ajustes</a>
  </nav>
</main>`;
const ip = await call("put_screen", { board: "smoke-ios", name: "Hoy", html: IOS });
check(!ip.isError && /393/.test(JSON.stringify(ip.json.viewport ?? "")), `put_screen en un tablero iOS usa el viewport ios (${JSON.stringify(ip.json.viewport)})`);
const ic = await call("check_screen", { board: "smoke-ios", screen: "Hoy" });
const icTxt = JSON.stringify(ic.json);
check(/44px/.test(icTxt), "check_screen marca el objetivo táctil de menos de 44 pt");
check(/11 pt/.test(icTxt), "check_screen marca el texto por debajo de 11 pt");
check(/6 elementos/.test(icTxt), "check_screen marca la barra de 6 pestañas (en iPhone caben 5)");

console.log(`\n${fails ? `✗ ${fails} fallas` : "✓ todo bien"} · MATIZ_HOME=${home} · lienzo ${gallery}/studio/smoke-nube`);
if (process.argv.includes("--keep")) {
  console.log("--keep: el servidor sigue arriba para mirar el lienzo (Ctrl+C para salir)");
  await new Promise(() => {});
}
await client.close();
process.exit(fails ? 1 : 0);
