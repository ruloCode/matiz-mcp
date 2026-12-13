import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { improvePlaybook, ROUTING } from "../src/playbook.js";
import { pluginFiles } from "../src/plugin-files.js";

test("plugin commiteado = generado desde src/playbook.ts (corre pnpm build:plugin)", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  for (const [path, body] of Object.entries(pluginFiles(pkg.version))) assert.equal(readFileSync(path, "utf8"), body, path);
});

test("el flujo solo nombra tools que el servidor registra", () => {
  const src = readFileSync("src/server.ts", "utf8") + readFileSync("src/studio/tools.ts", "utf8");
  const registered = new Set([...src.matchAll(/registerTool\(\s*"([a-z_]+)"/g)].map((m) => m[1]));
  const named = new Set([...(improvePlaybook() + ROUTING).matchAll(/\b([a-z]+_[a-z_]+)\b/g)].map((m) => m[1]));
  const unknown = [...named].filter((n) => !registered.has(n) && !["free_only", "avoid_by_default", "mejorar_interfaz", "base_ref"].includes(n));
  assert.ok(registered.size > 20, "se leyeron las tools");
  assert.deepEqual(unknown, []);
});

test("la skill se dispara con pedidos vagos en es y en", () => {
  const skill = pluginFiles("0.0.0")["plugin/skills/mejorar-interfaz/SKILL.md"];
  assert.match(skill, /^---\nname: mejorar-interfaz\ndescription: ".*mejora mi interfaz.*make it look better.*"\n---/s);
});
