// Los archivos del plugin de Claude Code, como datos puros (los escribe scripts/build-plugin.ts).
import { TRIGGERS, improvePlaybook } from "./playbook.js";

const json = (x: unknown) => JSON.stringify(x, null, 2) + "\n";

export function pluginFiles(version: string): Record<string, string> {
  const description =
    "Úsala cuando el usuario pida mejorar, rediseñar o pulir la interfaz o el diseño de su sitio o app sin dar " +
    `referencias (p. ej. ${TRIGGERS.map((t) => `«${t}»`).join(", ")}). Encuentra referencias medidas en Matiz, ` +
    "mide lo que hay, diseña en el Estudio, implementa y entrega un antes y después con cifras.";
  return {
    ".claude-plugin/marketplace.json": json({
      name: "matiz",
      owner: { name: "RuloCode" },
      metadata: { description: "Matiz: referencias de diseño medidas para tu agente." },
      plugins: [
        {
          name: "matiz",
          source: "./plugin",
          description: "Referencias de diseño medidas (sitios y apps de iOS) + Estudio, y una skill que mejora tu interfaz sin que busques referencias.",
        },
      ],
    }),
    "plugin/.claude-plugin/plugin.json": json({
      name: "matiz",
      version,
      description: "Referencias de diseño medidas para tu agente: sitios y apps de iOS, Estudio para diseñar y medir pantallas, y la skill mejorar-interfaz.",
      author: { name: "RuloCode" },
      homepage: "https://matiz-mcp.vercel.app",
      repository: "https://github.com/ruloCode/matiz-mcp",
      license: "MIT",
    }),
    "plugin/.mcp.json": json({ mcpServers: { matiz: { command: "npx", args: ["-y", "matiz-mcp@latest"] } } }),
    "plugin/skills/mejorar-interfaz/SKILL.md": `---\nname: mejorar-interfaz\ndescription: ${JSON.stringify(description)}\n---\n\n${improvePlaybook()}`,
  };
}
