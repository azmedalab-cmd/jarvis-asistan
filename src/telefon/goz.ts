import { Eye } from "../camera/eye";
import type { LitHand } from "../camera/light";
import { StudioHands, type StudioHand } from "../camera/studio";
import type { Sight } from "../camera/vision.worker";
import { t } from "../i18n";

/** Modele verilen karenin uzun kenarı; el bundan büyük resimde daha iyi bulunmuyor. */
const LONG = 480;

/**
 * Telefonun ön kamerasıyla eli izler. Bilgisayardaki kameradan (`camera.ts`) ayrıdır: tek model yüklenir ve kareler
 * <video> üstünden okunur, çünkü telefon tarayıcılarının çoğunda `MediaStreamTrackProcessor` yoktur.
 * Görüntü telefondan çıkmaz, gösterilmez ve kaydedilmez.
 */
export class PhoneEye {
  /** Hazırlık ya da sorun; el izlenirken boştur. */
  note = "";
  failed = false;
  private stream?: MediaStream | undefined;
  private video = document.createElement("video");
  private canvas = document.createElement("canvas");
  private hands = new StudioHands();
  private run = 0;
  private eye = new Eye("hand", {
    sight: (s) => this.see(s),
    progress: () => this.tell(this.eye.ratio < 1 ? t`Kamera dosyaları indiriliyor: %${Math.floor(this.eye.ratio * 100)}` : t("Kamera hazırlanıyor.")),
    calm: () => undefined,
    error: (message) => this.tell(message, true),
  });

  constructor(private on: { hand(hand: StudioHand | undefined, aspect: number, at: number): void; changed(): void }) {
    this.video.muted = true;
    this.video.playsInline = true;
  }

  /** Kamera şu an görüntü alıyor mu? */
  get seeing(): boolean {
    return !!this.stream;
  }

  private tell(note: string, failed = false): void {
    this.note = note;
    this.failed = failed;
    this.on.changed();
  }

  async open(): Promise<void> {
    if (this.stream) return;
    const run = ++this.run;
    this.tell(t("Kamera hazırlanıyor."));
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(t("Bu tarayıcı kamerayı açamıyor."));
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
      if (run !== this.run) return stream.getTracks().forEach((x) => x.stop());
      this.stream = stream;
      this.on.changed();
      stream.getVideoTracks()[0]!.addEventListener("ended", () => {
        if (this.stream !== stream) return;
        this.close();
        this.tell(t("Kamera kapandı."), true);
      });
      this.video.srcObject = stream;
      await Promise.all([this.video.play(), this.eye.load()]);
      if (run !== this.run) return;
      this.tell("");
      this.look(run);
    } catch (e) {
      if (run !== this.run) return;
      this.close();
      const name = e instanceof DOMException ? e.name : "";
      this.tell(
        name === "NotAllowedError" ? t("Kamera izni verilmedi. Tarayıcının site ayarlarından izin verebilirsiniz; parmağınızla kaydırarak da gezebilirsiniz.")
          : name === "NotReadableError" ? t("Kamerayı başka bir uygulama kullanıyor. Onu kapatıp tekrar deneyin.")
            : name === "NotFoundError" ? t("Bağlı bir kamera bulamadım.")
              : e instanceof Error ? e.message : String(e), true);
    }
  }

  /** `forget`: model de bellekten çıkar. */
  close(forget = false): void {
    this.run++;
    this.stream?.getTracks().forEach((x) => x.stop());
    this.stream = undefined;
    this.video.srcObject = null;
    this.hands.reset();
    if (forget || !this.eye.loaded) this.eye.stop();
    this.on.hand(undefined, 1, performance.now());
    this.on.changed();
  }

  private look(run: number): void {
    let last = -1;
    const next = () => {
      if (run !== this.run) return;
      const { video, eye, canvas } = this;
      if (!eye.busy && eye.loaded && video.readyState >= 2 && video.currentTime !== last) {
        last = video.currentTime;
        const { videoWidth: w, videoHeight: h } = video;
        const k = Math.min(1, LONG / Math.max(w, h));
        // Telefon yan çevrilince kamera görüntüsü de döner.
        const [width, height] = [Math.round(w * k), Math.round(h * k)];
        if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
        canvas.getContext("2d", { alpha: false })!.drawImage(video, 0, 0, width, height);
        const now = performance.now();
        const frame = new VideoFrame(canvas, { timestamp: Math.round(now * 1000) });
        eye.look(frame, ["hand"], now, now);
        frame.close();
      }
      requestAnimationFrame(next);
    };
    next();
  }

  private see(s: Sight): void {
    if (!this.stream || !s.hands) return;
    const { hands } = this.hands.update({ hands: s.hands, scores: s.scores, aspect: s.aspect, at: s.at, busy: false, blocked: [] });
    // Önce tutulan el sayılır; ikinci iz, model öbür ele kaydığında kısa süre durur.
    this.on.hand(hands.find((h) => !h.lost) ?? hands[0], s.aspect, s.at);
  }
}

export const litOf = (hand: StudioHand | undefined): LitHand[] => (hand ? [{ id: 0, points: hand.points, pinch: hand.grip === "pinch", faint: hand.lost }] : []);
