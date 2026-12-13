// Cliente de la API pública de Apple (iTunes Search/Lookup): sin cuenta ni key.
// https://performance-partners.apple.com/search-api
const BASE = "https://itunes.apple.com";

export interface StoreApp {
  trackId: number;
  trackName: string;
  artistName: string;
  sellerName?: string;
  primaryGenreName: string;
  genres?: string[];
  description?: string;
  trackViewUrl: string;
  screenshotUrls?: string[];
  ipadScreenshotUrls?: string[];
  artworkUrl512?: string;
  averageUserRating?: number;
  userRatingCount?: number;
  bundleId?: string;
  kind?: string;
}

async function getJson(url: string, fetchImpl: typeof fetch = fetch): Promise<{ resultCount: number; results: StoreApp[] }> {
  // Apple limita a ~20 consultas por minuto y responde 403/429 al pasarse: se espera y reintenta
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    let wait = 800 * (i + 1);
    try {
      const r = await fetchImpl(url, { headers: { accept: "application/json" } });
      if (r.status === 403 || r.status === 429) {
        wait = 15_000 * (i + 1);
        throw new Error(`App Store respondió ${r.status} (límite de consultas; reintento en ${wait / 1000} s)`);
      }
      if (!r.ok) throw new Error(`App Store respondió ${r.status}`);
      return (await r.json()) as { resultCount: number; results: StoreApp[] };
    } catch (e) {
      last = e;
      if (i < 3) await new Promise((res) => setTimeout(res, wait));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export async function lookupApp(id: number, country = "us", fetchImpl?: typeof fetch): Promise<StoreApp | undefined> {
  const d = await getJson(`${BASE}/lookup?id=${id}&country=${encodeURIComponent(country)}&entity=software`, fetchImpl);
  return d.results.find((r) => r.trackId === id && (r.kind ?? "software") === "software");
}

/** Varias apps en una sola consulta (la API acepta ids separados por coma): cuida el límite de Apple. */
export async function lookupApps(ids: number[], country = "us", fetchImpl?: typeof fetch): Promise<Map<number, StoreApp>> {
  const out = new Map<number, StoreApp>();
  for (let i = 0; i < ids.length; i += 50) {
    const d = await getJson(`${BASE}/lookup?id=${ids.slice(i, i + 50).join(",")}&country=${encodeURIComponent(country)}&entity=software`, fetchImpl);
    for (const r of d.results) if (r.trackId) out.set(r.trackId, r);
  }
  return out;
}

export async function searchApps(term: string, country = "us", limit = 5, fetchImpl?: typeof fetch): Promise<StoreApp[]> {
  const d = await getJson(
    `${BASE}/search?term=${encodeURIComponent(term)}&entity=software&country=${encodeURIComponent(country)}&limit=${limit}`,
    fetchImpl,
  );
  return d.results;
}

/** Id de App Store desde una URL (apps.apple.com/…/id123456), un número o "id123456". */
export function storeIdFrom(input: string): number | undefined {
  const m = input.trim().match(/(?:^|\/id|^id)(\d{6,12})(?:$|[/?#])/);
  return m ? +m[1] : /^\d{6,12}$/.test(input.trim()) ? +input.trim() : undefined;
}

/** País desde una URL de App Store (apps.apple.com/co/app/…). */
export function countryFrom(input: string): string | undefined {
  const m = input.match(/apps\.apple\.com\/([a-z]{2})\//i);
  return m ? m[1].toLowerCase() : undefined;
}

/** Resuelve una app por URL, id o nombre (el primer resultado cuyo nombre empiece igual). */
export async function resolveApp(input: string, country = "us", fetchImpl?: typeof fetch): Promise<StoreApp | undefined> {
  const id = storeIdFrom(input);
  const c = countryFrom(input) ?? country;
  if (id) return lookupApp(id, c, fetchImpl);
  const results = await searchApps(input, c, 8, fetchImpl);
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
  const q = norm(input);
  return results.find((r) => norm(r.trackName) === q) ?? results.find((r) => norm(r.trackName).startsWith(q)) ?? results[0];
}

/**
 * La CDN de Apple sirve cualquier tamaño cambiando el último segmento:
 * …/iPhone_1.png/392x696bb.jpg → …/iPhone_1.png/886x0w.jpg
 */
export function screenshotUrl(url: string, width: number, ext: "jpg" | "png" = "jpg"): string {
  const i = url.lastIndexOf("/");
  return `${url.slice(0, i)}/${width}x0w.${ext}`;
}

export function appSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[:–—|-]\s/)[0]
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "app"
  );
}
