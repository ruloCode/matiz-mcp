// Corre DENTRO de una pantalla del Estudio ya renderizada (JS plano: lo inyecta Playwright).
// Devuelve problemas medidos (no opiniones) y las cajas de los elementos que se pueden
// señalar con un comentario en el lienzo.
(opts) => {
  // el ancho PEDIDO: con emulación móvil Chromium agranda el viewport para que quepa lo ancho,
  // y entonces innerWidth ya no delata el desborde
  const vw = opts.width || window.innerWidth;
  const doc = document.documentElement;
  const sx = window.scrollX, sy = window.scrollY;

  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  /** Cualquier color CSS (oklch, color-mix, rgb…) → [r,g,b,a 0..1] usando el propio navegador. */
  const rgba = (str) => {
    if (!str || str === "transparent") return [0, 0, 0, 0];
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "#000";
    cx.fillStyle = str;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, bottom) => [0, 1, 2].map((i) => Math.round(top[i] * top[3] + bottom[i] * (1 - top[3]))).concat(1);
  const hex = (c) => "#" + c.slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && parseFloat(s.opacity) > 0.05;
  };
  const path = (el) => {
    const parts = [];
    let e = el;
    while (e && e.nodeType === 1 && e !== document.body && parts.length < 5) {
      let p = e.tagName.toLowerCase();
      if (e.id) { parts.unshift(p + "#" + e.id); break; }
      const sib = e.parentElement ? Array.from(e.parentElement.children).filter((c) => c.tagName === e.tagName) : [];
      if (sib.length > 1) p += `:nth-of-type(${sib.indexOf(e) + 1})`;
      parts.unshift(p);
      e = e.parentElement;
    }
    return parts.join(" > ");
  };
  const text = (el) => (el.innerText || el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("placeholder") || "").replace(/\s+/g, " ").trim().slice(0, 90);
  const desc = (el) => {
    const r = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      text: text(el),
      classes: (el.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 10).join(" "),
      path: path(el),
      box: [Math.round(r.left + sx), Math.round(r.top + sy), Math.round(r.width), Math.round(r.height)],
    };
  };

  const all = Array.from(document.body.querySelectorAll("*")).slice(0, 9000);

  // 1) desborde horizontal: el culpable es el elemento que se sale y cuyo padre no
  const overflow = { scrollWidth: doc.scrollWidth, viewport: vw, culprits: [] };
  if (doc.scrollWidth > vw + 1) {
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.right <= vw + 1) continue;
      const pr = el.parentElement && el.parentElement.getBoundingClientRect();
      if (pr && pr.right > vw + 1 && el.parentElement !== document.body) continue;
      overflow.culprits.push({ ...desc(el), right: Math.round(r.right) });
      if (overflow.culprits.length >= 5) break;
    }
  }

  // 2) imágenes rotas
  const brokenImages = Array.from(document.images)
    .filter((i) => i.complete && i.naturalWidth === 0)
    .map((i) => (i.currentSrc || i.src || "").slice(0, 160))
    .slice(0, 8);

  // 3) contraste de cada texto contra su fondo real (el primer ancestro con fondo opaco)
  const pageBg = rgba(getComputedStyle(document.body).backgroundColor)[3] > 0 ? rgba(getComputedStyle(document.body).backgroundColor) : rgba(getComputedStyle(doc).backgroundColor);
  const base = pageBg[3] > 0 ? pageBg : [255, 255, 255, 1];
  const lowContrast = [];
  const seenText = new Set();
  let checked = 0;
  for (const el of all) {
    if (checked > 2500) break;
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own || !visible(el)) continue;
    checked++;
    const s = getComputedStyle(el);
    let fg = rgba(s.color);
    if (fg[3] === 0) continue;
    // fondo: se apilan los fondos de los ancestros hasta uno opaco; si hay imagen/degradado en medio no se puede afirmar nada
    let bg = null, unknown = false;
    const stack = [];
    for (let a = el; a; a = a.parentElement) {
      const as = getComputedStyle(a);
      if (as.backgroundImage && as.backgroundImage !== "none") { unknown = true; break; }
      const c = rgba(as.backgroundColor);
      if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; }
    }
    if (unknown) continue;
    bg = stack.reduceRight((acc, c) => over(c, acc), base);
    fg = over(fg, bg);
    const size = parseFloat(s.fontSize);
    const bold = parseInt(s.fontWeight, 10) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const r = ratio(fg, bg);
    const min = large ? 3 : 4.5;
    if (r < min) {
      const t = text(el);
      if (!t || seenText.has(t)) continue;
      seenText.add(t);
      lowContrast.push({ ...desc(el), ratio: Math.floor(r * 100) / 100, min, fg: hex(fg), bg: hex(bg), size: Math.round(size) });
    }
  }
  lowContrast.sort((a, b) => a.ratio - b.ratio);

  // 4) fuentes del tablero que se usan pero no cargaron (sin red, o la familia no existe en Google Fonts)
  const loaded = new Set(Array.from(document.fonts).filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")));
  const usedFirst = new Set();
  for (const el of all.slice(0, 3000)) {
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own) usedFirst.add(getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "").trim());
  }
  usedFirst.add(getComputedStyle(document.body).fontFamily.split(",")[0].replace(/["']/g, "").trim());
  const missingFonts = (opts.fonts || []).filter((f) => usedFirst.has(f) && !loaded.has(f));

  // 5) objetivos táctiles chicos (solo móvil/tablet): < 32 px es difícil de tocar
  // texto por debajo del mínimo de la plataforma (iOS: 11 pt según la HIG)
  function tinyText() {
    if (!opts.minText) return [];
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      if (out.length >= 8) break;
      const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
      if (!own || !visible(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < opts.minText - 0.01) out.push(Object.assign(desc(el), { size: fs }));
    }
    return out;
  }

  // barra de pestañas de iOS: una franja fija pegada abajo, casi de todo el ancho, con sus botones.
  // Más de 5 en iPhone: la quinta se vuelve «More» (HIG, Tab bars; UITabBarController).
  function tabBar() {
    if (!opts.minText) return null;
    const vh = innerHeight, vw = innerWidth;
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "sticky") continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < vh - 4 || r.height > 140 || r.width < vw * 0.8 || !visible(el)) continue;
      const items = Array.from(el.querySelectorAll("a, button, [role=tab]")).filter((x) => visible(x) && !x.parentElement.closest("a, button, [role=tab]"));
      if (items.length >= 2) return Object.assign(desc(el), { items: items.length });
    }
    return null;
  }

  const smallTargets = [];
  if (opts.touch) {
    for (const el of document.querySelectorAll("a[href], button, [role=button], input, select, textarea")) {
      if (!visible(el)) continue;
      if (el.closest("p, li") && el.tagName === "A") continue; // enlaces dentro de un párrafo
      const r = el.getBoundingClientRect();
      const min = opts.minTarget || 32;
      if (r.width < min || r.height < min) smallTargets.push(desc(el));
      if (smallTargets.length >= 8) break;
    }
  }

  // 6) textos encimados: dos bloques de texto (hojas) que se pisan. Los desbordes no lo ven
  //    (todo cabe en el ancho) y en móvil es el error más común de un layout con absolute.
  const leaves = [];
  for (const el of all) {
    if (leaves.length >= 500) break;
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own || !visible(el)) continue;
    // la caja del TEXTO (no la del elemento): un bloque ancho con poco texto no "pisa" nada
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
    if (rects.length) leaves.push({ el, rects });
  }
  const overlaps = [];
  const area = (r) => r.width * r.height;
  for (let i = 0; i < leaves.length && overlaps.length < 6; i++)
    for (let j = i + 1; j < leaves.length && overlaps.length < 6; j++) {
      const a = leaves[i], b = leaves[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      let hit = 0, small = 0;
      for (const ra of a.rects)
        for (const rb of b.rects) {
          const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (w > 2 && h > 2) { hit += w * h; small = Math.max(small, Math.min(area(ra), area(rb))); }
        }
      if (hit > 0 && hit / small > 0.15) overlaps.push({ a: desc(a.el), b: desc(b.el), share: Math.round((hit / small) * 100) });
    }

  // 7) cajas señalables para los comentarios del lienzo
  const TARGET = "h1,h2,h3,h4,h5,h6,p,a,button,img,svg,input,textarea,select,label,li,nav,header,footer,section,article,figure,blockquote,table,form,[role=button]";
  const targets = [];
  for (const el of document.body.querySelectorAll(TARGET)) {
    if (targets.length >= 900) break;
    if (!visible(el)) continue;
    targets.push(desc(el));
  }
  // bloques de primer nivel (secciones aunque sean <div>)
  const top = document.body.children.length === 1 && document.body.firstElementChild.children.length > 1 ? document.body.firstElementChild.children : document.body.children;
  for (const el of Array.from(top)) if (visible(el) && el.getBoundingClientRect().height > 60) targets.push({ ...desc(el), block: true });

  const tailwind = Array.from(document.querySelectorAll("style")).some((s) => /tailwindcss v4/.test(s.textContent || ""));
  return {
    width: vw,
    height: Math.max(doc.scrollHeight, document.body.scrollHeight),
    tailwind,
    empty: !document.body.innerText.trim() && !document.images.length && !document.querySelector("svg"),
    issues: { overflow, brokenImages, lowContrast: lowContrast.slice(0, 10), missingFonts, smallTargets, overlaps, tinyText: tinyText(), tabBar: tabBar() },
    minTarget: opts.minTarget || 32,
    targets,
  };
}
