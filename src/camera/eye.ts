import { t } from "../i18n";
import type { HeadSeen } from "./gaze";
import type { FromVision, Look, Model, Sight, ToVision } from "./vision.worker";

/** Modellerin boyu; indirme yüzdesi için */
const BYTES: Record<Model, number> = { hands: 7_819_105, hand: 7_819_105, face: 3_758_596, body: 5_777_746, things: 7_515_971 };

/** Tek bir modeli kendi işçisinde çalıştırır: yavaş olan öbürlerini bekletmez. */
export class Eye {
  loaded = false;
  busy = false;
  /** En son bakılan karenin zamanı; aynı kareye iki kez bakılmaz. */
  saw = -1;
  /** İndirilen oran (0-1) */
  ratio = 0;
  /** Ekran kartı yerine işlemcide çalışır. */
  private cpu = false;
  private worker?: Worker;
  private loading?: Promise<void>;
  private settle?: { done(): void; fail(e: Error): void };

  constructor(
    readonly model: Model,
    private on: { sight(s: Sight): void; progress(): void; error(message: string): void; calm(): Promise<void> | undefined },
  ) {}

  load(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    return (this.loading ??= new Promise<void>((done, fail) => {
      const mine = (this.settle = { done, fail });
      const send = () => void (this.settle === mine && this.send({ type: "load", look: this.model, cpu: this.cpu }));
      // Yüklenen model ekran kartını doldurur: o sırada bir ekran açılıyorsa hareketi takılmasın, bitmesi beklenir.
      const calm = this.on.calm();
      if (calm) calm.then(send).catch(fail);
      else send();
    }).finally(() => (this.loading = this.settle = undefined)));
  }

  /** Modelin çalışacağı yeri değiştirir; yüklüyse bellekten çıkar, gerekince yeni yerinde yüklenir. */
  place(cpu: boolean): void {
    if (this.cpu === cpu) return;
    this.cpu = cpu;
    this.stop();
  }

  look(frame: VideoFrame, looks: Look[], at: number, came: number, trail?: boolean, head?: HeadSeen): void {
    this.busy = true;
    this.saw = frame.timestamp;
    const copy = frame.clone();
    this.send({ type: "frame", frame: copy, looks, at, came, trail, head }, [copy]);
  }

  stop(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.loaded = this.busy = false;
    this.settle?.fail(new Error(t("Kamera kapandı.")));
  }

  private send(m: ToVision, transfer: Transferable[] = []): void {
    if (!this.worker) {
      this.worker = new Worker(new URL("./vision.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = ({ data }: MessageEvent<FromVision>) => this.hear(data);
      this.worker.onerror = () => this.hear({ type: "error", message: t("Kamera modeli başlatılamadı.") });
    }
    this.worker.postMessage(m, transfer);
  }

  private hear(m: FromVision): void {
    if (m.type === "progress") {
      this.ratio = Math.min(1, m.got / BYTES[m.look]);
      this.on.progress();
    } else if (m.type === "loaded") {
      this.loaded = true;
      this.settle?.done();
    } else {
      if (m.type === "error" && this.settle) return this.settle.fail(new Error(t(m.message)));
      this.busy = false;
      if (m.type === "error") this.on.error(t(m.message));
      else this.on.sight(m);
    }
  }
}
