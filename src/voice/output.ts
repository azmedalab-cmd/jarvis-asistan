/** Cihaz takılıp çıkarılırken Windows birkaç kez haber verir; liste durulsun. */
export const SETTLE_MS = 1500;

export function onDevices(react: () => void): () => void {
  let wait: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(wait);
    wait = setTimeout(react, SETTLE_MS);
  };
  navigator.mediaDevices?.addEventListener?.("devicechange", changed);
  return () => {
    clearTimeout(wait);
    navigator.mediaDevices?.removeEventListener?.("devicechange", changed);
  };
}

/**
 * Jarvis'in sesinin ve arayüz seslerinin çıktığı hoparlör. Seçili olan takılı değilse Windows'un varsayılanı kullanılır,
 * geri gelince kendiliğinden ona dönülür.
 *
 * Canlı ses hattı (AudioContext) yerine hazır ses çalınır: hattı kurmak arayüzü yarım saniye donduruyor, bilgisayar
 * yoğunken ses takılıyor ve açık kaldığı sürece hoparlör ile bilgisayar uyuyamıyordu.
 */
export class Output {
  private elements = new Set<HTMLAudioElement>();
  private used = "";
  /** Seçili hoparlör şu an takılı değil */
  missing = false;

  constructor(private wanted: () => string) {
    onDevices(() => void this.route());
    void this.route();
  }

  element(): HTMLAudioElement {
    const el = new Audio();
    el.preload = "auto";
    this.elements.add(el);
    if (this.used) void this.send(el);
    return el;
  }

  async route(): Promise<void> {
    const id = this.wanted();
    const list = id ? await navigator.mediaDevices?.enumerateDevices().catch(() => undefined) : undefined;
    if (id !== this.wanted()) return;
    this.missing = !!id && !!list && !list.some((d) => d.kind === "audiooutput" && d.deviceId === id);
    const next = this.missing ? "" : id;
    if (next === this.used) return;
    this.used = next;
    await Promise.all([...this.elements].map((el) => this.send(el)));
  }

  private async send(el: HTMLAudioElement): Promise<void> {
    if (!("setSinkId" in el)) return;
    await el.setSinkId(this.used).catch(() => {
      this.missing = true;
      return el.setSinkId("").catch(() => {});
    });
  }
}
