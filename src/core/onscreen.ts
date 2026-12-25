import { fold } from "./text";

/**
 * "Ekranımda ne var": öndeki pencerenin yazısını toparlar ve anahtarsız özetler. Yazıyı ana süreç okur (`electron/pilot.ts`);
 * ekran görüntüsü buraya hiç gelmez. Okunan yazı başkalarınındır: söylenir ama komut sayılmaz.
 */
export interface Part {
  t: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /** Bağlantı yazısı; yalnızca bağlantılardan oluşan satırlar menüdür. */
  link?: boolean;
}
export interface ScreenText {
  /** Programın dosyası; okunamadıysa "" */
  path: string;
  title: string;
  parts: Part[];
  /** Yazı, pencerenin resminden tanındı; harfler yanlış olabilir. */
  pictured?: boolean;
}

const ENDED = /[.!?…:]["'”’)\]]*$/;
const clean = (s: string) => s.replace(/[\u0000-\u001f\u200b-\u200f\u2060\ufeff\ue000-\uf8ff]+/g, " ").replace(/\s+/g, " ").trim();

/** Bağlantı ve kalın yazılar cümleyi parçalara böler; aynı satırdakiler ve süren satırlar yeniden birleştirilir. */
export function paragraphs(parts: Part[]): string[] {
  const out: string[] = [];
  const menus: boolean[] = [];
  type Placed = Required<Omit<Part, "link">>;
  let last: Placed | null = null;
  for (const p of parts) {
    const t = clean(p.t);
    if (!t) continue;
    if (p.y === undefined || p.h === undefined || p.x === undefined || p.w === undefined) {
      menus[out.push(t) - 1] = false;
      last = null;
      continue;
    }
    const now: Placed = { t, x: p.x, y: p.y, w: p.w, h: p.h };
    const line: number = last ? Math.min(last.h, now.h) : 0;
    const sameLine: boolean = !!last && Math.abs(now.y + now.h - (last.y + last.h)) < line * 0.5 && now.x >= last.x && now.x - (last.x + last.w) < line * 1.2;
    const goesOn: boolean = !!last && !ENDED.test(last.t) && Math.max(last.h, now.h) < line * 1.35 && now.y - (last.y + last.h) < line * 0.7 && now.y > last.y && now.x < last.x + last.w && last.x < now.x + now.w && last.t.length > 25;
    if (last && (sameLine || goesOn)) {
      out[out.length - 1] += (/^[.,;:!?)\]’”]/.test(t) || /[(\[“‘]$/.test(last.t) ? "" : " ") + t;
      menus[out.length - 1] &&= !!p.link;
      last = sameLine ? { t, x: last.x, y: Math.min(last.y, now.y), w: now.x + now.w - last.x, h: Math.max(last.h, now.h) } : now;
    } else {
      menus[out.push(t) - 1] = !!p.link;
      last = now;
    }
  }
  const seen = new Set<string>();
  const only = menus.every(Boolean);
  return out.filter((x, i) => {
    if (menus[i] && !only) return false;
    const key = fold(x);
    return key && !seen.has(key) && seen.add(key);
  });
}

const ABBREVIATION = /(?:^|\s)(?:Dr|Prof|Doç|Av|Sn|vb|vs|bkz|z\. ?B|bzw|Nr|St|Mr|Mrs|Ms|No|ör|yy|\p{Lu}|\d{1,2})\.$/u;
/** Paragrafı cümlelere böler; "Dr.", "3." gibi noktalarda bölmez. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const m of text.matchAll(/[.!?…]["'”’)\]]*\s+(?=["'“‘(\[]?[\p{Lu}\d])/gu)) {
    const end = m.index + m[0].length;
    if (ABBREVIATION.test(text.slice(from, end).trim())) continue;
    out.push(text.slice(from, end).trim());
    from = end;
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}

/** Her sayfada bulunan, içerik sayılmayan yazılar */
const NOISE = /\b(?:cerez|cookie|kabul et|akzeptieren|privacy|gizlilik politikasi|datenschutz|impressum|tum haklari|all rights reserved|alle rechte|javascript|abone ol|newsletter|bulten|uye ol|giris yap|anmelden|sign in|log in|anzeige|reklam|sponsored)\b/;
const COMMON = new Set(
  ("ve veya ile icin ama fakat cunku olan olarak daha cok gibi kadar sonra once bunu buna bunun olan oldugu ettigi eden var yok " +
    "und oder der die das den dem des ein eine einen einem einer mit fur von auf ist sind war wird werden nicht auch sich als bei nach aus uber wie noch nur aber dass zum zur haben hat " +
    "the and for with that this from are was were will have has had not you your but they their its our can all more about into than then").split(" "),
);
const terms = (s: string) => fold(s).split(" ").filter((w) => w.length > 3 && !COMMON.has(w));

/** En çok şey anlatan cümleler, yazıdaki sırasıyla. Yeni cümle uydurmaz. */
export function gist(list: string[], title: string, count = 3): string[] {
  const all = list
    .filter((p) => p.split(" ").length >= 7 && !NOISE.test(fold(p)))
    .flatMap((p, i) => sentences(p).map((s, j) => ({ s, i, j })))
    .filter(({ s }) => s.split(" ").length >= 5 && s.length <= 320);
  const often = new Map<string, number>();
  // Ek alan sözcükler de aynı sayılsın diye başlarına bakılır.
  const stem = (w: string) => w.slice(0, 6);
  for (const { s } of all) for (const w of new Set(terms(s).map(stem))) often.set(w, (often.get(w) ?? 0) + 1);
  const heading = new Set(terms(title).map(stem));
  const scored = all.map((x, at) => {
    const w = [...new Set(terms(x.s).map(stem))];
    const weight = w.reduce((n, k) => n + Math.log(1 + often.get(k)!) + (heading.has(k) ? 1.2 : 0), 0) / Math.sqrt(w.length + 3);
    return { ...x, at, w, score: weight + (x.j === 0 ? 0.5 : 0) + 1.6 / (1 + at) };
  });
  const chosen: typeof scored = [];
  for (const x of scored.toSorted((a, b) => b.score - a.score)) {
    if (chosen.length === count) break;
    // Aynı şeyi ikinci kez söyleyen cümle alınmaz.
    if (chosen.some((c) => x.w.filter((k) => c.w.includes(k)).length > x.w.length * 0.6)) continue;
    chosen.push(x);
  }
  return chosen.sort((a, b) => a.at - b.at).map((x) => x.s);
}

/** Pencere başlığının sonundaki program adı: "Haber - Google Chrome" → "Haber" */
export function heading(s: ScreenText): string {
  const t = clean(s.title).replace(/^\(\d+\+?\) /, "").replace(/\s[-–—]\s(?:Google Chrome|Microsoft\u200b? ?Edge|Mozilla Firefox|Brave|Opera|Vivaldi|Editor|Not Defteri|Notepad|Word|Excel|Visual Studio Code)$/iu, "").replace(/\s[-–—]\s(?:Profil|Profile|Persönlich|Kişisel)[^-–—]*$/u, "");
  return t.length > 110 ? `${t.slice(0, 107).trim()}…` : t;
}

export type ScreenWish = { ask: "what" } | { ask: "summary" } | { ask: "read" } | { ask: "error" } | { ask: "find"; what: string };

const SEEN = "(?:ekran\\w*|sayfa\\w*|pencere\\w*|site\\w*|onumde\\w*|karsimda\\w*)";
/** "Ekranımda ne var", "bu sayfayı özetle", "ekranı oku", "ekranda fiyat yazıyor mu", "bu hata ne" */
export function screenWish(text: string): ScreenWish | null {
  const t = fold(text)
    .replace(/^(?:lutfen|hadi|simdi|bana|su an(?:da)?|sen) /g, "")
    .replace(/ (?:lutfen|bana|acaba|soyle\w*|anlat\w*)$/, "")
    .replace(/^(?:su an(?:da)? |bana )/, "");
  if (/^(?:ekranda(?:ki)?|bu|su|onumdeki) (?:hata|hatada|hatanin|uyari)(?: mesaji\w*)?(?: ne(?:dir| demek| diyor| anlama geliyor)?| neden\w*| nasil duzelir)?$|^ekranda hata (?:var mi|ne)$/.test(t)) return { ask: "error" };
  if (new RegExp(`^(?:bu |su |onumdeki |acik )?${SEEN}(?: su an(?:da)?)? (?:ne(?:ler)? (?:var|yaziyor|goruyorsun|gorunuyor|yazili)|neler var|ne hakkinda)$`).test(t)) return { ask: "what" };
  if (/^(?:ekranima|ekrana|sayfaya|suna|buna) (?:bak|bakar misin|bir bak|goz at)$|^ne(?:ye)? bakiyorum$|^bu(?:rada)? ne yaziyor$/.test(t)) return { ask: "what" };
  if (/^(?:bu |su |onumdeki |acik )?(?:sayfayi|ekrani|ekranimi|haberi|yaziyi|makaleyi|metni|pencereyi|siteyi|mesaji|maili|e postayi|belgeyi|ekrandakini|ekrandaki yaziyi|sunu|bunu) (?:ozetle|ozet cikar|ozetler misin|ozetleyebilir misin|kisaca)$|^(?:sayfanin|ekranin|haberin|yazinin|makalenin|metnin) ozeti(?:ni cikar| ne|ni ver)?$/.test(t)) return { ask: "summary" };
  if (/^(?:bu |su |onumdeki |acik )?(?:sayfayi|ekrani|ekranimi|haberi|yaziyi|makaleyi|metni|pencereyi|mesaji|maili|e postayi|belgeyi|ekrandakini|ekrandaki yaziyi|ekrandakileri) (?:(?:sesli |yuksek sesle )?oku|okur musun|okuyabilir misin|sesli okur musun)$/.test(t)) return { ask: "read" };
  const find = /^(?:bu )?(?:ekranda|ekranimda|sayfada|pencerede) (.+?) (?:yaziyor mu|geciyor mu|var mi|nerede yaziyor|nerede geciyor|nerede|hakkinda ne (?:yaziyor|diyor))$/.exec(t);
  return find ? { ask: "find", what: find[1]! } : null;
}

const READ_LONG = 1200;
const ERROR = /\b(?:hata\w*|basarisiz|fehler\w*|fehlgeschlagen|error\w*|failed|failure|exception|uyari|warnung|warning|konnte nicht|kann nicht|could not|cannot|unable|yapilamadi|acilamadi|bulunamadi|nicht gefunden|not found|denied|verweigert|reddedildi)\b/;
const quote = (s: string, max = 260) => (s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : s);
const dot = (s: string) => (/[.!?…]["”']?$/.test(s) ? s : `${s}.`);

/** Kullanıcıya söylenecek cevap. `sir`: cümlenin sonuna hitap ekler. */
export function tellScreen(wish: ScreenWish, seen: ScreenText, sir: (s: string) => string): string {
  const list = paragraphs(seen.parts);
  const title = heading(seen);
  const where = `${title ? `Önünüzde “${title}” açık.` : ""}${seen.pictured && list.length ? " Yazıyı resimden okudum, harfler yanlış olabilir." : ""}`;
  if (!list.length) return `${where} ${sir("İçinde okuyabildiğim bir yazı yok")}`.trim();
  switch (wish.ask) {
    case "find": {
      const wanted = wish.what.split(" ").map((w) => w.slice(0, Math.max(4, w.length - 2)));
      const hits = list.flatMap(sentences).filter((s) => {
        const f = ` ${fold(s)}`;
        return wanted.every((w) => f.includes(` ${w}`));
      });
      if (!hits.length) return sir(`Pencerenin görünen kısmında “${wish.what}” geçmiyor`);
      return `${hits.length > 1 ? `${hits.length} yerde geçiyor. ` : "Evet, geçiyor. "}${hits.slice(0, 3).map((s) => dot(quote(s))).join(" ")}`;
    }
    case "error": {
      const hits = list.flatMap(sentences).filter((s) => ERROR.test(fold(s)));
      return hits.length ? `Şöyle yazıyor: ${hits.slice(0, 3).map((s) => dot(quote(s, 320))).join(" ")}` : sir("Ekranda bir hata yazısı göremiyorum");
    }
    case "read": {
      const long = list.filter((p) => p.split(" ").length >= 6 && !NOISE.test(fold(p)));
      const text = (long.length ? long : list).map(dot).join(" ");
      if (text.length <= READ_LONG) return text;
      const cut = text.slice(0, READ_LONG);
      return `${cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, READ_LONG / 2))} Yazı daha uzun; gerisi için sayfayı aşağı kaydırıp yine “ekranı oku” diyebilirsiniz.`;
    }
    default: {
      const main = gist(list, title, wish.ask === "summary" ? 4 : 2).map((s) => dot(quote(s)));
      if (main.length) return `${where} ${wish.ask === "summary" ? "Kısaca:" : "Şöyle yazıyor:"} ${main.join(" ")}`.trim();
      const short = list.filter((p) => p.length > 2 && p.length < 60 && !NOISE.test(fold(p)) && fold(p) !== fold(title)).slice(0, 7);
      return `${where} ${short.length ? `İçinde şunlar yazıyor: ${short.join(", ")}.` : sir("İçinde uzun bir yazı yok")}`.trim();
    }
  }
}
