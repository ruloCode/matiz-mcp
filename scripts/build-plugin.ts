// pnpm build:plugin — genera el plugin de Claude Code desde src/playbook.ts (una sola fuente):
//   .claude-plugin/marketplace.json          (el repo es su propio marketplace)
//   plugin/.claude-plugin/plugin.json        (versión = package.json)
//   plugin/.mcp.json                         (el servidor de npm)
//   plugin/skills/mejorar-interfaz/SKILL.md  (el flujo para pedidos vagos)
// Un test exige que lo commiteado sea igual a lo generado.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pluginFiles } from "../src/plugin-files.js";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
for (const [path, body] of Object.entries(pluginFiles(pkg.version))) {
  mkdirSync(path.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  writeFileSync(path, body);
  console.log(`✓ ${path}`);
}
