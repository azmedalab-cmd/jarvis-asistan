import type { Assistant } from "./assistant";
import { actionOf, FACE_GESTURES, GESTURE_ACTIONS, HAND_GESTURES, MODE, type Gesture } from "./camera/gestures";
import type { Point } from "./camera/hands";
import { calendarField } from "./calendar-settings";
import { $, h, icon } from "./dom";
import { isBrowser } from "./core/apps";
import { DEVICE_CHOICES, DEVICE_LABEL, outputTitle, type SoundOutput } from "./core/devices";
import { cleanRoutine } from "./core/routines";
import { colorOfMode, MODE_COLORS, MODE_COLOR_NAMES, rgbOf, type ModeColor } from "./core/mode-color";
import { screenTitle } from "./core/screens";
import { lookFields } from "./look-settings";
import { findPlaces } from "./core/world";
import { LANG_PROFILES, newId, type Store } from "./core/store";
import { SCREEN_ACTIONS, STEP_ACTIONS, type Lang, type Routine, type ScreenInfo, type Settings, type Step, type StepAction } from "./core/types";
import type { Platform } from "./platform";
import type { Provider } from "./core/claude";
import { postureSettings } from "./spor/durus-settings";
import { browserSpeechAvailable } from "./voice/listener";
import { onDevices } from "./voice/output";
import { isOwn } from "./voice/identity";
import { systemVoices } from "./voice/speaker";
import { isikliEl } from "./camera/isikli-el";
import { keyGuide } from "./key-guide";
import { pastSettings } from "./past-settings";
import { personaSettings } from "./persona-settings";
import { voiceTeaching } from "./voice-teach";
import { loadVoice, voiceDownloaded } from "./voice-setup";
import { lend } from "./work";
import { locale, lowerFirst, onLang, t, translated, upperFirst } from "./i18n";

const STEP_LABEL: Record<StepAction, string> = translated({
  open_app: "Uygulama aç",
  close_app: "Uygulama kapat",
  open_url: "Site aç",
  volume: "Ses düzeyi",
  media: "Müzik / video",
  power_plan: "Güç planı",
  wait: "Bekle (saniye)",
  say: "Velmor söylesin",
  ...DEVICE_LABEL,
});
const STEP_ICON: Record<StepAction, string> = {
  open_app: "app",
  close_app: "app-close",
  open_url: "globe",
  volume: "speaker",
  media: "music",
  power_plan: "power",
  wait: "clock",
  say: "chat",
  brightness: "sun",
  screens: "screens",
  screen_input: "plug",
  audio_output: "headphones",
  mic: "mic",
  obs: "record",
  mouse_light: "mouse",
  camera: "camera",
  lock: "lock",
};
export const stepIcon = (action: StepAction): string => STEP_ICON[action];
const STEP_HINT: Partial<Record<StepAction, string>> = translated({
  open_url: "youtube.com",
  volume: "0-100, +10, -10 ya da kapat",
  wait: "3",
  say: "Söylenecek cümle",
  brightness: "0-100, +10 ya da -10",
});
/** Sabit seçenekli adımlar; uygulama adımları kurulu uygulamaları listeler. */
const STEP_CHOICES: Partial<Record<StepAction, [string, string][]>> = translated({
  media: [["play_pause", "Oynat ya da duraklat"], ["next", "Sonraki"], ["previous", "Önceki"], ["stop", "Durdur"]],
  power_plan: [["yüksek performans", "Yüksek performans"], ["dengeli", "Dengeli"], ["tasarruf", "Pil tasarrufu"]],
  ...DEVICE_CHOICES,
});
const VOICES: [string, string][] = translated([
  ["M1", "Erkek 1"], ["M2", "Erkek 2"], ["M3", "Erkek 3"], ["M4", "Erkek 4"], ["M5", "Erkek 5"],
  ["F1", "Kadın 1"], ["F2", "Kadın 2"], ["F3", "Kadın 3"], ["F4", "Kadın 4"], ["F5", "Kadın 5"],
]);
/** Velmor'un kendi sesleri; adlarıyla konuşarak da seçilir (`src/core/voice-wish.ts`). */
const OWN: [string, string][] = translated([
  ["gece", "1 Gece: derin ve sıcak"], ["altin", "2 Altın: orta kalın ve canlı"], ["kadife", "3 Kadife: yumuşak ve sakin"], ["isilti", "4 Işıltı: açık ve parlak"],
]);
const SAMPLE: Record<Lang, (h: string) => string> = {
  tr: (x) => `İyi akşamlar ${x}. Tüm sistemler çalışıyor, emrinize hazırım.`,
  de: (x) => `Guten Abend, ${x}. Alle Systeme laufen einwandfrei. Ich stehe zu Ihren Diensten.`,
  en: (x) => `Good evening, ${x}. All systems are operational, and I am at your service.`,
};

/** Adımın okunur hâli: ["Uygulama aç", "Steam, 2. ekranda"] */
export function stepParts(x: Step): [string, string] {
  if (x.action === "lock") return [STEP_LABEL.lock, ""];
  if (x.action === "wait") return [t("Bekle"), t`${x.value} saniye`];
  const site = x.url ? ` (${x.url.replace(/^https?:\/\/(www\.)?|\/$/g, "")})` : "";
  const on = x.screen ? t`, ${x.screen}. ekranda` : "";
  const label = STEP_CHOICES[x.action]?.find(([v]) => v === x.value)?.[1];
  // "HDMI 1", "DisplayPort 1" olduğu gibi kalır.
  const choice = label && (/[A-Z]/.test(label.slice(1)) ? label : lowerFirst(label));
  const value = choice ?? (x.action === "open_url" ? x.value.replace(/^https?:\/\/(www\.)?|\/$/g, "") : /^\d+$/.test(x.value) ? t`%${x.value}` : x.value);
  return [STEP_LABEL[x.action], `${value}${site}${on}`];
}

export function setupSettings(store: Store, assistant: Assistant, platform: Platform, notify: (text: string) => void, confirm: (question: string) => Promise<boolean>) {
  const dialog = $<HTMLDialogElement>("settings");
  const panel = $("panel");
  const tabs = $("tabs");
  const s = () => store.state.settings;
  const desktop = platform.kind === "desktop";
  let apps: string[] = [];
  let outputs: SoundOutput[] = [];
  let editing: Routine | null = null;

  const set = (patch: Partial<Settings>) => store.patchSettings(patch);

  let teaching = voiceTeaching(store, assistant);

  // ---- Alan yardımcıları ----

  const field = (label: string, control: HTMLElement, hint?: string) => {
    control.id ||= `f-${newId()}`;
    return h("div", { className: "field" }, h("label", { htmlFor: control.id }, label), control, hint && h("p", { className: "hint" }, hint));
  };
  const text = (key: "assistantName" | "userName" | "honorific", label: string, hint?: string) =>
    field(label, h("input", { value: s()[key], maxLength: 60, autocomplete: "off", onchange: (e: Event) => {
      const input = e.target as HTMLInputElement;
      set({ [key]: input.value.trim() });
      input.value = s()[key];
    } }), hint);
  const select = <K extends keyof Settings>(key: K, label: string, options: [string, string][], hint?: string, after?: () => void) => {
    const el = h("select", { onchange: (e: Event) => {
      set({ [key]: (e.target as HTMLSelectElement).value } as Partial<Settings>);
      after?.();
    } }, ...options.map(([value, name]) => h("option", { value }, name)));
    el.value = String(s()[key]);
    return field(label, el, hint);
  };
  const check = (key: "handControl" | "handCursor" | "webSearch" | "wakeWord" | "speakReplies" | "uiSounds" | "lightMode" | "gameSummary" | "appTime" | "pilot" | "orb" | "greet" | "cameraPicture" | "postureWatch", label: string, hint: string, after?: () => void) =>
    h("label", { className: "check" },
      h("input", { type: "checkbox", checked: s()[key], onchange: (e: Event) => {
        set({ [key]: (e.target as HTMLInputElement).checked });
        after?.();
      } }),
      h("span", {}, label, h("span", {}, hint)));
  const range = (key: "speechRate" | "volume" | "followUpSeconds" | "uiVolume" | "awayMinutes", label: string, min: number, max: number, step: number, show: (n: number) => string, hint?: string) => {
    const out = h("output", {}, show(s()[key]));
    const input = h("input", { type: "range", min, max, step, value: String(s()[key]), oninput: (e: Event) => {
      set({ [key]: Number((e.target as HTMLInputElement).value) });
      out.textContent = show(s()[key]);
    } });
    const f = field(label, input, hint);
    f.querySelector("label")!.append(" ", out);
    return f;
  };
  /** Az seçenekli ayar: hepsi yan yana görünür. Klavyede ok tuşları da çalışsın diye tek seçimlik kutulardır. */
  const segment = (key: "lang" | "effort", label: string, options: [string, string][], hint?: string, after?: () => void) =>
    h("fieldset", { className: "field seg" }, h("legend", {}, label),
      h("div", {}, ...options.map(([value, name]) => h("label", {},
        h("input", { type: "radio", className: "sr", name: key, value, checked: s()[key] === value, onchange: () => {
          set({ [key]: value } as Partial<Settings>);
          after?.();
        } }), h("span", {}, name)))),
      hint && h("p", { className: "hint" }, hint));
  const present = (nodes: (Node | false)[]) => nodes.filter((x): x is Node => !!x);
  const group = (title: string, ...nodes: (Node | false)[]) => h("section", { className: "group" }, h("h3", {}, title), ...nodes);
  const failing = (fn: () => Promise<void>) => () => void fn().catch((e) => notify(e instanceof Error ? e.message : String(e)));

  // ---- Genel ----

  async function general(): Promise<Node[]> {
    const autostart = desktop && (await window.jarvis!.getAutostart());
    return present([
      segment("lang", t("Dil"), Object.entries(LANG_PROFILES).map(([k, p]) => [k, p.label]), t("Hem anladığı hem konuştuğu dil."), () => {
        assistant.brain.reset();
        void render();
      }),
      group(t("Ad ve hitap"),
        h("div", { className: "three" },
          text("assistantName", t("Asistanın adı"), t("Bu adı söyleyince sizi dinler.")),
          text("userName", t("Adınız")),
          text("honorific", t("Size hitabı"), t("Örneğin efendim, patron, Sir.")))),
      group(desktop ? t("Yer ve takvim") : t("Yer"), placeField(), desktop && calendarField(window.jarvis!, () => void render())),
      desktop && group(t("Bilgisayarda"),
        h("label", { className: "check" },
          h("input", { type: "checkbox", checked: autostart, onchange: (e: Event) => void window.jarvis!.setAutostart((e.target as HTMLInputElement).checked) }),
          h("span", {}, t("Windows ile başlat"), h("span", {}, t("Bilgisayar açılınca arka planda hazır bekler.")))),
        check("lightMode", t("Oyunda hafif çalış"), t("Oyun ya da tam ekran bir uygulama açıkken kamera ve animasyonlar yavaşlar; bilgisayarın gücü oyuna kalır.")),
        check("gameSummary", t("Oyun özeti"), t("Oyun kapanınca ne kadar oynadığınızı söyler; OBS ile kayıt aldıysanız klasörünü açmayı önerir.")),
        // Süreyi soran sözler şimdilik yalnızca Türkçedir; başka dilde yalnızca kapatmak için görünür.
        (s().lang === "tr" || s().appTime) && check("appTime", t("Kullanım süresi"), t("Hangi programda ne kadar kaldığınızı sayar: yalnızca program adları, yalnızca bu bilgisayarda. “Bugün bilgisayarda ne kadar kaldım?” diye sorun.")),
        Object.keys(store.state.usage).length > 0 && h("div", { className: "row" }, h("button", { type: "button", className: "ghost", onclick: () => {
          store.clearUsage();
          void render();
        } }, t("Süreleri sil"))),
        check("pilot", t("Pilot"), t("“Kaydet'e tıkla”, “aşağı kaydır” ya da “arama kutusuna hava yaz” deyince öndeki programı kendi imleciyle kullanır. Göndermeden, silmeden ve satın almadan önce sorar; iki kez Esc durdurur."))),
      group(t("Ayarları taşı"),
        h("p", { className: "hint" }, t("Ad, modlar ve hafızayı laptop ile telefon arasında taşır. API anahtarı dosyaya yazılmaz.")),
        h("div", { className: "row" },
          h("button", { type: "button", className: "ghost", onclick: exportFile }, t("Dışa aktar")),
          h("button", { type: "button", className: "ghost", onclick: importFile }, t("İçe aktar")))),
    ]);
  }

  // ---- Görünüş ----

  async function look(): Promise<Node[]> {
    return present([
      ...lookFields(store),
      desktop && group(t("Başka programdayken"),
        check("orb", t("Masaüstünde küre"), t("Her zaman üstte duran küçük Velmor: tıklayınca dinler, sürükleyince yer değiştirir, sağ tık pencereyi açar. Oyunda ve tam ekranda gizlenir.")),
        select("edgeLight", t("Ekran kenarı ışığı"), [["off", t("Kapalı¦ışık")], ["on", t("Açık; oyunda ve tam ekranda kapalı")], ["games", t("Oyunda ve tam ekranda da açık")]], t("Başka bir programdayken Velmor konuşunca ekranın kenarları sesiyle birlikte hafifçe ışır."))),
    ]);
  }

  // ---- Serbest sohbet ----

  async function chat(): Promise<Node[]> {
    const provider = await platform.hasKey();
    // Bu ikisi yalnızca ücretli Claude anahtarıyla işe yarar; anahtar yokken görünüp ücret varmış sanılmasın.
    const claude = provider === "claude";
    return present([
      keyField(provider, () => void render()),
      claude && segment("effort", t("Düşünme derinliği"), [["low", t("Hızlı")], ["medium", t("Dengeli")], ["high", t("Derin")]], t("Derin düşünme daha geç cevap verir ve daha çok kredi harcar.")),
      claude && check("webSearch", t("Claude internette arasın"), t("Güncel sorularda web'de arar. Claude hesabınızdan 1.000 arama için 10 dolar düşer."), () => assistant.brain.reset()),
    ]);
  }

  /** Konum isteğe bağlıdır; yalnızca hava, güneş saatleri ve yerel haberler için kullanılır. */
  function placeField(): HTMLElement {
    const place = store.state.place;
    const label = t("Konum (isteğe bağlı)");
    if (place) {
      return h("div", { className: "field" },
        h("span", { className: "label" }, label),
        h("div", { className: "row" }, h("span", {}, [place.name, place.region].filter(Boolean).join(", ")),
          h("button", { type: "button", className: "danger", onclick: () => {
            store.setPlace(null);
            void render();
          } }, t("Kaldır"))),
        h("p", { className: "hint" }, t`“${s().assistantName}, yarın hava nasıl?”, “gün batımı ne zaman?” ya da “yerel haberler” diye sorabilirsiniz.`));
    }
    const input = h("input", { id: "place", placeholder: t("Şehir ya da ilçe"), maxLength: 80, autocomplete: "off" });
    const button = h("button", { type: "submit" }, t("Bul"));
    const results = h("div", { className: "choices", role: "status" });
    const form = h("form", { className: "row", onsubmit: async (e: Event) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      button.disabled = true;
      const found = await findPlaces(input.value, s().lang, (url) => platform.get(url)).catch(() => null);
      button.disabled = false;
      if (!found?.length) return results.replaceChildren(h("p", { className: "hint" }, found ? t("Bu adda bir yer bulunamadı.") : t("Aranamadı. İnternet bağlantısını kontrol edin.")));
      results.replaceChildren(...found.map((p) => h("button", { type: "button", className: "ghost", onclick: () => {
        store.setPlace(p);
        void render();
      } }, [p.name, p.region].filter(Boolean).join(", "))));
    } }, input, button);
    return h("div", { className: "field" }, h("label", { htmlFor: "place" }, label), form, results,
      h("p", { className: "hint" }, t("Hava durumu, gün doğumu, gün batımı ve yerel haberler için. Yalnızca seçtiğiniz yer Open-Meteo'ya sorulur.")));
  }

  /** İki sohbetten birinin anahtarı; hangisi olduğu anahtarın başından anlaşılır. Aynı anda tek anahtar durur. */
  function keyField(provider: Provider | null, done: () => void): HTMLElement {
    const to = (href: string, text: string) => h("a", { href, target: "_blank", rel: "noopener" }, text);
    const save = async (key: string) => {
      const problem = await platform.setKey(key);
      // Önceki konuşma öbür sohbete taşınmaz.
      if (!problem) assistant.brain.reset();
      return problem;
    };
    if (provider) {
      const groq = provider === "groq";
      return h("div", { className: "field" },
        h("span", { className: "label" }, groq ? t("Groq anahtarı") : t("Claude API anahtarı")),
        h("div", { className: "row" }, h("span", {}, t("Kayıtlı")),
          h("button", { type: "button", className: "danger", onclick: async () => {
            await save("");
            done();
          } }, t("Anahtarı sil"))),
        groq && h("p", { className: "hint" }, t("Ücretsiz sınır dolunca Velmor kendi bildikleriyle cevap verir, ücret alınmaz. Groq hesabınızı ücretli plana geçirirseniz kullandıkça ödersiniz.")));
    }
    const input = h("input", { id: "api-key", type: "password", placeholder: t("gsk_… ya da sk-ant-…"), autocomplete: "off", spellcheck: false });
    const error = h("p", { className: "hint", role: "alert" });
    const button = h("button", { type: "submit" }, t("Kaydet"));
    const form = h("form", { className: "row", onsubmit: async (e: Event) => {
      e.preventDefault();
      const key = input.value.trim();
      if (!key) return;
      button.disabled = true;
      button.textContent = t("Deneniyor");
      const problem = await save(key).catch((x) => String(x));
      button.disabled = false;
      button.textContent = t("Kaydet");
      error.textContent = problem ?? "";
      if (!problem) done();
    } }, input, button);
    return h("div", { className: "field" },
      h("p", { className: "hint" }, t("Anahtar olmadan da Velmor çalışır. Her konuda sohbet isterseniz ikisinden birini girin; yalnızca bu cihazda saklanır.")),
      keyGuide(),
      h("label", { htmlFor: "api-key" }, t("Kendi anahtarınız")), form, error,
      h("p", { className: "hint" }, h("strong", {}, t("Claude, ücretli. ")), to("https://platform.claude.com/settings/keys", "platform.claude.com"), t(" adresinden alınır, kullandıkça ücretlenir. Daha iyi cevap verir ve internette arar.")));
  }

  function exportFile(): void {
    const url = URL.createObjectURL(new Blob([store.exportJson()], { type: "application/json" }));
    h("a", { href: url, download: "velmor-yedek.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  function importFile(): void {
    picker.value = "";
    picker.click();
  }
  const picker = h("input", { type: "file", accept: "application/json,.json" });
  picker.addEventListener("change", failing(async () => {
    const file = picker.files?.[0];
    if (!file) return;
    try {
      store.importJson(await file.text());
    } catch (e) {
      throw e instanceof SyntaxError ? new Error(t("Dosya okunamadı.")) : e;
    }
    assistant.brain.reset();
    notify(t("Ayarlar içe aktarıldı."));
    void render();
  }));

  // ---- Ses ----

  /** Takılı olmayan cihazın adı da görünsün diye adlar bu cihazda saklanır. */
  const NAMES = "jarvis.device-names";
  async function devices(kind: MediaDeviceKind, chosen = ""): Promise<[string, string][]> {
    const all = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
    const named = all.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications");
    const list = named.map((d, i): [string, string] => [d.deviceId, d.label || t`Cihaz ${i + 1}`]);
    const names = { ...(JSON.parse(localStorage.getItem(NAMES) ?? "{}") as Record<string, string>), ...Object.fromEntries(named.filter((d) => d.label).map((d) => [d.deviceId, d.label])) };
    localStorage.setItem(NAMES, JSON.stringify(names));
    if (chosen && !list.some(([id]) => id === chosen)) list.push([chosen, t`${names[chosen] ?? t("Seçtiğiniz cihaz")} (takılı değil)`]);
    return [["", t("Windows varsayılanı")], ...list];
  }

  async function sound(): Promise<Node[]> {
    const restart = failing(() => assistant.restartListening());
    const [inputs, outputs] = await Promise.all([devices("audioinput", s().inputDevice), devices("audiooutput", s().outputDevice)]);
    inputs[0]![1] = t("Kendiliğinden seç");
    const canPick = s().sttEngine !== "browser";
    const engines: [string, string][] = [
      ...(s().lang === "tr"
        ? [[canPick ? s().sttEngine : "whisper-base", t("Cihazda, Türkçeye özel (45 MB)")] as [string, string]]
        : [["whisper-base", t("Cihazda, hızlı (80-170 MB)")], ["whisper-small", t("Cihazda, daha doğru (250-410 MB)")]] as [string, string][]),
      ...(!desktop && browserSpeechAvailable() ? [["browser", t("Tarayıcının ses tanıması")] as [string, string]] : []),
    ];
    const jarvis = s().ttsEngine === "jarvis";
    const ownVoices = systemVoices(s().lang).map((v): [string, string] => [v.name, v.name]);
    return [
      group(t("Sizi dinlerken"),
        h("div", { className: "two" },
          canPick ? select("inputDevice", t("Ses girişi"), inputs, assistant.micName ? t`Şu an: ${assistant.micName}` : undefined, failing(async () => {
            await assistant.restartListening();
            void render();
          }))
            : h("div", { className: "field" }, h("span", { className: "label" }, t("Ses girişi")), h("p", { className: "hint" }, t("Telefonun mikrofonu kullanılır."))),
          select("sttEngine", t("Ses tanıma"), engines, t("Cihazda çalışan tanımada sesiniz internete gönderilmez."), () => {
            restart();
            void render();
          })),
        assistant.isListening && hearingMeter(),
        check("wakeWord", t("Adını söyleyince uyan"), t`Kapalıyken duyduğu her şeyi komut sayar. Şu an: “${s().assistantName}, …”`),
        range("followUpSeconds", t("Cevaptan sonra dinleme"), 0, 30, 1, (n) => (n ? t`${n} saniye` : t("kapalı")), t("Bu sürede adını söylemeden konuşmaya devam edebilirsiniz."))),
      ...(canPick ? [group(t("Sizi tanısın"), teaching.node)] : []),
      group(t("Konuşurken"),
        check("speakReplies", t("Sesli cevap ver"), t("Kapalıyken cevaplar yalnızca yazılır.")),
        h("div", { className: "two" },
          select("ttsEngine", t("Konuşma motoru"), [["jarvis", t("Velmor sesi")], ["system", t("Cihazın kendi sesi")]], undefined, () => void render()),
          jarvis ? person()
            : select("systemVoice", t("Ses¦kişi"), [["", t("Otomatik")], ...ownVoices], ownVoices.length ? undefined : t`Bu cihazda ${LANG_PROFILES[s().lang].label} ses kurulu değil.`)),
        jarvis && !assistant.speaker.jarvisReady && downloadVoice(() => void render()),
        h("div", { className: "two" },
          range("speechRate", t("Konuşma hızı"), 0.7, 1.5, 0.05, (n) => `${n.toFixed(2)}×`),
          range("volume", t("Velmor'un ses düzeyi"), 0, 1, 0.05, (n) => t`%${Math.round(n * 100)}`)),
        "setSinkId" in HTMLMediaElement.prototype && jarvis
          ? select("outputDevice", t("Ses çıkışı"), outputs, assistant.speaker.output.missing ? t("Takılana kadar Windows'un varsayılanı kullanılır.") : undefined)
          : h("div", { className: "field" }, h("span", { className: "label" }, t("Ses çıkışı")), h("p", { className: "hint" }, t("Cihazın varsayılan hoparlörü kullanılır."))),
        jarvis && effect(),
        h("div", {}, h("button", { type: "button", className: "ghost", onclick: () => {
          assistant.speaker.stop();
          assistant.speaker.speak(SAMPLE[s().lang](s().honorific));
        } }, icon("speaker"), t("Sesi dinle")))),
      group(t("Arayüz sesleri"),
        check("uiSounds", t("Düğme sesleri"), t("Düğmeler, pencereler, modlar ve uyarılar kısa sesler çıkarır. Velmor konuşurken ve sizi dinlerken susar.")),
        range("uiVolume", t("Düğme seslerinin düzeyi"), 0, 1, 0.05, (n) => (n ? t`%${Math.round(n * 100)}` : t("kapalı")))),
    ];
  }

  /** Kim konuşsun: önce Velmor'un kendi sesleri, altında hazır sesler */
  function person(): HTMLElement {
    const list = (label: string, voices: [string, string][]) => h("optgroup", { label }, ...voices.map(([value, name]) => h("option", { value }, name)));
    const el = h("select", { onchange: () => {
      set({ voice: el.value });
      void render();
    } }, list(t("Velmor'un sesleri"), OWN), list(t("Hazır sesler"), VOICES));
    el.value = s().voice;
    return field(t("Ses¦kişi"), el, s().ultronVoice && isOwn(s().voice) ? t("Ultron tınısının kendi sesi var; bu seçim öteki tınılarda duyulur.") : undefined);
  }

  /** Sesin tınısı; tek seçimdir ama iki ayrı ayarda durur (`speaker.ts`, `effectOf`). */
  function effect(): HTMLElement {
    const own = isOwn(s().voice);
    const el = h("select", { onchange: () => {
      set({ ultronVoice: el.value === "ultron", ...(el.value !== "ultron" && { jarvisEffect: el.value === "jarvis" }) });
      if (own) void render();
    } },
      ...[["", t("Sade")], ["jarvis", own ? t("Velmor: kendi imzası, sıcak ve yumuşak") : t("Velmor: hafif hoparlör yankısı")], ["ultron", t("Ultron: derin ve metalik")]].map(([value, name]) => h("option", { value: value! }, name!)));
    el.value = s().ultronVoice ? "ultron" : s().jarvisEffect ? "jarvis" : "";
    return field(t("Sesin tınısı"), el, t("Denemek için “Sesi dinle”ye basın."));
  }

  /** Mikrofonun sizi duyup duymadığı görülsün; pencere kapanınca durur. */
  function hearingMeter(): HTMLElement {
    const bar = h("progress", { max: 1, value: 0, "aria-label": t("Mikrofona gelen ses") });
    let away = 0;
    const timer = setInterval(() => {
      if (bar.isConnected && dialog.open) bar.value = assistant.micLevel;
      else if (++away > 10) clearInterval(timer);
    }, 80);
    return h("div", { className: "field" }, h("span", { className: "label" }, t("Duyduğum ses")), bar);
  }

  function downloadVoice(done: () => void): HTMLElement {
    const bar = h("progress", { max: 1, value: 0, hidden: true });
    const note = h("p", { className: "hint", role: "status" }, voiceDownloaded() ? t("Velmor sesi bu cihazda, yüklenmesi gerekiyor.") : t("Bir kez indirilir (400 MB), sonra internetsiz çalışır."));
    const button = h("button", { type: "button", onclick: async () => {
      button.disabled = true;
      bar.hidden = false;
      try {
        await loadVoice(assistant, (r) => {
          bar.value = r;
          note.textContent = r < 1 ? t`İndiriliyor: %${Math.floor(r * 100)}` : t("Hazırlanıyor");
        });
        done();
      } catch (e) {
        note.textContent = t`İndirilemedi: ${e instanceof Error ? e.message : String(e)}. Tekrar deneyin.`;
        button.disabled = false;
        bar.hidden = true;
      }
    } }, voiceDownloaded() ? t("Sesi yükle") : t("Velmor sesini indir"));
    return h("div", { className: "field" }, h("div", {}, button), bar, note);
  }

  // ---- Modlar ----

  async function commands(): Promise<Node[]> {
    if (editing) return editor(editing);
    return present([
      h("p", { className: "hint" }, t`“${s().assistantName}, oyun modunu etkinleştir” gibi söyleyin ya da yazın. Yeni modu ona sözle de öğretebilirsiniz.`),
      h("div", {}, h("button", { type: "button", onclick: () => {
        editing = { id: newId(), name: "", phrases: [], steps: [{ action: desktop ? "open_app" : "open_url", value: "" }] };
        void render();
      } }, icon("plus"), t("Yeni mod"))),
      h("div", { className: "list" }, ...store.state.routines.map((r) =>
        h("div", { className: "item" },
          h("div", {}, h("h3", { className: "mode", style: `--c: ${rgbOf(MODE_COLORS[colorOfMode(r)])}` }, r.name), h("div", { className: "steps" }, ...r.steps.map((x) => h("span", {}, icon(stepIcon(x.action)), describe(x))))),
          h("div", { className: "row" },
            h("button", { type: "button", className: "ghost", "aria-label": t`${r.name} düzenle`, onclick: () => {
              editing = structuredClone(r);
              void render();
            } }, t("Düzenle")),
            h("button", { type: "button", className: "danger", "aria-label": t`Sil: ${r.name}`, onclick: () => {
              store.removeRoutine(r.id);
              void render();
            } }, t("Sil")))))),
      !store.state.routines.length && h("p", { className: "hint" }, t("Henüz mod yok.")),
    ]);
  }

  const describe = (x: Step): string => stepParts(x).filter(Boolean).join(": ");

  async function editor(r: Routine): Promise<Node[]> {
    const screens = desktop ? await assistant.loadScreens() : [];
    if (desktop && !apps.length) apps = await assistant.loadApps();
    if (desktop) outputs = (await platform.setup().catch(() => ({ outputs: [] as SoundOutput[] }))).outputs;
    const name = h("input", { value: r.name, placeholder: t("Oyun modu"), maxLength: 60 });
    const phrases = h("input", { value: r.phrases.join(", "), placeholder: t("oyun zamanı, oynayalım") });
    let color = colorOfMode(r);
    const colors = h("fieldset", { className: "field colors few" }, h("legend", {}, t("Işığın rengi")),
      h("div", {}, ...(Object.keys(MODE_COLORS) as ModeColor[]).map((id) =>
        h("label", { style: `--c: ${rgbOf(MODE_COLORS[id])}` }, h("input", { type: "radio", className: "sr", name: "mode-color", value: id, checked: id === color, onchange: () => (color = id) }), h("i", {}), h("span", {}, MODE_COLOR_NAMES[id])))),
      desktop && h("p", { className: "hint" }, t`Bu mod açıkken ${store.state.settings.assistantName} konuşunca ekranın kenarları bu renkte ışır.`));
    const steps = h("div", {});
    const error = h("p", { className: "hint", role: "alert" });
    const rows: { action: HTMLSelectElement; value: HTMLInputElement | HTMLSelectElement; more: HTMLElement; screen?: HTMLSelectElement; url?: HTMLInputElement; row: HTMLElement }[] = [];
    const sorted = [...apps].sort((a, b) => a.localeCompare(b, locale()));
    const allowed = STEP_ACTIONS.filter((a) => desktop || a === "open_url" || a === "wait" || a === "say");

    const addStep = (step: Step) => {
      const action = h("select", { "aria-label": t("Ne yapılsın") }, ...allowed.map((a) => h("option", { value: a }, STEP_LABEL[a])));
      action.value = allowed.includes(step.action) ? step.action : allowed[0]!;
      const control = (current: string): HTMLInputElement | HTMLSelectElement => {
        const a = action.value as StepAction;
        const choices = a.endsWith("_app") ? sorted.map((x): [string, string] => [x, x])
          : a === "audio_output" ? outputs.map((o): [string, string] => [outputTitle(o.name), `${outputTitle(o.name)}${o.connected ? "" : t(" (şu an kapalı)")}`])
          : STEP_CHOICES[a];
        if (!choices) return h("input", { value: current, placeholder: STEP_HINT[a] ?? "", "aria-label": t("Değer") });
        // Kaldırılmış ya da adı elle yazılmış uygulama listede yoksa kaybolmasın.
        const known = !current || choices.some(([v]) => v === current);
        const select = h("select", { "aria-label": a.endsWith("_app") ? t("Uygulama") : t("Değer") },
          h("option", { value: "" }, a.endsWith("_app") ? t`Uygulama seçin (${choices.length})` : t("Seçin")),
          ...(known ? [] : [h("option", { value: current }, current)]),
          ...choices.map(([v, label]) => h("option", { value: v }, label)));
        select.value = current;
        return select;
      };
      const entry: (typeof rows)[number] = { action, value: control(step.value), more: h("div", { className: "more" }), row: h("div", { className: "step" }) };
      /** Uygulamaya göre değişen ek seçenekler: tarayıcıda site, birden çok ekranda ekran. */
      const extras = (url: string, screen: string) => {
        const a = action.value as StepAction;
        entry.url = a === "open_app" && isBrowser(entry.value.value)
          ? h("input", { value: url, placeholder: t("Açılacak site: youtube.com"), "aria-label": t("Tarayıcıda açılacak site (isteğe bağlı)") })
          : undefined;
        entry.screen = undefined;
        const opens = a === "open_app" || a === "open_url";
        if (SCREEN_ACTIONS.includes(a) && (screens.length > 1 || screen)) {
          const known = !screen || screens.some((x) => String(x.number) === screen);
          entry.screen = h("select", { "aria-label": opens ? t("Hangi ekranda açılsın") : t("Hangi ekran") },
            h("option", { value: "" }, opens ? t("Ekran fark etmez") : a === "brightness" ? t("Bütün ekranlar") : t("Harici monitör")),
            ...(known ? [] : [h("option", { value: screen }, t`${screen}. ekran`)]),
            ...screens.map((x) => h("option", { value: String(x.number) }, x.name ? `${t`${x.number}. ekran`}: ${x.name}` : t`${x.number}. ekran`)));
          entry.screen.value = screen;
        }
        entry.more.replaceChildren(...[entry.url, entry.screen].filter((x) => !!x));
      };
      const watch = () => entry.value.addEventListener("change", () => extras(entry.url?.value ?? "", entry.screen?.value ?? ""));
      extras(step.url ?? "", step.screen ?? "");
      watch();
      action.addEventListener("change", () => {
        const next = control("");
        entry.value.replaceWith(next);
        entry.value = next;
        extras("", entry.screen?.value ?? "");
        watch();
      });
      entry.row.append(action, entry.value, h("button", { type: "button", className: "danger", title: t("Adımı sil"), "aria-label": t("Adımı sil"), onclick: () => {
        rows.splice(rows.indexOf(entry), 1);
        entry.row.remove();
      } }, icon("close")), entry.more);
      rows.push(entry);
      steps.append(entry.row);
    };
    r.steps.forEach(addStep);

    return [
      h("div", { className: "two" }, field(t("Modun adı"), name), field(t("Başka nasıl söylenebilir"), phrases, t("Virgülle ayırın. İsteğe bağlı."))),
      colors,
      group(t("Yapılacaklar"), steps,
        h("div", {}, h("button", { type: "button", className: "ghost", onclick: () => addStep({ action: allowed[0]!, value: "" }) }, icon("plus"), t("Adım ekle"))),
        desktop && h("p", { className: "hint" }, t("Listede Başlat menüsündeki bütün uygulamalar vardır. Eksik olanı Başlat menüsüne eklerseniz burada da çıkar."))),
      error,
      h("div", { className: "row" },
        h("button", { type: "button", onclick: () => {
          try {
            store.upsertRoutine(cleanRoutine({
              name: name.value,
              phrases: phrases.value.split(","),
              color,
              steps: rows.map((x) => ({ action: x.action.value as StepAction, value: x.value.value, screen: x.screen?.value, url: x.url?.value })),
            }, r.id));
            editing = null;
            void render();
          } catch (e) {
            error.textContent = (e as Error).message;
          }
        } }, t("Kaydet")),
        h("button", { type: "button", className: "ghost", onclick: () => {
          editing = null;
          void render();
        } }, t("Vazgeç"))),
    ];
  }

  // ---- Ekranlar ----

  async function screensTab(): Promise<Node[]> {
    const list = await assistant.loadScreens();
    const save = () => {
      store.setScreens(list);
      void render();
    };
    return [
      h("p", { className: "hint" }, t`“${s().assistantName}, 2. ekranımda Discord'u aç” ya da “Chrome'u sol ekrana taşı” diyebilirsiniz. Ekrana ad verirseniz adıyla da olur: “televizyonda YouTube'u aç”.`),
      h("div", {}, h("button", { type: "button", onclick: failing(() => platform.identify(list.map((x) => ({ id: x.id, text: screenTitle(x) })))) }, t("Hangisi hangisi, göster"))),
      ...plan(list),
      ...list.map((x, i) => {
        const order = h("select", { "aria-label": t`${x.number}. ekranın numarası`, onchange: () => {
          const to = Number(order.value) - 1;
          [list[i], list[to]] = [list[to]!, list[i]!];
          save();
        } }, ...list.map((_, n) => h("option", { value: String(n + 1) }, t`${n + 1}. ekran`)));
        order.value = String(x.number);
        const name = h("input", { value: x.name, maxLength: 40, placeholder: t("Ad verin (isteğe bağlı): Televizyon"), "aria-label": t`${x.number}. ekranın adı`, onchange: () => {
          x.name = name.value.trim();
          store.setScreens(list);
        } });
        const about = x.connected
          ? [x.label, `${x.width} × ${x.height}`, x.primary && t("ana ekran"), list.length > 1 && side(x, list)].filter(Boolean).join(", ")
          : [x.label, t("bağlı değil")].filter(Boolean).join(", ");
        return h("div", { className: "item screen" },
          h("div", { className: "row" }, order, name,
            !x.connected && h("button", { type: "button", className: "danger", "aria-label": t`${x.number}. ekranı sil`, onclick: () => {
              list.splice(i, 1);
              save();
            } }, t("Sil"))),
          h("p", {}, about));
      }),
      ...(list.length ? [] : [h("p", { className: "hint" }, t("Ekran bilgisi okunamadı."))]),
    ];
  }

  /** Ekranların masadaki duruşu, Windows'taki yerleri ve boylarıyla */
  function plan(list: ScreenInfo[]): HTMLElement[] {
    const all = list.filter((x) => x.connected && x.width && x.height);
    if (all.length < 2) return [];
    const [left, top] = [Math.min(...all.map((x) => x.x)), Math.min(...all.map((x) => x.y))];
    const [wide, high] = [Math.max(...all.map((x) => x.x + x.width)) - left, Math.max(...all.map((x) => x.y + x.height)) - top];
    const part = (n: number, of: number) => `${((n / of) * 100).toFixed(2)}%`;
    return [h("div", { className: "plan", "aria-hidden": "true", style: `--wide: ${wide}; --high: ${high}` }, ...all.map((x) =>
      h("div", { style: `left: ${part(x.x - left, wide)}; top: ${part(x.y - top, high)}; width: ${part(x.width, wide)}; height: ${part(x.height, high)}` },
        h("span", {}, h("b", {}, String(x.number)), x.name || (x.primary && t("ana ekran"))))))];
  }

  /** Ekranın Windows'taki yeri; kullanıcı hangisi olduğunu tanısın. */
  function side(x: { x: number; connected: boolean }, list: { x: number; connected: boolean }[]): string {
    const at = list.filter((o) => o.connected).map((o) => o.x);
    return at.length < 2 || new Set(at).size < 2 ? "" : x.x === Math.min(...at) ? t("solda") : x.x === Math.max(...at) ? t("sağda") : t("ortada");
  }

  // ---- Kamera ----

  let stopPreview = () => {};
  async function cameraTab(): Promise<Node[]> {
    const camera = assistant.camera!;
    const [cameras, screens] = await Promise.all([devices("videoinput"), assistant.loadScreens()]);
    stopPreview();
    const video = h("video", { muted: true, autoplay: true, playsInline: true, className: "preview", "aria-label": t("Kameranın gördüğü") });
    const dots = h("canvas", { width: 480, height: 360, "aria-hidden": "true" });
    // Kendi görüntüsü yalnızca istenince gelir; ellerin çizgisi her zaman görünür.
    let shown = false;
    const seen = h("div", { className: "seen" }, video, dots);
    const look = h("button", { type: "button", className: "ghost", onclick: () => ((shown = !shown), show()) });
    const button = h("button", { type: "button", onclick: () => {
      if (camera.wanted) return camera.close();
      void camera.act("on").then((r) => !r.ok && (note.textContent = r.message));
    } });
    const note = h("p", { className: "hint", role: "status" });
    const show = () => {
      button.textContent = camera.wanted ? t("Kamerayı kapat") : t("Kamerayı aç");
      note.textContent = camera.text || t("Kamera kapalı. İlk açılışta tanıma dosyaları bir kez indirilir (19 MB).");
      seen.hidden = look.hidden = !camera.stream;
      look.textContent = shown ? t("Görüntümü gizle") : t("Beni göster");
      const stream = (shown && camera.stream) || null;
      if (video.srcObject !== stream) video.srcObject = stream;
    };
    show();
    const off = camera.onChange(show);
    camera.onHands = (hands) => drawHands(dots, hands, video.videoWidth / video.videoHeight || 4 / 3);
    stopPreview = () => {
      off();
      camera.onHands = undefined;
      video.srcObject = null;
    };

    const modes = store.state.routines;
    const works: [string, string][] = [["", t("Hiçbir şey")], ...GESTURE_ACTIONS.map(([id, label]): [string, string] => [id, label]), ...modes.map((m): [string, string] => [MODE + m.id, t`Mod: ${m.name}`])];
    const choose = (id: Gesture, label: string, hint?: string) => {
      const now = actionOf(s(), id);
      // Silinen modun hareketi boşa düşer; listede görünmeyen bir seçim kalmasın.
      const el = h("select", { onchange: () => set({ gestures: { ...s().gestures, [id]: el.value } }) }, ...works.map(([value, name]) => h("option", { value }, name)));
      el.value = works.some(([value]) => value === now) ? now : "";
      return field(label, el, hint);
    };
    // Seçilen kamera takılı değilse listede yoktur; kutu boş görünmesin.
    const gone: [string, string][] = s().cameraDevice && !cameras.some(([id]) => id === s().cameraDevice) ? [[s().cameraDevice, t("Seçtiğiniz kamera (şu an bağlı değil)")]] : [];
    const posture = postureSettings(store, camera);
    const move = (what: string, does: string) => h("li", {}, h("b", {}, what), `: ${does}`);
    return [
      h("p", { className: "hint" }, t("Kamera siz açana kadar kapalıdır. Görüntü yalnızca bu bilgisayarda işlenir, kaydedilmez ve hiçbir yere gönderilmez.")),
      h("div", { className: "row" }, button, look), note, seen,
      h("label", { className: "check" },
        h("input", { type: "checkbox", checked: camera.practice, onchange: (e: Event) => camera.practise((e.target as HTMLInputElement).checked) }),
        h("span", {}, t("Yalnızca dene"), h("span", {}, t("Hareketleriniz yukarıda yazılır ama hiçbir şey yapılmaz. Siz kapatana kadar sürer.")))),
      h("div", { className: "two" }, select("cameraDevice", t("Hangi kamera"), [["", t("Kendiliğinden seç (önce takılı kamera)")], ...cameras.slice(1), ...gone], undefined, () => void camera.plugged()),
        ...(screens.length > 1 ? [select("handScreen", t("Elim hangi ekranı yönetsin"), [["", t("Windows'un ana ekranı")], ...screens.map((x): [string, string] => [String(x.number), x.name ? `${t`${x.number}. ekran`}: ${x.name}` : t`${x.number}. ekran`])])] : [])),
      check("cameraPicture", t("Atölye, Spor ve Oyunlar'da görüntümü göster"), t("Kapalıyken kendinizi görmezsiniz; eliniz ve vücudunuz çizgiyle gösterilir.")),
      check("handControl", t("Elimle yönet"), t("Eliniz klavyede ya da faredeyken hiçbir şey yapmaz; ikisini bıraktıktan 1,5 saniye sonra başlar.")),
      check("handCursor", t("Elim yönetirken imleç küçük bir daire olsun"), t("Tıklanan yer dairenin ortasıdır. Fareye dokununca ya da elinizi indirince ok geri gelir.")),
      group(t("İmleç ve ses"),
        h("ul", { className: "moves" },
          move(t("İşaret parmağı"), t("imleci gezdirir; eliniz yavaşken imleç de yavaşlar, küçük düğmelere böyle yanaşın")),
          move(t("İşaret ve başparmağı birleştirmek"), t("tıklar; iki kez yaparsanız çift tıklar, birleşik tutarsanız sürükler. Parmağınızı biraz açmak bırakır")),
          move(t("İşaret parmağı açıkken orta ve başparmağı birleştirmek"), t("sağ tıklar")),
          move(t("İki parmak (işaret ve orta)"), t("yukarı ya da aşağı kaydırır")),
          move(t("Üç parmak (işaret, orta ve yüzük ya da serçe)"), t("eliniz yükselince sesi açar, alçalınca kısar")),
          move(t("İki açık el"), t("aralarını açmak yakınlaştırır, kapatmak uzaklaştırır")),
          move(t("Eli indirmek"), t("hiçbir şey yapmaz; eliniz dinlenir")))),
      group(t("Hareketlerin işi"),
        h("p", { className: "hint" }, t("Her harekete istediğiniz işi ya da kendi modunuzu bağlayın. Velmor konuşurken açık el onu susturur, soru sorduğunda başparmak “evet” demektir.")),
        h("div", { className: "two" }, ...HAND_GESTURES.map((g) => choose(g.id, g.name, `${upperFirst(g.how)}.`)))),
      group(t("Mimiklerin işi"),
        h("p", { className: "hint" }, t("Mimiğinizi yarım saniye tutunca yapılır. İsterseniz boş bırakın; Velmor soru sorduğunda başınızı sallayarak da cevap verebilirsiniz.")),
        h("div", { className: "two" }, ...FACE_GESTURES.map((g) => choose(g.id, g.name)))),
      group(t("Masadan kalkınca"),
        select("awayAction", t("Ne yapılsın"), [["", t("Hiçbir şey yapma")], ["screens", t("Ekranları kapat, dönünce aç")], ["lock", t("Bilgisayarı kilitle")]], t("Kamera açıkken bir dakika boyunca yüzünüz, hareket, klavye ve fare hiç yoksa kalktığınız anlaşılır.")),
        range("awayMinutes", t("Ne kadar sonra yapılsın"), 1, 60, 1, (n) => t`${n} dakika`),
        check("greet", t("Masaya gelince karşıla"), t("Kamera açıkken döndüğünüzü görünce selam verir ve son kullandığınız modu önerir. Modu siz “evet” demeden açmaz."))),
      group(t("Duruş"),
        check("postureWatch", t("Uzun süre kambur oturunca uyar"), t("Kamera zaten açıkken yaklaşık 10 saniyede bir bakar; en çok yarım saatte bir, kibarca söyler. Kısa eğilmeleri saymaz, oyunda ve tam ekranda susar."),
          () => s().postureWatch && !store.state.spor.upright && void posture.sample()),
        posture.node),
      h("p", { className: "hint" }, t`“${s().assistantName}, nasıl görünüyorum?”, “odayı tara”, “odaya göz kulak ol” ve “el hareketlerini say” da diyebilirsiniz.`),
    ];
  }

  /** Elin noktalarını önizlemenin üstüne çizer; kullanıcı elinin görülüp görülmediğini anlasın. */
  function drawHands(canvas: HTMLCanvasElement, hands: Point[][], aspect: number): void {
    const g = canvas.getContext("2d")!;
    const { width, height } = canvas;
    g.clearRect(0, 0, width, height);
    // Önizleme görüntünün yanlarını kırpar (object-fit: cover).
    const wide = (aspect * height) / width;
    const at = (p: Point) => ({ x: ((p.x - 0.5) * Math.max(1, wide) + 0.5) * width, y: ((p.y - 0.5) * Math.max(1, 1 / wide) + 0.5) * height });
    for (const hand of hands) isikliEl(g, hand.map(at));
  }

  // ---- Hakkımda: kullanıcının yazdıkları ve konuşurken öğrenilenler ----

  async function memory(): Promise<Node[]> {
    const input = h("input", { placeholder: t("Örneğin: Kahvemi şekersiz içerim"), maxLength: 300, "aria-label": t("Yeni bilgi") });
    return [
      field(t("Sizin hakkınızda bilmesi gerekenler"), h("textarea", { rows: 6, value: s().about, maxLength: 2000,
        placeholder: t("Örneğin:\nAdım Deniz, 17 yaşındayım.\nAnnemin doğum günü 5 Mart.\nEn sevdiğim oyun Minecraft."),
        onchange: (e: Event) => set({ about: (e.target as HTMLTextAreaElement).value.trim() }) }),
        t("Her bilgiyi ayrı satıra yazın; “annemin doğum günü ne zaman?” diye sorabilirsiniz. Şifre ya da kart bilgisi yazmayın.")),
      group(t("Konuşurken öğrendikleri"),
        h("p", { className: "hint" }, t("Konuşurken öğrendiği kalıcı bilgiler. “Bunu hatırla” diyerek de ekletebilirsiniz.")),
        h("form", { className: "row", onsubmit: (e: Event) => {
          e.preventDefault();
          store.remember(input.value);
          assistant.brain.reset();
          void render();
        } }, input, h("button", { type: "submit" }, t("Ekle"))),
        h("div", { className: "list" }, ...store.state.memory.map((m) =>
          h("div", { className: "item" }, h("p", {}, m.text),
            h("button", { type: "button", className: "danger", "aria-label": t`Sil: ${m.text}`, onclick: () => {
              store.forget(m.id);
              assistant.brain.reset();
              void render();
            } }, t("Sil"))))),
        !store.state.memory.length && h("p", { className: "hint" }, t("Henüz bir şey öğrenmedi."))),
      group(t("Yanlış duyduklarının doğrusu"),
        h("p", { className: "hint" }, t("Velmor yanlış duyarsa “Hayır, Spotify dedim” deyin; bir dahaki sefere kendisi düzeltir.")),
        h("div", { className: "list" }, ...store.state.fixes.toReversed().map((f) =>
          h("div", { className: "item" }, h("p", {}, t`“${f.heard}” duyunca: ${f.meant}`, ...(f.sure ? [] : [h("span", { className: "hint" }, t(" (önce sorar)"))])),
            h("button", { type: "button", className: "danger", "aria-label": t`Düzeltmeyi sil: ${f.heard}`, onclick: () => {
              store.unlearn(f.heard);
              void render();
            } }, t("Sil"))))),
        !store.state.fixes.length && h("p", { className: "hint" }, t("Henüz bir düzeltme yok."))),
    ];
  }

  // ---- Kişilik ve Geçmiş ----

  async function persona(): Promise<Node[]> {
    return [
      ...personaSettings(store, () => void render()),
      group(t("Kendi sözünüzle"), field(t("Üslubu nasıl olsun"), h("textarea", { rows: 2, value: s().persona, placeholder: t("Örneğin: Sabahları az konuş, akşamları takılabilirsin."),
        onchange: (e: Event) => set({ persona: (e.target as HTMLTextAreaElement).value.trim() }) }), t("İsteğe bağlı. Serbest sohbet bağlıyken geçerlidir."))),
    ];
  }
  const past = async () => pastSettings(store, confirm, () => void render());

  // ---- Sekmeler ----

  /** Bölümün kimliği, adı, içeriği, simgesi ve Velmor'un o bölümdeki sözü. Söylenen örnekler gerçekten çalışır. */
  type Tab = [string, string, () => Promise<Node[]>, string, string];
  const TABS: Tab[] = translated([
    ["general", "Genel", general, "settings", "“Bana patron de” demeniz yeter, hemen alışırım."],
    ["persona", "Kişilik", persona, "smile", "“Şakacı dost ol” deyin, hemen değişirim."],
    ["look", "Görünüş", look, "eye", "“Ultron görünümüne geç” derseniz de olur. Gücenmem."],
    ["sound", "Ses", sound, "speaker", "“Daha yavaş konuş” deyin, hemen ayarlarım."],
    ["commands", "Modlar", commands, "modes", "“Ders modu ekle: Spotify'ı aç, sesi 40 yap” deyin, kaydederim."],
    ...(desktop ? [["screens", "Ekranlar", screensTab, "screen", "Siz ekranlara ad verin, yerlerini ben aklımda tutarım."], ["camera", "Kamera", cameraTab, "camera", "“Nasıl görünüyorum?” diye sorun. Dürüst olurum, ama kibarca."]] as Tab[] : []),
    ["memory", "Hakkımda", memory, "user", "“Bunu hatırla” deyin, unutmam."],
    ["past", "Geçmiş", past, "history", "“Dün ne konuştuk?” diye sorun, bulup söyleyeyim."],
    ["chat", "Serbest sohbet", chat, "chat", "Bağlamasanız da buradayım. Yalnızca sohbetim biraz kısa olur."],
  ]);
  let current = "general";

  async function render(): Promise<void> {
    const tab = TABS.find(([id]) => id === current)!;
    stopPreview();
    for (const b of tabs.children as HTMLCollectionOf<HTMLElement>) {
      const on = b.dataset.tab === current;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    const nodes = await tab[2]();
    if (tab[0] !== current) return;
    panel.replaceChildren(...nodes);
    panel.setAttribute("aria-label", tab[1]);
    $("panel-title").textContent = editing && current === "commands" ? editing.name || t("Yeni mod") : tab[1];
    const line = editing && current === "commands" ? t("Bitince “modu bitir” deyin, her şeyi eski yerine koyarım.") : tab[4];
    if (tip.textContent === line) return;
    tip.textContent = line;
    delete aside.dataset.told;
  }

  // ---- Velmor'un gözü: Ayarlar açıkken buraya geçer, kapanınca yerine döner. Burada da dokununca dinler. ----

  const aside = $("settings-side");
  const tip = $("settings-tip");
  const said = $("said-text");
  let before = "";
  let loans: (() => void)[] = [];
  const borrow = () => {
    before = said.textContent!;
    delete aside.dataset.told;
    aside.append($("status"));
    loans = [lend("said", aside), lend("orb", aside)];
  };
  const giveBack = () => {
    for (const back of loans) back();
    $("camera-note").before($("status"));
  };
  // Velmor bu sırada bir şey söylerse önerinin yerine o yazar.
  new MutationObserver(() => {
    if (!dialog.open || !said.textContent || said.textContent === before) return;
    before = said.textContent;
    aside.dataset.told = "";
  }).observe(said, { childList: true, characterData: true, subtree: true });

  const drawTabs = () => tabs.replaceChildren(...TABS.map(([id, label, , image]) => {
    const b = h("button", { type: "button", role: "tab", "aria-controls": "panel", onclick: () => {
      current = id;
      dialog.dataset.at = "page";
      editing = null;
      panel.scrollTop = 0;
      b.scrollIntoView({ block: "nearest", inline: "nearest" });
      void render();
    } }, icon(image), label);
    b.dataset.tab = id;
    return b;
  }));
  drawTabs();
  onLang(() => {
    drawTabs();
    // Bu bölüm bir kez kurulur; öğretme sürüyorsa bırakılır, çünkü cümleleri eski dildedir.
    teaching.stop();
    teaching = voiceTeaching(store, assistant);
    // Açık değilse açılınca zaten yeni dilde çizilir.
    if (dialog.open) void render();
  });
  // Klavyede ok tuşları bölümler arasında gezer; Tab tuşu doğrudan içeriğe geçer.
  tabs.addEventListener("keydown", (e) => {
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const list = [...tabs.children] as HTMLElement[];
    const next = list[(list.findIndex((b) => b.dataset.tab === current) + move + list.length) % list.length]!;
    next.focus();
    next.click();
  });
  // Dar ekranda bölümler önce liste olarak durur, seçilince bölüm açılır (`data-at`). Geniş ekranda ikisi yan yanadır.
  const narrow = matchMedia("(max-width: 820px)");
  $("settings-note").hidden = desktop;
  const toList = () => {
    dialog.dataset.at = "list";
    editing = null;
    void render();
    tabs.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
  };
  $("back-settings").addEventListener("click", toList);
  // Esc ve telefonun geri hareketi önce listeye döner.
  dialog.addEventListener("cancel", (e) => {
    if (e.target !== dialog || !narrow.matches || dialog.dataset.at === "list") return;
    e.preventDefault();
    toList();
  });
  $("close-settings").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    giveBack();
    stopPreview();
    teaching.stop();
  });

  // Takılan ya da çıkarılan mikrofon ve hoparlör listede hemen görünsün.
  onDevices(() => dialog.open && current === "sound" && !panel.contains(document.activeElement) && void render());

  // Asistan kendi ayarını sesle değiştirirse açık paneli tazele; kullanıcı o sırada yazıyorsa dokunma.
  store.onChange(() => {
    if (dialog.open && !panel.contains(document.activeElement)) void render();
  });

  return {
    async open(tab?: string): Promise<void> {
      current = tab ?? current;
      if (tab || !dialog.open) dialog.dataset.at = tab ? "page" : "list";
      await render();
      if (dialog.open) return;
      borrow();
      dialog.showModal();
      tabs.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
    },
    /** "Sesimi öğren" dendi. */
    async teachVoice(): Promise<void> {
      await this.open("sound");
      teaching.node.scrollIntoView({ block: "center" });
      await teaching.start();
    },
    keyField,
    downloadVoice,
  };
}
