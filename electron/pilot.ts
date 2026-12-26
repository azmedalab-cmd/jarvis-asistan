import { BrowserWindow, screen } from "electron";
import { PILOT_KEYS, refusal, secret, type Focused, type Order, type PilotWindow, type Seen } from "../src/core/pilot";
import type { Part, ScreenText } from "../src/core/onscreen";
import type { ActionResult, Lang } from "../src/core/types";
import { Agent } from "./windows";
import { flight, FLIGHT_MS, type Flight, type Spot } from "./flight";
import type { PaperRead } from "../src/camera/paper";
import { lang, t, translated } from "../src/i18n";

/** Kullanılmayan Pilot bu kadar sonra kapanır (ms). */
const IDLE_MS = 5 * 60_000;
/** Yalnızca ekran okunduysa yardımcı bu kadar sonra kapanır (ms). */
const READ_IDLE_MS = 60_000;
/** Pencereden bundan az harf okunabildiyse yazılar resimden tanınır. */
const FEW_LETTERS = 60;
/** Kağıdın resmi en çok bu kadar bayt olabilir. */
const PAPER_BYTES = 6_000_000;
const LANGS: readonly Lang[] = ["tr", "de", "en"];
/** İmlecin penceresi uçarken bu aralıkla (ms) taşınır. */
const STEP_MS = 8;
/** Fare bu kadar oynarsa (nokta) kullanıcı kendisi devralmış sayılır. */
const MOVED = 12;
const SIZE = { width: 160, height: 160 };
/** İmlecin ucu, penceresinin içinde burada durur (`public/imlec.html`). */
const TIP = 80;
/** İşi bitince olduğu yerde bu kadar bekler (ms), sıradaki iş gelmezse küreye döner. */
const REST_MS = 1_200;
/** Katlanıp sönmesi (ms); sayfadaki `gone` ile aynı */
const GONE_MS = 220;
/** Küreye konan V, kürenin kendi ışığı yanana kadar bu kadar (ms) üstünde kalır; sonraki resimde taş ezilir (`CATCH`). */
const SEAT_MS = 80;
/** Dönüşün bu payından sonra imleç dikleşmeye ve altına dönmeye başlamıştır. */
const TURNED = 0.55;

const TROUBLE: Record<string, string> = translated({
  slow: "Program zamanında cevap vermedi.",
  gone: "O pencere ya da düğme artık yok. Bir daha söyler misiniz?",
  disabled: "O düğmeye şu an basılamıyor.",
  front: "Pencereyi öne getiremedim, bu yüzden bıraktım.",
  covered: "Düğmenin üstü kapalı olduğu için basmadım.",
  old: "Bu eski programda satırın yerini tam bulamıyorum; yanlış satıra basmamak için bıraktım.",
  password: "Parola alanına yazmam; onu siz yazmalısınız.",
  nofield: "Yazı yazılacak bir alan seçili değil. Önce alana tıklayın ya da adını söyleyin.",
  focus: "O alana geçemedim.",
  moved: "Fareyi oynattınız, bıraktım.",
  stopped: "Durdum.",
  end: "Daha fazla kaymıyor.",
  noocr: "Bu pencerenin yazısı okunamıyor; Windows'ta yazı tanıma dili kurulu değil.",
  blocked: "Windows buna izin vermedi. Program yönetici olarak açılmış olabilir.",
});
const tell = (e: unknown): string => {
  const code = e instanceof Error ? e.message : String(e);
  return TROUBLE[code] ?? (/^[\w ]+$/.test(code) ? t("Bu pencerede yapamadım.") : code);
};

type Bare = PilotWindow & { x: number; y: number; w: number; h: number };
const listed = <T>(x: T[] | null | undefined): T[] => (Array.isArray(x) ? x : []);

/**
 * Pilot'un Windows tarafı. Yardımcısı yalnızca Pilot açıkken çalışır. Kullanılmayacak pencereler ve parola alanları burada,
 * her işten önce yeniden denetlenir; arayüzden gelen istek buna karışamaz.
 */
export class Pilot {
  private agent?: Agent;
  /** Pilot açık mı; ekran okurken yardımcı çalışır ama Pilot açılmış olmaz. */
  private flying = false;
  private idle?: ReturnType<typeof setTimeout>;
  private pointer: Pointer;
  private last?: (Seen & { area: Area }) | undefined;
  /** İş sürerken artarsa o iş bırakılır. */
  private turn = 0;
  /** Son başlayan işin sırası; imleç o bitince döner. */
  private latest = 0;

  constructor(
    private script: string,
    private news: (on: boolean, why?: "idle" | "stop") => void,
    private games: () => ReadonlySet<string>,
    nest: Nest,
  ) {
    this.pointer = new Pointer(nest);
  }

  get on(): boolean {
    return this.flying;
  }

  private helper(): Agent {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close("idle"), this.flying ? IDLE_MS : READ_IDLE_MS);
    return (this.agent ??= new Agent(this.script, () => this.close("stop")));
  }

  private use(): Agent {
    const start = !this.flying;
    this.flying = true;
    const agent = this.helper();
    if (start) {
      void agent.call({ cmd: "watch", on: true }).catch(() => {});
      this.news(true);
    }
    return agent;
  }

  /**
   * Öndeki pencerenin yazısı. Önce Windows'un erişilebilirlik bilgisi okunur; yazı orada yoksa (resim, oyun, eski program)
   * pencerenin resminden Windows'un kendi yazı tanıması okur. Resim yardımcının belleğinden dışarı çıkmaz, kaydedilmez.
   */
  async read(hwnd?: string): Promise<ScreenText | string> {
    try {
      const agent = this.helper();
      const seen = await agent.call<(Bare & { parts?: Part[] }) | null>({ cmd: "read", skip: process.pid, ...(hwnd && { hwnd }) });
      if (!seen) return t("Önde açık bir program göremiyorum.");
      if (secret(seen)) return t("Banka, ödeme ve parola pencerelerini okumam.");
      const parts = listed(seen.parts);
      const letters = (list: Part[]) => list.reduce((n, p) => n + p.t.length, 0);
      if (letters(parts) < FEW_LETTERS) {
        const pictured = await agent.call<(Bare & { parts?: Part[] }) | null>({ cmd: "picture", hwnd: seen.hwnd, lang: lang() }).catch((e) => (letters(parts) ? null : Promise.reject(e)));
        if (pictured && letters(listed(pictured.parts)) > letters(parts)) return { path: seen.path, title: seen.title, parts: listed(pictured.parts), pictured: true };
      }
      return { path: seen.path, title: seen.title, parts };
    } catch (e) {
      return tell(e);
    }
  }

  /** Kameraya tutulan kağıdın yazısı; okunamadıysa nedeni. `by`: hangi dilin yazı tanımasıyla. Resim yalnızca yardımcının belleğinde durur, kaydedilmez. */
  async paper(jpeg: unknown, turn: unknown, by?: unknown): Promise<PaperRead | string> {
    if (!(jpeg instanceof Uint8Array) || jpeg.length < 100 || jpeg.length > PAPER_BYTES || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return t("Kağıdı okuyamadım. Tekrar deneyin.");
    try {
      const seen = await this.helper().call<{ parts?: Part[]; again?: Part[]; langs?: unknown } | null>({
        cmd: "paper", data: Buffer.from(jpeg).toString("base64"), turn: [90, 180, 270].includes(turn as number) ? turn : 0, lang: LANGS.find((x) => x === by) ?? lang(),
      });
      const langs = [seen?.langs].flat();
      return { parts: listed(seen?.parts), again: listed(seen?.again), langs: LANGS.filter((x) => langs.includes(x)) };
    } catch (e) {
      return e instanceof Error && e.message === "noocr" ? t("Kağıdı okuyamıyorum; Windows'ta yazı tanıma dili kurulu değil.") : t("Kağıdı okuyamadım. Tekrar deneyin.");
    }
  }

  open(): ActionResult {
    this.use();
    return { ok: true, message: "" };
  }

  /** Süren işi bırakır. */
  halt(): void {
    this.turn++;
  }

  close(why?: "idle" | "stop"): void {
    clearTimeout(this.idle);
    this.turn++;
    this.last = undefined;
    void this.pointer.close(why !== "stop");
    this.agent?.finish();
    this.agent = undefined;
    if (!this.flying) return;
    this.flying = false;
    this.news(false, why);
  }

  /** Penceredeki düğme ve alanlar; bakılamıyorsa nedeni. */
  async look(hwnd?: string): Promise<Seen | string> {
    try {
      this.pointer.prepare();
      const seen = await this.use().call<(Seen & Bare) | null>({ cmd: "look", skip: process.pid, ...(hwnd && { hwnd }) });
      if (!seen) return t("Önde açık bir program göremiyorum.");
      const items = listed(seen.items);
      const no = refusal(seen, items, this.games());
      if (no) return no;
      if (!seen.path && !items.length) return TROUBLE.blocked!;
      const { x, y, w, h } = seen;
      const given: Seen = { hwnd: seen.hwnd, pid: seen.pid, path: seen.path, title: seen.title, look: seen.look, items };
      this.last = { ...given, area: { x, y, w, h } };
      return given;
    } catch (e) {
      return tell(e);
    }
  }

  async focused(hwnd: string): Promise<Focused | null> {
    if (hwnd !== this.last?.hwnd) return null;
    return this.use().call<Focused | null>({ cmd: "focused", hwnd }).catch(() => null);
  }

  async run(hwnd: string, order: Order): Promise<ActionResult> {
    const { last } = this;
    const no = (message: string): ActionResult => ({ ok: false, message });
    // Yalnızca az önce bakılmış ve sakıncası olmayan pencerede iş yapılır.
    if (!last || last.hwnd !== hwnd) return no(TROUBLE.gone!);
    const turn = (this.latest = ++this.turn);
    const { pointer } = this;
    let wrote = false;
    try {
      const agent = this.use();
      if (order.do === "scroll") {
        if (!["down", "up", "top", "bottom"].includes(order.to)) return no(t("Bilinmeyen yön."));
        void pointer.dive(last.area, order.to === "up" || order.to === "top");
        await agent.call({ cmd: "scroll", hwnd, to: order.to });
        return { ok: true, message: "" };
      }
      if (order.do === "key") {
        if (!Object.hasOwn(PILOT_KEYS, order.key)) return no(t("Bilinmeyen tuş."));
        await agent.call({ cmd: "keys", hwnd, keys: PILOT_KEYS[order.key]!.vk });
        return { ok: true, message: "" };
      }
      const item = order.n === undefined ? undefined : last.items[order.n];
      if (order.n !== undefined && (!item || order.look !== last.look)) return no(TROUBLE.gone!);
      if (item) {
        // Yazacaksa alanın başına, basacaksa ortasına konar.
        const at = { x: item.x + (order.do === "type" ? Math.min(item.w / 2, 90) : item.w / 2), y: item.y + Math.min(item.h / 2, 40) };
        if ((await pointer.glide(at)) === "moved") return no(TROUBLE.moved!);
      }
      // Kayarken "dur" denmiş ya da Pilot kapanmış olabilir.
      if (turn !== this.turn) return no(TROUBLE.stopped!);
      if (order.do === "type") {
        if (item?.password) return no(TROUBLE.password!);
        if ((wrote = !!item)) void pointer.pose("type");
        await agent.call({ cmd: "type", hwnd, look: order.look, ...(item && { n: item.n }), text: String(order.text).slice(0, 2000), clear: order.clear === true });
      } else {
        if (!["click", "double", "right"].includes(order.how) || !item) return no(t("Bilinmeyen tıklama."));
        void pointer.pose(order.how === "click" ? "press" : `press ${order.how}`);
        await agent.call({ cmd: "click", hwnd, look: order.look, n: item.n, how: order.how });
      }
      return { ok: true, message: "" };
    } catch (e) {
      return no(tell(e));
    } finally {
      if (turn === this.latest) pointer.rest(wrote);
    }
  }
}

type Area = { x: number; y: number; w: number; h: number };
/** İmlecin çıktığı ve döndüğü yer: yüzen küre (`orb.ts`). Küre ekranda değilse yeri boştur. */
export interface Nest {
  at(): Spot | null;
  /** V'yi yola çıkarır; çıktığı yeri verir. */
  leave(to: Spot): Promise<Spot | null>;
  follow(to: Spot): void;
  /** İmleç döndü; `caught` değilse yolda söndü. */
  back(caught: boolean): void;
}

/**
 * Velmor'un kendi imleci: tıklamaları geçiren, küçük, saydam bir pencere. Gerçek fareye dokunmaz. Yüzen kürenin oyuğundaki
 * altın V'dir: oradan kalkar, yolda kanatlanır, işi bitince yerine oturur. Küre ekranda değilse farenin yanındaki bir
 * kıvılcımdan çıkar, olduğu yerde söner. Duruşları `public/imlec.html` içindeki sınıflardır; hiçbiri işi bekletmez.
 */
export class Pointer {
  private win?: BrowserWindow | undefined;
  /** Penceresi kapanınca biter. */
  private shut?: Promise<void>;
  /** Durduğu ya da uçarken geçtiği yer; ekranda değilse boştur. */
  private at?: Spot | undefined;
  /** Küreye dönüşün neresinde (0-1); dönmüyorsa 0 */
  private homing = 0;
  /** V küreden çıktı, döndüğü daha söylenmedi: oyuğu boş duruyor. */
  private out = false;
  private closing = false;
  /** Her uçuşun numarası; yenisi başlayınca eskisi bırakılır. */
  private trip = 0;
  private later?: ReturnType<typeof setTimeout>;

  constructor(private nest: Nest) {}

  /** Penceresini gizlice açar: Pilot ekrana bakarken hazırlanır, ilk iş onu beklemez. */
  prepare(): BrowserWindow {
    this.closing = false;
    if (this.win) return this.win;
    const w = (this.win = new BrowserWindow({
      ...SIZE, frame: false, transparent: true, show: false, focusable: false, skipTaskbar: true, resizable: false, movable: false, hasShadow: false, alwaysOnTop: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    }));
    w.setIgnoreMouseEvents(true);
    w.setAlwaysOnTop(true, "screen-saver");
    this.shut = new Promise((done) => w.on("closed", done));
    w.on("closed", () => this.win === w && ((this.win = this.at = undefined), (this.homing = 0)));
    void w.loadURL("app://jarvis/imlec.html").catch(() => {});
    return w;
  }

  /** `to`: gerçek piksel. Yolda kullanıcı fareyi oynatırsa söner ("moved"); başka iş başlarsa yolu bırakır ("left"). */
  async glide(to: Spot, watched = true): Promise<"there" | "moved" | "left"> {
    this.prepare();
    clearTimeout(this.later);
    const end = screen.screenToDipPoint({ x: Math.round(to.x), y: Math.round(to.y) });
    const upright = this.homing > TURNED;
    this.homing = 0;
    if (this.at) {
      this.nest.follow(end);
      return this.fly(this.at, end, upright ? "fly rise" : "fly", watched);
    }
    this.out = true;
    const nest = await this.nest.leave(end);
    return this.fly(nest ?? screen.getCursorScreenPoint(), end, nest ? "fly rise" : "fly spark", watched);
  }

  /** Kaydırılan sayfanın üstünde yüzünü yöne döner ve dalar. */
  async dive({ x, y, w, h }: Area, up: boolean): Promise<void> {
    const [from, to] = [screen.screenToDipPoint({ x, y }), screen.screenToDipPoint({ x: x + w, y: y + h })];
    const { at } = this;
    const over = at && !this.homing && at.x > from.x && at.x < to.x && at.y > from.y && at.y < to.y;
    if (!over && (await this.glide({ x: x + w * 0.6, y: y + h * 0.45 }, false)) !== "there") return;
    void this.pose(up ? "up" : "down");
    this.rest();
  }

  private async fly(from: Spot, to: Spot, pose: string, watched: boolean): Promise<"there" | "moved" | "left"> {
    const trip = ++this.trip;
    const w = this.win;
    if (!w) return "left";
    const path = flight(from, to);
    const start = screen.getCursorScreenPoint();
    this.place(from);
    await this.pose(pose, path);
    const left = () => trip !== this.trip || w.isDestroyed();
    if (left()) return "left";
    w.showInactive();
    // Kürenin üstünde kalsın.
    w.moveTop();
    const since = performance.now();
    for (let part = 0; part < 1; ) {
      await new Promise((r) => setTimeout(r, STEP_MS));
      if (left()) return "left";
      const mouse = screen.getCursorScreenPoint();
      if (watched && Math.abs(mouse.x - start.x) + Math.abs(mouse.y - start.y) > MOVED) return this.vanish(), "moved";
      part = Math.min(1, (performance.now() - since) / FLIGHT_MS);
      if (this.homing) this.homing = Math.max(this.homing, part);
      // Dönerken küre sürüklenirse V ona yetişir, gizlenirse olduğu yerde söner.
      const end = this.homing ? this.nest.at() : to;
      if (!end) return this.vanish(), "left";
      const { x, y } = path.at(part);
      this.place({ x: x + (end.x - to.x) * part, y: y + (end.y - to.y) * part });
    }
    return "there";
  }
  private place(at: Spot): void {
    this.at = at;
    this.win?.setBounds({ x: Math.round(at.x) - TIP, y: Math.round(at.y) - TIP, ...SIZE });
  }

  /** Sayfanın sınıfını değiştirir; aynı sınıf yeniden verilirse hareketi baştan başlar. */
  pose(name: string, path?: Flight): Promise<unknown> {
    const turns = path ? `b.style.setProperty("--from","${path.from}deg");b.style.setProperty("--to","${path.to}deg");b.style.setProperty("--up","${path.up}deg");` : "";
    // Rengi seçilen görünüşündür; ayar arada değişmiş olabilir (`src/look-settings.ts`).
    const code = `{const b=document.body,c=localStorage.getItem("jarvis.renk")||"";b.style.setProperty("--c",c);b.toggleAttribute("data-own",!!c);${turns}b.className="";void b.offsetWidth;b.className="${name}"}`;
    // Kapanan pencerenin sayfası hiç cevap vermez: o an durdurulan iş askıda kalmasın.
    return Promise.race([this.win?.webContents.executeJavaScript(code).catch(() => {}), this.shut]);
  }

  /** İş bitti: kısa süre olduğu yerde bekler, sıradaki gelmezse küreye döner. `wrote`: kalem yeniden kanatlanır. */
  rest(wrote = false): void {
    if (!this.at) return;
    if (wrote) void this.pose("open");
    clearTimeout(this.later);
    this.later = setTimeout(() => void this.home(), REST_MS);
  }
  private async home(): Promise<void> {
    const nest = this.nest.at();
    if (!this.at || !this.win) return;
    if (!nest) return this.vanish();
    this.homing = 0.01;
    // Taş, konacak V'ye öne dönük durur.
    this.nest.follow(nest);
    if ((await this.fly(this.at, nest, "fly home", false)) !== "there") return;
    this.homing = 0;
    this.at = undefined;
    this.back(true);
    const { trip } = this;
    await new Promise((r) => setTimeout(r, SEAT_MS));
    if (trip === this.trip && !this.at) this.win?.hide();
  }
  /** Olduğu yerde katlanıp söner. */
  private vanish(): void {
    this.trip++;
    this.homing = 0;
    this.at = undefined;
    this.back(false);
    void this.pose("gone");
    clearTimeout(this.later);
    this.later = setTimeout(() => this.win?.hide(), GONE_MS);
  }

  private back(caught: boolean): void {
    this.out = false;
    this.nest.back(caught);
  }

  /** Pilot kapandı. `calm` değilse kullanıcı durdurmuştur: dönmez, hemen söner. Penceresi ancak ondan sonra kapanır. */
  async close(calm: boolean): Promise<void> {
    clearTimeout(this.later);
    this.closing = true;
    if (this.at && this.win?.isVisible()) {
      if (calm) await this.home();
      else {
        this.vanish();
        await new Promise((r) => setTimeout(r, GONE_MS));
      }
    }
    if (!this.closing) return;
    // İmleç görünmeden durduruldu: V'si küreye geri verilir, yoksa oyuğu karanlık kalır.
    if (this.out) this.back(false);
    this.at = undefined;
    this.win?.destroy();
    this.win = undefined;
  }
}
