import { BrowserWindow, screen } from "electron";
import { PILOT_KEYS, refusal, secret, type Focused, type Order, type PilotWindow, type Seen } from "../src/core/pilot";
import type { Part, ScreenText } from "../src/core/onscreen";
import type { ActionResult } from "../src/core/types";
import { Agent } from "./windows";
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
/** Velmor'un imleci hedefe bu sürede kayar; kullanıcı ne yapılacağını görsün ve isterse durdursun. */
const GLIDE_MS = 380;
const STEP_MS = 16;
/** Fare bu kadar oynarsa (nokta) kullanıcı kendisi devralmış sayılır. */
const MOVED = 12;
const SIZE = { width: 72, height: 72 };
/** İmlecin ucu, penceresinin içinde burada durur (`public/imlec.html`). */
const TIP = 20;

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
  private pointer = new Pointer();
  private last?: Seen;
  /** İş sürerken artarsa o iş bırakılır. */
  private turn = 0;

  constructor(
    private script: string,
    private news: (on: boolean, why?: "idle" | "stop") => void,
    private games: () => ReadonlySet<string>,
  ) {}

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

  /** Kameraya tutulan kağıdın yazısı; okunamadıysa nedeni. Resim yalnızca yardımcının belleğinde durur, kaydedilmez. */
  async paper(jpeg: unknown, turn: unknown): Promise<PaperRead | string> {
    if (!(jpeg instanceof Uint8Array) || jpeg.length < 100 || jpeg.length > PAPER_BYTES || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return t("Kağıdı okuyamadım. Tekrar deneyin.");
    try {
      const seen = await this.helper().call<{ parts?: Part[]; again?: Part[] } | null>({
        cmd: "paper", data: Buffer.from(jpeg).toString("base64"), turn: [90, 180, 270].includes(turn as number) ? turn : 0, lang: lang(),
      });
      return { parts: listed(seen?.parts), again: listed(seen?.again) };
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
    this.pointer.hide();
    this.agent?.finish();
    this.agent = undefined;
    if (!this.flying) return;
    this.flying = false;
    this.news(false, why);
  }

  /** Penceredeki düğme ve alanlar; bakılamıyorsa nedeni. */
  async look(hwnd?: string): Promise<Seen | string> {
    try {
      const seen = await this.use().call<(Seen & Bare) | null>({ cmd: "look", skip: process.pid, ...(hwnd && { hwnd }) });
      if (!seen) return t("Önde açık bir program göremiyorum.");
      const items = listed(seen.items);
      const no = refusal(seen, items, this.games());
      if (no) return no;
      if (!seen.path && !items.length) return TROUBLE.blocked!;
      return (this.last = { hwnd: seen.hwnd, pid: seen.pid, path: seen.path, title: seen.title, look: seen.look, items });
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
    const turn = ++this.turn;
    try {
      const agent = this.use();
      if (order.do === "scroll") {
        if (!["down", "up", "top", "bottom"].includes(order.to)) return no(t("Bilinmeyen yön."));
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
        const moved = await this.pointer.glide({ x: item.x + item.w / 2, y: item.y + Math.min(item.h / 2, 40) });
        if (moved) return no(TROUBLE.moved!);
      }
      // Kayarken "dur" denmiş ya da Pilot kapanmış olabilir.
      if (turn !== this.turn) return no(TROUBLE.stopped!);
      if (order.do === "type") {
        if (item?.password) return no(TROUBLE.password!);
        await agent.call({ cmd: "type", hwnd, look: order.look, ...(item && { n: item.n }), text: String(order.text).slice(0, 2000), clear: order.clear === true });
      } else {
        if (!["click", "double", "right"].includes(order.how) || !item) return no(t("Bilinmeyen tıklama."));
        this.pointer.press();
        await agent.call({ cmd: "click", hwnd, look: order.look, n: item.n, how: order.how });
      }
      return { ok: true, message: "" };
    } catch (e) {
      return no(tell(e));
    }
  }
}

/** Velmor'un kendi imleci: tıklamaları geçiren, küçük, saydam bir pencere. Gerçek fareye dokunmaz. */
class Pointer {
  private win?: BrowserWindow;
  private at?: { x: number; y: number };
  private fading?: ReturnType<typeof setTimeout>;

  private async window(): Promise<BrowserWindow> {
    if (this.win) return this.win;
    const w = (this.win = new BrowserWindow({
      ...SIZE, frame: false, transparent: true, show: false, focusable: false, skipTaskbar: true, resizable: false, movable: false, hasShadow: false, alwaysOnTop: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    }));
    w.setIgnoreMouseEvents(true);
    w.setAlwaysOnTop(true, "screen-saver");
    w.on("closed", () => this.win === w && (this.win = undefined));
    await w.loadURL("app://jarvis/imlec.html").catch(() => {});
    return w;
  }

  /** `to`: gerçek piksel. Yolda kullanıcı fareyi oynatırsa `true` döner ve durur. */
  async glide(to: { x: number; y: number }): Promise<boolean> {
    const w = await this.window();
    if (w.isDestroyed()) return false;
    // Ultron görünümü seçiliyse imleç de onun rengindedir; ayar arada değişmiş olabilir (`src/look-settings.ts`).
    await w.webContents.executeJavaScript("document.body.style.setProperty('--c', localStorage.getItem('jarvis.renk') || '')").catch(() => {});
    if (w.isDestroyed()) return false;
    clearTimeout(this.fading);
    const start = screen.getCursorScreenPoint();
    const end = screen.screenToDipPoint({ x: Math.round(to.x), y: Math.round(to.y) });
    const from = this.at ?? start;
    const place = (x: number, y: number) => w.setBounds({ x: Math.round(x) - TIP, y: Math.round(y) - TIP, ...SIZE });
    place(from.x, from.y);
    w.showInactive();
    const since = Date.now();
    for (let part = 0; part < 1; ) {
      await new Promise((r) => setTimeout(r, STEP_MS));
      if (w.isDestroyed()) return false;
      const mouse = screen.getCursorScreenPoint();
      if (Math.abs(mouse.x - start.x) + Math.abs(mouse.y - start.y) > MOVED) return this.fade(), true;
      part = Math.min(1, (Date.now() - since) / GLIDE_MS);
      const eased = 1 - (1 - part) ** 3;
      place(from.x + (end.x - from.x) * eased, from.y + (end.y - from.y) * eased);
    }
    this.at = end;
    this.fade();
    return false;
  }

  press(): void {
    void this.win?.webContents.executeJavaScript("document.body.className = ''; void document.body.offsetWidth; document.body.className = 'press'").catch(() => {});
  }

  /** İş bitince imleç kısa süre daha görünür; ekranda duran saydam pencere boşuna çizilmesin. */
  private fade(): void {
    clearTimeout(this.fading);
    this.fading = setTimeout(() => this.win?.hide(), 2_500);
  }

  hide(): void {
    clearTimeout(this.fading);
    this.at = undefined;
    this.win?.destroy();
    this.win = undefined;
  }
}
