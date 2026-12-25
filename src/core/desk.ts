import type { Pace } from "./activity";
import type { AppState, DeviceAction, Routine } from "./types";
import { fold } from "./text";
import { lang, t } from "../i18n";

/** Kamera, kalkıldığını bu kadar sonra kesinleştirir (`AWAY_MS`, src/camera/see.ts); bekleme süresi kalkılan andan sayılır. */
const NOTICED_MS = 60_000;
/** Bundan kısa ayrılıkta selam verilir ama mod önerilmez. */
const OFFER_AFTER_MS = 5 * 60_000;

export interface DeskDeps {
  state(): AppState;
  act(action: DeviceAction): void;
  say(text: string): void;
  /** Söyler ve "evet" denince `command` komutunu çalıştırır. */
  offer(text: string, command: string): void;
  pace(): Pace;
  now?(): number;
}

/** Kullanıcı masadan kalkınca ekranları kapatır, gelince karşılar. Yalnızca kamera açıkken haber gelir. */
export class Desk {
  private leftAt = 0;
  private timer?: ReturnType<typeof setTimeout>;
  /** Ekranları Velmor mu kapattı */
  private dark = false;
  private darkAt = 0;

  constructor(private deps: DeskDeps) {}

  presence(here: boolean): void {
    // Kapanan ekranların ışığı görüntüyü değiştirir; kamera bunu dönüş sanabilir.
    if (here && this.dark && this.now() - this.darkAt < 6_000) return;
    // O yanılmadan sonra kamera kalkışı yeniden bildirir: aynı ayrılık sürüyor.
    if (!here && this.dark && this.now() - this.darkAt < 3 * NOTICED_MS) return;
    clearTimeout(this.timer);
    if (here) this.back();
    else this.gone();
  }

  /** Kamera kapandı: bekleyen iş yapılmaz. */
  forget(): void {
    clearTimeout(this.timer);
    this.leftAt = 0;
    this.dark = false;
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private gone(): void {
    this.dark = false;
    this.leftAt = this.now() - NOTICED_MS;
    const wait = this.deps.state().settings.awayMinutes * 60_000 - NOTICED_MS;
    this.timer = setTimeout(() => {
      const { awayAction } = this.deps.state().settings;
      if (awayAction === "lock") this.deps.act({ type: "system", value: "lock" });
      else if (awayAction === "screens") {
        this.dark = true;
        this.darkAt = this.now();
        this.deps.act({ type: "screens", value: "off" });
      }
    }, Math.max(0, wait));
  }

  private back(): void {
    const { settings, routines, active, lastMode } = this.deps.state();
    const away = this.leftAt ? this.now() - this.leftAt : 0;
    this.leftAt = 0;
    if (this.dark) this.deps.act({ type: "screens", value: "on" });
    const welcome = this.dark || settings.greet;
    this.dark = false;
    // Oyun sürerken söze girilmez.
    if (!welcome || !away || this.deps.pace() === "game") return;
    const hello = `${[t("Tekrar hoş geldiniz"), settings.honorific].filter(Boolean).join(", ")}.`;
    const last = routines.find((r) => r.id === lastMode);
    if (!settings.greet || !last || active || away < OFFER_AFTER_MS) return this.deps.say(hello);
    this.deps.offer(`${hello} ${ask(last)}`, last.name);
  }
}

const ask = ({ name }: Routine) => t`Son olarak ${lang() !== "tr" ? `“${name}”` : fold(name).endsWith("modu") ? `${name}nu` : `“${name}” modunu`} kullanmıştınız. Yeniden açayım mı?`;
