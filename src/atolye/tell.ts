import { lookUp } from "../core/knowledge";
import type { Lang } from "../core/types";
import type { Fetcher } from "../core/world";
import type { Hologram } from "./hologram";

/** Sunumun bir adımı: öne çıkacak parça (yoksa modelin tamamı) ve söylenecek söz */
export interface Line {
  part?: number;
  text: string;
}
/** Sunumda ne anlatılacağını hazırlar. Analiz bunun yerine kendi anlatımını verebilir (`AtolyeDeps.narrate`). */
export type Narrate = (model: Hologram) => Promise<Line[]>;

/** İnternetten gelen modelde en çok bu kadar parça öne çıkar. */
const MAX_LINES = 8;

export const narrator = (lang: () => Lang, get: Fetcher): Narrate => async (model) => {
  const { info, parts } = model;
  if (info.kind === "motor") return [{ text: "Bu, dört silindirli bir motor. Parçalarını sırayla gösteriyorum." }, ...parts.map((p, part) => ({ part, text: `${p.name}. ${p.note}` }))];
  if (info.kind === "pc") return [{ text: "Bu sizin bilgisayarınız. Değerler canlıdır." }, ...parts.map((p, part) => ({ part, text: `${p.name}. ${p.note}` }))];
  const article = info.asked ? await lookUp(info.asked, lang(), get).catch(() => null) : null;
  const lines: Line[] = [{ text: article?.text ?? `${info.title}.` }];
  // Adı olmayan parça ("Parça 7") anlatılmaz; en büyük parçalar önce gelir.
  const named = parts.map((p, part) => ({ p, part })).filter(({ p }) => !/^Parça \d+$/.test(p.name));
  const size = (i: number) => parts[i]!.box.max.length();
  const once = named.filter(({ p }, i) => named.findIndex((x) => x.p.name === p.name) === i);
  return [...lines, ...once.sort((a, b) => size(b.part) - size(a.part)).slice(0, MAX_LINES).map(({ p, part }) => ({ part, text: `${p.name}.` }))];
};
