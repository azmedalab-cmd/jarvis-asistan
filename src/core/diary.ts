import { lang, locale, t, upperFirst } from "../i18n";
import { mark } from "../i18n/mark";
import { span } from "./about";
import type { Store } from "./store";
import { fold } from "./text";
import { clock } from "./wording";

/**
 * Velmor'un işlem günlüğü ("bugün neler yaptın") ve istenirse tutulan kullanım süresi ("bugün en çok ne kullandım").
 * İkisi de yalnızca bu bilgisayarın kaydında durur; yedeğe ve Claude'a gitmez. Süre ölçümü baştan kapalıdır ve yalnızca
 * programın adını sayar, pencere başlığına bakmaz.
 */
const DAY_MS = 86_400_000;
export const dayKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const midnight = (d: Date, plus = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus);

export type DiaryWish =
  | { ask: "deeds"; from: Date; to: Date; name: string }
  | { ask: "last" }
  | { ask: "usage"; days: string[]; name: string; app?: string }
  | { ask: "count"; on: boolean }
  | { ask: "forget" };

const TIME = "(?:(?:uygulama |program |bilgisayar )?kullanim sure(?:si|m|mi|sini|leri|lerim|lerimi|lerini)|ekran sure(?:si|m|mi|sini)|uygulama sure(?:leri|lerini|lerimi))";

export function diaryWish(text: string, now: Date): DiaryWish | null {
  let w = fold(text).replace(/^(?:lutfen|hadi|peki|bana) /, "").replace(/ (?:lutfen|bakalim|soyle|soyler misin|acaba|goster|anlat)$/, "");
  const is = (re: string) => new RegExp(`^(?:${re})$`).test(w);
  if (is(`${TIME} (?:tut|olc|say|takip et|kaydet|ac|baslat)(?:ar misin|er misin)?`)) return { ask: "count", on: true };
  if (is(`${TIME} (?:kapat|durdur|birak|tutma|olcme|sayma)`)) return { ask: "count", on: false };
  if (is(`${TIME} (?:sil|temizle|sifirla|unut)`)) return { ask: "forget" };

  if (is("(?:az once|demin|en son|son olarak) ne(?:ler)? (?:yaptin|degistirdin)|son (?:yaptigin|yaptiginiz) (?:is|sey)(?: ne(?:ydi)?)?")) return { ask: "last" };
  const when = /(?:^| )(bugun|dun|bu hafta)(?= |$)/.exec(w)?.[1];
  w = w.replace(/(?:^| )(?:bugun|dun|bu hafta)(?= |$)/, "").trim();
  const back = when === "dun" ? -1 : 0;
  const name = when === "dun" ? mark("dün") : when === "bu hafta" ? mark("bu hafta") : mark("bugün");
  const monday = -((now.getDay() + 6) % 7);
  if (is("(?:bilgisayarda |bilgisayarimda )?ne(?:ler)? (?:yaptin|degistirdin)|(?:islem gunlugu(?:nu)?|yaptiklarin(?:i)?|yaptigin isler)(?: ne(?:ler)?)?"))
    return { ask: "deeds", from: midnight(now, when === "bu hafta" ? monday : back), to: midnight(now, back + 1), name };

  const days = when === "bu hafta" ? Array.from({ length: 1 - monday }, (_, i) => dayKey(midnight(now, monday + i))) : [dayKey(midnight(now, back))];
  if (is(`${TIME}(?: ne(?: kadar)?| kac saat)?|en cok (?:ne|neyi|hangi (?:uygulama|program)(?:yi|i|lari)?) kullandim|(?:bilgisayar(?:da|imda|in basinda)|ekran(?:da|in basinda)?) (?:ne kadar|kac saat) (?:kaldim|vakit gecirdim|zaman gecirdim|oturdum|durdum)`))
    return { ask: "usage", days, name };
  const one = /^(.+?)(?:'?(?:[dt][ae])|'?(?:[yn]?[iu]))? (?:ne kadar|kac saat|kac dakika) (?:vakit gecirdim|zaman gecirdim|kullandim|kaldim|takildim)$/.exec(w);
  return one && one[1]!.split(" ").length <= 3 ? { ask: "usage", days, name, app: one[1]!.replace(/'$/, "") } : null;
}

const KNOWN: Record<string, string> = {
  msedge: "Edge", explorer: mark("Dosya Gezgini"), winword: "Word", powerpnt: "PowerPoint", code: "VS Code", windowsterminal: "Terminal", applicationframehost: mark("Windows uygulamaları"),
  robloxplayerbeta: "Roblox", robloxstudiobeta: "Roblox Studio", obs64: "OBS", vlc: "VLC", javaw: mark("Java (Minecraft olabilir)"), steamwebhelper: "Steam", photosapp: mark("Fotoğraflar"), notepad: mark("Not Defteri"),
};
/** Program dosyasının adından okunur ad (kayda Türkçesi girer, gösterilirken çevrilir): "msedge" → "Edge", "epic-games" → "Epic Games" */
export function appName(file: string): string {
  const bare = file.split(/[\\/]/).at(-1)!.replace(/\.exe$/i, "");
  return KNOWN[fold(bare).replace(/ /g, "")] ?? (bare.replace(/[_-]+/g, " ").replace(/(^|\s)\p{Ll}/gu, (c) => c.toLocaleUpperCase("en")).slice(0, 40) || "?");
}

const MOST = 12;
/** "2 saat 5 dakika" */
function lasting(ms: number): string {
  if (lang() === "tr") return span(ms);
  const minutes = Math.round(ms / 60_000), hours = Math.floor(minutes / 60);
  return [hours && t`${hours} saat`, (minutes % 60 || !hours) && t`${minutes % 60} dakika`].filter(Boolean).join(" ");
}

export function tellDiary(wish: DiaryWish, store: Store, sir: (s: string) => string): string | null {
  const { deeds, usage, settings } = store.state;
  const day = "name" in wish ? upperFirst(t(wish.name)) : "";
  switch (wish.ask) {
    case "last": {
      const last = deeds.at(-1);
      return last ? `${clock(last.at)}: ${sir(last.text.replace(/[.!]$/, ""))}` : null;
    }
    case "deeds": {
      const list = deeds.filter((x) => x.at >= wish.from.getTime() && x.at < wish.to.getTime());
      // Kayıt yoksa soru sohbet sayılır.
      if (!list.length) return null;
      const week = wish.name === mark("bu hafta");
      const line = (x: { at: number; text: string }) => `${week ? `${new Date(x.at).toLocaleDateString(locale(), { weekday: "long" })} ` : ""}${clock(x.at)} ${x.text}`;
      return `${t`${day} ${list.length} iş yaptım`}${list.length > MOST ? t`, son ${MOST} tanesi` : ""}:\n${list.slice(-MOST).map(line).join("\n")}`;
    }
    case "count":
      if (settings.appTime === wish.on) return sir(wish.on ? t("Kullanım süresini zaten tutuyorum") : t("Kullanım süresi zaten kapalı"));
      store.patchSettings({ appTime: wish.on });
      return sir(wish.on ? t("Bundan sonra hangi programda ne kadar kaldığınızı sayacağım. Yalnızca program adları, yalnızca bu bilgisayarda; “kullanım süresini kapat” deyince dururum") : t("Kullanım süresini artık tutmuyorum. Eskileri de silmek için “kullanım süresini sil” deyin"));
    case "forget":
      store.clearUsage();
      return sir(t("Kullanım sürelerini sildim"));
    case "usage": {
      const sums = new Map<string, number>();
      for (const d of wish.days) for (const [name, ms] of Object.entries(usage[d] ?? {})) sums.set(name, (sums.get(name) ?? 0) + ms);
      const list = [...sums].map(([name, ms]) => ({ name, ms })).filter((x) => x.ms >= 60_000).sort((a, b) => b.ms - a.ms);
      if (!list.length) return settings.appTime ? sir(wish.name === mark("dün") ? t("Dün için sayılmış bir süre yok") : t("Henüz sayılmış bir süre yok")) : sir(t("Kullanım süresi tutulmuyor. “Kullanım süresini tut” derseniz bundan sonra sayarım; yalnızca bu bilgisayarda kalır"));
      if (wish.app) {
        const key = fold(wish.app).replace(/ /g, "");
        const hit = list.find((x) => fold(x.name).replace(/ /g, "").includes(key));
        return hit ? sir(`${t(hit.name)}: ${t(wish.name)} ${lasting(hit.ms)}`) : settings.appTime ? sir(t`${day} o programda geçen bir süre görünmüyor`) : null;
      }
      return `${sir(t`${day} toplam ${lasting(list.reduce((a, x) => a + x.ms, 0))}`)} ${t("En çok:")}\n${list.slice(0, 5).map((x, i) => `${i + 1}. ${t(x.name)}: ${lasting(x.ms)}`).join("\n")}`;
    }
  }
}

/** İlk cümle: günlükte "Geri al derseniz…" gibi öneriler durmaz. */
export const deedText = (said: string): string => said.split("\n")[0]!.split(/(?<=[.!?])\s+(?=[“„"A-ZÄÇĞİÖŞÜ0-9])/)[0]!.replace(/(?:, (?:efendim|sir|sör|patron))?\.?$/i, "").trim().slice(0, 160);
export const DEED_DAYS = 7 * DAY_MS;
