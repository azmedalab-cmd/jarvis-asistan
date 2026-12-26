import { locale, t } from "../i18n";
import { mark } from "../i18n/mark";
import { windowsOf, type OpenWindow } from "./apps";
import type { Store } from "./store";
import { fold } from "./text";
import type { Desk } from "./tools";
import type { ActionResult, DeviceAction, Layout } from "./types";

/**
 * Pencere yerleşimi: "Chrome'u sola, Discord'u sağa al", "pencereleri yan yana diz", "bu düzeni ders diye kaydet".
 * Yerler ekranın kullanılabilir alanının oranıdır (0-1); gerçek piksele Windows yardımcısı çevirir. Her değişiklik geri alınabilir.
 */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface PlacedWindow extends OpenWindow {
  /** Ekranın kimliği */
  screen: string;
  state: "normal" | "min" | "max";
  spot: Spot;
}
export interface WindowMove {
  hwnd: string;
  /** Verilmezse pencere kendi ekranında kalır. */
  screen?: string;
  to: Spot | "min" | "max" | "normal";
}
export interface WindowHands {
  /** Açık pencereler, en üstteki önce; Velmor'unki yoktur. */
  read(): Promise<PlacedWindow[]>;
  apply(moves: WindowMove[]): Promise<{ done: number; left: number }>;
  /** Son değişiklikten önceki yerler; geri dönen pencere sayısı */
  undo(): Promise<number>;
}

const HALF = 0.5;
/** Yerin cevaptaki adı, alanı, söylenişi */
const SPOTS: [string, Spot | "max" | "min", RegExp][] = [
  [mark("sol üstte"), { x: 0, y: 0, w: HALF, h: HALF }, /^sol ust\w*(?: kose\w*)?$/],
  [mark("sağ üstte"), { x: HALF, y: 0, w: HALF, h: HALF }, /^sag ust\w*(?: kose\w*)?$/],
  [mark("sol altta"), { x: 0, y: HALF, w: HALF, h: HALF }, /^sol alt\w*(?: kose\w*)?$/],
  [mark("sağ altta"), { x: HALF, y: HALF, w: HALF, h: HALF }, /^sag alt\w*(?: kose\w*)?$/],
  [mark("solda"), { x: 0, y: 0, w: HALF, h: 1 }, /^(?:sola|sol(?: tarafa| yariya| yana)|soluma|sol tarafima)$/],
  [mark("sağda"), { x: HALF, y: 0, w: HALF, h: 1 }, /^(?:saga|sag(?: tarafa| yariya| yana)|sagima|sag tarafima)$/],
  [mark("üstte"), { x: 0, y: 0, w: 1, h: HALF }, /^(?:uste|ust(?: tarafa| yariya)|yukari(?:ya)?)$/],
  [mark("altta"), { x: 0, y: HALF, w: 1, h: HALF }, /^(?:alta|alt(?: tarafa| yariya)|asagi(?:ya)?)$/],
  [mark("ortada"), { x: 0.15, y: 0.1, w: 0.7, h: 0.8 }, /^(?:ortaya|ekranin ortasina)$/],
];
const SPOT = "(?:sol|sag) (?:ust|alt)(?:e|a|teki|taki)?(?: kose\\w*)?|sola|saga|soluma|sagima|(?:sol|sag|ust|alt) (?:tarafa|yariya|yana|tarafima)|uste|alta|yukari(?:ya)?|asagi(?:ya)?|ortaya|ekranin ortasina";
const PUT = "al|koy|yerlestir|yasla|tasi|diz|getir|gonder|cek";

export type LayoutWish =
  | { ask: "put"; items: { app: string; to: Spot; at: string }[] }
  | { ask: "one"; app: string; to: "min" | "max" | "normal" }
  | { ask: "side"; apps: string[] }
  | { ask: "tile" | "hide" | "undo" | "list" }
  | { ask: "save"; name: string }
  | { ask: "use" | "drop"; name: string };

const bare = (app: string) => app.trim().replace(/^(?:ve|ile|bir de|sonra) /, "").replace(/ (?:pencere|uygulama|program)\w*$/, "").replace(/'\w*$/, "").trim();
/** Pencere değil: Velmor'un kendi ekranları, medya ve sayfa sözleri */
const NOT_APP = /^(?:ses\w*|muzig\w*|muzik|video\w*|sayfa\w*|yazi\w*|parlaklig\w*|isig\w*|kure\w*|resm\w*|foto\w*|dosya\w*|klasor\w*|model\w*|onu|bunu|sunu|hepsini|hepsi)$/;
const app = (s: string) => {
  const name = bare(s);
  return name && name.split(" ").length <= 4 && !NOT_APP.test(name) ? name : null;
};

/** Pencere yerleşimiyle ilgili söz; değilse `null`. `saved`: kayıtlı düzenlerin adları */
export function layoutWish(text: string, saved: string[] = []): LayoutWish | null {
  const t = fold(text.replace(/[,;]/g, " ve ")).replace(/\bve ve\b/g, "ve").replace(/^(?:lutfen|hadi|simdi|bana) /, "").replace(/ (?:lutfen|hemen|artik)$/, "").replace(/^(.+?)(al|koy|diz|yasla|kucult|buyut|topla)(?:ir|ar|ur|r) mis\w+$/, "$1$2");
  const is = (re: string) => new RegExp(`^(?:${re})$`).test(t);
  const all = "(?:(?:butun|tum|acik|hepsini) )?(?:acik )?pencere(?:ler)?(?:i|in|imi|leri|lerimi)?(?: hepsini)?";

  if (is(`(?:${all}|pencerelerin yerini|(?:pencere )?duzen(?:i|ini)) (?:geri al|geri getir|geri ac|eski (?:haline|yerine|yerlerine) (?:getir|dondur|koy|al))`)) return { ask: "undo" };
  if (is(`(?:${all}|her seyi|hepsini) (?:kucult|simge durumuna (?:kucult|getir)|gizle|indir)|masaustu(?:nu|mu)? goster`)) return { ask: "hide" };
  if (is(`${all} (?:yan yana )?(?:diz|duzenle|yerlestir|dose|sirala|topla|yan yana (?:koy|al|getir))`)) return { ask: "tile" };
  if (is("(?:kayitli )?(?:pencere )?duzenler(?:im|imi|i)?(?: (?:neler|ne|goster|listele|say))?") && /pencere|duzenlerim|kayitli/.test(t)) return { ask: "list" };

  const save = /^(?:(?:bu|simdiki|su anki) )?(?:pencere )?(?:duzen(?:i|ini)|yerlesim(?:i|ini))(?: (.+?)(?: (?:diye|adiyla|olarak|adinda|ismiyle))?)? kaydet$/.exec(t) ?? /^(.+?) (?:diye|adiyla|olarak) (?:bu |pencere )*(?:duzeni|yerlesimi) kaydet$/.exec(t);
  if (save) return { ask: "save", name: save[1] ?? "" };
  const use = /^(?:pencereleri )?(.+?) (?:pencere )?duzeni(?:ni|ne)? (?:ac|kur|uygula|gec|getir|yukle|(sil|unut|kaldir))$/.exec(t);
  if (use && saved.some((s) => fold(s) === use[1])) return { ask: use[2] ? "drop" : "use", name: use[1]! };
  if (use && /pencere/.test(t)) return { ask: use[2] ? "drop" : "use", name: use[1]!.replace(/ pencere$/, "") };

  // Başka ekrana taşımak ayrı bir iştir ("Discord'u 2. ekrana taşı").
  if (/\b(?:ekrana|ekranima|ekranda|ekranimda|monitore)\b/.test(t)) return null;
  const side = new RegExp(`^(.+?) yan yana (?:${PUT}|ac|goster|olsun)$`).exec(t);
  if (side) {
    const apps = side[1]!.split(/ (?:ve|ile) |(?<='[yn]?[iu]|'l[ae]|'yl[ae]) /).map(app).filter((x) => x !== null);
    if (apps.length >= 2 && apps.length <= 4) return { ask: "side", apps };
  }
  const put = new RegExp(`^(.+ (?:${SPOT}))(?: (?:${PUT}))?$`).exec(t);
  if (put && new RegExp(` (?:${PUT})$| (?:${SPOT}) .+ (?:${SPOT})$`).test(t)) {
    const items: { app: string; to: Spot; at: string }[] = [];
    let rest = put[1]!;
    for (let m = new RegExp(`^(.+?) (${SPOT})(?= |$)`).exec(rest); m; m = new RegExp(`^(.+?) (${SPOT})(?= |$)`).exec(rest)) {
      const name = app(m[1]!.replace(new RegExp(`^(?:${PUT}) (?:ve )?`), ""));
      const spot = SPOTS.find(([, , re]) => re.test(m![2]!));
      if (!name || !spot || typeof spot[1] === "string") return null;
      items.push({ app: name, to: spot[1], at: spot[0] });
      rest = rest.slice(m[0].length).trim().replace(new RegExp(`^(?:${PUT})(?= |$)`), "").trim();
      if (!rest) return { ask: "put", items };
    }
    return null;
  }
  const one = /^(.+?) (?:pencere\w* )?(?:(kucult|simge durumuna (?:kucult|getir)|asagi indir)|(buyut|tam ekran (?:yap|ac)|ekrani kaplat|ekrani kaplasin)|(eski boyutuna getir|normal boyuta (?:getir|al)))$/.exec(t);
  const name = one && app(one[1]!);
  // Kesme işareti ya da "pencere" yoksa "yazıyı büyüt" gibi bir söz olabilir.
  if (one && name && (/'/.test(one[1]!) || /pencere/.test(t))) return { ask: "one", app: name, to: one[2] ? "min" : one[3] ? "max" : "normal" };
  return null;
}

/** `n` pencere yan yana: 1 tam, 2 yarım, 3 solda büyük sağda iki, 4 dört köşe */
export function tiles(n: number): Spot[] {
  if (n <= 1) return [{ x: 0, y: 0, w: 1, h: 1 }];
  if (n === 2) return [{ x: 0, y: 0, w: HALF, h: 1 }, { x: HALF, y: 0, w: HALF, h: 1 }];
  const right = [{ x: HALF, y: 0, w: HALF, h: HALF }, { x: HALF, y: HALF, w: HALF, h: HALF }];
  return n === 3 ? [{ x: 0, y: 0, w: HALF, h: 1 }, ...right] : [{ x: 0, y: 0, w: HALF, h: HALF }, right[0]!, { x: 0, y: HALF, w: HALF, h: HALF }, right[1]!];
}

export interface LayoutContext {
  store: Store;
  windows?: WindowHands;
  desk?: Desk;
  confirm(question: string, lines?: string[]): Promise<boolean>;
  act(action: DeviceAction): Promise<ActionResult>;
  sleep(ms: number): Promise<void>;
}

const titled = (s: string) => s.replace(/(^|\s)\p{L}/gu, (c) => c.toLocaleUpperCase(locale()));
const and = (list: string[]) => list.join(t(" ve "));
const nameOf = (w: OpenWindow) => (w.description && w.description.length <= 40 && fold(w.process) !== "applicationframehost" ? w.description : fold(w.process) === "applicationframehost" ? w.title : w.process);

export async function tellLayout(wish: LayoutWish, ctx: LayoutContext, sir: (s: string) => string, now = Date.now()): Promise<string> {
  const pc = ctx.windows;
  if (!pc) return t("Pencereleri yalnızca bilgisayardaki Velmor yerleştirebilir.");
  const desk = (ctx.desk ??= {});
  const { store } = ctx;
  const screens = store.state.screens;
  const apply = async (moves: WindowMove[], done: string): Promise<string> => {
    const r = await pc.apply(moves);
    if (!r.done) return sir(t("Windows bu pencereleri taşımaya izin vermedi"));
    desk.done = { kind: "windows", at: now };
    return `${sir(done)}${r.left ? ` ${t`${r.left} pencereye Windows izin vermedi; yönetici olarak açılmış olabilir.`}` : ""}`;
  };
  const find = (name: string, list: PlacedWindow[]) => windowsOf(name, list)[0];

  switch (wish.ask) {
    case "undo": {
      const n = await pc.undo();
      desk.done = undefined;
      if (n) desk.undone = now;
      return sir(n ? t("Pencereler eski yerinde") : t("Geri alabileceğim bir pencere değişikliği yok"));
    }
    case "list": {
      const list = store.state.layouts;
      return sir(list.length ? t`Kayıtlı düzenler: ${list.map((x) => x.name).join(", ")}. “${list[0]!.name} düzenini aç” diyebilirsiniz` : t("Kayıtlı bir pencere düzeni yok. Pencereleri yerleştirip “bu düzeni ders diye kaydet” diyebilirsiniz"));
    }
    case "drop": {
      const hit = store.state.layouts.find((x) => fold(x.name) === fold(wish.name));
      if (!hit) return sir(t("Bu adda kayıtlı bir düzen yok"));
      if (!(await ctx.confirm(t`“${hit.name}” pencere düzeni silinsin mi?`))) return sir(t("Tamam, silmedim"));
      store.setLayouts(store.state.layouts.filter((x) => x !== hit));
      return sir(t`“${hit.name}” düzenini sildim`);
    }
  }

  const open = await pc.read();
  switch (wish.ask) {
    case "put":
    case "side": {
      const items = wish.ask === "put" ? wish.items : tiles(wish.apps.length).map((to, i) => ({ app: wish.apps[i]!, to, at: "" }));
      const used = new Set<string>();
      const found = items.map((x) => ({ ...x, win: find(x.app, open.filter((w) => !used.has(w.hwnd))) })).map((x) => (x.win && used.add(x.win.hwnd), x));
      const missing = found.filter((x) => !x.win).map((x) => titled(x.app));
      if (missing.length === found.length) return sir(t`${and(missing)} açık değil`);
      // Yan yana istenenler aynı ekranda buluşur.
      const together = found.length > 1 ? found.find((x) => x.win)!.win!.screen : undefined;
      const moves = found.flatMap((x) => (x.win ? [{ hwnd: x.win.hwnd, to: x.to, ...(together && { screen: together }) }] : []));
      const there = found.filter((x) => x.win);
      const done = wish.ask === "side" ? t`${and(there.map((x) => titled(x.app)))} yan yana` : there.map((x) => `${titled(x.app)} ${t(x.at)}`).join(", ");
      return `${await apply(moves, done)}${missing.length ? ` ${t`${and(missing)} açık değildi.`}` : ""}`;
    }
    case "one": {
      const win = find(wish.app, open);
      if (!win) return sir(t`${titled(wish.app)} açık değil`);
      const name = titled(wish.app);
      return apply([{ hwnd: win.hwnd, to: wish.to }], { min: t`${name} küçüldü`, max: t`${name} ekranı kapladı`, normal: t`${name} eski boyutunda` }[wish.to]);
    }
    case "hide": {
      const list = open.filter((w) => w.state !== "min");
      return list.length ? apply(list.map((w) => ({ hwnd: w.hwnd, to: "min" })), t`${list.length} pencereyi küçülttüm. “Pencereleri geri getir” derseniz döner`) : sir(t("Zaten açık duran pencere yok"));
    }
    case "tile": {
      const seen = open.filter((w) => w.state !== "min");
      if (!seen.length) return sir(t("Dizilecek açık pencere yok"));
      const moves = [...new Set(seen.map((w) => w.screen))].flatMap((screen) => {
        const mine = seen.filter((w) => w.screen === screen).slice(0, 4);
        return mine.map((w, i) => ({ hwnd: w.hwnd, screen, to: mine.length === 1 ? ("max" as const) : tiles(mine.length)[i]! }));
      });
      return apply(moves, t`${moves.length} pencereyi dizdim. “Geri al” derseniz pencereler eski yerine döner`);
    }
    case "save": {
      const windows = open.filter((w) => w.state !== "min").slice(0, 12);
      if (!windows.length) return sir(t("Kaydedilecek açık pencere yok"));
      const name = titled(wish.name) || t`Düzen ${store.state.layouts.length + 1}`;
      const old = store.state.layouts.find((x) => fold(x.name) === fold(name));
      if (old && !(await ctx.confirm(t`“${old.name}” düzeni zaten var. Yerine bu kaydedilsin mi?`))) return sir(t("Tamam, eskisi kaldı"));
      const layout: Layout = { name, windows: windows.map((w) => ({ app: nameOf(w).slice(0, 60), process: w.process.slice(0, 60), screen: Math.max(1, screens.findIndex((s) => s.id === w.screen) + 1), max: w.state === "max", ...w.spot })) };
      store.setLayouts([...store.state.layouts.filter((x) => x !== old), layout]);
      return sir(t`${windows.length} pencerelik düzeni “${name}” adıyla kaydettim. “${name} düzenini aç” deyince kurarım`);
    }
    case "use": {
      const layout = store.state.layouts.find((x) => fold(x.name) === fold(wish.name));
      if (!layout) return sir(`${t("Bu adda kayıtlı bir düzen yok")}${store.state.layouts.length ? `. ${t`Olanlar: ${store.state.layouts.map((x) => x.name).join(", ")}`}` : ""}`);
      const claim = (list: PlacedWindow[]) => {
        const used = new Set<string>();
        return layout.windows.map((x) => {
          const free = list.filter((w) => !used.has(w.hwnd));
          const win = free.find((w) => fold(w.process) === fold(x.process) && (fold(x.process) !== "applicationframehost" || fold(w.title) === fold(x.app))) ?? find(x.app, free);
          if (win) used.add(win.hwnd);
          return { x, win };
        });
      };
      let pairs = claim(open);
      const closed = [...new Set(pairs.filter((p) => !p.win).map((p) => p.x.app))].slice(0, 6);
      for (const name of closed) await ctx.act({ type: "open_app", name });
      // Yeni açılan pencereler birkaç saniyede gelir.
      for (let i = 0; closed.length && i < 12 && pairs.some((p) => !p.win); i++) {
        await ctx.sleep(1000);
        pairs = claim(await pc.read());
      }
      const moves = pairs.flatMap(({ x, win }) => (win ? [{ hwnd: win.hwnd, to: x.max ? ("max" as const) : { x: x.x, y: x.y, w: x.w, h: x.h }, ...(screens[x.screen - 1] && { screen: screens[x.screen - 1]!.id }) }] : []));
      const missing = [...new Set(pairs.filter((p) => !p.win).map((p) => p.x.app))];
      if (!moves.length) return sir(t("Bu düzendeki uygulamaları açamadım"));
      return `${await apply(moves, t`“${layout.name}” düzeni kuruldu`)}${missing.length ? ` ${t`${missing.join(", ")} açılmadı.`}` : ""}`;
    }
  }
}
