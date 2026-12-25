import { span } from "./about";
import { fold } from "./text";
import { lang, locale, t } from "../i18n";
import { mark } from "../i18n/mark";

/**
 * Öndeki pencereye bakıp oyun ya da tam ekran uygulama açık mı diye karar verir. Oyun açıkken Velmor hafif çalışır;
 * oyun kapanınca ne kadar sürdüğünü söyler.
 */

/** Öndeki pencere; yardımcı (`agent.ps1`, `front`) okur. */
export interface Front {
  pid: number;
  /** Programın dosyası; okunamadıysa "" */
  path: string;
  title: string;
  /** Pencere ekranın tamamını, görev çubuğuyla birlikte kaplıyor mu */
  full: boolean;
  /** Windows, ekran kartını tek başına kullanan bir oyun olduğunu söylüyor */
  exclusive: boolean;
}

/** full: her şey açık · light: tam ekran bir uygulama var · game: oyun açık */
export type Pace = "full" | "light" | "game";
export interface Played {
  name: string;
  /** Başladığı an ve süresi (ms) */
  since: number;
  ms: number;
}

/** Oyun mağazalarının oyunları kurduğu klasörler; mağazaların kendisi oyun değildir. */
const GAME_FOLDER = /\\(?:steamapps\\common|xboxgames|epic games(?!\\launcher)|riot games(?!\\riot client)|ea games|gog galaxy\\games|roblox\\versions)\\/i;
/** Oyunların yanında açılan ama oyun olmayanlar */
const NOT_GAME = /\\(?:steam|steamwebhelper|epicgameslauncher|riotclient\w*|eadesktop|battle\.net|robloxstudio\w*|wallpaper\d*|obs\d*|bongocat)\.exe$/i;

/** `known`: Windows'un oyun saydığı programların dosyaları (küçük harfle) */
export function isGame(f: Front, known: ReadonlySet<string>): boolean {
  if (NOT_GAME.test(f.path)) return false;
  return f.exclusive || GAME_FOLDER.test(f.path) || known.has(f.path.toLowerCase());
}

/** Pencere başlığından okunabilir bir ad: "The Sims™ 4" → "The Sims 4" */
export function gameName(f: Front): string {
  const clean = (s: string) => s.replace(/[™®©]/g, "").replace(/\s+/g, " ").trim();
  const title = clean(f.title.split(/\s[-–—|]\s/)[0]!);
  const file = f.path.split("\\").at(-1)?.replace(/\.exe$/i, "") ?? "";
  return (fold(title) ? title : clean(file.replace(/[_-]+/g, " "))).slice(0, 60) || t("Oyun¦özne");
}

/** Bundan kısa süren oyun söylenmez: yanlışlıkla açılmış ya da yalnızca denenmiştir. */
const PLAYED_MS = 3 * 60_000;
/** Oyunlar kendini yeniden başlatabilir; aynı oyun bu sürede dönerse süre bölünmez. */
const RESTART_MS = 20_000;

export class Activity {
  pace: Pace = "full";
  private game?: { pid: number; path: string; name: string; since: number; goneAt?: number };

  /** Oyun başka pencereye geçilince de sürer; `alive`: süreç hâlâ açık mı. Biten oyunu bir kez döndürür. */
  look(front: Front | null, known: ReadonlySet<string>, alive: (pid: number) => boolean, now: number): Played | null {
    let done: Played | null = null;
    const playing = front && isGame(front, known) ? front : null;
    const old = this.game;
    if (old) {
      if (playing && playing.path === old.path) {
        old.pid = playing.pid;
        old.name = gameName(playing);
        old.goneAt = undefined;
      } else if (!alive(old.pid)) {
        old.goneAt ??= now;
        if (now - old.goneAt >= RESTART_MS || playing) {
          const ms = old.goneAt - old.since;
          if (ms >= PLAYED_MS) done = { name: old.name, since: old.since, ms };
          this.game = undefined;
        }
      }
    }
    if (playing) this.game ??= { pid: playing.pid, path: playing.path, name: gameName(playing), since: now };
    this.pace = this.game && this.game.goneAt === undefined ? "game" : front?.full ? "light" : "full";
    return done;
  }
}

const lasted = (ms: number): string => {
  if (lang() === "tr") return span(ms);
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return new Intl.ListFormat(locale(), { type: "unit" }).format([minutes >= 60 && t`${Math.floor(minutes / 60)} saat`, minutes % 60 && t`${minutes % 60} dakika`].filter((x) => typeof x === "string"));
};

/** Oyun kapanınca söylenen. `recorded`: o sırada OBS kaydı alınmış */
export function summary({ name, ms }: Pick<Played, "name" | "ms">, recorded: boolean, honorific: string): string {
  const sir = honorific ? `, ${honorific}` : "";
  return t`${name} kapandı${sir}. ${lasted(ms)} oynadınız.${recorded ? t` Bu sırada bir kayıt almışsınız. ${t(RECORDINGS_OFFER)}` : ""}`;
}
export const RECORDINGS_OFFER = mark("Kayıt klasörünü açayım mı?");
export const OPEN_RECORDINGS = "kayıt klasörünü aç";
