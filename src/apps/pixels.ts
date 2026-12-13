// Decodifica imágenes con el Chromium que Matiz ya usa (canvas → RGBA): cero dependencias nuevas.
import { readFileSync } from "node:fs";
import type { Page } from "playwright";
import { getBrowser } from "../capture/capture.js";
import type { Img } from "./analyze.js";

let page: Page | undefined;

async function decoderPage(): Promise<Page> {
  if (page && !page.isClosed()) return page;
  const b = await getBrowser();
  const ctx = await b.newContext();
  page = await ctx.newPage();
  await page.setContent("<!doctype html><canvas id=c></canvas>");
  return page;
}

/** RGBA de una imagen local, reescalada a `width` px de ancho (sin agrandar). */
export async function decodeImage(file: string, width: number): Promise<Img> {
  const p = await decoderPage();
  const mime = /\.png$/i.test(file) ? "image/png" : "image/jpeg";
  const dataUrl = `data:${mime};base64,${readFileSync(file).toString("base64")}`;
  const r = (await p.evaluate(
    async ({ src, width }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const w = Math.min(width, img.naturalWidth);
      const h = Math.round((img.naturalHeight * w) / img.naturalWidth);
      const c = document.getElementById("c") as HTMLCanvasElement;
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      // base64 por partes (String.fromCharCode con millones de argumentos revienta la pila)
      let bin = "";
      for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
      return { w, h, b64: btoa(bin) };
    },
    { src: dataUrl, width },
  )) as { w: number; h: number; b64: string };
  return { w: r.w, h: r.h, data: new Uint8Array(Buffer.from(r.b64, "base64")) };
}

export async function closeDecoder() {
  const p = page;
  page = undefined;
  await p?.context().close().catch(() => undefined);
}
