import type { Pace } from "../core/activity";
import type { ActionResult, Settings } from "../core/types";
import { Eye } from "./eye";
import { actionOf, describeGestures, FACE_GESTURES, GESTURE_ACTIONS, HAND_GESTURES, MODE, REPEATS, type Gesture } from "./gestures";
import { Hands, REST_MS, type Box, type HandEvent, type HandState, type Point } from "./hands";
import { describeRoom, EXPRESSION, Face, Guard, headText, MOVING, Nod, pickCamera, Presence, type Expression, type FaceReading, type Found } from "./see";
import type { Look, Model, Sight } from "./vision.worker";

/** off: kapalı · opening: hazırlanıyor · missing: takılmasını bekliyor · on: görüyor */
export type CameraState = "off" | "opening" | "missing" | "on";

/** Windows yardımcısına giden istek; `key` bir tuş ya da kısayolun adıdır (electron/devices.ts, KEYS). */
type HandAsk = Omit<HandEvent, "key" | "gesture" | "repeat"> & { key?: string };

export interface CameraDeps {
  settings(): Settings;
  /** Elin isteğini uygular; gerçek farenin ya da klavyenin kaç ms'dir boş durduğunu döndürür. */
  hand(move: HandAsk & { screen?: string }): Promise<number>;
  /** Ayardaki ekran numarasını Windows kimliğine çevirir. */
  screen(number: string): string | undefined;
  say(text: string): void;
  modes(): { id: string; name: string }[];
  startMode(id: string): void;
  /** Jarvis, adı söylenmeden dinlemeye başlar. */
  listen(): void;
  speaking(): boolean;
  silence(): void;
  /** Jarvis'in cevap beklediği soru; her soruda farklı bir nesnedir. */
  question(): object | undefined;
  answer(yes: boolean): void;
  /** Kişi masadan kalktı ya da döndü. */
  away(gone: boolean): void;
}

const HAND_TEXT: Record<HandState, string> = {
  none: "", busy: "klavye ya da fare kullanılıyor, elinizi izlemiyorum", ready: "elinizi görüyorum", point: "imleç", pinch: "tıklama", right: "sağ tıklama",
  scroll: "kaydırma", volume: "ses ayarı", zoom: "yakınlaştırma", palm: "açık el", thumb: "başparmak yukarı", ok: "tamam işareti", rock: "rock işareti", call: "telefon işareti",
};
const NAME = new Map<string, string>([...HAND_GESTURES, ...FACE_GESTURES].map((g) => [g.id, g.name]));
const FACES = new Set<string>(FACE_GESTURES.map((g) => g.id));

const LEAVE_MS = 20_000;
const SCAN_FRAMES = 3;
/** Klavye ve farenin yeri bu aralıkla yeniden aranır (yalnızca el görünürken). */
const DESK_MS = 20_000;
/** Klavye bir an görülemezse (üstünden el geçerken) eski yeri geçerli kalır. */
const DESK_KEEP_MS = 90_000;
/** Klavyenin yeri henüz bilinmiyorken görüntünün alt üçte biri masa sayılır. */
const DESK_GUESS: Box[] = [{ x: 0, y: 0.72, width: 1, height: 0.28 }];
/** Görüntüde bu kadarlık bir kıpırtı bile yoksa el aranmaz. */
const STIR = 0.003;
/** İmleç iki kamera karesi arasında bu hızla yumuşakça yetişir. */
const GLIDE_MS = 32;
const GLIDE_STEP_MS = 15;
/** Sürüklerken bu süre el karesi gelmezse düğme bırakılır; hiçbir şey basılı kalmasın. */
const STUCK_MS = 900;
/** Mimik bu kadar sürerse komut sayılır; kendiliğinden kırpılan göz değil. */
const FACE_HOLD_MS = 450;
const TOLD_MS = 2500;
/** Sorudan sonra baş sallamanın beklendiği süre */
const ANSWER_MS = 20_000;
/** Kapatılan kameranın modelleri kısa süre hazır bekler; hemen yeniden açılınca beklenmez. */
const KEEP_MS = 3 * 60_000;

const clock = (at: number) => new Date(at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
const ok = (message: string): ActionResult => ({ ok: true, message });
const no = (message: string): ActionResult => ({ ok: false, message });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Kullanıcı açana kadar kapalıdır ve uygulama yeniden açılınca kendiliğinden başlamaz. Açıkken kamera çıkarılırsa
 * bekler, takılınca sürer. Görüntü bu bilgisayardan çıkmaz ve kaydedilmez.
 */
export class Camera {
  state: CameraState = "off";
  stream?: MediaStream;
  label = "";
  /**
   * Ayarlardaki deneme: hareketler yalnızca gösterilir, hiçbir şey yapılmaz. Yalnızca kullanıcı kapatır:
   * ayarlar kapanınca kendiliğinden bitseydi, denediğini sanan kullanıcının hareketleri gerçek olurdu.
   */
  practice = false;
  /** Ayarlardaki önizleme elin noktalarını çizer. */
  onHands?: (hands: Point[][]) => void;
  /** Son işlemenin süresi; denemede bakılır. */
  took = 0;

  private eyes: Record<Model, Eye>;
  private rest?: ReturnType<typeof setTimeout>;
  /** En yeni kare; işi biten göz beklemeden ona geçer. */
  private held?: VideoFrame;
  private run = 0;
  private listeners = new Set<() => void>();

  private hands = new Hands();
  private handState: HandState = "none";
  private handAt = -Infinity;
  private handSentAt = -Infinity;
  /** Tek ele bakan model yanlış eli bulduysa bu ana kadar iki el aranır. */
  private pairUntil = -Infinity;
  private quiet = 0;
  private quietAt = -Infinity;
  private stuck?: ReturnType<typeof setTimeout>;
  private to?: { x: number; y: number };
  private at?: { x: number; y: number };
  private gliding = false;
  /** Bu hareket bir soruya cevap oldu; sürdürülmesi başka iş yapmasın. */
  private answered = false;
  private told?: { text: string; at: number };

  private face = new Face();
  private faceBox?: Box;
  private faceAt = -Infinity;
  private faceDone: Expression | null = null;
  private faceReads = 0;
  /** Yüz sorulduğunda bu ana kadar sık okunur. */
  private faceUntil = -Infinity;
  private nod = new Nod();
  private asked?: { question: object; at: number };

  private motionAt = -Infinity;
  private movedAt = -Infinity;
  private stirredAt = -Infinity;
  private desk: { label: string; box: Box; at: number }[] = [];
  private deskAt = -Infinity;
  private deskKnown = false;
  private scan?: { frames: Found[][]; done(r: ActionResult): void };
  private guard?: Guard;
  private presence = new Presence(0);
  /** Oyun açıkken el, eşya ve mimik aranmaz; tam ekran uygulamada aramalar seyrekleşir. `main.ts` yazar. */
  pace: Pace = "full";

  constructor(private deps: CameraDeps) {
    const on = {
      sight: (s: Sight) => {
        this.took = s.took;
        void this.use(s);
        this.pass();
      },
      progress: () => this.changed(),
      error: (message: string) => this.scan?.done(no(message)),
    };
    this.eyes = { hands: new Eye("hands", on), hand: new Eye("hand", on), face: new Eye("face", on), things: new Eye("things", on) };
    navigator.mediaDevices?.addEventListener("devicechange", () => void this.plugged());
    // Pencere yenilenirse ya da kapanırsa sürüklenen düğme basılı kalmasın.
    addEventListener("pagehide", () => this.release());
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
  private get expression(): Expression | null {
    return this.face.current;
  }

  /** Düğmenin altında görünen tek satır */
  get text(): string {
    return this.practice && this.state === "on" ? `Yalnızca deneme, hiçbir şey yapılmıyor. ${this.seeing}` : this.seeing;
  }

  practise(on: boolean): void {
    this.practice = on;
    this.changed();
  }

  private get seeing(): string {
    if (this.state === "off") return "";
    if (this.state === "opening") {
      const { ratio } = this.eyes[this.first];
      return ratio > 0 && ratio < 1 ? `Kamera dosyaları indiriliyor: %${Math.floor(ratio * 100)}` : "Kamera hazırlanıyor.";
    }
    if (this.state === "missing") return `${this.absent} Takınca kendiliğimden başlarım.`;
    const now = performance.now();
    if (this.told && now - this.told.at < TOLD_MS) return this.told.text;
    const parts = [
      this.guard && "nöbetteyim",
      this.deps.settings().handControl && HAND_TEXT[this.handState],
      this.expression && EXPRESSION[this.expression].short,
      this.face.head && headText(this.face.head),
      now - this.movedAt < 1500 && !this.expression && "hareket var",
    ].filter(Boolean);
    return `Kamera sizi görüyor${parts.length ? `: ${parts.join(", ")}` : ""}.`;
  }

  private get absent(): string {
    return this.deps.settings().cameraDevice ? "Seçtiğiniz kamera bağlı değil; ayarlardan başka bir kamera seçebilirsiniz." : "Bağlı bir kamera bulamadım.";
  }

  /** Yapılan hareketi kısa süre gösterir: kullanıcı neyin anlaşıldığını görsün. */
  private tell(text: string): void {
    this.told = { text, at: performance.now() };
    this.changed();
    setTimeout(() => this.changed(), TOLD_MS + 50);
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
    if (value === "moves") return ok(describeGestures(this.deps.settings(), this.deps.modes()));
    if (value === "guard_on" || value === "hands_on") {
      if (!this.wanted) {
        const opened = await this.open();
        if (!opened.ok) return opened;
      }
      if (value === "hands_on") return ok("El kontrolü açık. İşaret parmağınızla imleci gezdirebilirsiniz; hepsini duymak için “el hareketlerini say” deyin.");
      this.guard = new Guard(Date.now() + LEAVE_MS);
      this.changed();
      return ok("Nöbete başlıyorum. Odadan çıkmanız için 20 saniye bekleyip hareketi izleyeceğim");
    }
    if (this.state !== "on") return no("Kamera kapalı. Önce “kamerayı aç” deyin.");
    if (value === "scan") return this.look();
    if (value === "face") {
      const fresh = await this.freshFace(6000);
      if (!fresh) return no("Yüzünüzü göremiyorum. Kameraya biraz daha dönük oturun.");
      const head = this.face.head && headText(this.face.head);
      return ok(EXPRESSION[this.expression!].said + (head ? `, ${head}` : ""));
    }
    if (value === "who") {
      const face = await this.freshFace(4000);
      if (face) return ok("Evet, kameranın önünde birini görüyorum");
      return ok(performance.now() - this.movedAt < 5000 ? "Yüz göremiyorum, ama odada hareket var" : "Kimseyi göremiyorum");
    }
    return no("Bu kamera komutunu bilmiyorum.");
  }

  /** Soruya eski ifadeyle cevap verilmesin: yüze birkaç kez yeniden bakılır. */
  private async freshFace(ms: number): Promise<boolean> {
    const from = this.faceReads;
    const end = (this.faceUntil = performance.now() + ms);
    const ready = () => this.faceReads - from >= 4 && this.expression !== null;
    while (!ready() && performance.now() < end) await sleep(60);
    this.faceUntil = -Infinity;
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
      this.eyes.things.load().catch((e: Error) => finish(no(e.message)));
    });
  }

  // ---- Açma ve kapama ----

  /** Açılışta beklenen tek model; öbürleri kamera çalışırken arkada hazırlanır. */
  private get first(): "hands" | "face" {
    return this.deps.settings().handControl ? "hands" : "face";
  }

  private async open(): Promise<ActionResult> {
    const run = ++this.run;
    clearTimeout(this.rest);
    this.state = "opening";
    this.changed();
    try {
      if (!(await this.connect(run))) return run === this.run ? no(`${this.absent} Takınca kendiliğimden başlarım.`) : no("Kamera kapandı.");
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
    this.guard = undefined;
    this.scan?.done(no("Kamera kapandı."));
    this.state = "off";
    clearTimeout(this.rest);
    this.rest = setTimeout(() => Object.values(this.eyes).forEach((eye) => eye.stop()), KEEP_MS);
    this.changed();
  }

  private disconnect(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.label = "";
    this.held?.close();
    this.held = undefined;
    this.handState = "none";
    this.face = new Face();
    this.faceBox = undefined;
    this.nod = new Nod();
    this.desk = [];
    this.deskKnown = false;
    this.deskAt = -Infinity;
    this.told = undefined;
    this.onHands?.([]);
    this.release();
  }

  /** İmleci durdurur ve basılı kalan düğmeyi bırakır. */
  private release(): void {
    clearTimeout(this.stuck);
    this.to = this.at = undefined;
    const event = this.hands.reset();
    if (event) void this.deps.hand({ button: "up" }).catch(() => {});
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
    // Windows yardımcısının ilk çağrısı birkaç saniye sürer; ilk hareketi bekletmesin.
    if (this.deps.settings().handControl) void this.ask({});
    // Kamera açılırken model de hazırlanır; biri öbürünü beklemez.
    const model = this.eyes[this.first].load();
    model.catch(() => {});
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
    this.changed();
    await model;
    if (run !== this.run || this.stream !== stream) return false;
    this.state = "on";
    this.presence = new Presence(performance.now());
    this.changed();
    void this.watch(track, stream);
    void this.warm();
    return true;
  }

  /** Kalan modeller sırayla, kamera çalışırken hazırlanır. Olmazsa gerektiğinde yeniden denenir. */
  private async warm(): Promise<void> {
    for (const model of ["hand", "face", "things"] as const) {
      const wanted = this.state === "on" && (model === "face" || this.deps.settings().handControl);
      if (wanted) await this.eyes[model].load().catch(() => {});
    }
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
    if (!frame || this.state !== "on") return;
    const now = performance.now();
    for (const eye of Object.values(this.eyes)) {
      if (eye.busy || eye.saw === frame.timestamp) continue;
      const looks = this.due(eye, now);
      if (looks.length) eye.look(frame, looks, now);
    }
  }

  /**
   * Bu gözün bu karede neye bakacağı. El tanıma ağırdır: görüntü kıpırdamıyorken ya da kullanıcı fare ve klavyedeyken
   * hiç yapılmaz; oyun oynarken bilgisayar yavaşlamasın.
   */
  private due(eye: Eye, now: number): Look[] {
    const { handControl } = this.deps.settings();
    const near = now - this.handAt < 1500;
    const stirred = now - this.stirredAt < 1500;
    if (this.pace === "game") return this.glance(eye, now);
    const slow = this.pace === "light" ? 2.5 : 1;

    const solo = this.eyes.hand.loaded && this.hands.solo && now > this.pairUntil;
    if (eye.model === "hand") {
      if (!solo || !handControl || this.eyes.hands.busy || this.quiet < REST_MS) return [];
      return ["hand"];
    }
    if (eye.model === "hands") {
      const looks: Look[] = [];
      if (now - this.motionAt > (near ? 600 : 200 * slow)) {
        looks.push("motion");
        this.motionAt = now;
      }
      if (!handControl && this.hands.dragging) this.release();
      if (!handControl || (!near && !stirred)) return looks;
      if (!eye.loaded) {
        void eye.load().catch(() => {});
        return looks;
      }
      if (now - this.quietAt > 600) void this.ask({});
      if (!solo && !this.eyes.hand.busy && this.quiet >= REST_MS && now - this.handSentAt >= (near ? 25 : 130 * slow)) {
        looks.push("hands");
        this.handSentAt = now;
      }
      return looks;
    }

    if (!eye.loaded) return [];
    if (eye.model === "face") {
      const wait = this.question(now) || now < this.faceUntil ? 80 : FACE_GESTURES.some((g) => actionOf(this.deps.settings(), g.id)) ? 220 * slow : near ? 1500 : stirred ? 700 : 3000;
      if (now - this.faceAt < wait) return [];
      this.faceAt = now;
      return ["face"];
    }
    if (!this.scan) {
      if (!handControl || !near || now - this.deskAt < DESK_MS) return [];
      this.deskAt = now;
    }
    return ["things"];
  }

  /** Oyun oynanırken yalnızca masada biri var mı diye, seyrek bakılır. Açıkça istenen tarama ve sorular yine çalışır. */
  private glance(eye: Eye, now: number): Look[] {
    if (this.hands.dragging) this.release();
    if (eye.model === "hands" && now - this.motionAt > 1000) {
      this.motionAt = now;
      return ["motion"];
    }
    if (eye.model === "face" && eye.loaded && now - this.faceAt > (now < this.faceUntil ? 80 : 5000)) {
      this.faceAt = now;
      return ["face"];
    }
    return eye.model === "things" && eye.loaded && this.scan ? ["things"] : [];
  }

  private async use(s: Sight): Promise<void> {
    if (this.state !== "on") return;
    const before = this.text;
    if (s.motion !== undefined) await this.moved(s.motion, s.at);
    if (s.face !== undefined) this.read(s.face, s.at);
    if (s.things) {
      if (this.scan) {
        this.scan.frames.push(s.things);
        if (this.scan.frames.length >= SCAN_FRAMES) this.scan.done(ok(describeRoom(this.scan.frames)));
      }
      const seen = s.things.filter((x) => (x.label === "keyboard" || x.label === "mouse") && x.score > 0.4).map(({ label, box }) => ({ label, box, at: s.at }));
      this.desk = [...seen, ...this.desk.filter((d) => s.at - d.at < DESK_KEEP_MS && !seen.some((x) => x.label === d.label))];
      this.deskKnown = true;
    }
    if (s.hands) await this.follow(s.hands, s);
    if (this.text !== before) this.changed();
  }

  private async moved(motion: number, at: number): Promise<void> {
    if (motion > STIR) this.stirredAt = at;
    if (motion > MOVING) {
      this.movedAt = at;
      this.here(at);
    }
    if (this.guard?.update(motion, Date.now())) this.deps.say("Odada hareket algıladım.");
    // Nöbette odanın boş kalması beklenen şeydir.
    if (this.guard || !this.presence.doubtful(at)) return;
    await this.ask({});
    if (this.presence.check(at, this.quiet)) this.deps.away(true);
  }

  private here(at: number): void {
    if (this.presence.sign(at)) this.deps.away(false);
  }

  // ---- Yüz ----

  private read(face: FaceReading | null, at: number): void {
    this.faceReads++;
    this.faceBox = face?.box;
    this.face.update(face, at);
    if (face) this.here(at);
    if (this.question(at)) {
      const answer = this.nod.update(face, at);
      if (answer) this.reply(answer === "yes", answer === "yes" ? "Başınızı salladınız: evet." : "Başınızı iki yana çevirdiniz: hayır.");
      return;
    }
    if (!this.expression || !FACES.has(this.expression)) this.faceDone = null;
    else if (this.faceDone !== this.expression && at - this.face.since >= FACE_HOLD_MS) {
      this.faceDone = this.expression;
      void this.grimace(this.expression as Gesture);
    }
  }

  /** Mimiğe bağlı iş. El hareketi gibi, klavye ya da fare kullanılırken yapılmaz. */
  private async grimace(gesture: Gesture): Promise<void> {
    if (!actionOf(this.deps.settings(), gesture)) return;
    await this.ask({});
    if (this.quiet >= REST_MS) await this.command(gesture);
  }

  /** Jarvis'in cevap bekleyen bir sorusu var mı? Soru söylenirken süre işlemez. */
  private question(now: number): boolean {
    const question = this.deps.question();
    if (!question) {
      this.asked = undefined;
      return false;
    }
    if (this.asked?.question !== question) {
      this.asked = { question, at: now };
      this.nod = new Nod();
    } else if (this.deps.speaking()) this.asked.at = now;
    return now - this.asked.at < ANSWER_MS;
  }

  private reply(yes: boolean, text: string): void {
    // Aynı soruya ikinci kez cevap verilmesin.
    if (this.asked) this.asked.at = -Infinity;
    this.tell(text);
    if (!this.practice) this.deps.answer(yes);
  }

  // ---- El ----

  private async follow(hands: Point[][], s: Sight): Promise<void> {
    if (!this.deps.settings().handControl) return;
    // Tek ele bakan model izlenen eli kaybettiyse karar iki ele bakılınca verilir.
    if (s.solo && !this.hands.same(hands[0], s.aspect)) {
      this.pairUntil = s.at + 1000;
      return;
    }
    this.onHands?.(hands);
    if (hands.length) {
      this.handAt = s.at;
      this.here(s.at);
    }
    const { state, event } = this.hands.update({
      hands,
      aspect: s.aspect,
      at: s.at,
      quiet: this.quiet,
      blocked: this.deskKnown ? this.desk.map((d) => d.box) : DESK_GUESS,
      ...(this.faceBox && { face: this.faceBox }),
    });
    this.handState = state;
    clearTimeout(this.stuck);
    if (this.hands.dragging) this.stuck = setTimeout(() => this.release(), STUCK_MS);
    if (event) await this.perform(event);
    else if (hands.length && performance.now() - this.quietAt > 150) await this.ask({});
  }

  private async perform({ gesture, repeat, ...event }: HandEvent): Promise<void> {
    if (gesture) return this.command(gesture, repeat);
    if (this.practice) return;
    if (event.x === undefined || event.button) {
      // Tıklama tam yerinde olsun: süzülen imleç beklenmez.
      this.to = undefined;
      if (event.x !== undefined) this.at = { x: event.x, y: event.y! };
      return this.ask(event);
    }
    this.to = { x: event.x, y: event.y! };
    void this.glide();
  }

  /** El saniyede ~20 kez okunur; imleç aradaki yolu süzülerek alır, atlayarak değil. */
  private async glide(): Promise<void> {
    if (this.gliding) return;
    this.gliding = true;
    let last = performance.now() - GLIDE_STEP_MS;
    while (this.to) {
      const now = performance.now();
      const from = this.at ?? this.to;
      const k = 1 - Math.exp((last - now) / GLIDE_MS);
      const next = { x: from.x + (this.to.x - from.x) * k, y: from.y + (this.to.y - from.y) * k };
      last = now;
      const there = Math.hypot(this.to.x - next.x, this.to.y - next.y) < 0.0006;
      this.at = there ? this.to : next;
      if (there) this.to = undefined;
      await this.ask(this.at);
      if (this.to) await sleep(Math.max(1, GLIDE_STEP_MS - (performance.now() - now)));
    }
    this.gliding = false;
  }

  /** Harekete ya da mimiğe bağlı işi yapar. Duruma göre anlamı değişir: konuşurken açık el "sus", soruda başparmak "evet". */
  private async command(gesture: Gesture, repeat = false): Promise<void> {
    if (!repeat) this.answered = false;
    else if (this.answered) return;
    if (gesture === "palm" && this.deps.speaking()) {
      this.tell("Açık el: sustum.");
      if (!this.practice) this.deps.silence();
      return;
    }
    if (gesture === "thumb" && this.question(performance.now())) {
      this.answered = true;
      return this.reply(true, "Başparmak yukarı: evet.");
    }
    const action = actionOf(this.deps.settings(), gesture);
    if (repeat && !REPEATS.has(action)) return;
    const mode = action.startsWith(MODE) ? this.deps.modes().find((m) => MODE + m.id === action) : undefined;
    const done = mode ? `${mode.name} başlıyor` : GESTURE_ACTIONS.find(([id]) => id === action)?.[2];
    this.tell(`${NAME.get(gesture)}${done ? `: ${done}` : ""}.`);
    if (this.practice || !done) return;
    if (mode) this.deps.startMode(mode.id);
    else if (action === "listen") this.deps.listen();
    else await this.ask({ key: action });
  }

  private async ask(event: HandAsk): Promise<void> {
    const screen = this.deps.screen(this.deps.settings().handScreen);
    // Denerken Windows'a hareket gitmez; yalnızca farenin boş olup olmadığı sorulur, basılı düğme bırakılır.
    const move = this.practice && event.button !== "up" ? {} : event;
    this.quiet = await this.deps.hand({ ...move, ...(screen && { screen }) }).catch(() => 0);
    this.quietAt = performance.now();
    if (this.quiet >= REST_MS) return;
    // Yardımcı düğmeyi zaten bıraktı; el, fare ve klavye boş kalınca baştan başlar.
    this.to = this.at = undefined;
    this.hands.reset();
    if (this.handState !== "none") this.handState = "busy";
  }
}
