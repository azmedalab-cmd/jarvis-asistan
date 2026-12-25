import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import { build, HEAD, jsonLength, plan, type Plan } from "../src/atolye/glb";
import type { Credit, Found, Search } from "../src/atolye/types";
import { fold } from "../src/core/text";
import { t } from "../src/i18n";

/**
 * Atölye'nin 3D modelleri. Arama Sketchfab'ın herkese açık aramasında yapılır; dosyalar aynı modellerin açık lisanslı
 * kopyalarını tutan Objaverse'ten gelir. İkisi de ücretsizdir, anahtar ve üyelik istemez. Bir modelin yalnızca biçimi
 * okunur: resimleri ve malzemesi indirilmez, içindeki bağlantılar açılmaz.
 */
const HOSTS = /^(?:api\.sketchfab\.com|media\.sketchfab\.com|huggingface\.co|(?:[a-z0-9-]+\.)+hf\.co)$/;
const OBJAVERSE = "https://huggingface.co/datasets/allenai/objaverse/resolve/main";
const AGENT = { "user-agent": "atolye-3d/1.0" };

/** Bir modelin en çok indirilecek boyu */
const MAX_BYTES = 40_000_000;
const MAX_FACES = 500_000;
/** Saklanan modellerin toplamı bunu geçince en uzun süredir açılmayanlar silinir. */
const KEEP_BYTES = 400_000_000;
/** Başlıkla birlikte bu kadarı ilk istekte okunur; çoğu modelin açıklaması sığar. */
const FIRST = 96 * 1024;
/** Aradaki boşluk bundan küçükse iki istek yerine bir istek yapılır. */
const GAP = 64 * 1024;
const HEX = 11;
const FOLDERS = 256;

type Fetch = typeof fetch;
interface Hit extends Credit {
  id: string;
  thumb: string;
  score: number;
  /** Aranan her söz adında geçiyor */
  exact: boolean;
}
interface Saved extends Credit {
  id: string;
  triangles: number;
  parts: number;
  thumb: string;
  /** Hangi sözle istendiği */
  asked: string[];
}

export class Models {
  private index?: Promise<Float64Array>;
  private plans = new Map<string, { url: string; plan: Plan }>();
  private hits = new Map<string, Found>();

  constructor(
    private folder: string,
    private fetcher: Fetch = fetch,
  ) {}

  /** `words` İngilizcedir. `fresh`: daha önce seçileni değil, yeniden ara. */
  async search(words: string, fresh = false): Promise<Search> {
    const asked = fold(words).slice(0, 80);
    if (!asked) return { found: [], near: [] };
    if (!fresh) {
      const saved = (await this.saved()).find((s) => s.asked.includes(asked));
      if (saved) return { found: [{ ...saved, saved: true }], near: [] };
    }
    // Biri takılırsa öbürü boşuna beklenmesin; ikisi de gerekli.
    const [rows, index] = await Promise.all([this.sketchfab(asked), this.objaverse()]);
    const hits = rank(rows, asked).filter((h) => folderOf(index, h.id) !== null);
    const exact = await this.check(hits.filter((h) => h.exact), index);
    return exact.length ? { found: exact, near: [] } : { found: [], near: await this.check(hits.filter((h) => !h.exact), index) };
  }

  /** `asked`: sonraki aramada doğrudan bu gelsin diye saklanan söz */
  async load(id: string, asked: string): Promise<{ bytes: Uint8Array; credit: Credit }> {
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Error(t("Bu model açılamaz."));
    const key = fold(String(asked)).slice(0, 80);
    const file = path.join(this.folder, `${id}.glb`);
    const known = (await this.saved()).find((s) => s.id === id);
    if (known) {
      const bytes = await readFile(file);
      const now = new Date();
      await utimes(file, now, now).catch(() => {});
      if (key && !known.asked.includes(key)) await this.note({ ...known, asked: [...known.asked, key] });
      return { bytes, credit: creditOf(known) };
    }
    const found = this.hits.get(id);
    if (!found) throw new Error(t("Bu modeli önce aramak gerekiyor."));
    const { url, plan: p } = this.plans.get(id) ?? (await this.open(id, folderOf(await this.objaverse(), id)));
    const chunks = await this.pieces(url, p);
    const bytes = build(p, (v) => {
      const c = chunks.find((x) => v.from >= x.from && v.from + v.length <= x.from + x.bytes.byteLength)!;
      return c.bytes.subarray(v.from - c.from, v.from - c.from + v.length);
    });
    await write(file, bytes);
    const { saved: _, ...rest } = found;
    // Başka bir modelle eşleşen söz artık bunu gösterir.
    for (const s of await this.saved()) if (key && s.asked.includes(key)) await this.note({ ...s, asked: s.asked.filter((x) => x !== key) });
    await this.note({ ...rest, asked: key ? [key] : [] });
    await this.tidy(id);
    return { bytes, credit: creditOf(found) };
  }

  // ---- İnternet ----

  /** Yalnızca izinli adreslere gider; yönlendirme de aynı süzgeçten geçer. */
  private async request(address: string, headers: Record<string, string> = {}, ms = 15_000): Promise<{ res: Response; url: string }> {
    let url = address;
    for (let hop = 0; hop < 5; hop++) {
      const u = new URL(url);
      if (u.protocol !== "https:" || !HOSTS.test(u.hostname)) throw new Error(t("Bu adres okunamaz."));
      const res = await this.fetcher(url, { headers: { ...AGENT, ...headers }, redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(ms) });
      const to = res.status >= 300 && res.status < 400 && res.headers.get("location");
      if (!to) {
        if (!res.ok) throw new Error(t`Kaynak cevap vermedi (${res.status}).`);
        return { res, url };
      }
      await res.body?.cancel();
      url = new URL(to, url).href;
    }
    throw new Error(t("Kaynak cevap vermedi."));
  }

  /** Bağlantı ara sıra bir an kopuyor; aynı istek biraz sonra yeniden denenince geliyor. */
  private async twice<T>(work: () => Promise<T>): Promise<T> {
    return work().catch(() => new Promise((r) => setTimeout(r, 700)).then(work));
  }

  private async sketchfab(q: string): Promise<any[]> {
    const query = new URLSearchParams({ type: "models", downloadable: "true", q, count: "24", max_face_count: String(MAX_FACES) });
    const { results } = await this.twice(async () => (await this.request(`https://api.sketchfab.com/v3/search?${query}`)).res.json() as Promise<any>);
    return Array.isArray(results) ? results : [];
  }

  private async bytes(url: string, from: number, length: number): Promise<{ bytes: Uint8Array; total: number; url: string }> {
    const { res, url: at } = await this.request(url, { range: `bytes=${from}-${from + length - 1}` }, 60_000);
    const total = Number(res.headers.get("content-range")?.split("/")[1]);
    if (res.status !== 206 || !(total > 0)) throw new Error(t("Kaynak cevap vermedi."));
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength !== Math.min(length, total - from)) throw new Error(t("Model yarım geldi."));
    return { bytes, total, url: at };
  }

  /** Modelin başlığını okur: açılabiliyor mu, kaç parça, hangi baytlar gerekli? */
  private async open(id: string, folder: number | null): Promise<{ url: string; plan: Plan }> {
    if (folder === null) throw new Error(t("Bu model indirilemiyor."));
    const head = await this.bytes(`${OBJAVERSE}/glbs/000-${String(folder).padStart(3, "0")}/${id}.glb`, 0, FIRST);
    const length = jsonLength(head.bytes);
    const json = head.bytes.byteLength >= HEAD + length ? head.bytes.subarray(HEAD, HEAD + length) : (await this.bytes(head.url, HEAD, length)).bytes;
    const p = plan(json, head.total);
    if (p.bytes > MAX_BYTES) throw new Error(t("Bu model çok büyük."));
    const opened = { url: head.url, plan: p };
    this.plans.set(id, opened);
    return opened;
  }

  private async pieces(url: string, p: Plan): Promise<{ from: number; bytes: Uint8Array }[]> {
    const spans: { from: number; to: number }[] = [];
    for (const v of [...p.views].sort((a, b) => a.from - b.from)) {
      const last = spans.at(-1);
      if (last && v.from - last.to < GAP) last.to = Math.max(last.to, v.from + v.length);
      else spans.push({ from: v.from, to: v.from + v.length });
    }
    if (spans.reduce((n, s) => n + s.to - s.from, 0) > MAX_BYTES * 1.5) throw new Error(t("Bu model çok büyük."));
    const out: { from: number; bytes: Uint8Array }[] = [];
    const next = async (): Promise<void> => {
      for (let s = spans.shift(); s; s = spans.shift()) {
        const { from, to } = s;
        out.push({ from, bytes: (await this.twice(() => this.bytes(url, from, to - from))).bytes });
      }
    };
    await Promise.all([next(), next(), next(), next()]);
    return out;
  }

  /** En uygun üçü: açılabildiği görülen, küçük resmi alınmış. Parçalarına ayrılabilenler öne geçer. */
  private async check(hits: Hit[], index: Float64Array): Promise<Found[]> {
    const opened = await Promise.all(
      hits.slice(0, 7).map(async (h) => {
        const p = (await this.open(h.id, folderOf(index, h.id)).catch(() => null))?.plan;
        return p ? [{ h, p, score: h.score + (p.parts > 1 ? 0.35 : 0) - (p.triangles > 300_000 ? 0.25 : 0) }] : [];
      }),
    );
    const best = opened.flat().sort((a, b) => b.score - a.score).slice(0, 3);
    return Promise.all(
      best.map(async ({ h, p }) => {
        const found: Found = { ...creditOf(h), id: h.id, triangles: p.triangles, parts: p.parts, thumb: await this.picture(h.thumb), saved: false };
        this.hits.set(h.id, found);
        return found;
      }),
    );
  }

  private async picture(url: string): Promise<string> {
    try {
      const { res } = await this.twice(() => this.request(url, {}, 5_000));
      const type = res.headers.get("content-type")?.split(";")[0] ?? "";
      const data = Buffer.from(await res.arrayBuffer());
      return /^image\/(?:jpeg|png|webp)$/.test(type) && data.length < 1_000_000 ? `data:${type};base64,${data.toString("base64")}` : "";
    } catch {
      return "";
    }
  }

  // ---- Objaverse'in içindekiler: 800 bin numara ve klasörü. Bir kez indirilir (20 MB), 6 MB olarak saklanır ----

  private objaverse(): Promise<Float64Array> {
    this.index ??= this.readIndex().catch((e) => {
      this.index = undefined;
      throw e;
    });
    return this.index;
  }

  private async readIndex(): Promise<Float64Array> {
    const file = path.join(this.folder, "icindekiler.bin");
    const old = await readFile(file).catch(() => null);
    if (old && old.byteLength % 8 === 0 && old.byteLength > 8_000) return new Float64Array(new Uint8Array(old).buffer);
    const { res } = await this.request(`${OBJAVERSE}/object-paths.json.gz`, {}, 180_000);
    const keys: number[] = [];
    let rest = "";
    for await (const chunk of Readable.fromWeb(res.body as any).pipe(createGunzip())) {
      const text = rest + (chunk as Buffer).toString("latin1");
      let end = 0;
      for (const m of text.matchAll(/glbs\/000-(\d{3})\/([0-9a-f]{32})\.glb/g)) {
        keys.push(keyOf(m[2]!) + Number(m[1]));
        end = m.index + m[0].length;
      }
      rest = text.slice(Math.max(end, text.length - 100));
    }
    if (keys.length < 1000) throw new Error(t("Model listesi okunamadı."));
    const index = Float64Array.from(keys).sort();
    await write(file, new Uint8Array(index.buffer));
    return index;
  }

  // ---- Saklananlar ----

  private async saved(): Promise<Saved[]> {
    const files = (await readdir(this.folder).catch(() => [])).filter((x) => /^[0-9a-f]{32}\.json$/.test(x));
    const rows = await Promise.all(files.map(async (x) => JSON.parse(await readFile(path.join(this.folder, x), "utf8")) as Saved).map((x) => x.catch(() => null)));
    return rows.filter((x): x is Saved => !!x && Array.isArray(x.asked));
  }
  private note(s: Saved): Promise<void> {
    return write(path.join(this.folder, `${s.id}.json`), JSON.stringify(s));
  }
  private async tidy(keep: string): Promise<void> {
    const files = (await readdir(this.folder)).filter((x) => /^[0-9a-f]{32}\.glb$/.test(x));
    const rows = await Promise.all(files.map(async (x) => ({ id: x.slice(0, 32), ...(await stat(path.join(this.folder, x)).then((s) => ({ size: s.size, at: s.mtimeMs }))) })));
    let sum = rows.reduce((n, r) => n + r.size, 0);
    for (const r of rows.sort((a, b) => a.at - b.at)) {
      if (sum <= KEEP_BYTES || r.id === keep) continue;
      sum -= r.size;
      await Promise.all(["glb", "json"].map((x) => rm(path.join(this.folder, `${r.id}.${x}`), { force: true })));
    }
  }
}

/** Önce yanına yazıp sonra yer değiştirir: yarıda kesilen indirme sağlam sanılmasın. */
async function write(file: string, data: Uint8Array | string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.yeni`, data);
  await rename(`${file}.yeni`, file);
}

const creditOf = ({ name, author, license, link }: Credit): Credit => ({ name, author, license, link });

/** Numaranın başı ve klasörü tek sayıda; sayı 2^53'ün altında kalır. */
const keyOf = (id: string) => parseInt(id.slice(0, HEX), 16) * FOLDERS;
export function folderOf(index: Float64Array, id: string): number | null {
  const key = keyOf(id);
  let [lo, hi] = [0, index.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (index[mid]! < key) lo = mid + 1;
    else hi = mid;
  }
  const folder = (index[lo] ?? Infinity) - key;
  return folder < FOLDERS ? folder : null;
}

/** Modelin ne olduğunu değiştirmeyen sözler */
const PLAIN = new Set("3d model lowpoly low poly high the a an of and with for free download rigged animated animation pbr game ready realistic printable print scan obj fbx blender v1 v2 01 1 2".split(" "));
const same = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

/**
 * Adı aranana en çok benzeyen başta. İngilizcede asıl şey sonda söylenir: "V8 Engine" motordur, "Engine Car Candle"
 * değildir; "Eiffel Tower Telephone" da kule değildir.
 */
export function rank(rows: any[], asked: string): Hit[] {
  const want = asked.split(" ").filter(Boolean);
  return rows
    .flatMap((r): Hit[] => {
      const license = r?.license?.label;
      const uid = r?.uid;
      if (typeof uid !== "string" || !/^[0-9a-f]{32}$/.test(uid) || typeof r.name !== "string" || r.isAgeRestricted === true) return [];
      if (typeof license !== "string" || !/^CC/.test(license) || /NoDerivs|NoDerivatives/i.test(license)) return [];
      // "Heart, low poly" ve "Jet Engine | Turbofan": asıl ad ayraçtan öncedir.
      const all = fold(r.name).split(" ").filter((w) => w && !PLAIN.has(w));
      const first = fold(r.name.split(/[|,:(\[–—]| - /)[0]!).split(" ").filter((w) => w && !PLAIN.has(w));
      const hit = want.filter((w) => all.some((n) => same(n, w))).length;
      if (!hit) return [];
      const title = want.every((w) => first.some((n) => same(n, w))) ? first : all;
      const last = same(title.at(-1) ?? "", want.at(-1)!);
      const share = hit / Math.max(title.length, want.length);
      const exact = hit === want.length && (last || share >= 0.75);
      const images: any[] = Array.isArray(r.thumbnails?.images) ? r.thumbnails.images : [];
      const thumb = images.filter((x) => typeof x?.url === "string" && x.width >= 200).sort((a, b) => a.width - b.width)[0]?.url ?? "";
      const likes = Math.log10(1 + (Number(r.likeCount) || 0));
      return [{
        id: uid, name: r.name.slice(0, 80), author: String(r.user?.displayName ?? r.user?.username ?? "").slice(0, 60), license, thumb, exact,
        link: `https://sketchfab.com/3d-models/${uid}`, score: 2 * share + (last ? 0.6 : 0) + 0.3 * likes,
      }];
    })
    .sort((a, b) => b.score - a.score);
}
