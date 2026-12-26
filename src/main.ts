import "./styles.css";
import "./cursor.css";
import "./atolye/atolye.css";
import "./oyun/oyun.css";
import "./spor/spor.css";
import "./telefon/telefon.css";
import "./uyum/uyum.css";
import { Assistant, UNUSED_MS, type Phase } from "./assistant";
import type { Atolye } from "./atolye/atolye";
import { CLOSED, spoken } from "./atolye/words";
import { stageWish, type StageView } from "./core/stage";
import { runStage, type StageDeps } from "./core/stage-run";
import type { Oyun } from "./oyun/oyun";
import { Camera } from "./camera/camera";
import type { Reply } from "./core/brain";
import { safeUrl } from "./core/actions";
import { OPEN_RECORDINGS, summary, type Pace } from "./core/activity";
import { Desk } from "./core/desk";
import { setupModes } from "./core/devices";
import { LANG_PROFILES, newerRecord, newId, STATE_KEY, Store } from "./core/store";
import { lateNews } from "./core/todos";
import { SHOW_PAST } from "./core/past";
import { voiceNow } from "./core/persona";
import { appName } from "./core/diary";
import type { Lang, LogEntry } from "./core/types";
import { $, h } from "./dom";
import { setupConfirm } from "./confirm";
import { setupLook, setupSaid, showStatus } from "./look";
import { applySkin, colorOf } from "./look-settings";
import { Aurora } from "./aurora";
import { handView } from "./camera/hand-view";
import { REST_MS } from "./camera/hands";
import { handDrives } from "./cursor";
import { mirror } from "./camera/picture";
import { edgeAllowed, EdgeLight } from "./edge";
import { HomeScene } from "./home-scene";
import { PLAIN } from "./sahne/velmor";
import { openModeLight, openModeTheme, type Rgb } from "./core/mode-color";
import { setupMotion } from "./motion";
import { Orb } from "./orb";
import { platform } from "./platform";
import { pendingLink } from "./platform/web";
import { startReactor, type ReactorState } from "./reactor";
import { followPosture } from "./spor/durus";
import type { Spor } from "./spor/spor";
import type { Telefon } from "./telefon/telefon";
import type { Uyum } from "./uyum/uyum";
import { fitWish } from "./core/fit";
import { setupSettings } from "./settings";
import { setupUiSounds } from "./ui-sounds";
import { loadVoice, sttSize, voiceDownloaded } from "./voice-setup";
import { lang, lowerFirst, onLang, setLang, t, upperFirst } from "./i18n";
import { followPage } from "./i18n/page";

if (window.jarvis) {
  const latest = newerRecord(localStorage.getItem(STATE_KEY), await window.jarvis.loadRecords());
  if (latest) localStorage.setItem(STATE_KEY, latest);
}
const store = new Store(platform.kind, localStorage);
// Hiç kayıt yoksa cihazın diliyle başlanır; ilk açılış ekranı yine de sorar.
const guess = navigator.language.slice(0, 2);
if (!store.state.savedAt && (guess === "de" || guess === "en")) store.patchSettings({ lang: guess });
setLang(store.state.settings.lang);
// Öbür dinleyicilerden önce: onlar yeni dilde yazar.
store.onChange(() => setLang(store.state.settings.lang));
followPage(document.body);
if (window.jarvis) {
  let pending: ReturnType<typeof setTimeout> | undefined;
  store.onChange(() => {
    clearTimeout(pending);
    pending = setTimeout(() => void window.jarvis!.saveRecords(JSON.stringify(store.state)).catch(console.error), 400);
  });
}
const log = $("log");
const mic = $<HTMLButtonElement>("mic");
const voice = $<HTMLButtonElement>("voice");
const input = $<HTMLTextAreaElement>("text");
const s = () => store.state.settings;

// ---- Sohbet ----

function append(el: HTMLElement): void {
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  log.append(el);
  while (log.children.length > 200) log.firstElementChild!.remove();
  if (atEnd) log.scrollTop = log.scrollHeight;
}
const message = (who: LogEntry["who"], text: string) => h("p", { className: `msg ${who}`, "data-who": who === "user" && t("Siz: ") }, text);

let live: HTMLElement | undefined;

function sourcesOf(reply: Reply): HTMLElement | null {
  const links = reply.sources.flatMap(({ title, url }) => {
    const safe = safeUrl(url);
    return safe ? [h("a", { href: safe, target: "_blank", rel: "noopener noreferrer" }, title)] : [];
  });
  if (!links.length) return null;
  return h("span", { className: "sources" }, t("Kaynaklar: "), ...links.flatMap((a, i) => (i ? [", ", a] : [a])));
}

// ---- Durum ----

const aurora = new Aurora();
/** Ana ekranın canlı sahnesi. O varken kutup ışığı ve eski göz çizimi durur, yokken onlar sürer. */
const home = new HomeScene(() => ({ ...reactorState(), visible: windowVisible, able: !!window.jarvis && s().look === "velmor", working: document.body.dataset.pilot === "on", theme: openModeTheme(store.state), question: assistant.question }), (on) => {
  aurora.show(s().look === "velmor" && !on);
  if (!on) reactor.wake();
});

/** Masaüstünde yüzen küre. Mikrofon açılamazsa ana pencere gelir ki nedeni okunsun. */
const floating = window.jarvis && new Orb(window.jarvis, async () => {
  const answering = assistant.phase() === "thinking" || assistant.phase() === "speaking";
  await talk();
  if (!answering && assistant.phase() === "off") await platform.show();
}, () => ({ skin: s(), level: assistant.speaker.active ? assistant.speaker.level() : assistant.micLevel, camera: seeing(), light: openModeLight(store.state)?.light }));
/** Açık modun rengi; mod yoksa seçilen görünüşünki (Velmor'da mor) */
const edgeColor = (): Rgb => {
  const plain = s().look === "velmor" ? PLAIN.dust! : ((colorOf(s()).match(/\d+/g) ?? [111, 216, 247]).map(Number) as unknown as Rgb);
  return openModeLight(store.state)?.light ?? plain;
};
/** Başka program öndeyken Velmor konuşunca ekranın kenarları ışır. */
const edge = window.jarvis && new EdgeLight(window.jarvis, () => ({
  on: edgeAllowed(s().edgeLight, document.hasFocus(), activityPace),
  level: assistant.speaker.level(),
  color: edgeColor(),
  slow: activityPace !== "full",
}));
addEventListener("blur", () => edge?.update());
/** Kamera şu an görüntü alıyor mu? */
const seeing = () => !!assistant.camera?.stream;
home.watching = seeing;
home.orb = (task) => floating?.work(task);
home.voice = () => voiceNow(store, new Date()).voice;
let busyNote = "";
function showPhase(phase: Phase): void {
  const name = s().assistantName;
  const me = { velmor: t("göze"), reactor: t("reaktöre"), sphere: t("küreye"), face: t("yüzüme") }[s().look];
  const texts: Record<Phase, string> = {
    off: t`Mikrofon kapalı. Konuşmak için ${me} dokunun ya da yazın.`,
    lost: t("Mikrofona ulaşamıyorum. Bağlanınca kendiliğimden dinlemeye devam ederim."),
    waiting: t`“${name}” demenizi bekliyorum.`,
    hearing: t("Sizi dinliyorum."),
    thinking: t`Düşünüyorum. Durdurmak için ${me} dokunun.`,
    speaking: t`Konuşuyorum. Susturmak için ${me} dokunun.`,
  };
  showStatus(busyNote || texts[phase], phase);
  $("orb").setAttribute("aria-label", phase === "thinking" || phase === "speaking" ? t("Durdur") : t("Konuş"));
  mic.setAttribute("aria-pressed", String(assistant.isListening));
  mic.textContent = assistant.isListening ? t("Mikrofon açık") : t("Mikrofon kapalı");
  floating?.tell(phase);
  edge?.tell(phase);
  home.update();
}

function showSettings(): void {
  applySkin(s());
  aurora.show(s().look === "velmor" && !home.on);
  $("name").textContent = s().assistantName;
  document.title = s().assistantName;
  voice.setAttribute("aria-pressed", String(s().speakReplies));
  voice.textContent = s().speakReplies ? t("Sesli cevap açık") : t("Sesli cevap kapalı");
  showPhase(assistant.phase());
}

const askConfirm = setupConfirm(home);

const assistant: Assistant = new Assistant(store, home.watched(platform), {
  phase: showPhase,
  user: (text) => {
    live = undefined;
    // Sohbet, Atölye'nin arkasında kalır; ne duyulduğu orada da görünsün.
    atolye?.tell(`“${text}”`, 4000);
    oyun?.tell(`“${text}”`, 4000);
    spor?.tell(`“${text}”`, 4000);
    telefon?.tell(`“${text}”`, 4000);
    append(message("user", text));
    log.scrollTop = log.scrollHeight;
    said.heard(text);
  },
  delta: (text) => {
    if (!live) {
      live = message("assistant", "");
      live.classList.add("live");
      append(live);
      said.next();
    }
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    live.append(text);
    said.add(text);
    if (atEnd) log.scrollTop = log.scrollHeight;
  },
  done: (reply) => {
    live?.classList.remove("live");
    // Sohbet, Atölye'nin arkasında kalır; cevap orada da yazar.
    if (reply?.text) (atolye ?? oyun ?? spor ?? telefon)?.tell(reply.text, 6000 + reply.text.length * 60);
    const sources = reply && sourcesOf(reply);
    if (sources) live?.append(sources);
    live = undefined;
  },
  info: (text) => {
    (atolye ?? oyun ?? spor ?? telefon)?.tell(text);
    tell("info", text);
  },
  error: (text, kind) => {
    reactor.alert();
    home.regret();
    (atolye ?? oyun ?? spor)?.tell(text);
    telefon?.tell(text, 6000, true);
    tell("error", text);
    if (kind === "auth") append(message("info", t("Anahtarı Ayarlar, Serbest sohbet bölümünden değiştirebilir ya da silebilirsiniz. Silerseniz Velmor ücretsiz komutlarla çalışır.")));
  },
  confirm: askConfirm,
  mode: (routine, step, ok) => look.mode(routine, step, ok),
  alarm: () => {
    sounds.alarm();
    home.remind();
  },
  teachVoice: () => void platform.show().then(() => settings.teachVoice()),
});

// ---- Kamera (yalnızca masaüstü; kullanıcı açana kadar kapalı) ----

let activityPace: Pace = "full";
const desk = new Desk({
  state: () => store.state,
  act: (action) => void platform.act(action),
  say: (text) => assistant.say(text),
  offer: (text, command) => assistant.propose(text, command),
  pace: () => activityPace,
});
const cameraButton = $<HTMLButtonElement>("camera");
const cameraNote = $("camera-note");
function showCamera(): void {
  const camera = assistant.camera;
  cameraButton.hidden = !camera;
  if (!camera) return;
  const on = camera.wanted || seeing();
  cameraButton.setAttribute("aria-pressed", String(on));
  cameraButton.querySelector(".label")!.textContent = on ? t("Kamera açık") : t("Kamera kapalı");
  // Atölye, Spor ve Oyun üst çubuğu örter; kameranın açık olduğu orada bu işaretten belli olur.
  $("camera-mark").hidden = !seeing();
  floating?.tell(assistant.phase());
  if (cameraNote.textContent !== camera.text) cameraNote.textContent = camera.text;
}
if (window.jarvis) {
  const bridge = window.jarvis;
  const glass = mirror(() => assistant.camera!);
  assistant.camera = new Camera({
    settings: s,
    hand: async (event) => {
      const quiet = await bridge.hand(event);
      handDrives(event.near !== undefined && quiet >= REST_MS);
      return quiet;
    },
    media: bridge.media,
    paper: bridge.readPaper,
    screen: (number) => assistant.screens.find((x) => String(x.number) === number && x.connected)?.id,
    say: (text) => assistant.say(text),
    modes: () => store.state.routines,
    startMode: (id) => {
      const mode = store.state.routines.find((r) => r.id === id);
      if (mode) void assistant.submit(mode.name);
    },
    listen: () => void talk(),
    speaking: () => assistant.speaker.active,
    silence: () => assistant.interrupt(),
    question: () => assistant.question,
    answer: (yes) => void assistant.submit(yes ? "evet" : "hayır"),
    away: (gone) => {
      desk.presence(!gone);
      home.presence(!gone);
    },
    mirror: (on) => glass.show(on),
    calm: () => home.calm(),
  });
  assistant.camera.onChange(() => {
    showCamera();
    if (!assistant.camera!.wanted) desk.forget();
  });
  handView(assistant.camera, document.querySelector<HTMLElement>(".stage")!, () => windowVisible && !["atolye", "oyun", "spor"].some((k) => k in document.body.dataset));

  platform.pilot?.watch((on, why) => {
    document.body.dataset.pilot = on ? "on" : "";
    if (why === "stop") tell("info", t("Pilot durdu."));
  });

  // ---- Oyun ve tam ekran uygulama: hafif çalışma, oyun özeti ----

  let watched: boolean | undefined;
  let counted: boolean | undefined;
  const showPace = () => {
    const pace = s().lightMode ? activityPace : "full";
    document.body.dataset.pace = pace;
    assistant.camera!.pace = pace;
    assistant.camera!.front = activityPace;
    floating?.update(s().orb, activityPace !== "full");
    // Hiçbiri gerekmiyorsa öndeki pencereye hiç bakılmaz.
    const watch = s().lightMode || s().gameSummary || s().orb || s().postureWatch || s().edgeLight === "on" || s().appTime;
    if (watch === watched && counted === s().appTime) return;
    void bridge.watchActivity((watched = watch), (counted = s().appTime));
    if (!watch) assistant.camera!.front = activityPace = "full";
  };
  bridge.onActivity(({ pace, played, recorded, used }) => {
    if (used && s().appTime) store.addUsage(Object.fromEntries(Object.entries(used).map(([file, ms]) => [appName(file), ms])));
    if (used && pace === activityPace) return;
    activityPace = pace;
    showPace();
    if (!played || !s().gameSummary) return;
    const text = summary(played, !!recorded, s().honorific);
    if (recorded) assistant.propose(text, OPEN_RECORDINGS);
    else assistant.say(text);
  });
  store.onChange(showPace);
  showPace();
  followPosture({ camera: assistant.camera, store, say: (text) => assistant.say(text), busy: () => /^(thinking|speaking)$/.test(assistant.phase()) });
}
showCamera();

/** Geciken işler günde bir kez söylenir; oyunda ve konuşurken susar. */
function tellLate(): void {
  if (!store.state.onboarded || activityPace !== "full" || /^(thinking|speaking)$/.test(assistant.phase())) return;
  const news = lateNews(store, new Date());
  if (news) assistant.say(s().honorific && lang() === "tr" ? `${upperFirst(s().honorific)}, ${lowerFirst(news)}` : news);
}
setTimeout(tellLate, 20_000);
setInterval(tellLate, 3_600_000);

onLang(() => {
  showCamera();
  // Bu ekranlar yazılarını açılırken alır.
  for (const open of [atolye, spor, oyun, telefon, uyum]) open?.close();
  void refreshSetup();
});
cameraButton.addEventListener("click", async () => {
  const camera = assistant.camera;
  if (!camera) return;
  if (camera.wanted) return camera.close();
  await assistant.loadScreens();
  const result = await camera.act("on");
  if (!result.ok) tell("error", result.message);
});

/** Bölümün kodu fare düğmesine gelince yüklenir; tıklayınca kapı onu beklerken takılmasın. */
const early = (button: HTMLElement, load: () => Promise<unknown>) => button.addEventListener("pointerenter", () => void load().catch(() => {}), { once: true });

// ---- Atölye: 3D modeller; kodu ve Three.js yalnızca açılınca yüklenir ----

let atolye: Atolye | undefined;
const atolyeButton = $<HTMLButtonElement>("atolye-open");
atolyeButton.hidden = !window.jarvis;
const openAtolye = (): Promise<Atolye> => home.through("atolye", async () => {
  const [{ Atolye }] = await Promise.all([import("./atolye/atolye"), assistant.loadScreens()]);
  spor?.close();
  oyun?.close();
  return (atolye ??= new Atolye({
    camera: assistant.camera!,
    models: window.jarvis!,
    lang: () => s().lang,
    get: platform.get,
    watchPc: platform.watchPc,
    say: (text) => assistant.say(text),
    ask: (text) => void assistant.submit(text),
    speaking: () => assistant.speaker.active,
    silence: () => assistant.speaker.stop(),
    sound: sounds.atolye,
    closed: () => {
      atolye = undefined;
      reactor.wake();
      atolyeButton.focus();
    },
  }));
});
early(atolyeButton, () => import("./atolye/atolye"));
atolyeButton.addEventListener("click", () => void openAtolye().catch((e) => tell("error", t`Atölye açılamadı: ${e instanceof Error ? e.message : e}`)));

// ---- Oyun: elle ve vücutla oynanan oyunlar; kodu yalnızca açılınca yüklenir ----

let oyun: Oyun | undefined;
const oyunButton = $<HTMLButtonElement>("oyun-open");
oyunButton.hidden = !window.jarvis;
const openOyun = (): Promise<Oyun> => home.through("oyun", async () => {
  const { Oyun } = await import("./oyun/oyun");
  // Kamerayı aynı anda tek ekran kullanır.
  atolye?.close();
  spor?.close();
  return (oyun ??= new Oyun({
    camera: assistant.camera!,
    sound: {
      element: () => assistant.speaker.output.element(),
      volume: () => (s().uiSounds ? s().uiVolume : 0),
      quiet: () => assistant.speaker.audible || assistant.userTalking,
    },
    scene: home,
    records: () => store.state.games,
    setRecord: (id, record) => {
      if (record.best > (store.state.games[id]?.best ?? 0)) home.cheer();
      store.setGame(id, record);
    },
    glass: window.jarvis!.glass,
    fit: () => void openUyum(),
    closed: () => {
      oyun = undefined;
      reactor.wake();
      oyunButton.focus();
    },
  }));
});
early(oyunButton, () => import("./oyun/oyun"));
oyunButton.addEventListener("click", () => void openOyun().catch((e) => tell("error", t`Oyun açılamadı: ${e instanceof Error ? e.message : e}`)));

// ---- Spor: hareket düzeltme ve spor programı; kodu yalnızca açılınca yüklenir ----

let spor: Spor | undefined;
const sporButton = $<HTMLButtonElement>("spor-open");
sporButton.hidden = !window.jarvis;
const openSpor = (): Promise<Spor> => home.through("spor", async () => {
  const { Spor } = await import("./spor/spor");
  atolye?.close();
  oyun?.close();
  return (spor ??= new Spor({
    camera: assistant.camera!,
    glass: window.jarvis!.glass,
    spor: () => store.state.spor,
    save: (next) => store.setSpor(next),
    say: (text) => s().speakReplies && assistant.speaker.speak(text),
    speaking: () => assistant.speaker.active,
    sound: sounds.spor,
    landed: () => home.calm(),
    watch: (at) => home.watch(at),
    lit: (kind) => home.lit(kind === "home" ? "greet" : "joy"),
    closed: () => {
      spor = undefined;
      reactor.wake();
      sporButton.focus();
    },
  }));
});
early(sporButton, () => import("./spor/spor"));
sporButton.addEventListener("click", () => void openSpor().catch((e) => tell("error", t`Spor açılamadı: ${e instanceof Error ? e.message : e}`)));

// ---- "Bu oyun bende çalışır mı?": kodu yalnızca sorulunca yüklenir ----

let uyum: Uyum | undefined;
/** `game`: sesle sorulan oyun; sonucu da söylenir. */
async function openUyum(game = ""): Promise<void> {
  try {
    const { Uyum } = await import("./uyum/uyum");
    uyum ??= new Uyum({ get: platform.get, parts: window.jarvis!.pcParts, say: (text) => assistant.say(text), closed: () => (uyum = undefined) });
    if (game) await uyum.ask(game, true);
  } catch (e) {
    tell("error", t`Oyun uygunluğu açılamadı: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// ---- Telefon: elle karttan karta geçilen ekran; kodu yalnızca açılınca yüklenir ----

let telefon: Telefon | undefined;
const telefonButton = $<HTMLButtonElement>("telefon-open");
telefonButton.hidden = platform.kind === "desktop";
telefonButton.addEventListener("click", async () => {
  // Dokunuş, sesin de iznidir; kart elle açılınca cevap duyulsun.
  assistant.speaker.unlock();
  try {
    const { Telefon } = await import("./telefon/telefon");
    telefon ??= new Telefon({
      lang,
      modes: () => store.state.routines,
      ask: (text) => void assistant.submit(text),
      listen: () => void talk(),
      closed: () => {
        telefon = undefined;
        telefonButton.focus();
      },
    });
  } catch (e) {
    tell("error", t`Elle gezinme açılamadı: ${e instanceof Error ? e.message : String(e)}`);
  }
});

/** Kısa sözün anlamı açık ekrana bağlıdır: "geri al", "kaç oldu", "devam". */
const stageView = (): StageView => ({
  spor: spor && (spor.now ? "train" : "menu"),
  oyun: oyun && (oyun.current ? "game" : "menu"),
});
const stageDeps: StageDeps = {
  store,
  desktop: !!window.jarvis,
  spor: () => spor,
  oyun: () => oyun,
  openSpor,
  openOyun,
  camera: () => (assistant.camera?.state === "on" ? "on" : "off"),
  openPosture: () => settings.open("camera"),
};

// "Bana bir motor göster", "parçalarına ayır": söz önce burada anlaşılmaya çalışılır, Atölye kapalıysa açılır.
assistant.studio = {
  read: (text) => {
    const game = window.jarvis ? fitWish(text, s().lang) : null;
    if (game !== null) return { wishes: [{ do: "fit", game }], sure: true };
    if (s().lang !== "tr") return null;
    const stage = stageWish(text, stageView());
    return stage ? { wishes: [{ do: "stage", stage }], sure: true } : spoken(text, atolye?.view ?? CLOSED);
  },
  run: async (wishes) => {
    for (const w of wishes) {
      const said = w.do === "stage" ? await runStage(w.stage, stageDeps) : "";
      if (said) assistant.say(said);
      if (w.do === "fit") await openUyum(w.game);
    }
    const models = wishes.flatMap((w) => (w.do === "stage" || w.do === "fit" ? [] : [w]));
    if (!models.length) return;
    if (!window.jarvis) return assistant.say(t("Atölye yalnızca bilgisayardaki uygulamada çalışır."));
    await (await openAtolye()).hear(models);
  },
  about: (text) => atolye?.about(text) ?? text,
  hush: (stop) => {
    atolye?.stopPresenting();
    if (stop) spor?.pause(true);
  },
};

const settings = setupSettings(store, assistant, platform, (text) => tell("info", text), askConfirm);
const look = setupLook(store, assistant);
setupMotion();
const sounds = setupUiSounds(store, assistant);

// ---- Sohbet: ana ekranda kapalıdır, "Sohbet" düğmesiyle yanda açılır ----

const TALK_KEY = "velmor.sohbet";
const talkOpen = $<HTMLButtonElement>("talk-open");
/** `keep`: kullanıcının seçimi; bir sonraki açılışta da öyle gelir. `top`: başından gösterilir. */
function showTalk(on: boolean, keep = true, top = false): void {
  home.slide(on ? "sohbet" : undefined, () => {
    document.body.toggleAttribute("data-talk", on);
    if (on) log.scrollTop = top ? 0 : log.scrollHeight;
  });
  talkOpen.setAttribute("aria-expanded", String(on));
  if (keep) localStorage.setItem(TALK_KEY, on ? "1" : "");
}
talkOpen.addEventListener("click", () => showTalk(!document.body.hasAttribute("data-talk")));
const said = setupSaid(store, () => showTalk(true));
/** Uygulamanın kendi sözü: hem sohbete hem ana ekrana yazılır; sohbet kapalıyken gözden kaçmasın. */
function tell(who: "info" | "error", text: string): void {
  said.write(text, who === "error");
  append(message(who, text));
}

// ---- Mikrofon ve konuşma ----

async function withProgress(work: (onProgress: (r: number) => void) => Promise<void>): Promise<boolean> {
  try {
    busyNote = t("Ses tanıma hazırlanıyor.");
    showPhase(assistant.phase());
    await work((r) => {
      busyNote = r < 1 ? t`Ses tanıma indiriliyor: %${Math.floor(r * 100)}` : t("Ses tanıma hazırlanıyor.");
      showPhase(assistant.phase());
    });
    return true;
  } catch (e) {
    tell("error", e instanceof Error ? e.message : String(e));
    return false;
  } finally {
    busyNote = "";
    showPhase(assistant.phase());
  }
}

let starting = false;
async function talk(): Promise<void> {
  if (starting) return;
  assistant.speaker.unlock();
  // Cevap sırasında dokunmak yalnızca durdurur.
  if (assistant.phase() === "thinking" || assistant.phase() === "speaking") return assistant.interrupt();
  starting = true;
  if (await withProgress((p) => assistant.talk(p))) store.setListening(true);
  starting = false;
  void refreshSetup();
}

$("orb").addEventListener("click", () => void talk());
mic.addEventListener("click", async () => {
  if (starting) return;
  assistant.speaker.unlock();
  if (assistant.isListening) {
    assistant.stopListening();
    store.setListening(false);
    return;
  }
  starting = true;
  if (await withProgress((p) => assistant.startListening(p))) store.setListening(true);
  starting = false;
  void refreshSetup();
});
voice.addEventListener("click", () => {
  store.patchSettings({ speakReplies: !s().speakReplies });
  if (!s().speakReplies) assistant.speaker.stop();
});

$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  assistant.speaker.unlock();
  input.value = "";
  void assistant.submit(text);
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $<HTMLFormElement>("composer").requestSubmit();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.querySelector("dialog[open]")) assistant.interrupt();
});
$("open-settings").addEventListener("click", () => void settings.open());
// Telefonda Atölye, Spor ve Oyunlar yoktur; yerlerinde modlar durur.
$("modes-open").hidden = platform.kind === "desktop";
$("modes-open").addEventListener("click", () => void settings.open("commands"));
$("past-open").addEventListener("click", () => void settings.open("past"));
// "Konuşma geçmişini göster" dendi (`core/past.ts`).
addEventListener(SHOW_PAST, (e) => {
  e.preventDefault();
  void settings.open("past");
});
$("new-chat").addEventListener("click", () => {
  assistant.interrupt();
  assistant.brain.reset();
  store.state.log = [];
  store.save();
  log.replaceChildren();
  void refreshSetup();
  input.focus();
});
let windowVisible = true;
window.jarvis?.onVisible((on) => {
  windowVisible = on;
  atolye?.visible(on);
  oyun?.visible(on);
  spor?.visible(on);
  home.update();
  if (on) reactor.wake();
});
window.jarvis?.onClosing(() => home.close());
window.jarvis?.onTalk(() => void talk());

pendingLink.addEventListener("link", (e) => {
  const url = (e as CustomEvent<string>).detail;
  append(h("p", { className: "msg" }, h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, t("Bağlantıyı aç"))));
  showTalk(true, false);
});

// ---- İlk kurulum ----

let setupCard: HTMLElement | undefined;
let installPrompt: { prompt(): Promise<void> } | undefined;
const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));

async function refreshSetup(): Promise<void> {
  if (store.state.onboarded) {
    setupCard?.remove();
    setupCard = undefined;
    return;
  }
  // İlk açılış imzası bitmeden kurulum kartı gelmez.
  await home.opened;
  const hasKey = await platform.hasKey();
  const web = platform.kind === "web";
  const voiceOk = s().ttsEngine === "system" || assistant.speaker.jarvisReady;
  const micOk = assistant.isListening;

  const step = (ok: boolean, title: string, text: string, control: Node | false) =>
    h("li", { className: ok ? "ok" : "" }, h("h3", { "data-ok": t(" hazır") }, title), !ok && h("p", {}, text), !ok && control);

  const language = h("div", { className: "langs", role: "group", "aria-label": "Dil, Sprache, Language" }, ...(Object.keys(LANG_PROFILES) as Lang[]).map((id) =>
    h("button", { type: "button", className: "ghost", lang: id, "aria-pressed": String(id === lang()), onclick: () => store.patchSettings({ lang: id }) }, LANG_PROFILES[id].label)));
  const card = h("section", { className: "setup", "aria-label": t("Kurulum") },
    language,
    h("h2", {}, t`Merhaba, ben ${s().assistantName}`),
    h("p", {}, t("Ücretsiz çalışırım: modlar, hava, haberler, hatırlatıcılar ve notlar için hesap gerekmez.")),
    h("ol", {},
      !web && step(voiceOk, t("Velmor sesi"), t("Türkçe, Almanca ve İngilizce konuşan ses bu cihazda çalışır."), settings.downloadVoice(() => void refreshSetup())),
      step(micOk, t("Mikrofon"), sttSize(store) ? t`Sizi duyması için. Ses tanıma ilk seferde indirilir (${sttSize(store)}).` : t("Sizi duyması için izin verin. Mikrofonsuz, yazarak da kullanabilirsiniz."),
        h("button", { type: "button", onclick: () => mic.click() }, t("Mikrofonu aç"))),
      web && step(installed(), t("Ana ekrana ekle"),
        ios ? t("Safari'de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokunun.") : t("Tarayıcı menüsünden “Uygulamayı yükle”yi seçin."),
        !!installPrompt && h("button", { type: "button", onclick: () => void installPrompt?.prompt() }, t("Yükle"))),
      step(hasKey !== null, t("Serbest sohbet (isteğe bağlı)"), t("Her konuda sohbet için kendi anahtarınızı girebilirsiniz: Groq'un ücretsiz kotası ya da ücretli Claude. Girmezseniz de Velmor çalışır."),
        h("button", { type: "button", className: "ghost", onclick: () => void settings.open("chat") }, t("Ayarlarda aç")))),
    h("div", { className: "row", style: "margin-top:16px" },
      h("button", { type: "button", onclick: () => {
        store.state.onboarded = true;
        store.save();
        setupCard?.remove();
        setupCard = undefined;
        showTalk(false);
        input.focus();
      } }, t("Kurulumu bitir"))));

  if (setupCard?.isConnected) setupCard.replaceWith(card);
  else {
    log.prepend(card);
    showTalk(true, false, true);
  }
  setupCard = card;
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e as unknown as { prompt(): Promise<void> };
  void refreshSetup();
});

// ---- Başlangıç ----

store.onChange(showSettings);

/** Sesli cevap kapalıyken Velmor'un sesi bellekte durmaz; yeniden açılınca ya da bir söz söylenince geri gelir. */
let parking: ReturnType<typeof setTimeout> | undefined;
function parkVoice(): void {
  const mute = !s().speakReplies || s().ttsEngine !== "jarvis" || !s().volume;
  if (!mute) {
    clearTimeout(parking);
    parking = undefined;
    if (assistant.speaker.jarvisReady) void assistant.speaker.loadJarvis(() => {}).catch(() => {});
  } else {
    parking ??= setTimeout(() => {
      parking = undefined;
      assistant.speaker.park();
    }, UNUSED_MS);
  }
}
store.onChange(parkVoice);
function reactorState(): ReactorState {
  const moment = $("moment");
  const gaze = assistant.camera?.gaze;
  return {
    phase: assistant.phase(),
    // Kullanıcı yeni geldiyse göz bir an parlar.
    level: Math.max(assistant.speaker.active ? assistant.speaker.level() : assistant.micLevel, (gaze?.spark ?? 0) * 0.7),
    gaze,
    hidden: !windowVisible || !eyeShown || home.on,
    light: !!document.body.dataset.pace && document.body.dataset.pace !== "full",
    skin: s(),
    working: document.body.dataset.pilot === "on" || (!moment.hidden && moment.dataset.state === "start"),
  };
}
/** Oyun oynanırken göz gizlidir; görünmeyen göz çizilmez. */
let eyeShown = true;
const reactor = startReactor($<HTMLCanvasElement>("reactor"), reactorState, (seconds) => aurora.move(seconds));
new ResizeObserver(([orb]) => {
  eyeShown = orb!.contentRect.width > 0;
  if (eyeShown) reactor.wake();
}).observe($("orb"));
for (const e of store.state.log) append(message(e.who, e.text));
showTalk(localStorage.getItem(TALK_KEY) === "1", false);
showSettings();

async function boot(): Promise<void> {
  // Beklenmez: kurulum kartı açılış imzasını bekler, mikrofon ve komutlar beklemez.
  void refreshSetup();
  void assistant.loadApps();
  // Cihaz yardımcısı ilk çağrıda birkaç saniyede hazırlanır; ilk komut beklemesin diye açılışta uyandırılır.
  if (platform.kind === "desktop") void platform.setup().then((setup) => store.state.modesAdded || store.addModes(setupModes(setup, newId))).catch(console.error);
  // Masaüstünde son durum neyse öyle başla; telefonda mikrofon için dokunmak gerekir.
  if (platform.kind === "desktop" && store.state.listening) await withProgress((p) => assistant.startListening(p));
  void refreshSetup();
  if (s().ttsEngine === "jarvis" && voiceDownloaded()) {
    await loadVoice(assistant, () => {}).catch((e) => tell("error", t`Velmor sesi yüklenemedi: ${e.message}`));
    void refreshSetup();
  }
}
void boot().then(parkVoice);

if (platform.kind === "web" && import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("./sw.js");
}
window.speechSynthesis?.getVoices();
