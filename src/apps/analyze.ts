// Medida de una captura de iPhone de la App Store, en puro TS sobre un búfer RGBA (Chromium solo
// decodifica). 1) Enmarcado: ¿la imagen es la interfaz, un montaje con teléfono o arte promocional?
// 2) Dentro de la pantalla: paleta con roles (fotos fuera), tema, limpieza, elevación y radio.
import { clusterColors, contrastRatio, deltaE, toHex, toOklab, toOklch, type Rgb, type WeightedColor } from "../analysis/color.js";
import type { AppPalette, Box, Elevation, Framing, OcrLine, ScreenMetrics } from "./types.js";

export interface Img {
  w: number;
  h: number;
  data: Uint8Array | Uint8ClampedArray;
}

/** Ancho lógico de referencia (iPhone 15 Pro / 16) para pasar de px a pt. */
export const IPHONE_PT = 393;

const rgbAt = (img: Img, x: number, y: number): Rgb => {
  const i = (y * img.w + x) * 4;
  return { r: img.data[i], g: img.data[i + 1], b: img.data[i + 2], a: 1 };
};
const dist = (a: Rgb, b: Rgb) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
const chroma = (c: Rgb) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const std = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

// ------------------------------------------------------------------ enmarcado

// "9:41", "7:36 PM", "19.05": la barra de estado de cualquier generación de iPhone
const CLOCK = /^\s*\d{1,2}[:.]\d{2}(\s?([ap]\.?\s?m\.?))?\s*$/i;

/** El reloj de la barra de estado: la marca más confiable de dónde empieza la pantalla. */
export function findClock(ocr: OcrLine[] | null | undefined): OcrLine | undefined {
  return (ocr ?? [])
    .filter((l) => CLOCK.test(l.t) && l.y < 0.55 && l.h < 0.05 && l.x < 0.5)
    .sort((a, b) => a.y - b.y)[0];
}

/** Color dominante del borde de la imagen y qué parte del borde lo comparte. */
export function borderColor(img: Img): { rgb: Rgb; uniform: number } {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  const samples: Rgb[] = [];
  const step = Math.max(1, Math.floor(Math.min(img.w, img.h) / 120));
  const inset = Math.min(2, img.w - 1);
  const push = (x: number, y: number) => {
    const c = rgbAt(img, x, y);
    samples.push(c);
    const k = ((c.r >> 4) << 8) | ((c.g >> 4) << 4) | (c.b >> 4);
    const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++;
    e.r += c.r;
    e.g += c.g;
    e.b += c.b;
    bins.set(k, e);
  };
  for (let x = 0; x < img.w; x += step) {
    push(x, inset);
    push(x, img.h - 1 - inset);
  }
  for (let y = 0; y < img.h; y += step) {
    push(inset, y);
    push(img.w - 1 - inset, y);
  }
  const top = [...bins.values()].sort((a, b) => b.n - a.n)[0];
  const rgb = { r: Math.round(top.r / top.n), g: Math.round(top.g / top.n), b: Math.round(top.b / top.n), a: 1 };
  const uniform = samples.filter((c) => dist(c, rgb) < 30).length / samples.length;
  return { rgb, uniform };
}

/** Parte del borde (arriba y lados) donde cada muestra se parece a la vecina (fondo liso o degradado). */
export function borderSmoothness(img: Img): number {
  const step = Math.max(1, Math.floor(Math.min(img.w, img.h) / 150));
  let ok = 0;
  let n = 0;
  const pair = (x0: number, y0: number, x1: number, y1: number) => {
    n++;
    if (dist(rgbAt(img, x0, y0), rgbAt(img, x1, y1)) < 10) ok++;
  };
  for (let x = step; x < img.w; x += step) {
    // el borde de abajo no: los teléfonos recortados lo tocan con la pantalla
    pair(x - step, 1, x, 1);
  }
  for (let y = step; y < img.h; y += step) {
    pair(1, y - step, 1, y);
    pair(img.w - 2, y - step, img.w - 2, y);
  }
  return n ? ok / n : 0;
}

export interface FrameResult {
  framing: Framing;
  screen?: Box;
  /** y normalizada donde termina la barra de estado (lo de arriba no se mide) */
  statusBottom?: number;
  /** el teléfono sigue más allá del borde inferior de la imagen */
  cropped: boolean;
  notes: string[];
}

/**
 * Detecta la zona de pantalla. Con reloj: el reloj marca el borde superior; sin reloj, el
 * componente más grande que difiere del fondo de marketing. Si no hay una pantalla creíble → promo.
 */
export function detectFrame(img: Img, ocr?: OcrLine[] | null): FrameResult {
  const notes: string[] = [];
  const clock = findClock(ocr);
  // interfaz sola: el reloj está pegado arriba (a la izquierda; centrado en los iPhone con botón)
  if (clock && ((clock.y < 0.07 && clock.x < 0.3) || clock.y < 0.04)) {
    return { framing: "raw", screen: { x: 0, y: 0, w: 1, h: 1 }, statusBottom: Math.min(0.12, clock.y + clock.h * 1.8), cropped: false, notes };
  }
  const aspect = img.h / img.w;
  const mbg = borderColor(img);
  if (!clock && !ocr && aspect > 1.9 && aspect < 2.3 && mbg.uniform < 0.45) {
    notes.push("sin texto reconocido: se asume interfaz sola por la proporción y el borde variado");
    return { framing: "raw", screen: { x: 0, y: 0, w: 1, h: 1 }, statusBottom: 0.06, cropped: false, notes };
  }
  // un degradado es liso (vecinos casi iguales); una foto o un arte de fondo no
  const smooth = borderSmoothness(img);
  if (smooth < 0.64) {
    notes.push(`fondo con textura (${Math.round(smooth * 100)} % del borde liso): arte o foto, no un teléfono sobre un fondo`);
    return { framing: "promo", cropped: false, notes };
  }
  const reject = (why: string): FrameResult => {
    notes.push(why);
    return { framing: "promo", cropped: false, notes };
  };

  // por fila: dónde empieza y termina lo que no es fondo de marketing (2 px seguidos distintos).
  // El fondo se sigue píxel a píxel desde el borde: un degradado cambia despacio y se absorbe;
  // el borde del teléfono es un salto.
  const T = 14;
  const g = Math.max(1, Math.floor(img.h / 400));
  const rows: Array<{ y: number; l: number; r: number }> = [];
  const scan = (y: number, from: number, to: number, dir: 1 | -1): number => {
    let bg = rgbAt(img, from, y);
    for (let x = from; dir > 0 ? x < to : x > to; x += dir) {
      const c = rgbAt(img, x, y);
      if (dist(c, bg) > T && dist(rgbAt(img, x + dir, y), bg) > T) return x;
      bg = c;
    }
    return -1;
  };
  for (let y = 0; y < img.h; y += g) {
    const l = scan(y, 0, img.w - 1, 1);
    if (l < 0) { rows.push({ y, l: -1, r: -1 }); continue; }
    const r = scan(y, img.w - 1, l, -1);
    rows.push({ y, l, r: r < 0 ? l : r });
  }
  const wide = (row: { l: number; r: number }) => row.l >= 0 && row.r - row.l >= img.w * 0.45;
  // fila ancla: la del reloj, o la fila ancha más cercana al 60 % de la altura
  let ai = clock ? Math.min(rows.length - 1, Math.floor(((clock.y + clock.h / 2) * img.h) / g)) : Math.floor((0.6 * img.h) / g);
  if (!wide(rows[ai])) {
    const near = rows.map((row, i) => ({ i, ok: wide(row), d: Math.abs(i - ai) })).filter((x) => x.ok).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d * g > img.h * 0.12) return reject("no hay una franja ancha distinta del fondo cerca del reloj o del centro: no se encontró un teléfono");
    ai = near.i;
  }
  // bordes rectos del teléfono: mediana de las filas anchas por debajo del ancla
  const below = rows.slice(ai, ai + Math.floor(img.h * 0.5 / g)).filter(wide);
  const medL = median(below.map((x) => x.l));
  const medR = median(below.map((x) => x.r));
  const fits = (row: { l: number; r: number }, tol: number) => row.l >= 0 && Math.abs(row.l - medL) <= tol && Math.abs(row.r - medR) <= tol;
  const straight = img.w * 0.02;
  const corner = img.w * 0.09;
  // un destello o un sello que pisa el borde corta pocas filas: se salta hasta 4 % del alto
  const gapMax = Math.ceil((img.h * 0.04) / g);
  const extend = (from: number, dir: 1 | -1) => {
    let end = from;
    for (let i = from + dir, miss = 0; i >= 0 && i < rows.length; i += dir) {
      if (fits(rows[i], corner)) { end = i; miss = 0; }
      // una fila sin nada distinto del fondo no puede estar dentro de un teléfono (tarjetas sueltas)
      else if (rows[i].l < 0 || ++miss > gapMax) break;
    }
    return end;
  };
  let top = extend(ai, -1);
  let bot = extend(ai, 1);
  // el cuerpo del teléfono es el tramo recto más largo (con los mismos cortes tolerados). Lo que sobresale arriba o abajo (sellos, tarjetas) no es teléfono.
  let runS = -1;
  let runE = -2;
  let s = -1;
  let gap = 0;
  for (let i = top; i <= bot; i++) {
    if (fits(rows[i], straight)) {
      if (s < 0) s = i;
      gap = 0;
      if (i - s > runE - runS) { runS = s; runE = i; }
    } else if (s >= 0 && (rows[i].l < 0 || ++gap > gapMax)) { s = -1; gap = 0; }
  }
  const span = bot - top + 1;
  const runLen = runE - runS + 1;
  const phoneW = medR - medL;
  if (runLen < span * 0.6 && runLen * g < img.h * 0.25) return reject("los bordes no son rectos: teléfono girado o forma irregular");
  // la proporción se mide con todo el teléfono, también lo que tapa una tarjeta encima
  const fullH = span * g;
  if (runLen < span) {
    const cornerRows = Math.ceil((phoneW * 0.15) / g);
    top = Math.max(top, runS - cornerRows);
    bot = Math.min(bot, runE + cornerRows);
  }
  const mid = rows.slice(top, bot + 1).filter((row) => fits(row, straight));
  const wobble = Math.max(std(mid.map((x) => x.l)), std(mid.map((x) => x.r))) / img.w;
  const phoneH = (bot - top + 1) * g;
  if (wobble > 0.012) return reject("los bordes no son rectos: teléfono girado o forma irregular");
  if (phoneW < img.w * 0.45) return reject(`el teléfono mide ${Math.round((phoneW / img.w) * 100)} % del ancho (mínimo 45 %)`);
  if (phoneW > img.w * 0.985) return reject("lo que difiere del fondo ocupa todo el ancho: no hay un teléfono separado del fondo");
  if ((phoneW * phoneH) / (img.w * img.h) < 0.25) return reject(`el teléfono cubre ${Math.round(((phoneW * phoneH) / (img.w * img.h)) * 100)} % de la imagen (mínimo 25 %)`);
  const ratio = phoneW / fullH;
  if (ratio < 0.38 || ratio > 0.95) return reject(`proporción ${ratio.toFixed(2)} fuera de la de un teléfono`);

  // marco: desde el borde exterior hacia adentro, mientras siga el color del marco
  const rowY = Math.min(img.h - 1, rows[Math.floor((top + bot) / 2)].y);
  const screenBg = clock ? rgbAt(img, Math.floor(Math.max(medL + 2, (clock.x - clock.h * 0.8) * img.w)), Math.floor((clock.y + clock.h / 2) * img.h)) : undefined;
  const maxBezel = Math.floor(phoneW * 0.09);
  const bezel = (from: number, dir: 1 | -1) => {
    const frame = rgbAt(img, from + dir, rowY);
    for (let i = 1; i < maxBezel; i++) {
      const c = rgbAt(img, from + dir * i, rowY);
      if (screenBg ? dist(c, screenBg) < 22 : dist(c, frame) > 40) return i;
    }
    return Math.floor(phoneW * 0.03);
  };
  const bezelL = bezel(medL, 1);
  const bezelR = bezel(medR, -1);
  const safety = Math.round(phoneW * 0.012);
  const left = medL + bezelL + safety;
  const right = medR - bezelR - safety;
  let y0 = rows[top].y + Math.max(bezelL, bezelR);
  if (clock && screenBg) {
    // desde el reloj hacia arriba, mientras siga el fondo de la barra de estado
    const cx = Math.floor(Math.max(left + 2, (clock.x - clock.h * 0.8) * img.w));
    let y = Math.floor((clock.y + clock.h / 2) * img.h);
    while (y > rows[top].y && dist(rgbAt(img, cx, y - 1), screenBg) < 22) y--;
    y0 = y;
  }
  const cropped = rows[bot].y + 2 * g >= img.h - 1;
  const y1 = cropped ? img.h : rows[bot].y - Math.max(bezelL, bezelR) - safety;
  if (right - left < img.w * 0.35 || y1 - y0 < img.h * 0.25) return reject("la pantalla interior quedó demasiado pequeña tras quitar el marco");
  const statusBottom = clock ? clock.y + clock.h * 1.8 : (y0 + (right - left) * 0.12) / img.h;
  return {
    framing: "framed",
    screen: { x: left / img.w, y: y0 / img.h, w: (right - left) / img.w, h: (y1 - y0) / img.h },
    statusBottom,
    cropped,
    notes,
  };
}

// ------------------------------------------------------------------ medida

export interface MeasureResult {
  theme: "light" | "dark";
  palette: AppPalette;
  metrics: ScreenMetrics;
  elevation: Elevation;
  radius?: number;
  /** ancho de la pantalla medida en px de la imagen (para convertir a pt) */
  screenPx: number;
}

/** Umbrales de "limpia" (ajustados con research/eval/ios-ajuste-*.json). */
export const CLEAN = { neutral: 0.8, colors: 6, photo: 0.25 };

interface Region {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function regionOf(img: Img, f: FrameResult): Region {
  const s = f.screen!;
  const x0 = Math.max(0, Math.round(s.x * img.w));
  const x1 = Math.min(img.w, Math.round((s.x + s.w) * img.w));
  const top = Math.round(Math.max(s.y, f.statusBottom ?? s.y) * img.h);
  const bottomRaw = Math.round((s.y + s.h) * img.h);
  // el indicador de inicio no es interfaz
  const y1 = Math.min(img.h, f.cropped ? bottomRaw : bottomRaw - Math.round((x1 - x0) * 0.07));
  return { x0, y0: Math.min(top, y1 - 1), x1, y1 };
}

/** Celdas de foto/ilustración: muchos colores y varios tonos. No votan en la paleta. */
export function photoMask(
  img: Img,
  r: Region,
  tile: number,
  flat: Rgb[] = [],
): { isPhoto: (x: number, y: number) => boolean; nearPhoto: (x: number, y: number) => boolean; share: number; solids: Array<{ rgb: Rgb; tile: number }>; tilesWide: number } {
  const tw = Math.ceil((r.x1 - r.x0) / tile);
  const th = Math.ceil((r.y1 - r.y0) / tile);
  const flags = new Uint8Array(tw * th);
  const solidAt = new Map<number, Rgb>();
  let photos = 0;
  for (let ty = 0; ty < th; ty++)
    for (let tx = 0; tx < tw; tx++) {
      const colors = new Set<number>();
      const hues = new Set<number>();
      let n = 0;
      let onFlat = 0;
      const modes = new Map<number, number>();
      const sums = new Map<number, number[]>();
      for (let y = r.y0 + ty * tile; y < Math.min(r.y1, r.y0 + (ty + 1) * tile); y++)
        for (let x = r.x0 + tx * tile; x < Math.min(r.x1, r.x0 + (tx + 1) * tile); x++) {
          const c = rgbAt(img, x, y);
          colors.add(((c.r >> 4) << 8) | ((c.g >> 4) << 4) | (c.b >> 4));
          if (chroma(c) > 34) hues.add(Math.floor(toOklch(c).H / 30));
          n++;
          if (flat.some((f) => dist(c, f) < 20)) onFlat++;
          const q = ((c.r >> 4) << 8) | ((c.g >> 4) << 4) | (c.b >> 4);
          modes.set(q, (modes.get(q) ?? 0) + 1);
          const acc = sums.get(q) ?? [0, 0, 0];
          acc[0] += c.r;
          acc[1] += c.g;
          acc[2] += c.b;
          sums.set(q, acc);
        }
      // un solo color vivo que llena la celda = botón o ícono (interfaz), no foto
      const [modeKey, modeN] = [...modes.entries()].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
      const ms = sums.get(modeKey) ?? [0, 0, 0];
      const modeRgb = modeN ? { r: Math.round(ms[0] / modeN), g: Math.round(ms[1] / modeN), b: Math.round(ms[2] / modeN), a: 1 } : { r: 0, g: 0, b: 0, a: 1 };
      const solidVivid = n > 0 && modeN / n >= 0.45 && chroma(modeRgb) >= 60;
      // foto = muchos colores, o poca área de los colores planos de la interfaz (fondo, superficies, texto)
      const textured = colors.size >= 22 || (colors.size >= 12 && hues.size >= 3);
      const offFlat = flat.length > 0 && n > 0 && onFlat / n < 0.45 && colors.size >= 5;
      if (textured || (offFlat && !solidVivid)) flags[ty * tw + tx] = 1;
      else if (solidVivid) solidAt.set(ty * tw + tx, modeRgb);
    }
  // cierre: dentro de una foto hay zonas lisas (cielo, pared) que por sí solas no parecen foto
  for (let pass = 0; pass < 2; pass++) {
    const next = flags.slice();
    for (let ty = 0; ty < th; ty++)
      for (let tx = 0; tx < tw; tx++) {
        if (flags[ty * tw + tx]) continue;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = ty + dy;
            const xx = tx + dx;
            if ((dx || dy) && yy >= 0 && yy < th && xx >= 0 && xx < tw && flags[yy * tw + xx]) n++;
          }
        if (n >= 5) next[ty * tw + tx] = 1;
      }
    flags.set(next);
  }
  for (const f of flags) photos += f;
  // borde de las fotos: la celda vecina mezcla foto e interfaz y no debe votar en la paleta
  const near = flags.slice();
  for (let ty = 0; ty < th; ty++)
    for (let tx = 0; tx < tw; tx++)
      if (flags[ty * tw + tx])
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = ty + dy;
            const xx = tx + dx;
            if (yy >= 0 && yy < th && xx >= 0 && xx < tw) near[yy * tw + xx] = 1;
          }
  const solids = [...solidAt.entries()].filter(([k]) => !near[k]).map(([tile, rgb]) => ({ rgb, tile }));
  return {
    solids,
    tilesWide: tw,
    nearPhoto: (x, y) => near[Math.floor((y - r.y0) / tile) * tw + Math.floor((x - r.x0) / tile)] === 1,
    isPhoto: (x, y) => flags[Math.floor((y - r.y0) / tile) * tw + Math.floor((x - r.x0) / tile)] === 1,
    share: photos / (tw * th || 1),
  };
}

function lineColor(img: Img, l: OcrLine, bg: Rgb): { rgb: Rgb; contrast: number } | undefined {
  const x0 = Math.max(0, Math.floor(l.x * img.w));
  const x1 = Math.min(img.w, Math.ceil((l.x + l.w) * img.w));
  const y0 = Math.max(0, Math.floor(l.y * img.h));
  const y1 = Math.min(img.h, Math.ceil((l.y + l.h) * img.h));
  const px: Array<{ c: Rgb; d: number }> = [];
  const stepX = Math.max(1, Math.floor((x1 - x0) / 80));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x += stepX) {
    const c = rgbAt(img, x, y);
    px.push({ c, d: dist(c, bg) });
  }
  if (px.length < 8) return undefined;
  px.sort((a, b) => b.d - a.d);
  const top = px.slice(0, Math.max(3, Math.floor(px.length * 0.12)));
  const rgb = {
    r: Math.round(top.reduce((s, p) => s + p.c.r, 0) / top.length),
    g: Math.round(top.reduce((s, p) => s + p.c.g, 0) / top.length),
    b: Math.round(top.reduce((s, p) => s + p.c.b, 0) / top.length),
    a: 1,
  };
  if (dist(rgb, bg) < 40) return undefined;
  return { rgb, contrast: contrastRatio(rgb, bg) };
}

/** Tamaño de cada grupo de celdas vecinas (8-vecindad). */
export function tileGroups(tiles: number[], tw: number): number[] {
  const set = new Set(tiles);
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (const t of tiles) {
    if (seen.has(t)) continue;
    let n = 0;
    const stack = [t];
    seen.add(t);
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const px = p % tw;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const q = p + dy * tw + dx;
          if ((dx || dy) && set.has(q) && !seen.has(q) && Math.abs((q % tw) - px) <= 1) {
            seen.add(q);
            stack.push(q);
          }
        }
    }
    sizes.push(n);
  }
  return sizes;
}

/** Radio de una esquina superior izquierda a partir de cuánto se mete el borde en las primeras filas. */
export function fitRadius(insets: number[]): number | undefined {
  if (insets.length < 3) return undefined;
  if (insets[0] <= 0.5) return 0;
  let best: { r: number; err: number } | undefined;
  for (let r = 1; r <= 80; r++) {
    let err = 0;
    for (let k = 0; k < insets.length; k++) {
      const yk = k + 0.5;
      const expect = yk >= r ? 0 : r - Math.sqrt(r * r - (r - yk) ** 2);
      err += (expect - insets[k]) ** 2;
    }
    if (!best || err < best.err) best = { r, err };
  }
  return best && best.err / insets.length < 2.5 ? best.r : undefined;
}

export function measureScreen(img: Img, f: FrameResult, ocr?: OcrLine[] | null): MeasureResult {
  const r = regionOf(img, f);
  const rw = r.x1 - r.x0;
  const rh = r.y1 - r.y0;
  const screenPx = Math.round((f.screen?.w ?? 1) * img.w);
  const pt = IPHONE_PT / screenPx; // pt por px
  const tile = Math.max(6, Math.round(rw / 60));
  // colores planos de la interfaz: los que ocupan área grande en toda la pantalla
  const flatBins = new Map<number, { n: number; r: number; g: number; b: number }>();
  const fstep = Math.max(2, Math.round(rw / 120));
  for (let y = r.y0; y < r.y1; y += fstep)
    for (let x = r.x0; x < r.x1; x += fstep) {
      const c = rgbAt(img, x, y);
      const k = ((c.r >> 3) << 10) | ((c.g >> 3) << 5) | (c.b >> 3);
      const e = flatBins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      e.n++;
      e.r += c.r;
      e.g += c.g;
      e.b += c.b;
      flatBins.set(k, e);
    }
  const flat = clusterColors(
    [...flatBins.values()].map((e) => ({ rgb: { r: Math.round(e.r / e.n), g: Math.round(e.g / e.n), b: Math.round(e.b / e.n), a: 1 }, w: e.n })),
    0.03,
    12,
  )
    .filter((c) => c.weight >= 0.015)
    .map((c) => c.rgb);
  const photo = photoMask(img, r, tile, flat);

  // paleta: muestras fuera de fotos, agrupadas en OKLab
  const step = Math.max(1, Math.round(rw / 220));
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  let neutral = 0;
  for (let y = r.y0; y < r.y1; y += step)
    for (let x = r.x0; x < r.x1; x += step) {
      if (photo.nearPhoto(x, y)) continue;
      const c = rgbAt(img, x, y);
      total++;
      if (toOklch(c).C < 0.035) neutral++;
      const k = ((c.r >> 3) << 10) | ((c.g >> 3) << 5) | (c.b >> 3);
      const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      e.n++;
      e.r += c.r;
      e.g += c.g;
      e.b += c.b;
      bins.set(k, e);
    }
  const samples: WeightedColor[] = [...bins.values()].map((e) => ({ rgb: { r: Math.round(e.r / e.n), g: Math.round(e.g / e.n), b: Math.round(e.b / e.n), a: 1 }, w: e.n }));
  const clusters = clusterColors(samples, 0.03, 16);
  const bg = clusters[0]?.rgb ?? { r: 255, g: 255, b: 255, a: 1 };
  const bgL = toOklab(bg).L;
  const theme: "light" | "dark" = bgL < 0.5 ? "dark" : "light";
  const surface = clusters.slice(1).find((c) => toOklch(c.rgb).C < 0.035 && c.weight >= 0.05 && Math.abs(toOklab(c.rgb).L - bgL) >= 0.015);

  // texto: el color de mayor contraste dentro de cada línea reconocida de la interfaz
  const s = f.screen!;
  const uiLines = (ocr ?? []).filter((l) => l.y >= (f.statusBottom ?? s.y) && l.y + l.h <= s.y + s.h + 0.01 && l.x >= s.x - 0.01 && l.x + l.w <= s.x + s.w + 0.01);
  // el texto escrito sobre fotos no dice nada del color de la interfaz
  const onPhoto = (l: OcrLine) => {
    const cx = Math.min(r.x1 - 1, Math.max(r.x0, Math.round((l.x + l.w / 2) * img.w)));
    const cy = Math.min(r.y1 - 1, Math.max(r.y0, Math.round((l.y + l.h / 2) * img.h)));
    return photo.isPhoto(cx, cy);
  };
  const colored = uiLines
    .map((l) => ({ l, c: lineColor(img, l, bg) }))
    .filter((x) => x.c) as Array<{ l: OcrLine; c: { rgb: Rgb; contrast: number } }>;
  let text: Rgb | undefined;
  let muted: Rgb | undefined;
  if (colored.length) {
    const hMed = median(colored.map((x) => x.l.h));
    const big = colored.filter((x) => x.l.h >= hMed && toOklch(x.c.rgb).C < 0.06);
    const small = colored.filter((x) => x.l.h < hMed && toOklch(x.c.rgb).C < 0.06);
    const pick = (xs: typeof colored) => clusterColors(xs.map((x) => ({ rgb: x.c.rgb, w: x.l.w * x.l.h })), 0.04, 4)[0]?.rgb;
    text = pick(big.length ? big : colored);
    const m = pick(small);
    if (m && text && deltaE(m, text) > 0.08 && contrastRatio(m, bg) < contrastRatio(text, bg)) muted = m;
  } else {
    text = clusters.filter((c) => c.weight >= 0.003).sort((a, b) => contrastRatio(b.rgb, bg) - contrastRatio(a.rgb, bg))[0]?.rgb;
    if (text && contrastRatio(text, bg) < 3) text = undefined;
  }
  // acento con evidencia de interfaz (los colores sueltos de fotos e ilustraciones no cuentan):
  // 1) texto de color (enlaces, horas, etiquetas); 2) botones o íconos de un color vivo sólido
  const vividOk = (c: Rgb) => {
    const o = toOklch(c);
    return o.C >= 0.08 && o.L >= 0.45 && deltaE(c, bg) > 0.1;
  };
  const textVivid = colored.filter((x) => !onPhoto(x.l) && vividOk(x.c.rgb)).map((x) => ({ rgb: x.c.rgb, w: x.l.w * x.l.h }));
  const solidTiles = photo.solids.filter((x) => vividOk(x.rgb));
  const byText = clusterColors(textVivid, 0.06, 4)[0];
  // un acento de interfaz se repite en lugares separados; una fuga de foto es un solo bloque
  const bySolid = clusterColors(solidTiles.map((x) => ({ rgb: x.rgb, w: 1 })), 0.06, 4).find((c) => {
    const tiles = solidTiles.filter((x) => deltaE(x.rgb, c.rgb) < 0.06).map((x) => x.tile);
    // botones e íconos: grupos de 2 a 30 celdas, en al menos dos lugares
    return tileGroups(tiles, photo.tilesWide).filter((n) => n >= 2 && n <= 30).length >= 2;
  });
  const accent = (textVivid.length >= 2 ? byText?.rgb : undefined) ?? bySolid?.rgb;

  const distinct = clusters.filter((c) => c.weight >= 0.01).length;
  const neutralShare = total ? neutral / total : 0;
  const bgShare = clusters[0]?.weight ?? 0;
  const metrics: ScreenMetrics = {
    neutral_share: +neutralShare.toFixed(3),
    distinct_colors: distinct,
    whitespace: +(bgShare * (1 - photo.share)).toFixed(3),
    photo_share: +photo.share.toFixed(3),
    text_density: uiLines.length ? +((uiLines.length / ((rh * pt) / 100)) || 0).toFixed(2) : undefined,
    clean: neutralShare >= CLEAN.neutral && distinct <= CLEAN.colors && photo.share <= CLEAN.photo,
  };

  const { elevation, radius } = measureElevation(img, r, bg, surface?.rgb, photo.isPhoto, pt, theme);
  const c = (x?: Rgb) => (x ? +contrastRatio(x, bg).toFixed(2) : undefined);
  return {
    theme,
    palette: {
      background: toHex(bg),
      surface: surface && toHex(surface.rgb),
      text: text && toHex(text),
      muted: muted && toHex(muted),
      accent: accent && toHex(accent),
      swatches: clusters.slice(0, 8).map((x) => ({ hex: x.hex, share: x.weight })),
      contrast: { text: c(text), muted: c(muted), accent: c(accent) },
    },
    metrics,
    elevation,
    radius,
    screenPx,
  };
}

/**
 * Elevación: bandas apenas más oscuras que el fondo alrededor de las tarjetas.
 * - banda ancha con degradado → sombra; - línea fina → borde; - superficie de otro tono → plana.
 */
function measureElevation(
  img: Img,
  r: Region,
  bg: Rgb,
  surface: Rgb | undefined,
  isPhoto: (x: number, y: number) => boolean,
  pt: number,
  theme: "light" | "dark",
): { elevation: Elevation; radius?: number } {
  const rw = r.x1 - r.x0;
  const rh = r.y1 - r.y0;
  const bgL = toOklab(bg).L;
  const Ls = new Float32Array(rw * rh);
  const halo = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const c = rgbAt(img, r.x0 + x, r.y0 + y);
      const L = toOklab(c).L;
      Ls[y * rw + x] = L;
      if (isPhoto(r.x0 + x, r.y0 + y) || chroma(c) > 18) continue;
      const d = theme === "light" ? bgL - L : L - bgL;
      if (d > 0.004 && d < 0.07) halo[y * rw + x] = 1;
    }
  // grosor local = la menor de las dos corridas (vertical u horizontal) que contienen al pixel
  const vRun = new Uint16Array(rw * rh);
  const hRun = new Uint16Array(rw * rh);
  for (let x = 0; x < rw; x++) {
    let y = 0;
    while (y < rh) {
      if (!halo[y * rw + x]) {
        y++;
        continue;
      }
      let e = y;
      while (e < rh && halo[e * rw + x]) e++;
      for (let k = y; k < e; k++) vRun[k * rw + x] = e - y;
      y = e;
    }
  }
  for (let y = 0; y < rh; y++) {
    let x = 0;
    while (x < rw) {
      if (!halo[y * rw + x]) {
        x++;
        continue;
      }
      let e = x;
      while (e < rw && halo[y * rw + e]) e++;
      for (let k = x; k < e; k++) hRun[y * rw + k] = e - x;
      x = e;
    }
  }
  const seen = new Uint8Array(rw * rh);
  let shadow = 0;
  let border = 0;
  let flatSurf = 0;
  const spreads: number[] = [];
  const minLong = rw * 0.12;
  for (let i = 0; i < rw * rh; i++) {
    if (!halo[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    const comp: number[] = [];
    let x0 = rw, x1 = 0, y0 = rh, y1 = 0;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const x = p % rw;
      const y = (p - x) / rw;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const q of [p - 1, p + 1, p - rw, p + rw]) {
        if (q < 0 || q >= rw * rh || seen[q] || !halo[q]) continue;
        if (Math.abs((q % rw) - x) > 1) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
    if (Math.max(x1 - x0, y1 - y0) < minLong) continue;
    const thick = median(comp.map((p) => Math.min(vRun[p], hRun[p])));
    const lStd = std(comp.filter((_, k) => k % 3 === 0).map((p) => Ls[p]));
    const boxArea = (x1 - x0 + 1) * (y1 - y0 + 1);
    // una línea fina que no encierra nada es un divisor de lista, no el borde de una tarjeta
    if (thick <= 2 && (x1 - x0 < rw * 0.06 || y1 - y0 < rh * 0.03)) continue;
    if (thick <= 2) border++;
    else if (lStd >= 0.003 && comp.length < boxArea * 0.6) {
      shadow++;
      spreads.push(thick * pt);
    } else flatSurf++;
  }

  // tarjetas de otro tono (superficie): cuántas y su radio
  const radii: number[] = [];
  let cards = 0;
  if (surface) {
    const sm = new Uint8Array(rw * rh);
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) if (deltaE(rgbAt(img, r.x0 + x, r.y0 + y), surface) < 0.02) sm[y * rw + x] = 1;
    const seen2 = new Uint8Array(rw * rh);
    for (let i = 0; i < rw * rh; i++) {
      if (!sm[i] || seen2[i]) continue;
      const stack = [i];
      seen2[i] = 1;
      let n = 0;
      let x0 = rw, x1 = 0, y0 = rh, y1 = 0;
      while (stack.length) {
        const p = stack.pop()!;
        n++;
        const x = p % rw;
        const y = (p - x) / rw;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (const q of [p - 1, p + 1, p - rw, p + rw]) {
          if (q < 0 || q >= rw * rh || seen2[q] || !sm[q]) continue;
          if (Math.abs((q % rw) - x) > 1) continue;
          seen2[q] = 1;
          stack.push(q);
        }
      }
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      if (bw * bh < rw * rh * 0.012 || bw > rw * 0.995 || n < bw * bh * 0.45) continue;
      cards++;
      // esquina superior izquierda: cuánto se mete el borde en las primeras filas
      const insets: number[] = [];
      for (let k = 0; k < Math.min(10, bh); k++) {
        let ins = 0;
        while (ins < bw / 2 && !sm[(y0 + k) * rw + x0 + ins]) ins++;
        insets.push(ins);
      }
      const rad = fitRadius(insets);
      if (rad !== undefined) radii.push(rad * pt);
    }
  }
  const edges = shadow + border;
  let style: Elevation["style"] = "none";
  if (shadow >= 2 && border >= 2 && Math.max(shadow, border) / Math.min(shadow, border) < 1.5) style = "mixed";
  else if (shadow >= 2 && shadow >= border) style = "shadow";
  else if (border >= 2 && border > shadow) style = "border";
  else if (cards + flatSurf >= 1 && edges < 2) style = "flat";
  const radius = radii.length ? Math.round(median(radii)) : undefined;
  return {
    elevation: { cards: cards + shadow, shadow, border, flat: cards + flatSurf, style, spread: spreads.length ? Math.round(median(spreads)) : undefined },
    radius,
  };
}

/** Separa el texto de la interfaz (dentro de la pantalla) del titular de marketing (fuera). */
export function splitText(ocr: OcrLine[] | null | undefined, f: FrameResult): { text: string[]; caption?: string } {
  if (!ocr?.length) return { text: [] };
  const s = f.screen;
  if (!s) return { text: [], caption: ocr.map((l) => l.t).join(" ").slice(0, 300) || undefined };
  const inside = (l: OcrLine) => l.y + l.h / 2 >= s.y && l.y + l.h / 2 <= s.y + s.h && l.x + l.w / 2 >= s.x && l.x + l.w / 2 <= s.x + s.w;
  const sb = f.statusBottom ?? s.y;
  const text = ocr.filter((l) => inside(l) && l.y >= sb - 0.005).sort((a, b) => a.y - b.y || a.x - b.x).map((l) => l.t.trim()).filter(Boolean);
  const caption = ocr.filter((l) => !inside(l)).sort((a, b) => a.y - b.y || a.x - b.x).map((l) => l.t.trim()).join(" ").replace(/\s+/g, " ").slice(0, 300);
  return { text: text.slice(0, 80), caption: caption || undefined };
}
