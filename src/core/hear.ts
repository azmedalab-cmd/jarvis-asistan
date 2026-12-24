import { distance, fold, phonetic } from "./text";

/** Yabancı adların Türkçe ses tanımada duyulabilecek biçimleri. */
const SPOKEN: Record<string, string> = {
  Spotify: "spotifay spotifi potifi spotifa", YouTube: "yutup yutub yutube yutyup yutüp", Chrome: "krom kurom croma romu kromu", Google: "gugil gogil gugıl", Discord: "diskort diskord disgort",
  WhatsApp: "vatsap vatsapp vatsab watsap", Netflix: "netfiliks netfliks netfilix", Steam: "stim istim", Minecraft: "maynkraft mayınkraft maynkıraft minecraf", Roblox: "robloks ropluks",
  Valorant: "valorant valorantı velorant", Fortnite: "fortnayt fortnait", Instagram: "instegram instagıram", TikTok: "tiktok tik tok", Telegram: "telegıram", Twitch: "tıviç tviç tivic",
  Twitter: "tivitir tvitır", Facebook: "feysbuk feyzbuk", Firefox: "fayrfoks fayırfoks", Excel: "eksel", GitHub: "githab githap", Gmail: "cimeyl cimeyil", Zoom: "zuum", Opera: "opera", Outlook: "autluk", Voicemod: "voysmod",
};
export const SPOKEN_APPS = Object.keys(SPOKEN);
const FORMS = Object.entries(SPOKEN).flatMap(([name, forms]) => [name, ...forms.split(" ")].map((f) => ({ name, key: phonetic(f) })));

const ACT = /^(ac|kapat|baslat|calistir|gir|gec|kapa|indir|arat?|tasi)(ar|ir|ur|r)?(m[iu]s[iu]n(iz)?)?$/;
/** Adın sonuna gelen belirtme, yönelme ve bulunma ekleri */
const SUFFIX = /(?:'\p{L}+|y?[ıiuüaeoö]|[dt][ae](?:n)?)$/u;
const BACK = { a: "ı", ı: "ı", o: "u", u: "u", e: "i", i: "i", ö: "ü", ü: "ü" } as Record<string, string>;

/** Belirtme eki, adın okunuşuna göre: "Spotify'ı", "Chrome'u", "Opera'yı" */
export function withSuffix(name: string): string {
  const spoken = (SPOKEN[name]?.split(" ")[0] ?? name).toLocaleLowerCase("tr");
  const vowel = [...spoken].reverse().find((c) => c in BACK) ?? "i";
  return `${name}'${spoken.at(-1)! in BACK ? "y" : ""}${BACK[vowel]}`;
}

/**
 * "Yutubu aç", "krom'u kapat" → "YouTube'u aç", "Chrome'u kapat".
 * Yalnızca aç/kapat gibi bir fiilden hemen önceki söze bakar; bilinmeyen adlar (modlar dahil) olduğu gibi kalır.
 */
export function nameApps(text: string, apps: string[] = []): string {
  const tokens = text.trim().split(/\s+/);
  const verb = tokens.findIndex((t, i) => i > 0 && ACT.test(fold(t)));
  if (verb < 1) return text.trim();
  const installed = apps.filter((a) => /^\p{L}{4,}$/u.test(a)).map((name) => ({ name, key: phonetic(name) }));
  for (const size of [1, 2]) {
    if (verb < size) continue;
    const said = tokens.slice(verb - size, verb).join("").replace(/[.,;:!?]+$/, "");
    const bare = [...new Set([said, said.replace(SUFFIX, "")])].filter((w) => w.length >= 3);
    let best: { name: string; d: number } | undefined;
    for (const w of bare) {
      const key = phonetic(w);
      for (const f of [...FORMS, ...installed]) {
        const allowed = f.key.length >= 7 ? 2 : f.key.length >= 5 ? 1 : 0;
        const d = distance(key, f.key);
        if (d <= allowed && (!best || d < best.d)) best = { name: f.name, d };
      }
    }
    if (!best) continue;
    if (fold(said).startsWith(fold(best.name))) return text.trim();
    const vowel = [...said.toLocaleLowerCase("tr")].reverse().find((c) => c in BACK) ?? "i";
    const suffix = /'(\p{L}+)$/u.exec(said)?.[1] ?? BACK[vowel]!;
    return [...tokens.slice(0, verb - size), `${best.name}'${suffix}`, ...tokens.slice(verb)].join(" ");
  }
  return text.trim();
}

const UNITS: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const TENS: Record<string, number> = { on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90 };

/** Yazıyla duyulan sayıları rakama çevirir: "iki yüz elli artı doksan altı" → "250 artı 96". Tek kelimeler ("bir film", "altı") yazıldığı gibi kalır. */
export function digits(text: string): string {
  const tokens = text.split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    let total = 0;
    let part = 0;
    let last = Infinity; // Sıra bozulursa yeni sayı başlar: "beş on" 15 değildir.
    let j = i;
    let tail = "";
    for (; j < tokens.length && !tail; j++) {
      const w = fold(tokens[j]!);
      if (w in TENS && last > 10) (part += TENS[w]!), (last = 10);
      else if (w in UNITS && last > 1) (part += UNITS[w]!), (last = 1);
      else if (w === "yuz" && (part === 0 || (part < 10 && last === 1))) (part = (part || 1) * 100), (last = 100);
      else if (w === "bin" && total === 0) (total = (part || 1) * 1000), (part = 0), (last = 1000);
      else break;
      tail = /[.,;:!?]+$/.exec(tokens[j]!)?.[0] ?? "";
    }
    if (j - i >= 2) out.push(`${total + part}${tail}`), (i = j);
    else out.push(tokens[i++]!);
  }
  return out.join(" ");
}

/** Ses tanımadan gelen sözü komutların anlayacağı hale getirir. */
export const tidyHeard = (text: string, apps: string[] = []): string => nameApps(digits(text.replace(APART, "parçalarına ")), apps);

/** "Parçalarına ayır" çoğu kez "parçalarını ayır" ya da "parçaların ayır" diye duyulur. */
const APART = /parçaların[ıi]?\s+(?=ay[ıi]r)/giu;
