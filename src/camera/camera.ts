import type { Pace } from "../core/activity";
import type { Sheet } from "../core/sheet";
import type { ActionResult, Lang, Settings } from "../core/types";
import { Eye } from "./eye";
import { actionOf, describeGestures, FACE_GESTURES, GESTURE_ACTIONS, HAND_GESTURES, MODE, REPEATS, type Gesture } from "./gestures";
import { shrink } from "./flow";
import { Focus, type FocusNews } from "./focus";
import { Gaze, type GazePoint, type HeadSeen } from "./gaze";
import type { LitHand } from "./light";
import { Hands, REST_MS, type Box, type HandEvent, type HandState, type Point } from "./hands";
import { Hush } from "./hush";
import { boxOf, describeDesk, describeHeld, describeRoom, EXPRESSION, Face, Guard, headText, MOVING, Nod, pickCamera, Presence, Seat, type Expression, type FaceReading, type Glance, type Look as Glancing } from "./see";
import { BodyTrack, Lips, StageHands, type StageFrame, type StageWants } from "./stage";
import { PAPER_SIZE, readPaper, sharpness, type PaperRead } from "./paper";
import { postureOf, typical, type Posture } from "./posture";
import { StudioHands, type StudioFrame } from "./studio";
import type { Look, Model, Sight } from "./vision.worker";
import { lang, locale, t, translated } from "../i18n";

/** off: kapalı · opening: hazırlanıyor · missing: takılmasını bekliyor · on: görüyor */
export type CameraState = "off" | "opening" | "missing" | "on";

/** Windows yardımcısına giden istek; `key` bir tuş ya da kısayolun adıdır (electron/devices.ts, KEYS). */
/** `near`: el imleci yönetiyor, ok yerine daire görünsün (0-1: parmaklar yaklaştıkça daralır); yoksa ok hemen geri gelir. */
type HandAsk = Omit<HandEvent, "key" | "gesture" | "repeat"> & { key?: string; near?: number };

export interface CameraDeps {
  settings(): Settings;
  /** Elin isteğini uygular; gerçek farenin ya da klavyenin kaç ms'dir boş durduğunu döndürür. */
  hand(move: HandAsk & { screen?: string }): Promise<number>;
  /** Çalan müziği ve videoyu durdurur; "resume" yalnızca durdurduğunu sürdürür, "ready" hazırlanır. */
  media(what: "pause" | "resume" | "ready"): Promise<"done" | "none" | "unknown">;
  /** Kağıdın resmini (JPEG) Windows'a okutur. */
  paper?(jpeg: Uint8Array, turn: number, to?: Lang): Promise<PaperRead | string>;
  /** Ayardaki ekran numarasını Windows kimliğine çevirir. */
  screen(number: string): string | undefined;
  say(text: string): void;
  modes(): { id: string; name: string }[];
  startMode(id: string): void;
  /** Velmor, adı söylenmeden dinlemeye başlar. */
  listen(): void;
  speaking(): boolean;
  silence(): void;
  /** Velmor'un cevap beklediği soru; her soruda farklı bir nesnedir. */
  question(): object | undefined;
  answer(yes: boolean): void;
  /** Kişi masadan kalktı ya da döndü. */
  away(gone: boolean): void;
  /** Kullanıcının kendi görüntüsünü köşede küçük gösterir ya da kaldırır. */
  mirror(on: boolean): void;
  /** Bir ekranın kapısı (`home-scene.ts`) sürüyorsa bitince çözülür; kapı yoksa boştur. */
  calm?(): Promise<void> | undefined;
}

const HAND_TEXT: Record<HandState, string> = translated({
  none: "", busy: "klavye ya da fare kullanılıyor, elinizi izlemiyorum", ready: "elinizi görüyorum", point: "imleç", pinch: "tıklama", right: "sağ tıklama",
  scroll: "kaydırma", volume: "ses ayarı", zoom: "yakınlaştırma", palm: "açık el", thumb: "başparmak yukarı", ok: "tamam işareti", rock: "rock işareti", call: "telefon işareti",
});
const nameOf = (id: Gesture): string => [...HAND_GESTURES, ...FACE_GESTURES].find((g) => g.id === id)?.name ?? "";
const FACES = new Set<string>(FACE_GESTURES.map((g) => g.id));

const USUAL = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
/** Kağıt okunurken kamera büyük kareye geçince ışığı yeniden ayarlanır; en net kare bu sürede aranır. */
const PAPER_LOOK_MS = 1300;
const PAPER_WAIT_MS = 5000;
/** Odak süresinde yüze ve farenin kullanılıp kullanılmadığına en geç bu aralıkla bakılır. */
const FOCUS_FACE_MS = 2500;
const FOCUS_USED_MS = 3000;
/** El bu kadar süredir görünmüyorsa yeni model yüklenebilir: yükleme ekran kartını doldurur, havadaki eli dondurur. */
const LOWERED_MS = 700;
const LEAVE_MS = 20_000;
const MEDIA_MS = 10 * 60_000;
const SCAN_FRAMES = 3;
/** Klavye ve farenin yeri bu aralıkla yeniden aranır (yalnızca el görünürken); yeri değişmiyorsa seyrek. */
const DESK_MS = 20_000;
const DESK_SURE_MS = 60_000;
/** Klavye bir an görülemezse (üstünden el geçerken) eski yeri geçerli kalır. */
const DESK_KEEP_MS = 150_000;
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
/** El yokken bu aralıkla aranır. Aramak, bulunan eli izlemekten kat kat ağırdır. */
const SEEK_MS = 260;
/** Belirgin bir hareket olunca (kalkan el gibi) daha sık aranır. */
const SEEK_FAST_MS = 130;
/** Kıpırtı alışılmış olandan farklı değilse (nefes, yazı yazma) el bu aralıkla aranır; kaçan el yine de bulunsun. */
const SEEK_CALM_MS = 1000;
/** Sakinken birden alışılmamış bir kıpırtı başlayınca kısa süre art arda aranır: kalkan el ilk bakışta henüz yarıda ya da bulanık olabilir. */
const SEEK_RISE = { ms: 60, lasts: 700, calm: 1000 };
/** Görünen ama kullanılmayan el (masada, çenede) */
const IDLE_HAND_MS = 260;
/** Açık ele ikinci elin katılıp katılmadığına bu aralıkla bakılır. */
const PAIR_MS = 700;
/** Ortak ekranda iki elden biri kaybolunca bu süre her karede ikisi de aranır: hızlı vuruşta bulanan el hemen geri gelsin. */
const REFIND_MS = 700;
/** Ortak ekranda eller ya da vücut da izlenirken dudağa bu aralıkla bakılır; ikisi aynı ekran kartını paylaşır. */
const LIPS_MS = 45;
/** Duruşa bu aralıkla bakılır; örnek alınırken sık. */
const POSTURE_MS = 10_000;
/** Ana ekran görünürken baş bu aralıkla izlenir; göz ona yumuşakça bakar. */
const GAZE_MS = 95;
/** Çizilen el, bu kadar süre yeni okuma gelmezse söner. */
const LIT_MS = 400;
/** Yüzü bu kadar süredir okunmayan kişinin başı izlenmez. */
const HEAD_KEPT_MS = 20_000;
/** İz bu kadar süre yer vermediyse göz, yüz modelinin seyrek okumalarıyla yetinir. */
const TRAIL_LOST_MS = 450;
const POSTURE_FAST_MS = 150;
const POSTURE_READS = 7;
/** Klavye ve fare kullanılıyor mu diye bu aralıkla sorulur; cevap beklenmez. */
const BUSY_MS = 200;
/** Kareler bundan seyrek geliyorsa kamera, ışık yetmediği için her kareyi uzun pozluyordur (akşam saniyede ~10 kare). */
const SLOW_FRAMES_MS = 42;
/** Kısa pozlama: saniyenin 32'de biri. Görüntü kararır ama kamera saniyede 30 kareyi yetiştirir ve hızlı el bulanmaz. Birimi 0,1 ms. */
const SHORT_EXPOSURE = 312.5;
/** Kısa pozlama açıkken uygulama kapanırsa aynı kameranın sonraki açılışında kendi ayarı geri gelsin. */
const EXPOSED = "jarvis.exposure";
/** El bu kadar süre görünmezse yalnızca ele gereken modeller bellekten çıkar. */
const UNUSED_MS = 3 * 60_000;
/** Klavyenin yeri bulunduktan sonra eşya modeli bu kadar bekler; el görünürken arada bir yeniden gerekir. */
const DESK_KEPT_MS = 75_000;
/** Kimse yokken ya da oyunda el modelleri bu kadar sonra bellekten çıkar; yüz modeli gelen kişiyi tanımak için daha uzun durur. */
const DOZE_MS = 15_000;
const DOZE_FACE_MS = 5 * 60_000;
/** Velmor'u susturmak için elin fareden ve klavyeden bu kadar önce kalkmış olması yeter. */
const HUSH_REST_MS = 400;
const HUSH_LOOK_MS = 90;
/** Kapatılan kameranın modelleri kısa süre hazır bekler; hemen yeniden açılınca beklenmez. */
const KEEP_MS = 3 * 60_000;

const clock = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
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

  private hush = new Hush();
  /** Velmor'un son sustuğu ve "sus" için ellere son bakılan an */
  private hushedAt = -Infinity;
  /** Windows'a ne çaldığı en son bu anda soruldu; ilk soru yavaştır, yumruktan önce sorulur. */
  private mediaAt = -Infinity;
  private hushAt = -Infinity;
  private hands = new Hands();
  private handState: HandState = "none";
  private handAt = -Infinity;
  private handSentAt = -Infinity;
  private pairAt = -Infinity;
  /** Atölye açıkken eller Windows'u değil, yalnızca o ekranı yönetir. */
  private studio?: { hands: StudioHands; send(frame: StudioFrame): void; opened: boolean; aspect: number };
  /** Müzik, Spor ve Oyun ekranları: yalnızca istedikleri modeller çalışır, eller Windows'u yönetmez. */
  private stage?: { wants: StageWants; hands: StageHands; body: BodyTrack; lips: Lips; send(frame: StageFrame): void; opened: boolean; aspect: number; busy: boolean; bodyAt: number; seenAt: number; hurryAt: number; slow: number; useless: number };
  /** Eldeki karenin geldiği an */
  private cameAt = 0;
  private flowing = false;
  private raw = new Uint8Array(0);
  /** Kağıt okunurken kareler buraya da gelir. */
  private paging?: (frame: VideoFrame) => void;
  /** Son karelerin araları (ms) */
  private gaps: number[] = [];
  /** Ortak ekran için pozlaması kısaltılan kamera */
  private exposed?: MediaStreamTrack | undefined;
  /** Pozlama kameranın kendi ayarına dönerken bitince çözülür. */
  private restoring?: Promise<unknown> | undefined;
  /** Pencere gizliyken yalnızca ekranda yazan bilgiler (ifade) seyrek okunur. */
  private visible = true;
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
  /** Velmor'un gözünün izlediği yer */
  private gazing = new Gaze();
  /** Yüz modelinin bulduğu, izin henüz almadığı yer */
  private headSeen?: HeadSeen | undefined;
  /** Yüzün en son okunduğu an */
  private headAt = -Infinity;
  /** İzin başı en son verdiği an */
  private trailAt = -Infinity;
  private nod = new Nod();
  private asked?: { question: object; at: number };

  private motionAt = -Infinity;
  private movedAt = -Infinity;
  private stirredAt = -Infinity;
  /** Alışılmamış bir kıpırtı (kalkan el gibi) */
  private freshAt = -Infinity;
  /** Sakinlikten sonraki ilk alışılmamış kıpırtı */
  private roseAt = -Infinity;
  /** Kişinin gittiği ya da oyunun başladığı an; modeller bundan bir süre sonra bellekten çıkar. */
  private idleAt = Infinity;
  private dozing = false;
  private desk: { label: string; box: Box; at: number }[] = [];
  private deskAt = -Infinity;
  private deskKnown = false;
  /** Soruyla başlayan bakış. `hands`: eldeki sorulunca, son görülen ellerin yeri */
  private scan?: { of: Glancing; frames: Glance[]; hands?: Box[]; done(r: ActionResult): void };
  private guard?: Guard;
  private presence = new Presence(0);
  private seat = new Seat(0);
  private seats = new Set<(here: boolean) => void>();
  private postures = new Set<(p: Posture | null) => void>();
  private postureAt = -Infinity;
  /** Duruş örneği alınıyor: bakışlar burada birikir. */
  private posing?: (Posture | null)[] | undefined;
  /** Oyun açıkken el, eşya ve mimik aranmaz; tam ekran uygulamada aramalar seyrekleşir. `main.ts` yazar. */
  pace: Pace = "full";
  /** Öndeki pencerenin gerçek hâli; hafif çalışma ayardan kapalıyken de doğrudur. Duruşa buna göre bakılır. `main.ts` yazar. */
  front: Pace = "full";

  constructor(private deps: CameraDeps) {
    const on = {
      sight: (s: Sight) => {
        this.took = s.took;
        void this.use(s);
        this.pass();
      },
      progress: () => this.changed(),
      calm: () => deps.calm?.(),
      error: (message: string) => this.scan?.done(no(message)),
    };
    this.eyes = { hands: new Eye("hands", on), hand: new Eye("hand", on), body: new Eye("body", on), face: new Eye("face", on), things: new Eye("things", on) };
    navigator.mediaDevices?.addEventListener("devicechange", () => void this.plugged());
    // Pencere yenilenirse ya da kapanırsa sürüklenen düğme basılı kalmasın.
    addEventListener("pagehide", () => {
      this.release();
      void this.expose(false);
    });
    window.jarvis?.onVisible?.((on) => (this.visible = on));
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private changed(): void {
    if (this.state !== "on") this.refocus(performance.now());
    this.listeners.forEach((fn) => fn());
  }

  /**
   * Kullanıcı masaya gelince `true`, kalkınca `false` ile çağrılır. Kalktığı 20-25 saniyede anlaşılır; başını çeviren ya da
   * yan ekrana bakan kişi kalkmış sayılmaz. Kamera açıldığındaki durum için çağrılmaz, onu `here` söyler.
   * Yalnızca kamera açıkken ve bir dinleyen varken çalışır. Geri dönen işlev dinlemeyi bitirir.
   */
  onPresence(fn: (here: boolean) => void): () => void {
    this.seats.add(fn);
    return () => this.seats.delete(fn);
  }
  /** Kullanıcı masada mı? Henüz bilinmiyorsa boştur. */
  get here(): boolean | undefined {
    return this.state === "on" ? this.seat.here : undefined;
  }
  /**
   * Velmor'un gözünün bakacağı yer; kimse görünmüyorsa boştur, göz kendi hâline döner. Her çizimde okunabilir: aradaki
   * yolu kendisi yumuşatır.
   */
  get gaze(): GazePoint | undefined {
    return this.state === "on" ? this.gazing.at(performance.now()) : undefined;
  }
  /** Elle yönetirken görünen eller, çizilmek için: noktalar 0-1 arasında ve aynalıdır. Görünmüyorsa boş */
  lit(now: number): LitHand[] {
    const { hands, at } = this.litHands;
    if (this.state !== "on" || now - at > LIT_MS) return [];
    const pinch = this.handState === "pinch";
    return hands.map((h, id) => ({ id, points: h.map((p) => ({ x: 1 - p.x, y: p.y })), pinch, faint: this.handState === "busy" || this.handState === "none" }));
  }
  private litHands: { hands: Point[][]; at: number } = { hands: [], at: -Infinity };
  private seated(here: boolean): void {
    this.seats.forEach((fn) => fn(here));
  }

  /**
   * Duruş uyarısı için: masada oturan kullanıcının baş ve omuzlarının yeri yaklaşık 10 saniyede bir verilir; görünmüyorsa
   * `null`. Yalnızca normal kamera zaten açıkken çalışır, kamerayı açmaz. Oyunda, tam ekran uygulamada, Atölye'de, ortak
   * ekranlarda ve masada kimse yokken durur ve vücut modeli bellekten çıkar. Pencere gizliyken de sürer. Oyunu ve tam ekranı
   * `front` söyler; onun dolması için `main.ts` (`showPace`, `watch`) öndeki pencereyi izliyor olmalıdır. Geri dönen işlev
   * dinlemeyi bitirir.
   */
  onPosture(fn: (p: Posture | null) => void): () => void {
    this.postures.add(fn);
    return () => this.postures.delete(fn);
  }

  /**
   * Odak süresi için: ekrana mı, masasına mı, telefona mı bakıyor, masada mı (`focus.ts`)? Hâl değişince çağrılır, emin
   * olunmayan "unknown" gelir. Kamerayı açmaz; kamera kapalıyken, oyunda, Atölye'de ve ortak ekranlarda "unknown" kalır.
   * Dinleyen yokken hiçbir şeye bakılmaz, hiçbir şey kaydedilmez. Geri dönen işlev dinlemeyi bitirir.
   */
  onFocus(fn: (news: FocusNews) => void): () => void {
    if (!this.focus) {
      this.focus = new Focus(performance.now());
      this.unseat = this.onPresence(() => {});
    }
    this.focused.add(fn);
    return () => {
      if (!this.focused.delete(fn) || this.focused.size) return;
      this.unseat?.();
      this.focus = this.unseat = undefined;
    };
  }
  private focus?: Focus | undefined;
  private unseat?: (() => void) | undefined;
  private focused = new Set<(news: FocusNews) => void>();
  private refocus(now: number): void {
    const { focus } = this;
    if (!focus) return;
    const blind = this.state !== "on" || !!this.stage || !!this.studio || this.pace === "game";
    if (!blind && now - this.quietAt > FOCUS_USED_MS) void this.ask({});
    const news = focus.update(now, this.here, blind);
    if (news) this.focused.forEach((fn) => fn(news));
  }

  /** Şimdiki duruş: dik oturuşu örnek almak için ~1 saniye sık bakılır, ortancası döner. Bakılamıyorsa ya da kişi görünmüyorsa `null`. */
  async posture(): Promise<Posture | null> {
    if (this.posing || !this.posturing) return null;
    const reads: (Posture | null)[] = (this.posing = []);
    const end = performance.now() + 15_000;
    while (reads.length < POSTURE_READS && performance.now() < end && this.posturing) await sleep(50);
    this.posing = undefined;
    const found = reads.filter((p) => p !== null);
    return found.length > reads.length / 2 ? typical(found) : null;
  }

  /** Duruşa bakılabilir mi? */
  private get posturing(): boolean {
    return this.state === "on" && this.front === "full" && !this.stage && !this.studio && this.seat.here !== false;
  }

  /**
   * Atölye ekranını başlatır: her karede ellerin yerini ve tutuşunu `send` ile verir. Açıkken el imleci oynatmaz ve hiçbir
   * komut yapmaz. Kamera kapalıysa açılır. Görüntü `stream` alanındadır (ayna gibi çizin); kamera çıkarılıp takılınca
   * değişir, `onChange` ile izlenir. Kamera yoksa `ok: false` döner; Atölye fareyle çalışır ve kamera takılınca eller gelir.
   */
  async openStudio(send: (frame: StudioFrame) => void): Promise<ActionResult> {
    const lent = this.keep();
    this.release();
    this.handState = "none";
    const opened = lent || this.studio?.opened || this.stage?.opened || !this.wanted;
    const before = this.stage;
    this.dropStage();
    this.studio = { hands: new StudioHands(), send, opened, aspect: 4 / 3 };
    this.changed();
    if (before) void this.warm();
    return this.state === "on" ? ok(t("Atölye açık.")) : this.wanted ? no(this.seeing) : this.open();
  }

  /** Atölye kapandı: el yine eskisi gibi çalışır. Kamerayı Atölye açtıysa kamera da kapanır. */
  closeStudio(): void {
    const studio = this.studio;
    this.studio = undefined;
    this.hands.reset();
    if (studio?.opened) this.close();
    else this.changed();
  }

  /**
   * Müzik, Spor ve Oyun ekranlarının ortak kapısı (`stage.ts`). `wants` ile istenen modeller çalışır, gerisi durur; her
   * yeni bilgide `send` çağrılır. Açıkken el imleci oynatmaz ve hiçbir hareket komut yapmaz. Kamera kapalıysa açılır.
   * İstenen modeller hazır olunca `ok` döner; o arada `text` ne beklendiğini söyler (`onChange`). Görüntü `stream`
   * alanındadır; ayna gibi çizin. Yeni ekran açılınca öncekinin yerini alır; başka bilgi isteyen ekran yeniden çağırabilir.
   */
  async openStage(wants: StageWants, send: (frame: StageFrame) => void): Promise<ActionResult> {
    const lent = this.keep();
    this.release();
    this.handState = "none";
    const opened = lent || this.stage?.opened || this.studio?.opened || !this.wanted;
    this.studio = undefined;
    const stage = { wants, hands: new StageHands(), body: new BodyTrack(), lips: new Lips(), send, opened, aspect: 4 / 3, busy: false, bodyAt: -Infinity, seenAt: performance.now(), hurryAt: Infinity, slow: 0, useless: 0 };
    this.stage = stage;
    // Kamera o sırada açılıyorsa yarıda kesilmez.
    while (this.state === "opening") await sleep(50);
    if (this.stage !== stage) return no(t("Ekran kapandı."));
    // Duruş için işlemcide çalışan vücut modeli, ekranda ekran kartına geçer.
    this.eyes.body.place(false);
    // Eller ve yüz ekran kartını paylaşınca eller 70 ms sürüyordu; yüz işlemciye geçince 48.
    this.eyes.face.place(!!(wants.hands && wants.lips));
    // Ekran kartının belleği de az: bu ekranın istemediği modeller bellekten çıkar, sonra kendiliğinden geri gelir.
    for (const eye of Object.values(this.eyes)) if (eye.loaded && !this.staging.includes(eye.model) && eye.model !== "face") eye.stop();
    this.changed();
    if (this.state === "off") {
      const result = await this.open();
      if (!result.ok) return result;
    } else if (this.state === "missing") return no(this.seeing);
    try {
      // Tek ele bakan model yalnızca hız içindir; arkada hazırlanır, ekranı bekletmez.
      for (const model of this.staging) if ((model !== "hand" || wants.hands === 1) && this.stage === stage && this.wanted) await this.eyes[model].load();
    } catch (e) {
      return no(e instanceof Error ? e.message : String(e));
    }
    this.changed();
    return this.stage === stage && this.wanted ? ok(t("Kamera hazır.")) : no(t("Ekran kapandı."));
  }

  /** Ekran kapandı: vücut modeli bellekten çıkar, el yine eskisi gibi çalışır. Kamerayı ekran açtıysa kamera da kapanır. */
  closeStage(): void {
    const { stage } = this;
    if (!stage) return;
    this.dropStage();
    this.hands.reset();
    if (stage.opened) return this.close();
    this.changed();
    void this.warm();
  }

  private dropStage(): void {
    if (!this.stage) return;
    this.stage = undefined;
    void this.expose(false);
    this.eyes.body.stop();
    this.eyes.face.place(false);
  }

  /**
   * Kameranın pozlamasını kısaltır ya da kendi ayarına bırakır. Yalnızca ışığı kendisi ayarlayan kameraya dokunulur;
   * kullanıcının elle ayarladığı kamera olduğu gibi kalır.
   */
  private async expose(short: boolean): Promise<void> {
    const track = short ? this.stream?.getVideoTracks()[0] : this.exposed;
    if (!track || short === (this.exposed === track)) return;
    const can = track.getCapabilities?.() as { exposureMode?: string[]; exposureTime?: { min: number; max: number } } | undefined;
    const now = track.getSettings() as { exposureMode?: string };
    if (short && !(now.exposureMode === "continuous" && can?.exposureMode?.includes("manual") && (can.exposureTime?.max ?? 0) >= SHORT_EXPOSURE)) return;
    this.exposed = short ? track : undefined;
    if (short) localStorage.setItem(EXPOSED, track.label);
    const set = short ? { exposureMode: "manual", exposureTime: SHORT_EXPOSURE } : { exposureMode: "continuous" };
    const done = track.applyConstraints({ advanced: [set as MediaTrackConstraintSet] }).then(() => true, () => false);
    if (short) return void (await done);
    this.restoring = done;
    if (await done) localStorage.removeItem(EXPOSED);
    if (this.restoring === done) this.restoring = undefined;
  }

  /** Kamera loş ışıkta yavaşladıysa bir kez hızlandırılır; işe yaramazsa geri alınır. */
  private hurry(stage: NonNullable<Camera["stage"]>, now: number): void {
    if (stage.hurryAt === Infinity) stage.hurryAt = now + 1000;
    if (now < stage.hurryAt) return;
    stage.hurryAt = now + 3000;
    // Ortanca: bilgisayarın bir an takılması kamerayı yavaş göstermesin.
    const every = [...this.gaps].sort((a, b) => a - b)[this.gaps.length >> 1] ?? 0;
    if (!this.exposed) {
      if (every <= SLOW_FRAMES_MS) return;
      stage.slow = every;
      return void this.expose(true);
    }
    // Kareler hızlanmadıysa kısa pozlama görüntüyü boşuna karartır; üst üste iki kez bakılmadan vazgeçilmez.
    stage.useless = every > SLOW_FRAMES_MS && every > stage.slow * 0.9 ? stage.useless + 1 : 0;
    if (stage.useless < 2) return;
    stage.hurryAt = now + 3_600_000;
    void this.expose(false);
  }

  /** Ortak ekranın istediği modeller; ilki açılışta beklenir. */
  private get staging(): Model[] {
    const { hands, body, lips } = this.stage?.wants ?? {};
    return [...(hands === 2 ? (["hands", "hand"] as const) : hands ? (["hand"] as const) : []), ...(body ? (["body"] as const) : []), ...(lips ? (["face"] as const) : [])];
  }

  get wanted(): boolean {
    return this.state !== "off";
  }
  private get expression(): Expression | null {
    return this.face.current;
  }

  /** Düğmenin altında görünen tek satır */
  get text(): string {
    return this.practice && this.state === "on" ? t`Yalnızca deneme, hiçbir şey yapılmıyor. ${this.seeing}` : this.seeing;
  }

  practise(on: boolean): void {
    this.practice = on;
    this.changed();
  }

  private get seeing(): string {
    if (this.state === "off") return "";
    if (this.state === "opening") {
      const { ratio } = this.eyes[this.first];
      return ratio > 0 && ratio < 1 ? t`Kamera dosyaları indiriliyor: %${Math.floor(ratio * 100)}` : t("Kamera hazırlanıyor.");
    }
    if (this.state === "missing") return t`${this.absent} Takınca kendiliğimden başlarım.`;
    if (this.reading) return t("Kağıda bakıyorum; sabit tutun.");
    if (this.studio) return t("Atölye açık: eliniz yalnızca modelleri tutar.");
    if (this.stage) {
      const { hands, body, lips } = this.stage.wants;
      return t`Kamera bu ekran için çalışıyor: ${[hands && t("ellerinizi"), body && t("vücudunuzu"), lips && t("dudaklarınızı")].filter(Boolean).join(", ")} izliyorum.`;
    }
    const now = performance.now();
    if (this.told && now - this.told.at < TOLD_MS) return this.told.text;
    const parts = [
      this.guard && t("nöbetteyim"),
      this.deps.settings().handControl && HAND_TEXT[this.handState],
      this.expression && EXPRESSION[this.expression].short,
      this.face.head && headText(this.face.head),
      now - this.movedAt < 1500 && !this.expression && t("hareket var"),
    ].filter(Boolean);
    return t`Kamera sizi görüyor${parts.length ? `: ${parts.join(", ")}` : ""}.`;
  }

  private get absent(): string {
    return this.deps.settings().cameraDevice ? t("Seçtiğiniz kamera bağlı değil; ayarlardan başka bir kamera seçebilirsiniz.") : t("Bağlı bir kamera bulamadım.");
  }

  /** Yapılan hareketi kısa süre gösterir: kullanıcı neyin anlaşıldığını görsün. */
  private tell(text: string): void {
    this.told = { text, at: performance.now() };
    this.changed();
    setTimeout(() => this.changed(), TOLD_MS + 50);
  }

  /** Sesli komut, mod adımı ya da Claude */
  async act(value: string): Promise<ActionResult> {
    if (["on", "hands_on", "guard_on"].includes(value)) this.keep();
    if (value === "on") return this.wanted ? ok(t("Kamera zaten açık.")) : this.open();
    if (value === "off") {
      this.close();
      return ok(t("Kamera kapandı."));
    }
    if (value === "guard_off") {
      const guard = this.guard;
      this.guard = undefined;
      this.changed();
      return guard ? ok(guard.report(clock)) : no(t("Şu an nöbet tutmuyorum."));
    }
    if (value === "hide") {
      this.deps.mirror(false);
      return ok(t("Görüntünüzü kaldırdım."));
    }
    if (value === "hands_off") return ok(t("El kontrolü kapalı."));
    if (value === "moves") return ok(describeGestures(this.deps.settings(), this.deps.modes()));
    if (value === "guard_on" || value === "hands_on") {
      if (!this.wanted) {
        const opened = await this.open();
        if (!opened.ok) return opened;
      }
      if (value === "hands_on") return ok(t("El kontrolü açık. İşaret parmağınızla imleci gezdirebilirsiniz; hepsini duymak için “el hareketlerini say” deyin."));
      this.guard = new Guard(Date.now() + LEAVE_MS);
      this.changed();
      return ok(t("Nöbete başlıyorum. Odadan çıkmanız için 20 saniye bekleyip hareketi izleyeceğim"));
    }
    // Görüntü, eller daha hazırlanırken de gösterilebilir.
    if (value === "show" && this.stream) {
      this.deps.mirror(true);
      return ok(t("Buyurun, buradasınız. Yarım dakika sonra kendim kaldırırım."));
    }
    if (this.state !== "on") return no(t("Kamera kapalı. Önce “kamerayı aç” deyin."));
    if (value === "scan") return this.look("room");
    if (value === "held" || value === "desk") return this.look(value);
    if (value === "face") {
      const fresh = await this.freshFace(6000);
      if (!fresh) return no(t("Yüzünüzü göremiyorum. Kameraya biraz daha dönük oturun."));
      const head = this.face.head && headText(this.face.head);
      return ok(EXPRESSION[this.expression!].said + (head ? `, ${head}` : ""));
    }
    if (value === "who") {
      const face = await this.freshFace(4000);
      if (face) return ok(t("Evet, kameranın önünde birini görüyorum"));
      return ok(performance.now() - this.movedAt < 5000 ? t("Yüz göremiyorum, ama odada hareket var") : t("Kimseyi göremiyorum"));
    }
    return no(t("Bu kamera komutunu bilmiyorum."));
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

  /**
   * Kameraya tutulan kağıdın yazısı; okunamadıysa nedeni, kamera kapalıysa `null`. `act` ile yapılmaz: yazı kullanıcınındır,
   * Claude'a ancak ona sorulup gönderilebilir (ekrandaki yazı gibi).
   * `open`: kullanıcı kameranın bunun için açılmasına izin verdi; okununca kapanır.
   */
  async paper(open = false): Promise<Sheet | string | null> {
    const { paper } = this.deps;
    if (!paper) return t("Kağıdı yalnızca bilgisayardaki Velmor okuyabilir.");
    if (this.reading) return t("Kağıda zaten bakıyorum.");
    this.reading = true;
    this.changed();
    try {
      // Kamera o sırada açılıyorsa beklenir; ekran kapısının sonunu da bekliyor olabilir.
      while (this.state === "opening") await sleep(50);
      if (this.state === "missing") return this.absent;
      if (this.state === "off") {
        if (!open) return null;
        this.lent = true;
        const opened = await this.open();
        if (!opened.ok) return (this.state as CameraState) === "missing" ? this.absent : opened.message;
      }
      const { run } = this;
      const closed = () => run !== this.run;
      const jpeg = await this.sheet();
      // Yazı tanınırken kameranın açık kalması gerekmez.
      if (this.lent && !closed()) this.close();
      else if (closed()) return t("Kamera kapandı.");
      if (!jpeg) return t("Kağıdı okuyamadım. Tekrar deneyin.");
      const after = this.run;
      // Kullanıcı kamerayı kapattıysa alınan kare de okunmaz.
      const seen = await readPaper(async (turn, to) => (after !== this.run && !this.wanted ? t("Kamera kapandı.") : paper(jpeg, turn, to)), lang());
      return after !== this.run && !this.wanted ? t("Kamera kapandı.") : seen;
    } finally {
      this.reading = false;
      // Kamera takılı değilse takılınca kendiliğinden açılmasın.
      if (this.lent) this.close();
      else this.changed();
    }
  }
  private reading = false;
  /** Kamera yalnızca kağıdı okumak için açıldı: el ve yüz aranmaz, okununca kapanır. */
  private lent = false;
  /** Kağıt için açılan kamerayı kullanıcı başka bir iş için de istedi: artık okununca kapanmaz. Öyleyse `true`; bir ekran istediyse kamera onunla kapanır. */
  private keep(): boolean {
    if (!this.lent) return false;
    this.lent = false;
    if (this.state === "on") void this.warm();
    return true;
  }

  /** Kamera bir an en yüksek çözünürlüğe çıkar, en net kare alınır, eski çözünürlüğe dönülür. */
  private async sheet(): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return undefined;
    let best: { frame: VideoFrame; sharp: number } | undefined;
    let reading = false;
    let wide = Infinity;
    let since = 0;
    // Çözünürlük değişirken gelen eski ve küçük kareler sayılmaz.
    this.paging = (frame) => {
      if (reading || frame.displayWidth < wide) return;
      since ||= performance.now();
      reading = true;
      const copy = frame.clone();
      void this.gray(copy)
        .then(({ data, offset, stride, step, width, height }) => {
          const sharp = sharpness(data, offset, stride, step, width, height);
          if (best && best.sharp >= sharp) return copy.close();
          best?.frame.close();
          best = { frame: copy, sharp };
        })
        .catch(() => copy.close())
        .finally(() => (reading = false));
    };
    try {
      const { width, height } = PAPER_SIZE;
      await track.applyConstraints({ width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } }).catch(() => {});
      wide = track.getSettings().width ?? 0;
      const from = performance.now();
      while (this.stream && performance.now() - from < PAPER_WAIT_MS && !(since && performance.now() - since > PAPER_LOOK_MS)) await sleep(40);
      while (reading) await sleep(10);
      if (!best) return undefined;
      const { frame } = best as { frame: VideoFrame };
      const canvas = new OffscreenCanvas(frame.displayWidth, frame.displayHeight);
      canvas.getContext("2d")!.drawImage(frame, 0, 0);
      return new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })).arrayBuffer());
    } finally {
      this.paging = undefined;
      (best as { frame: VideoFrame } | undefined)?.frame.close();
      // Yalnızca kağıt için açılan kamera birazdan kapanır, eski boyuna dönmesi gerekmez.
      if (!this.lent) void track.applyConstraints(USUAL).catch(() => {});
    }
  }

  /** Karenin parlaklığı. Kameralar onu ayrı katmanda verir (I420, NV12); renkli biçimlerde yeşil kanal yeterlidir. */
  private async gray(frame: VideoFrame): Promise<{ data: Uint8Array; offset: number; stride: number; step: number; width: number; height: number }> {
    const data = new Uint8Array(frame.allocationSize());
    const [plane] = await frame.copyTo(data);
    const step = /^(RGB|BGR)/.test(frame.format ?? "") ? 4 : 1;
    const { width, height } = frame.visibleRect!;
    return { data, offset: plane!.offset + (step > 1 ? 1 : 0), stride: plane!.stride, step, width, height };
  }

  private look(of: Glancing): Promise<ActionResult> {
    this.scan?.done(no(t("Tarama yeniden başladı.")));
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(no(t("Oda taranamadı. Tekrar deneyin."))), 45_000);
      const finish = (r: ActionResult) => {
        clearTimeout(timer);
        this.scan = undefined;
        resolve(r);
      };
      this.scan = { of, frames: [], done: finish };
      if (of === "held") this.eyes.hands.load().catch((e: Error) => finish(no(e.message)));
      this.eyes.things.load().catch((e: Error) => finish(no(e.message)));
    });
  }

  // ---- Açma ve kapama ----

  /** Açılışta beklenen tek model; öbürleri kamera çalışırken arkada hazırlanır. */
  private get first(): Model {
    return this.staging[0] ?? (this.steering ? "hands" : "face");
  }
  /** Eller bir şey yönetiyor mu? */
  private get steering(): boolean {
    return this.stage ? !!this.stage.wants.hands : this.studio !== undefined || (this.deps.settings().handControl && !this.lent);
  }
  /** Velmor konuşurken "sus" için ellere bakılır; elle yönetme kapalı ya da el fareden yeni kalkmış olsa bile. */
  private get hushing(): boolean {
    return !this.stage && !this.studio && !this.lent && this.state === "on" && this.deps.speaking();
  }
  /** Eller izlenecek mi? */
  private get handsOn(): boolean {
    return this.steering || this.hushing;
  }

  private async open(): Promise<ActionResult> {
    const run = ++this.run;
    clearTimeout(this.rest);
    this.state = "opening";
    this.changed();
    try {
      if (!(await this.connect(run))) return run === this.run ? no(t`${this.absent} Takınca kendiliğimden başlarım.`) : no(t("Kamera kapandı."));
      return ok(t("Kamera açık. Görüntü bu bilgisayardan çıkmaz"));
    } catch (e) {
      if (run === this.run) this.close();
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotReadableError") return no(t("Kamerayı başka bir uygulama kullanıyor. Onu kapatıp tekrar deneyin."));
      if (name === "NotAllowedError") return no(t("Windows kamera izni vermiyor. Windows Ayarları, Gizlilik, Kamera bölümünden masaüstü uygulamalarına izin verin."));
      return no(e instanceof Error ? e.message : String(e));
    }
  }

  close(): void {
    this.run++;
    this.lent = false;
    // Yarım kalan yükleme sürerse ekran kartı kapanıştan sonra da dolu kalır.
    for (const eye of Object.values(this.eyes)) if (!eye.loaded) eye.stop();
    this.disconnect();
    this.guard = undefined;
    this.scan?.done(no(t("Kamera kapandı.")));
    this.state = "off";
    clearTimeout(this.rest);
    this.rest = setTimeout(() => Object.values(this.eyes).forEach((eye) => eye.stop()), KEEP_MS);
    this.changed();
  }

  private disconnect(): void {
    const { stream } = this;
    void this.expose(false);
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    // Kamera kapanmadan önce kendi ışık ayarına döner; kapanan kameraya ayar gitmez.
    if (this.restoring) void Promise.race([this.restoring, sleep(500)]).finally(stop);
    else stop();
    this.stream = undefined;
    this.label = "";
    this.held?.close();
    this.held = undefined;
    this.handState = "none";
    this.face = new Face();
    this.faceBox = undefined;
    this.nod = new Nod();
    this.gazing = new Gaze();
    this.headSeen = undefined;
    this.dozing = false;
    this.idleAt = Infinity;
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
    if (this.steering) void this.ask({});
    // Kamera açılırken model de hazırlanır; biri öbürünü beklemez.
    const model = this.lent ? Promise.resolve() : this.eyes[this.first].load();
    model.catch(() => {});
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { ...(camera.deviceId && { deviceId: { exact: camera.deviceId } }), ...USUAL },
    });
    if (run !== this.run) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    this.stream = stream;
    this.label = camera.label;
    const track = stream.getVideoTracks()[0]!;
    this.gaps = [];
    if (localStorage.getItem(EXPOSED) === track.label) {
      this.exposed = track;
      void this.expose(false);
    }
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
    this.seat = new Seat(performance.now());
    this.handAt = performance.now();
    this.changed();
    void this.watch(track, stream);
    void this.warm();
    return true;
  }

  /** Kalan modeller sırayla, kamera çalışırken hazırlanır. Olmazsa gerektiğinde yeniden denenir. */
  private async warm(): Promise<void> {
    // Tek ele bakan model ilk el görününce hazırlanır: elini kullanmayanda 230 MB boşuna durmasın.
    for (const model of ["face", "things"] as const) {
      if (this.stage || this.lent) return;
      while (this.state === "on" && !this.stage && !this.lowered(performance.now())) await sleep(150);
      const wanted = this.state === "on" && !this.stage && !this.lent && (model === "face" || this.steering);
      if (wanted) await this.eyes[model].load().catch(() => {});
      // Yüklenirken ortak ekran açıldıysa ona gerekmeyen model bellekte kalmasın.
      if (this.stage && model !== "face") this.eyes[model].stop();
    }
  }

  /** Havada el yok; o sırada yüklenen model kimseyi bekletmez. Atölye'de el hiç inmeyebilir, orada beklenmez. */
  private lowered(now: number): boolean {
    return this.studio !== undefined || now - this.handAt > LOWERED_MS;
  }
  /** Tek ele bakan model gerekti; el inince yüklenir. */
  private soloWanted = false;

  /** Uzun süre el görünmediyse yalnızca ele gereken modeller bellekten çıkar; el görününce arkada yeniden hazırlanır. */
  private tidy(now: number): void {
    if (this.scan || this.studio || this.stage) return;
    const { hand, things } = this.eyes;
    if (this.idle && now - this.idleAt > DOZE_MS) this.doze(now);
    if (things.loaded && !things.busy && now - Math.max(this.deskAt, this.handAt) > DESK_KEPT_MS) things.stop();
    if (now - this.handAt < UNUSED_MS) return;
    if (hand.loaded && !hand.busy) hand.stop();
    // Elle yönetme kapalıyken el modeli yalnızca "sus" için yüklenir.
    const { hands } = this.eyes;
    if (!this.steering && hands.loaded && !hands.busy && now - this.hushAt > UNUSED_MS) hands.stop();
  }

  /** Kimse yok ya da oyun oynanıyor: ellere bakılmaz. */
  private get idle(): boolean {
    const idle = this.pace === "game" || this.presence.away;
    if (!idle) this.idleAt = Infinity;
    else if (this.idleAt === Infinity) this.idleAt = performance.now();
    return idle;
  }
  private doze(now: number): void {
    this.dozing = true;
    const { hands, hand, things, face } = this.eyes;
    const unused = [hands, hand, things, ...(this.presence.away && now - this.idleAt > DOZE_FACE_MS ? [face] : [])];
    for (const eye of unused) if (eye.loaded && !eye.busy) eye.stop();
  }
  /** Kişi döndü ya da oyun bitti: modeller el kalkmadan hazırlanır. */
  private wake(): void {
    this.dozing = false;
    void this.eyes.face.load().catch(() => {});
    if (this.steering) void this.eyes.hands.load().catch(() => {});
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
      this.paging?.(frame);
      const now = performance.now();
      this.gaps = [...this.gaps.slice(-14), now - this.cameAt];
      this.cameAt = now;
      if (this.visible && this.stage?.wants.hands && this.stage.hands.count && !this.flowing) void this.flow(this.stage, frame.clone(), now);
      this.pass();
    }
  }

  /** Ortak ekranın ellerini, modeli beklemeden yeni kareye taşır (`flow.ts`). */
  private async flow(stage: NonNullable<Camera["stage"]>, frame: VideoFrame, at: number): Promise<void> {
    this.flowing = true;
    try {
      const size = frame.allocationSize();
      if (this.raw.length !== size) this.raw = new Uint8Array(size);
      const [plane] = await frame.copyTo(this.raw);
      const { width, height } = frame.visibleRect!;
      // Kameralar parlaklığı ayrı katmanda verir (I420, NV12); renkli biçimlerde yeşil kanal yeterlidir.
      const step = /^(RGB|BGR)/.test(frame.format ?? "") ? 4 : 1;
      const gray = shrink(this.raw, { offset: plane!.offset + (step > 1 ? 1 : 0), stride: plane!.stride }, step, width, height);
      if (this.stage === stage && stage.hands.see(gray, at)) this.report(stage, "hands", stage.hands.at);
    } catch {
      // Okunamayan karede eller modelin okumasını bekler.
    } finally {
      frame.close();
      this.flowing = false;
    }
  }

  private pass(): void {
    const frame = this.held;
    if (!frame || this.state !== "on" || this.lent) return;
    const now = performance.now();
    for (const eye of Object.values(this.eyes)) {
      if (eye.busy || eye.saw === frame.timestamp) continue;
      const looks = this.due(eye, now);
      if (!looks.length) continue;
      const head = looks.includes("motion") ? this.headSeen : undefined;
      if (head) this.headSeen = undefined;
      // Baş yalnızca yüzü görülen biri varken izlenir.
      const trail = !this.stage && !this.studio && this.pace !== "game" && now - this.headAt < HEAD_KEPT_MS;
      eye.look(frame, looks, now, this.cameAt, trail, head);
      // Başın deseni, yüzün okunduğu kareden alınır; o kareye izi süren de bakmış olmalı.
      const { hands } = this.eyes;
      if (eye.model === "face" && !this.stage && !this.studio && this.pace !== "game" && !hands.busy && hands.saw !== frame.timestamp) hands.look(frame, ["motion"], (this.motionAt = now), this.cameAt, true);
    }
  }

  /**
   * Bu gözün bu karede neye bakacağı. El tanıma ağırdır: görüntü kıpırdamıyorken ya da kullanıcı fare ve klavyedeyken
   * hiç yapılmaz; oyun oynarken bilgisayar yavaşlamasın. Bulunan el tek ele bakan modelle izlenir, çünkü iki el arayan
   * model ikinciyi bulamadıkça görüntünün tamamını her karede yeniden tarar.
   */
  private due(eye: Eye, now: number): Look[] {
    const near = now - this.handAt < 1500;
    const stirred = now - Math.max(this.stirredAt, this.freshAt) < 1500;
    // Arkada oyun açıkken de kullanıcının önündeki ekran çalışır; oyuna dönülünce durur.
    if (this.stage && (this.pace !== "game" || document.hasFocus())) return this.staged(this.stage, eye, now);
    if (eye.model === "body") return this.stage ? [] : this.pose(eye, now);
    if (this.scan?.of === "held" && !this.studio && (eye.model === "hands" || eye.model === "hand")) {
      if (eye.model === "hand" || !eye.loaded || now - this.handSentAt < 200) return [];
      this.handSentAt = now;
      return ["hands"];
    }
    if (this.pace === "game") return this.glance(eye, now);
    if (this.dozing && !this.idle) this.wake();
    const tracked = this.studio ? this.studio.hands.count === 1 : this.hands.solo;
    const solo = this.eyes.hand.loaded && tracked && now > this.pairUntil;

    if (eye.model === "hand") {
      // Uzun süre kullanılmayınca bellekten çıkmıştır; hazırlanırken el, iki ele bakan modelle izlenir.
      if (eye.loaded) this.soloWanted = false;
      else if (this.steering && (this.soloWanted ||= tracked) && this.lowered(now)) void eye.load().catch(() => {});
      if (!solo || !this.handsOn || this.eyes.hands.busy || this.quiet < REST_MS) return [];
      if (!this.studio && now - this.handSentAt < this.hands.pause(now)) return [];
      this.handSentAt = now;
      return ["hand"];
    }
    if (eye.model === "hands") {
      const looks: Look[] = [];
      if (now - this.motionAt > (near || this.studio ? 600 : this.visible && this.pace === "full" && now - this.headAt < HEAD_KEPT_MS ? GAZE_MS : 200 * this.slow)) {
        looks.push("motion");
        this.motionAt = now;
      }
      if (!this.steering && this.hands.dragging) this.release();
      const { hushing } = this;
      if (hushing) {
        this.hushAt = now;
        // Konuşma başlayınca hazırlanır; ilk kaldırılan el modelin yüklenmesini beklemesin.
        if (!eye.loaded) void eye.load().catch(() => {});
      }
      if (!this.handsOn || (!near && !stirred) || (this.presence.away && !hushing)) return looks;
      if (!eye.loaded) {
        void eye.load().catch(() => {});
        return looks;
      }
      if (now - this.quietAt > 600) void this.ask({});
      if (this.eyes.hand.busy || this.quiet < (hushing ? HUSH_REST_MS : REST_MS)) return looks;
      // İkinci el ya sonradan katılır ya da zaten izleniyordur.
      const pair = solo && (this.studio || this.hands.pairable) && now - this.pairAt > PAIR_MS;
      if (pair || (!solo && now - this.handSentAt >= this.seek(now, near))) {
        looks.push("hands");
        this.handSentAt = this.pairAt = now;
      }
      return looks;
    }

    if (eye.model === "face") {
      if (!eye.loaded) return [];
      // İmleç gezerken araya giren yüz okuması eli bekletir ve imleci takar.
      const pointing = this.studio !== undefined || (near && this.hands.solo && this.hands.pause(now) === 0);
      const awake = this.visible || this.seat.here === false;
      const usual = this.question(now) || now < this.faceUntil ? 80 : this.presence.away ? 6000 : FACE_GESTURES.some((g) => actionOf(this.deps.settings(), g.id)) ? 220 * this.slow : pointing ? 4000 : near || (stirred && !awake) ? 1500 : now - this.trailAt < TRAIL_LOST_MS ? (stirred ? 2500 : 5000) : stirred ? 700 : 3000;
      const wait = this.focus && !this.presence.away ? Math.min(usual, pointing ? 4000 : FOCUS_FACE_MS) : usual;
      if (now - this.faceAt < wait) return [];
      this.faceAt = now;
      return ["face"];
    }

    const lost = this.seats.size > 0 && this.quiet >= REST_MS && this.seat.doubtful(now);
    if (!this.scan && !lost && !this.focus?.wants(now)) {
      // İlk bakış, el kalkmadan yapılır; ilk hareket onu beklemesin.
      if (!this.steering || this.studio || (!near && this.deskKnown) || now - this.deskAt < (this.desk.length > 1 ? DESK_SURE_MS : DESK_MS)) return [];
    }
    if (!eye.loaded) {
      if (this.scan || this.lowered(now)) void eye.load().catch(() => {});
      return [];
    }
    this.deskAt = now;
    return ["things"];
  }

  /** Duruş için arada bir vücuda bakılır. İşlemcide çalışır: ekran kartının belleğini tutmaz, tek bakış kimseyi bekletmez. */
  private pose(eye: Eye, now: number): Look[] {
    if ((!this.postures.size && !this.posing) || !this.posturing) {
      // Tam ekrana kısa süre girip çıkan kullanıcıda model her seferinde yeniden yüklenmesin: dönünce de aralık kadar beklenir.
      if (eye.loaded) {
        this.postureAt = now;
        eye.stop();
      }
      return [];
    }
    if (now - this.postureAt < (this.posing ? POSTURE_FAST_MS : POSTURE_MS)) return [];
    this.postureAt = now;
    if (eye.loaded) return ["body"];
    eye.place(true);
    // Hazır olunca ilk bakış beklemez; yüklenemezse 10 saniye sonra yeniden denenir.
    void eye.load().then(() => (this.postureAt = -Infinity), () => {});
    return [];
  }

  /** Ortak ekran açıkken: istenen modeller her kareye bakar, aranan bir şey yokken seyrekleşir, gerisi hiç çalışmaz. */
  private staged(stage: NonNullable<Camera["stage"]>, eye: Eye, now: number): Look[] {
    if (!this.visible) return this.glance(eye, now);
    this.hurry(stage, now);
    const { wants, hands } = stage;
    const found = hands.count > 0 || stage.body.body !== undefined;
    const looks: Look[] = [];
    if (eye.model === "hands" && now - this.motionAt > (found ? 1000 : 200)) {
      this.motionAt = now;
      looks.push("motion");
    }
    if (eye.model === "things") return eye.loaded && this.scan ? ["things"] : [];
    const wanted = this.staging.includes(eye.model);
    // Kimse görünmüyorken arada bir yüze bakılır: masadan kalkan kişi yine anlaşılsın.
    if (eye.model === "face" && !wanted && eye.loaded && now - stage.seenAt > 3000 && now - this.faceAt > 3000) {
      this.faceAt = now;
      return ["face"];
    }
    if (!wanted) return looks;
    if (!eye.loaded) {
      void eye.load().catch(() => {});
      return looks;
    }
    const stirred = now - this.stirredAt < 1500;
    if (eye.model === "face") {
      if (now - this.faceAt < (!this.faceBox ? 150 : wants.hands || wants.body ? LIPS_MS : 0)) return [];
      this.faceAt = now;
      return ["face"];
    }
    if (eye.model === "body") {
      if (!stage.body.body && now - stage.bodyAt < (stirred ? 100 : 500)) return [];
      stage.bodyAt = now;
      return ["body"];
    }
    if (now - this.quietAt > BUSY_MS) {
      // Cevap gelene kadar yeniden sorulmaz.
      this.quietAt = now;
      void this.ask({});
    }
    if (this.quiet < REST_MS) return looks;
    const wait = hands.count || now - this.handAt < 1500 ? 0 : stirred ? 60 : 1000;
    if (wants.hands === 1) {
      if (now - this.handSentAt < wait) return [];
      this.handSentAt = now;
      return ["hand"];
    }
    // Tek el görünürken onu hızlı model izler; ikinciye öbürü arada bakar, hızlı olan onu beklemez.
    const solo = this.eyes.hand.loaded && hands.count === 1 && now - hands.missingAt > REFIND_MS;
    if (eye.model === "hand") return solo ? ["hand"] : [];
    if (now - this.pairAt < (solo ? PAIR_MS : wait)) return looks;
    this.pairAt = now;
    return [...looks, "hands"];
  }

  /** Ortak ekrana yeni bilgiyi verir. */
  private present(stage: NonNullable<Camera["stage"]>, s: Sight): void {
    const { hands, body, lips } = stage;
    const at = s.came;
    stage.aspect = s.aspect;
    if (s.hands) {
      hands.update({ hands: s.hands, world: s.world, sides: s.sides, aspect: s.aspect, at, solo: s.solo, busy: stage.busy });
      if (s.hands.length) this.handAt = s.at;
    }
    if (s.body !== undefined) body.update(s.body, at, s.aspect);
    if (s.face !== undefined && stage.wants.lips) lips.update(s.face && { pucker: s.face.shapes.mouthPucker ?? 0, mouth: s.face.mouth }, at);
    if (s.hands?.length || s.body) {
      stage.seenAt = s.at;
      this.back(s.at);
      this.sat(s.at);
    }
    if (s.hands) this.report(stage, "hands", Math.max(at, hands.at));
    if (s.body !== undefined) this.report(stage, "body", at);
    if (s.face !== undefined && stage.wants.lips) this.report(stage, "lips", at);
  }

  private report(stage: NonNullable<Camera["stage"]>, fresh: StageFrame["fresh"], at: number): void {
    const { hands, body, lips, aspect, send } = stage;
    send({ fresh, at, lag: performance.now() - at, aspect, hands: hands.hands, busy: stage.busy, body: body.body, kiss: lips.kiss, kissing: lips.kissing });
  }

  /** İki ele bakılırken iki bakış arasındaki süre */
  private seek(now: number, near: boolean): number {
    if (this.studio ? this.studio.hands.count : this.hands.solo || this.handState === "zoom") return 25;
    // Susturmak isteyen el beklemesin; konuşma bitince seyrekleşir.
    if (near && this.hushing) return HUSH_LOOK_MS;
    if (near) return this.handState === "none" && now > this.pairUntil ? IDLE_HAND_MS : 25;
    if (now - this.roseAt < SEEK_RISE.lasts) return SEEK_RISE.ms * this.slow;
    if (now - this.freshAt > 1500 && !this.hushing) return SEEK_CALM_MS * this.slow;
    return now - this.movedAt < 800 ? SEEK_FAST_MS * this.slow : SEEK_MS * this.slow;
  }

  /** Tam ekran uygulama açıkken aramalar bu kadar seyrekleşir. Atölye'nin kendisi tam ekrandır; orada el beklemez. */
  private get slow(): number {
    return this.pace === "light" && !this.studio ? 2.5 : 1;
  }

  /** Oyun oynanırken yalnızca masada biri var mı diye, seyrek bakılır. Açıkça istenen tarama ve sorular yine çalışır. */
  private glance(eye: Eye, now: number): Look[] {
    if (this.hands.dragging) this.release();
    if (eye.model === "hands" && now - this.motionAt > 1000) {
      this.motionAt = now;
      return ["motion"];
    }
    if (eye.model === "face" && eye.loaded && now - this.faceAt > (now < this.faceUntil ? 80 : 6000)) {
      this.faceAt = now;
      return ["face"];
    }
    return eye.model === "things" && eye.loaded && this.scan ? ["things"] : [];
  }

  private async use(s: Sight): Promise<void> {
    if (this.state !== "on") return;
    const before = this.text;
    if (s.head) this.gazing.see(s.head, (this.trailAt = performance.now()));
    if (s.fresh) this.rose(s.at);
    if (s.motion !== undefined) {
      const done = this.moved(s.motion, s.at);
      // Ortak ekranda eller, masada olup olmamanın sorulmasını beklemez.
      if (!this.stage) await done;
    }
    if (s.face !== undefined) {
      this.read(s.face, s.at);
      this.focus?.face(s.face && { yaw: s.face.yaw, pitch: s.face.pitch, eyes: ((s.face.shapes.eyeLookDownLeft ?? 0) + (s.face.shapes.eyeLookDownRight ?? 0)) / 2 }, s.at);
      if (s.face && !this.stage) {
        const { box } = s.face;
        const now = performance.now();
        this.headSeen = { box, at: s.came };
        this.headAt = now;
        // İz sürerken yeri o verir: yüz okuması birkaç kare geriden gelir, gözü geri çekmesin.
        if (now - this.trailAt > TRAIL_LOST_MS) this.gazing.see({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, now);
      }
    }
    if (s.things) {
      this.focus?.things(s.things, s.at);
      if (this.scan) {
        const { of, frames, hands } = this.scan;
        if (of !== "held" || hands) frames.push({ things: s.things, hands: hands ?? [] });
        if (frames.length >= SCAN_FRAMES) this.scan.done(ok(of === "held" ? describeHeld(frames) : (of === "desk" ? describeDesk : describeRoom)(frames.map((f) => f.things))));
      }
      const seen = s.things.filter((x) => (x.label === "keyboard" || x.label === "mouse") && x.score > 0.4).map(({ label, box }) => ({ label, box, at: s.at }));
      this.desk = [...seen, ...this.desk.filter((d) => s.at - d.at < DESK_KEEP_MS && !seen.some((x) => x.label === d.label))];
      this.deskKnown = true;
      // Uzaktan geçen biri değil, masadaki kişi: görüntünün en az üçte biri boyunda
      if (this.seats.size && this.seat.person(s.things.some((x) => x.label === "person" && x.score > 0.35 && x.box.height > 0.33), s.at)) this.seated(false);
    }
    if (s.body !== undefined && !this.stage) {
      const posture = postureOf(s.body?.points, s.aspect, s.came);
      this.posing?.push(posture);
      this.postures.forEach((fn) => fn(posture));
    }
    if (s.hands && this.scan) this.scan.hands = s.hands.map(boxOf);
    if (this.stage) this.present(this.stage, s);
    // Elindekini gösteren kişi o sırada bilgisayarı yönetmiyordur.
    else if (s.hands && (this.studio || this.scan?.of !== "held")) await this.follow(s.hands, s);
    this.refocus(performance.now());
    if (this.text !== before) this.changed();
  }

  private rose(at: number): void {
    if (at - this.freshAt > SEEK_RISE.calm) this.roseAt = at;
    this.freshAt = at;
  }

  private async moved(motion: number, at: number): Promise<void> {
    if (motion > STIR) this.stirredAt = at;
    if (motion > MOVING) {
      this.movedAt = at;
      this.seat.moved(at);
      this.back(at);
    }
    this.tidy(at);
    if (this.guard?.update(motion, Date.now())) this.deps.say(t("Odada hareket algıladım."));
    // Klavye ya da fare kullanan kişi masadadır; yüzü görünmese de.
    if (this.seats.size && (this.seat.here !== true || this.seat.doubtful(at))) {
      if (performance.now() - this.quietAt > 2000) await this.ask({});
      if (this.quiet < 3000) this.sat(at - this.quiet);
    }
    // Nöbette odanın boş kalması beklenen şeydir.
    if (this.guard || !this.presence.doubtful(at)) return;
    await this.ask({});
    if (this.presence.check(at, this.quiet)) this.deps.away(true);
  }

  /** Kişi orada: `awayAction` için dönüş */
  private back(at: number): void {
    if (this.presence.sign(at)) this.deps.away(false);
  }
  /** Kişinin masada olduğu kesin */
  private sat(at: number): void {
    if (this.seat.sign(at)) this.seated(true);
  }

  // ---- Yüz ----

  private read(face: FaceReading | null, at: number): void {
    this.faceReads++;
    this.faceBox = face?.box;
    this.face.update(face, at);
    if (face) this.back(at);
    if (this.seat.face(face !== null, at)) this.seated(true);
    // Ortak ekranda dudak ve baş yalnızca o ekranındır: flüt çalarken öpücük komut, baş sallamak cevap sayılmaz.
    if (this.stage) return;
    if (this.question(at)) {
      const answer = this.nod.update(face, at);
      if (answer) this.reply(answer === "yes", answer === "yes" ? t("Başınızı salladınız: evet.") : t("Başınızı iki yana çevirdiniz: hayır."));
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

  /** Velmor'un cevap bekleyen bir sorusu var mı? Soru söylenirken süre işlemez. */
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
    if (!this.handsOn) return;
    if (this.studio) return this.show(hands, s);
    if (this.hushing && !this.practice && this.hush.see(hands, s.aspect, s.at)) {
      this.hushedAt = s.at;
      this.tell(t("Açık el: sustum."));
      this.deps.silence();
    }
    if (!this.steering) {
      if (hands.length) {
        this.handAt = s.at;
        this.back(s.at);
        this.sat(s.at);
      }
      return;
    }
    // Tek ele bakan model başka bir ele kaydıysa karar iki ele bakılınca verilir.
    if (s.solo && hands[0] && !this.hands.same(hands[0], s.aspect, s.at)) {
      this.pairUntil = s.at + 1000;
      return;
    }
    this.onHands?.(hands);
    this.litHands = { hands, at: performance.now() };
    if (hands.length) {
      this.handAt = s.at;
      this.back(s.at);
      this.sat(s.at);
    }
    const fist = actionOf(this.deps.settings(), "fist");
    this.hands.fists = fist !== "";
    const { state, event } = this.hands.update({
      hands,
      aspect: s.aspect,
      at: s.at,
      quiet: this.quiet,
      blocked: this.deskKnown ? this.desk.map((d) => d.box) : DESK_GUESS,
      ...(this.faceBox && { face: this.faceBox }),
    });
    const left = state === "none" && this.handState !== "none";
    this.handState = state;
    if (state === "palm" && fist === "pause" && !this.practice && s.at - this.mediaAt > MEDIA_MS) {
      this.mediaAt = s.at;
      void this.deps.media("ready").catch(() => {});
    }
    clearTimeout(this.stuck);
    if (this.hands.dragging) this.stuck = setTimeout(() => this.release(), STUCK_MS);
    if (event) await this.perform(event);
    // İnen elin ardından bir kez daha sorulur ki ok beklemeden geri gelsin.
    else if (left || (hands.length && performance.now() - this.quietAt > 150)) await this.ask({});
  }

  /** Atölye'ye elleri verir. Windows'a hiçbir şey gitmez; yalnızca farenin ve klavyenin boş olup olmadığı sorulur. */
  private async show(hands: Point[][], s: Sight): Promise<void> {
    if (hands.length) this.handAt = s.at;
    if (performance.now() - this.quietAt > 150) await this.ask({});
    const studio = this.studio;
    if (!studio) return;
    studio.aspect = s.aspect;
    studio.send(studio.hands.update({ hands, scores: s.scores, aspect: s.aspect, at: s.at, solo: s.solo, busy: this.quiet < REST_MS, blocked: this.desk.map((d) => d.box) }));
  }

  private async perform({ gesture, repeat, opened, ...event }: HandEvent): Promise<void> {
    if (opened) return this.resume();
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
    // Susturan el havada kalınca ayrıca müziği durdurmasın.
    if ((gesture === "palm" || gesture === "fist") && performance.now() - this.hushedAt < 4000) return;
    if (gesture === "palm" && this.deps.speaking()) {
      this.tell(t("Açık el: sustum."));
      if (!this.practice) this.deps.silence();
      return;
    }
    if (gesture === "thumb" && this.question(performance.now())) {
      this.answered = true;
      return this.reply(true, t("Başparmak yukarı: evet."));
    }
    const action = actionOf(this.deps.settings(), gesture);
    if (repeat && !REPEATS.has(action)) return;
    const mode = action.startsWith(MODE) ? this.deps.modes().find((m) => MODE + m.id === action) : undefined;
    const done = mode ? t`${mode.name} başlıyor` : GESTURE_ACTIONS.find(([id]) => id === action)?.[2];
    if (action === "pause" && !this.practice) {
      const result = await this.deps.media("pause").catch(() => "unknown" as const);
      const why = result === "none" ? t("çalan bir şey yok") : t("ne çaldığını okuyamadım, durdurmadım");
      return this.tell(`${nameOf(gesture)}: ${result === "done" ? done : why}.`);
    }
    this.tell(`${nameOf(gesture)}${done ? `: ${done}` : ""}.`);
    if (this.practice || !done) return;
    if (mode) this.deps.startMode(mode.id);
    else if (action === "listen") this.deps.listen();
    else await this.ask({ key: action });
  }

  /** Yumruk yeniden açıldı: yalnızca yumruğun durdurduğu sürer. */
  private async resume(): Promise<void> {
    if (actionOf(this.deps.settings(), "fist") !== "pause") return;
    if (this.practice || (await this.deps.media("resume").catch(() => "none")) === "done") this.tell(t("Yumruk açıldı: kaldığı yerden sürüyor."));
  }

  private async ask(event: HandAsk): Promise<void> {
    const screen = this.deps.screen(this.deps.settings().handScreen);
    // Denerken Windows'a hareket gitmez; yalnızca farenin boş olup olmadığı sorulur, basılı düğme bırakılır.
    const inside = this.practice || this.studio || this.stage;
    const move = inside && event.button !== "up" ? {} : event;
    const { handControl, handCursor } = this.deps.settings();
    const near = !inside && handControl && handCursor ? this.hands.near : undefined;
    let known = true;
    this.quiet = await this.deps.hand({ ...move, ...(screen && { screen }), ...(near !== undefined && { near }) }).catch(() => ((known = false), 0));
    this.quietAt = performance.now();
    if (known) this.focus?.used(this.quietAt - this.quiet);
    const { studio, stage } = this;
    const busy = this.quiet < REST_MS;
    if (stage?.wants.hands && stage.busy !== busy) {
      stage.busy = busy;
      if (busy) stage.hands.reset();
      this.report(stage, "hands", this.quietAt);
    }
    if (!busy) return;
    if (studio?.hands.count) studio.send(studio.hands.update({ hands: [], aspect: studio.aspect, at: this.quietAt, busy: true, blocked: [] }));
    // Yardımcı düğmeyi zaten bıraktı; el, fare ve klavye boş kalınca baştan başlar.
    this.to = this.at = undefined;
    this.hands.reset();
    if (this.handState !== "none") this.handState = "busy";
  }
}
