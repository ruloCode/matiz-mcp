// Texto de las capturas con Vision de macOS. Opcional: fuera de macOS (o sin swiftc) devuelve null
// y la medida sigue sin tipo de pantalla. Se compila una vez en ~/.matiz/bin.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOME } from "../db.js";
import type { OcrLine } from "./types.js";

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(here, "ocr.swift");
let cached: string | null | undefined;

/** Ruta del binario de OCR, compilándolo si hace falta; null si no se puede en esta máquina. */
export function ocrBinary(): string | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (process.platform !== "darwin" || process.env.MATIZ_OCR === "off" || !existsSync(SOURCE)) return cached;
  const src = readFileSync(SOURCE);
  const hash = createHash("sha1").update(src).digest("hex").slice(0, 10);
  const bin = join(HOME, "bin", `matiz-ocr-${hash}`);
  if (existsSync(bin)) return (cached = bin);
  if (spawnSync("swiftc", ["--version"], { stdio: "ignore" }).status !== 0) return cached;
  mkdirSync(dirname(bin), { recursive: true });
  const r = spawnSync("swiftc", ["-O", "-o", bin, SOURCE], { encoding: "utf8", timeout: 180_000 });
  if (r.status !== 0 || !existsSync(bin)) {
    process.stderr.write(`[matiz] no se pudo compilar el OCR: ${(r.stderr || "").slice(0, 300)}\n`);
    return cached;
  }
  return (cached = bin);
}

/** Texto de varias imágenes en una sola llamada. null = no hay OCR en esta máquina. */
export function ocrImages(paths: string[]): Map<string, OcrLine[]> | null {
  const bin = ocrBinary();
  if (!bin) return null;
  const out = new Map<string, OcrLine[]>();
  for (let i = 0; i < paths.length; i += 16) {
    const batch = paths.slice(i, i + 16);
    const stdout = execFileSync(bin, batch, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 300_000 });
    for (const line of stdout.split("\n")) {
      if (!line.trim()) continue;
      const r = JSON.parse(line) as { file: string; lines: OcrLine[] };
      out.set(r.file, r.lines);
    }
  }
  return out;
}
