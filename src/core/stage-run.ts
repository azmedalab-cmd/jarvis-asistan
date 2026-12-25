import { EXERCISES } from "../spor/exercises";
import type { ExerciseId } from "../spor/figure";
import { amountOf, type SporNow } from "../spor/hoca";
import { amountLimits, dayKey, LIMITS, tasksOf, week, type SporState } from "../spor/program";
import { GAME_NAMES, moveName, type GameId, type PaintWish, type StageWish } from "./stage";
import type { Store } from "./store";

/** `stageWish` ile anlaşılan sözü yapar ve söylenecek cevabı döndürür. Boş cevap: ekran kendisi konuşuyor ya da gösteriyor. */
export interface SporScreen {
  today(): boolean;
  one(id: ExerciseId, own?: { sets?: number; amount?: number }): void;
  pause(on?: boolean): void;
  skip(): void;
  menu(): void;
  close(): void;
  readonly now: SporNow | null;
}
export interface OyunScreen {
  open(id: string): boolean;
  /** Süren ya da son oyun */
  readonly current: { id: string; name: string } | null;
  again(): boolean;
  home(): void;
  /** Kaydedilmemiş resim varsa önce sorar; sorduysa `false` */
  quit(): boolean;
  /** "Resminizi kaydedeyim mi?" sorusunun cevabı */
  answer(how: "save" | "drop" | "back"): void;
  readonly asking: boolean;
  readonly painting: boolean;
  draw(wish: PaintWish): void;
}
export interface StageDeps {
  store: Store;
  /** Ekranlar yalnızca masaüstünde vardır. */
  desktop: boolean;
  spor(): SporScreen | undefined;
  oyun(): OyunScreen | undefined;
  openSpor(): Promise<SporScreen>;
  openOyun(): Promise<OyunScreen>;
  camera(): "on" | "off";
  /** Dik oturuş örneğini alan ayar sayfasını açar. */
  openPosture(): void;
  now?: () => Date;
}

const PHONE = "Spor, oyun ve boyama yalnızca bilgisayardaki uygulamada çalışır";
const BLIND = "Kamera kapalı, bu yüzden göremiyor ve sayamıyorum. Modelle birlikte yapın, bitince “set bitti” deyin.";
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}` : (names[0] ?? ""));
const clamp = (n: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, n));

export async function runStage(wish: StageWish, deps: StageDeps): Promise<string> {
  const { honorific } = deps.store.state.settings;
  const sir = (s: string) => `${[s, honorific].filter(Boolean).join(", ")}.`;
  if (!deps.desktop) return sir(PHONE);
  if (wish.to === "posture") return posture(wish.do, deps, sir);
  if (wish.to === "spor") return spor(wish, deps, sir);

  if (wish.to === "paint") {
    const open = deps.oyun();
    if (wish.do === "use" && open?.asking) return open.answer(wish.use.do === "save" ? "save" : "back"), "";
    const screen = open ?? (await deps.openOyun());
    if (!screen.painting) screen.open("boyama");
    if (wish.do === "use") screen.draw(wish.use);
    return "";
  }

  if (wish.do === "record") return sir(record(wish.id ?? (deps.oyun()?.current?.id as GameId | undefined), deps.store));
  if (wish.do === "open" || wish.do === "play") {
    const screen = deps.oyun() ?? (await deps.openOyun());
    if (wish.do === "play") screen.open(wish.id);
    else screen.home();
    return "";
  }
  const screen = deps.oyun();
  if (!screen) return sir("Şu an açık bir oyun yok");
  if (wish.do === "drop" || wish.do === "back") return screen.answer(wish.do), "";
  if (wish.do === "menu") return screen.home(), "";
  if (wish.do === "again") return screen.again() ? "" : sir("Önce bir oyun seçin");
  return screen.quit() ? "" : "Resminizi kaydedeyim mi?";
}

function record(id: GameId | undefined, store: Store): string {
  const { games } = store.state;
  const of = (x: GameId) => games[x]?.best ?? 0;
  if (id && GAME_NAMES[id]) return of(id) ? `${GAME_NAMES[id]} oyununda rekorunuz ${of(id)}` : `${GAME_NAMES[id]} oyununda henüz rekorunuz yok`;
  const done = (Object.keys(GAME_NAMES) as GameId[]).filter(of);
  return done.length ? `Rekorlarınız: ${done.map((x) => `${GAME_NAMES[x]} ${of(x)}`).join(", ")}` : "Henüz bir rekorunuz yok";
}

function posture(what: "on" | "off" | "sample", { store, camera, openPosture }: StageDeps, sir: (s: string) => string): string {
  const { settings, spor: saved } = store.state;
  if (what === "off") {
    if (!settings.postureWatch) return sir("Duruşunuzu zaten takip etmiyorum");
    store.patchSettings({ postureWatch: false });
    return sir("Tamam, duruşunuzu artık takip etmiyorum");
  }
  if (what === "on") store.patchSettings({ postureWatch: true });
  // Kamera kendiliğinden açılmaz; örnek de kullanıcı hazır olunca kendi eliyle alınır.
  if (what === "sample" || !saved.upright) {
    openPosture();
    return sir("Önce dik oturuşunuzu bir kez görmem gerekiyor. Açtığım sayfada kamerayı açıp “Dik oturuşumu örnek al”a basın");
  }
  return sir(camera() === "on" ? "Duruşunuzu takip ediyorum. Uzun süre kambur kalırsanız haber veririm" : "Duruş takibi açık. Kamera açıkken çalışır; “kamerayı aç” deyince başlar");
}

async function spor(wish: Extract<StageWish, { to: "spor" }>, deps: StageDeps, sir: (s: string) => string): Promise<string> {
  const { store } = deps;
  const date = deps.now?.() ?? new Date();
  const now = deps.spor()?.now ?? null;
  const saved = store.state.spor;
  const none = () => sir("Şu an süren bir spor yok. “Bugünkü sporu başlat” diyebilirsiniz");
  switch (wish.do) {
    case "open": {
      const screen = deps.spor();
      if (screen) return screen.menu(), "";
      await deps.openSpor();
      return "";
    }
    case "today": {
      const screen = await deps.openSpor();
      return screen.today() ? "" : sir("Bugün programda hareket yok. İsterseniz “biceps çalışalım” gibi bir hareket söyleyin");
    }
    case "one": {
      const { id, sets, amount } = wish;
      (await deps.openSpor()).one(id, { ...(sets && { sets: clamp(sets, LIMITS.sets) }), ...(amount && { amount: clamp(amount, amountLimits(id)) }) });
      return "";
    }
    case "set": {
      const { id, sets, amount } = wish;
      const plan = saved.plan.map((p) => (p.id === id ? { ...p, ...(sets && { sets: clamp(sets, LIMITS.sets) }), ...(amount && { amount: clamp(amount, amountLimits(id)) }) } : p));
      store.setSpor({ ...saved, plan });
      const item = plan.find((p) => p.id === id)!;
      return sir(`Programda ${moveName(id)} artık ${item.sets} set, ${amountOf(id, item.amount)}`);
    }
    case "count": {
      if (now?.blind && !wish.today && !now.resting) return BLIND;
      if (now && !wish.today && !now.resting) return `${amountOf(now.id, now.count)}.${now.reps > now.clean && now.reps > 2 ? ` ${now.clean} tanesi temiz.` : ""}`;
      return sir(doneToday(saved, date, wish.id));
    }
    case "left": {
      if (!now) return none();
      const more = now.next.length ? ` Sonra ${list(now.next.map(moveName))} var.` : "";
      if (now.resting) return `${now.rest} saniye dinlenme kaldı. Toplam ${now.setsLeft} set var.${more}`;
      const after = now.setsLeft - 1;
      const here = now.blind ? `Bu set ${amountOf(now.id, now.amount)}.` : `Bu sette ${amountOf(now.id, Math.max(0, now.amount - now.count))} kaldı.`;
      return `${here} ${after ? `Ardından ${after} set daha var.` : "Bu son set."}${more}`;
    }
    case "form":
      return now ? form(now) : none();
    case "pause":
      if (!now) return none();
      deps.spor()!.pause(true);
      return now.paused ? "Zaten ara verdik." : "Ara verdik. Hazır olunca “devam” deyin.";
    case "resume": {
      if (!now) return none();
      const screen = deps.spor()!;
      if (now.paused) screen.pause(false);
      else if (now.resting) screen.skip();
      return now.paused ? "Devam ediyoruz." : "";
    }
    case "skip":
      if (!now) return none();
      if (wish.rest === true && !now.resting) return "Şu an dinlenmiyorsunuz, set sürüyor.";
      if (wish.rest === false && now.resting) return "O set tamam, şimdi dinleniyorsunuz.";
      deps.spor()!.skip();
      return "";
    case "week":
      return sir(weekText(saved, date));
    case "plan": {
      const tasks = tasksOf(saved, date);
      if (!tasks.length) return sir("Bugün programda hareket yok, dinlenme günü");
      const left = tasks.filter((t) => t.done < t.sets);
      if (!left.length) return sir("Bugünkü sporu bitirdiniz");
      return sir(`Bugün ${list(left.map((t) => `${moveName(t.id)} ${t.sets - t.done} set ${amountOf(t.id, t.amount)}`))} var`);
    }
    case "menu":
      return deps.spor()?.menu(), "";
    case "close":
      deps.spor()?.close();
      return "";
  }
}

/** Tek hata söylenir, hepsi birden değil. Görülmeyen hareket için "doğru" denmez. */
export function form(now: SporNow): string {
  const tip = now.tip ? ` En çok şuna dikkat edin: ${now.tip.charAt(0).toLocaleLowerCase("tr")}${now.tip.slice(1)}.` : "";
  if (now.resting || now.paused) return tip ? tip.trim() : "Şu ana kadar bir düzeltme gerekmedi.";
  if (now.blind) return BLIND;
  if (!now.seen) return `Sizi tam göremiyorum${now.hint ? `. ${now.hint.replace(/[.]$/, "")}` : ", kameranın karşısına geçin"}.`;
  if (now.fault) return `${now.fault.replace(/[.]$/, "")}, gerisi iyi.`;
  if (EXERCISES[now.id].unit === "rep" && !now.reps) return "Başlangıcınız iyi. Bir tekrar yapın, bakayım.";
  return now.reps > now.clean ? `Şu an doğru.${tip}` : "Evet, böyle devam edin.";
}

function doneToday(saved: SporState, date: Date, id?: ExerciseId): string {
  const today = saved.log.filter((x) => x.day === dayKey(date) && x.reps > 0 && (!id || x.id === id));
  if (!today.length) return id ? `Bugün henüz ${moveName(id)} yapmadınız` : "Bugün henüz spor yapmadınız";
  return `Bugün ${list(today.map((x) => `${moveName(x.id)} ${amountOf(x.id, x.reps)}`))} yaptınız`;
}

function weekText(saved: SporState, date: Date): string {
  const now = week(saved, date);
  const days = now.filter((d) => d.sets).length;
  const sets = now.reduce((sum, d) => sum + d.sets, 0);
  const left = now.reduce((sum, d) => sum + d.left, 0);
  const rest = left ? `. Programda daha ${left} set var` : "";
  if (!sets) return `Bu hafta henüz spor yapmadınız${rest}`;
  const old = week(saved, date, 1).reduce((sum, d) => sum + d.sets, 0);
  return `Bu hafta ${days} gün, ${sets} set yaptınız${old ? `; geçen hafta ${old} setti` : ""}${rest}`;
}
