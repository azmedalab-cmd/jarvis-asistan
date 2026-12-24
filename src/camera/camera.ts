import type { ActionResult, Settings } from "../core/types";
import { Hands, REST_MS, type Box, type HandEvent, type HandState, type Point } from "./hands";
import { describeRoom, EXPRESSION, Face, Guard, MOVING, pickCamera, type Expression, type Found } from "./see";
import type { FromVision, Look, Sight, ToVision } from "./vision.worker";

/** off: kapalı · opening: hazırlanıyor · missing: takılmasını bekliyor · on: görüyor */
export type CameraState = "off" | "opening" | "missing" | "on";

export interface CameraDeps {
  settings(): Settings;
  /** Elin isteğini uygular; gerçek farenin ya da klavyenin kaç ms'dir boş durduğunu döndürür. */
  hand(move: HandEvent & { screen?: string }): Promise<number>;
  /** Ayardaki ekran numarasını Windows kimliğine çevirir. */
  screen(number: string): string | undefined;
  say(text: string): void;
}

const HAND_TEXT: Record<HandState, string> = {
  none: "", busy: "klavye ya da fare kullanılıyor, elinizi izlemiyorum", ready: "elinizi görüyorum", point: "imleç", pinch: "tıklama", scroll: "kaydırma", palm: "açık el", up: "ses artıyor", down: "ses azalıyor",
};

const LEAVE_MS = 20_000;
const SCAN_FRAMES = 3;
/** Klavye ve farenin yeri bu aralıkla yeniden aranır (yalnızca el görünürken). */
const DESK_MS = 20_000;
/** Görüntüde bu kadarlık bir kıpırtı bile yoksa el aranmaz. */
const STIR = 0.003;

const clock = (at: number) => new Date(at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
const ok = (message: string): ActionResult => ({ ok: true, message });
const no = (message: string): ActionResult => ({ ok: false, message });

/**
 * Kullanıcı açana kadar kapalıdır ve uygulama yeniden açılınca kendiliğinden başlamaz. Açıkken kamera çıkarılırsa
 * bekler, takılınca sürer. Görüntü bu bilgisayardan çıkmaz ve kaydedilmez.
 */
export class Camera {
  state: CameraState = "off";
  stream?: MediaStream;
  label = "";
  private note = "";
  private worker?: Worker;
  private loaded = false;
  private busy = false;
  /** İşçi meşgulken gelen son kare; işi bitince beklemeden ona geçer. */
  private held?: VideoFrame;
  private run = 0;
  private listeners = new Set<() => void>();

  private hands = new Hands();
  private handState: HandState = "none";
  private handAt = -Infinity;
  private quiet = 0;
  private quietAt = -Infinity;
  private face = new Face();
  private faceAt = -Infinity;
  private expression: Expression | null = null;
  private motion = 0;
  private motionAt = -Infinity;
  private movedAt = -Infinity;
  private stirredAt = -Infinity;
  private desk: Box[] = [];
  private deskAt = -Infinity;
  private handSentAt = -Infinity;
  private scan?: { frames: Found[][]; done(r: ActionResult): void };
  private guard?: Guard;
  /** Son işlemenin süresi; ayarlarda ve denemede bakılır. */
  took = 0;

  constructor(private deps: CameraDeps) {
    navigator.mediaDevices?.addEventListener("devicechange", () => void this.plugged());
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private changed(): void {
    this.listeners.forEach((fn) => fn());
  }

  get wanted(): boolean {
    return this.state !== "off";
  }

  /** Düğmenin altında görünen tek satır */
  get text(): string {
    if (this.state === "off") return "";
    if (this.state === "opening") return this.note || "Kamera hazırlanıyor.";
    if (this.state === "missing") return "Kamera bağlı değil. Takınca kendiliğimden başlarım.";
    const parts = [
      this.guard && "nöbetteyim",
      this.deps.settings().handControl && HAND_TEXT[this.handState],
      this.expression && EXPRESSION[this.expression].short,
      performance.now() - this.movedAt < 1500 && !this.expression && "hareket var",
    ].filter(Boolean);
    return `Kamera sizi görüyor${parts.length ? `: ${parts.join(", ")}` : ""}.`;
  }

  /** Sesli komut, mod adımı ya da Claude */
  async act(value: string): Promise<ActionResult> {
    if (value === "on") return this.wanted ? ok("Kamera zaten açık.") : this.open();
    if (value === "off") {
      this.close();
      return ok("Kamera kapandı.");
    }
    if (value === "guard_off") {
      const guard = this.guard;
      this.guard = undefined;
      this.changed();
      return guard ? ok(guard.report(clock)) : no("Şu an nöbet tutmuyorum.");
    }
    if (value === "hands_off") return ok("El kontrolü kapalı.");
    if (value === "guard_on" || value === "hands_on") {
      if (!this.wanted) {
        const opened = await this.open();
        if (!opened.ok) return opened;
      }
      if (value === "hands_on") return ok("El kontrolü açık. İşaret parmağınızla imleci gezdirebilirsiniz.");
      this.guard = new Guard(Date.now() + LEAVE_MS);
      this.changed();
      return ok("Nöbete başlıyorum. Odadan çıkmanız için 20 saniye bekleyip hareketi izleyeceğim");
    }
    if (this.state !== "on") return no("Kamera kapalı. Önce “kamerayı aç” deyin.");
    if (value === "scan") return this.look();
    if (value === "face") {
      const fresh = await this.until(() => this.expression !== null, 2500);
      return fresh ? ok(EXPRESSION[this.expression!].said) : no("Yüzünüzü göremiyorum. Kameraya biraz daha dönük oturun.");
    }
    if (value === "who") {
      const face = await this.until(() => this.expression !== null, 2500);
      if (face) return ok("Evet, kameranın önünde birini görüyorum");
      return ok(performance.now() - this.movedAt < 5000 ? "Yüz göremiyorum, ama odada hareket var" : "Kimseyi göremiyorum");
    }
    return no("Bu kamera komutunu bilmiyorum.");
  }

  private async until(ready: () => boolean, ms: number): Promise<boolean> {
    const end = performance.now() + ms;
    while (!ready() && performance.now() < end) await new Promise((r) => setTimeout(r, 100));
    return ready();
  }

  private look(): Promise<ActionResult> {
    this.scan?.done(no("Tarama yeniden başladı."));
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(no("Oda taranamadı. Tekrar deneyin.")), 45_000);
      const finish = (r: ActionResult) => {
        clearTimeout(timer);
        this.scan = undefined;
        resolve(r);
      };
      this.scan = { frames: [], done: finish };
    });
  }

  // ---- Açma ve kapama ----

  private async open(): Promise<ActionResult> {
    const run = ++this.run;
    this.state = "opening";
    this.note = "";
    this.changed();
    try {
      if (!(await this.connect(run))) return run === this.run ? no("Bağlı bir kamera bulamadım. Takınca kendiliğimden başlarım.") : no("Kamera kapandı.");
      return ok("Kamera açık. Görüntü bu bilgisayardan çıkmaz");
    } catch (e) {
      if (run === this.run) this.close();
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotReadableError") return no("Kamerayı başka bir uygulama kullanıyor. Onu kapatıp tekrar deneyin.");
      if (name === "NotAllowedError") return no("Windows kamera izni vermiyor. Windows Ayarları, Gizlilik, Kamera bölümünden masaüstü uygulamalarına izin verin.");
      return no(e instanceof Error ? e.message : String(e));
    }
  }

  close(): void {
    this.run++;
    this.disconnect();
    this.worker?.terminate();
    this.worker = undefined;
    this.loaded = false;
    this.guard = undefined;
    this.scan?.done(no("Kamera kapandı."));
    this.state = "off";
    this.changed();
  }

  private disconnect(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.label = "";
    this.busy = false;
    this.held?.close();
    this.held = undefined;
    this.handState = "none";
    this.expression = null;
    this.face = new Face();
    this.desk = [];
    this.deskAt = -Infinity;
    const release = this.hands.reset();
    if (release) void this.deps.hand(release).catch(() => {});
  }

  private async cameras(): Promise<MediaDeviceInfo[]> {
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
  }

  /** Kamera yoksa `false`; o zaman takılması beklenir. */
  private async connect(run: number): Promise<boolean> {
    const camera = pickCamera(await this.cameras(), this.deps.settings().cameraDevice);
    if (run !== this.run) return false;
    if (!camera) {
      this.state = "missing";
      this.changed();
      return false;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { ...(camera.deviceId && { deviceId: { exact: camera.deviceId } }), width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    });
    if (run !== this.run) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    this.stream = stream;
    this.label = camera.label;
    const track = stream.getVideoTracks()[0]!;
    track.addEventListener("ended", () => {
      if (this.stream !== stream) return;
      this.disconnect();
      this.state = "missing";
      this.changed();
      void this.plugged();
    });
    await this.prepare();
    if (run !== this.run || this.stream !== stream) return false;
    this.state = "on";
    this.changed();
    void this.watch(track, stream);
    return true;
  }

  /** Kamera takıldı, çıkarıldı ya da ayardan değiştirildi. */
  async plugged(): Promise<void> {
    if (this.state !== "on" && this.state !== "missing") return;
    const camera = pickCamera(await this.cameras().catch(() => []), this.deps.settings().cameraDevice);
    const now = this.stream?.getVideoTracks()[0]?.getSettings().deviceId;
    if ((this.state !== "on" && this.state !== "missing") || (camera && camera.deviceId === now)) return;
    this.disconnect();
    const run = ++this.run;
    await this.connect(run).catch(() => {
      if (run !== this.run) return;
      this.disconnect();
      this.state = "missing";
      this.changed();
    });
  }

  private prepare(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    const worker = (this.worker ??= new Worker(new URL("./vision.worker.ts", import.meta.url), { type: "module" }));
    return new Promise((resolve, reject) => {
      worker.onerror = () => reject(new Error("Kamera modeli başlatılamadı."));
      worker.onmessage = ({ data }: MessageEvent<FromVision>) => {
        if (data.type === "progress") {
          this.note = data.ratio < 1 ? `Kamera dosyaları indiriliyor: %${Math.floor(data.ratio * 100)}` : "Kamera hazırlanıyor.";
          this.changed();
        } else if (data.type === "error") reject(new Error(data.message));
        else if (data.type === "loaded") {
          this.loaded = true;
          worker.onmessage = (e: MessageEvent<FromVision>) => this.hear(e.data);
          resolve();
        }
      };
      this.send({ type: "load", looks: ["hands", "face", "things"] });
    });
  }

  private send(m: ToVision, transfer: Transferable[] = []): void {
    this.worker?.postMessage(m, transfer);
  }

  // ---- Kareler ----

  private async watch(track: MediaStreamTrack, stream: MediaStream): Promise<void> {
    // Pencere gizliyken de kare verir; <video> öğesi vermez.
    const reader = (new (window as any).MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable as ReadableStream<VideoFrame>).getReader();
    for (;;) {
      const { done, value: frame } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done || !frame) return;
      if (this.stream !== stream) {
        frame.close();
        return void reader.cancel().catch(() => {});
      }
      this.held?.close();
      this.held = frame;
      this.pass();
    }
  }

  private pass(): void {
    const frame = this.held;
    if (this.busy || !frame) return;
    this.held = undefined;
    const now = performance.now();
    const looks = this.due(now);
    if (!looks.length) return frame.close();
    this.busy = true;
    this.send({ type: "frame", frame, looks, at: now }, [frame]);
  }

  /**
   * Bu karede neye bakılacağı. El tanıma ağırdır: görüntü kıpırdamıyorken ya da kullanıcı fare ve klavyedeyken
   * hiç yapılmaz; oyun oynarken bilgisayar yavaşlamasın.
   */
  private due(now: number): Look[] {
    if (this.scan) return ["things"];
    const looks: Look[] = [];
    const near = now - this.handAt < 1500;
    const stirred = now - this.stirredAt < 1500;
    if (this.deps.settings().handControl && (near || stirred)) {
      if (now - this.quietAt > 600) void this.ask({});
      if (this.quiet >= REST_MS && now - this.handSentAt >= (near ? 30 : 140)) {
        looks.push("hands");
        this.handSentAt = now;
        if (near && now - this.deskAt > DESK_MS) {
          this.deskAt = now;
          looks.push("things");
        }
      }
    }
    if (now - this.faceAt > (near ? 2500 : stirred ? 800 : 3000)) {
      looks.push("face");
      this.faceAt = now;
    }
    if (now - this.motionAt > (near ? 600 : 200)) {
      looks.push("motion");
      this.motionAt = now;
    }
    return looks;
  }

  private hear(data: FromVision): void {
    if (data.type === "sight") {
      this.busy = false;
      this.took = data.took;
      void this.use(data);
      this.pass();
    } else if (data.type === "error") {
      this.busy = false;
      this.scan?.done(no(data.message));
    }
  }

  private async use(s: Sight): Promise<void> {
    if (this.state !== "on") return;
    const before = this.text;
    if (s.motion !== undefined) {
      this.motion = s.motion;
      if (this.motion > STIR) this.stirredAt = s.at;
      if (this.motion > MOVING) this.movedAt = s.at;
      if (this.guard?.update(this.motion, Date.now())) this.deps.say("Odada hareket algıladım.");
    }
    if (s.face !== undefined) this.expression = this.face.update(s.face);
    if (s.things) {
      if (this.scan) {
        this.scan.frames.push(s.things);
        if (this.scan.frames.length >= SCAN_FRAMES) this.scan.done(ok(describeRoom(this.scan.frames)));
      }
      this.desk = s.things.filter((x) => (x.label === "keyboard" || x.label === "mouse") && x.score > 0.4).map((x) => x.box);
    }
    if (s.hands) await this.follow(s.hands, s);
    if (this.text !== before) this.changed();
  }

  private async follow(hands: Point[][], s: Sight): Promise<void> {
    if (!this.deps.settings().handControl) return;
    if (hands.length) this.handAt = s.at;
    const { state, event } = this.hands.update({ hands, aspect: s.aspect, at: s.at, quiet: this.quiet, blocked: this.desk });
    this.handState = state;
    if (event || hands.length) await this.ask(event ?? {});
  }

  private async ask(event: HandEvent): Promise<void> {
    const screen = this.deps.screen(this.deps.settings().handScreen);
    this.quiet = await this.deps.hand({ ...event, ...(screen && { screen }) }).catch(() => 0);
    this.quietAt = performance.now();
    if (this.quiet >= REST_MS) return;
    // Yardımcı düğmeyi zaten bıraktı; el, fare ve klavye boş kalınca baştan başlar.
    this.hands.reset();
    if (this.handState !== "none") this.handState = "busy";
  }
}
