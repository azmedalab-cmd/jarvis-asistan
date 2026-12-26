import { alike } from "../../src/core/sound";
import { fold } from "../../src/core/text";
import type { Lang } from "../../src/core/types";
import { LOST as MISSED, soyle, type Olan } from "./duzen";

const LOST = new RegExp(`${MISSED.source}|^Das kann ich noch nicht|^I cannot do that yet|adında (?:kurulu|açık) bir uygulama bulamadım`);

/** Yanlış yazılmış söz ve kastedileni. Kastedilen boşsa söz bir tuzaktır: bilgisayarda hiçbir şey yapılmamalı. */
export interface Yazim {
  tur: string;
  yanlis: string;
  dogru: string;
}

export type Karar = "doğru" | "doğrusunu sordu" | "yanlışı sordu" | "anlamadı" | "yanlış anladı" | "ölçülemedi";

const OFFER = /Şunu mu demek istediniz: “(.+)”\?|Meinten Sie „(.+)“\?|Did you mean “(.+)”\?/;
/** Cevaptaki adlar yanlış yazılmış kalabilir ("annemi aramk"); işin kendisi aynı olmalı. */
const same = (a: Olan, b: Olan) =>
  a.clock === b.clock && (a.acts === b.acts || (!!a.acts && !!b.acts && a.acts.split(":")[0] === b.acts.split(":")[0] && !/\d/.test(a.acts + b.acts) && alike(a.acts, b.acts) >= 0.85)) && (fold(a.reply) === fold(b.reply) || alike(a.reply, b.reply) >= 0.85);

/** Yanlış yazılanın sonucu, düzgün yazılanınkiyle aynı mı? */
export async function karar({ tur, yanlis, dogru }: Yazim): Promise<{ karar: Karar; got: Olan; want?: Olan }> {
  const lang: Lang = tur.endsWith("-de") ? "de" : tur.endsWith("-en") ? "en" : "tr";
  const got = await soyle([yanlis], lang);
  const offer = OFFER.exec(got.reply);
  if (!dogru) return { karar: got.acts || got.clock ? "yanlış anladı" : offer ? "yanlışı sordu" : "doğru", got };
  const want = await soyle([dogru], lang);
  if (LOST.test(want.reply) || /^HATA/.test(want.reply)) return { karar: "ölçülemedi", got, want };
  if (offer) return { karar: same(await soyle([(offer[1] ?? offer[2] ?? offer[3])!], lang), want) ? "doğrusunu sordu" : "yanlışı sordu", got, want };
  if (same(got, want)) return { karar: "doğru", got, want };
  return { karar: LOST.test(got.reply) || /^HATA/.test(got.reply) ? "anlamadı" : "yanlış anladı", got, want };
}
