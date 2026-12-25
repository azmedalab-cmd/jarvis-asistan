import type { DeviceAction, Display, SavedScreen, ScreenInfo } from "./types";
import { fold } from "./text";
import { t } from "../i18n";

/**
 * Bağlı ekranlara kalıcı numara verir. Sıra kayıtlı listeden gelir; yeni ekran sona eklenir
 * (önce ana ekran, sonra soldan sağa). Çıkarılan ekran numarasını korur, geri takılınca aynı kalır.
 */
export function arrange(displays: Display[], saved: SavedScreen[]): ScreenInfo[] {
  const left = [...displays].sort((a, b) => Number(b.primary) - Number(a.primary) || a.x - b.x);
  const take = (match: (d: Display) => boolean) => {
    const i = left.findIndex(match);
    return i < 0 ? undefined : left.splice(i, 1)[0];
  };
  const byId = saved.map((s) => take((d) => d.id === s.id));
  // Başka girişe takılan ekranın kimliği değişebilir; modeli aynıysa aynı ekrandır.
  const found = saved.map((s, i) => byId[i] ?? take((d) => !!d.label && d.label === s.label));
  return [
    ...saved.map((s, i) => ({ ...(found[i] ?? { id: s.id, label: s.label, primary: false, x: 0, y: 0, width: 0, height: 0 }), name: s.name, connected: !!found[i] })),
    ...left.map((d) => ({ ...d, name: "", connected: true })),
  ].map((s, i) => ({ ...s, number: i + 1 }));
}

export const screenTitle = (s: ScreenInfo): string => s.name || t`${s.number}. ekran`;

const POSITION: [RegExp, (list: ScreenInfo[]) => ScreenInfo | undefined][] = [
  [/^(sol|soldaki|solumdaki|link\w*|left)$/, (l) => l[0]],
  [/^(sag|sagdaki|sagimdaki|recht\w*|right)$/, (l) => l[l.length - 1]],
  [/^(ana|birincil|haupt|main|primary)$/, (l) => l.find((s) => s.primary)],
  [/^(diger|oteki|obur|yan|yandaki|ander\w*|other)$/, (l) => (l.length === 2 ? l.find((s) => !s.primary) : undefined)],
];
const ORDINAL: Record<string, number> = {
  birinci: 1, ilk: 1, ikinci: 2, iki: 2, ucuncu: 3, uc: 3, dorduncu: 4, dort: 4,
  ersten: 1, erster: 1, zweiten: 2, zweiter: 2, dritten: 3, dritter: 3, first: 1, second: 2, third: 3, one: 1, two: 2, three: 3, zwei: 2, drei: 3,
};

const numberOf = (w: string): number | undefined => {
  const digits = /^(\d)(?:'\w+)?$/.exec(w);
  return digits ? Number(digits[1]) : ORDINAL[w.replace(/'.*$/, "")];
};

function placed(word: string, screens: ScreenInfo[]): { hit: ScreenInfo | undefined } | null {
  const rule = POSITION.find(([re]) => re.test(word));
  if (!rule) return null;
  return { hit: rule[1](screens.filter((s) => s.connected).sort((a, b) => a.x - b.x)) };
}

/** "2", "Televizyon", "sol" gibi bir tarifi ekrana çevirir. */
export function findScreen(ref: string, screens: ScreenInfo[]): ScreenInfo | undefined {
  const key = fold(ref).replace(/ (ekran|monitor|bildschirm|screen)\w*$/, "");
  const n = numberOf(key);
  return screens.find((s) => s.name && fold(s.name) === key) ?? (n ? screens.find((s) => s.number === n) : placed(key, screens)?.hit);
}

const SCREEN = /^(ekran|monitor|bildschirm|screen|display)\w*(?:'\w+)?$/;
const LEAD = /^(auf|dem|den|meinem|meinen|on|onto|the|my|to|benim|screen|bildschirm)$/;
/** Bulunma ve yönelme ekleri: "televizyonda", "TV'ye" */
const CASE = /^'?(?:s?[iu]?n?[dt][ae](?:ki)?|s?[iu]?[yn]?[ae])$/;

/** Cümlede geçen ekranı bulup ayırır: "2. ekranımda Discord'u aç" → 2. ekran + "Discord'u aç". */
export function takeScreen(text: string, screens: ScreenInfo[]): { screen: ScreenInfo | undefined; asked: string; rest: string } | null {
  const tokens = text.trim().replace(/(\d)\.(?=\p{L})/gu, "$1. ").split(/\s+/);
  const w = tokens.map(fold);
  const cut = (from: number, to: number, screen: ScreenInfo | undefined) => {
    while (from > 0 && LEAD.test(w[from - 1]!)) from--;
    return { screen, asked: tokens.slice(from, to).join(" "), rest: [...tokens.slice(0, from), ...tokens.slice(to)].join(" ") };
  };

  for (const s of screens) {
    const name = fold(s.name).split(" ").filter(Boolean);
    if (!name.length) continue;
    for (let i = 0; i + name.length <= w.length; i++) {
      const end = i + name.length;
      const last = w[end - 1]!;
      const suffix = last.slice(name[name.length - 1]!.length);
      if (!name.every((n, j) => (j < name.length - 1 ? w[i + j] === n : last.startsWith(n)))) continue;
      if (SCREEN.test(w[end] ?? "")) return cut(i, end + 1, s);
      if (CASE.test(suffix) || (!suffix && LEAD.test(w[i - 1] ?? ""))) return cut(i, end, s);
    }
  }

  const at = w.findIndex((x) => SCREEN.test(x));
  if (at < 0) return null;
  const before = w[at - 1] ?? "";
  if (/^(numarali|nolu|no)$/.test(before) && at >= 2) {
    const n = numberOf(w[at - 2]!);
    if (n) return cut(at - 2, at + 1, screens.find((s) => s.number === n));
  }
  const n = numberOf(before);
  if (n) return cut(at - 1, at + 1, screens.find((s) => s.number === n));
  const spot = placed(before, screens);
  if (spot) return cut(at - 1, at + 1, spot.hit);
  const after = numberOf(w[at + 1] ?? "");
  return after ? cut(at, at + 2, screens.find((s) => s.number === after)) : null;
}

/** Sözle verilen ekranı Windows'un tanıdığı kimliğe çevirir; öyle bir ekran yoksa açıklamasını döndürür. */
export function resolveScreen(action: DeviceAction, screens: ScreenInfo[]): DeviceAction | string {
  if (!("screen" in action) || !action.screen) return action;
  // "Modu bitir" ekranı kimliğiyle söyler; kullanıcı numarasıyla ya da adıyla.
  const hit = screens.find((s) => s.id === action.screen) ?? findScreen(action.screen, screens);
  if (!hit) return `"${action.screen}" diye bir ekran yok. Ekranlar: ${screens.map(screenTitle).join(", ") || t("bulunamadı")}.`;
  return { ...action, screen: hit.id, screenName: screenTitle(hit) };
}
