import type { Assistant } from "./assistant";
import { actionOf, FACE_GESTURES, GESTURE_ACTIONS, HAND_GESTURES, MODE, type Gesture } from "./camera/gestures";
import type { Point } from "./camera/hands";
import { calendarField } from "./calendar-settings";
import { $, h, icon } from "./dom";
import { isBrowser } from "./core/apps";
import { DEVICE_CHOICES, DEVICE_LABEL, outputTitle, type SoundOutput } from "./core/devices";
import { cleanRoutine } from "./core/routines";
import { screenTitle } from "./core/screens";
import { lookFields } from "./look-settings";
import { findPlaces } from "./core/world";
import { LANG_PROFILES, newId, type Store } from "./core/store";
import { SCREEN_ACTIONS, STEP_ACTIONS, type Lang, type Routine, type Settings, type Step, type StepAction } from "./core/types";
import type { Platform } from "./platform";
import type { Provider } from "./core/claude";
import { postureSettings } from "./spor/durus-settings";
import { browserSpeechAvailable } from "./voice/listener";
import { onDevices } from "./voice/output";
import { effectOf, systemVoices } from "./voice/speaker";
import { voiceTeaching } from "./voice-teach";
import { loadVoice, voiceDownloaded } from "./voice-setup";

const STEP_LABEL: Record<StepAction, string> = {
  open_app: "Uygulama aç",
  close_app: "Uygulama kapat",
  open_url: "Site aç",
  volume: "Ses düzeyi",
  media: "Müzik / video",
  power_plan: "Güç planı",
  wait: "Bekle (saniye)",
  say: "Jarvis söylesin",
  ...DEVICE_LABEL,
};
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
const STEP_HINT: Partial<Record<StepAction, string>> = {
  open_url: "youtube.com",
  volume: "0-100, +10, -10 ya da kapat",
  wait: "3",
  say: "Söylenecek cümle",
  brightness: "0-100, +10 ya da -10",
};
/** Sabit seçenekli adımlar; uygulama adımları kurulu uygulamaları listeler. */
const STEP_CHOICES: Partial<Record<StepAction, [string, string][]>> = {
  media: [["play_pause", "Oynat ya da duraklat"], ["next", "Sonraki"], ["previous", "Önceki"], ["stop", "Durdur"]],
  power_plan: [["yüksek performans", "Yüksek performans"], ["dengeli", "Dengeli"], ["tasarruf", "Pil tasarrufu"]],
  ...DEVICE_CHOICES,
};
const VOICES: [string, string][] = [
  ["M1", "Erkek 1"], ["M2", "Erkek 2"], ["M3", "Erkek 3"], ["M4", "Erkek 4"], ["M5", "Erkek 5"],
  ["F1", "Kadın 1"], ["F2", "Kadın 2"], ["F3", "Kadın 3"], ["F4", "Kadın 4"], ["F5", "Kadın 5"],
];
const SAMPLE: Record<Lang, (h: string) => string> = {
  tr: (x) => `İyi akşamlar ${x}. Tüm sistemler çalışıyor, emrinize hazırım.`,
  de: (x) => `Guten Abend, ${x}. Alle Systeme laufen einwandfrei. Ich stehe zu Ihren Diensten.`,
  en: (x) => `Good evening, ${x}. All systems are operational, and I am at your service.`,
};

/** Adımın okunur hâli: ["Uygulama aç", "Steam, 2. ekranda"] */
export function stepParts(x: Step): [string, string] {
  if (x.action === "lock") return [STEP_LABEL.lock, ""];
  if (x.action === "wait") return ["Bekle", `${x.value} saniye`];
  const site = x.url ? ` (${x.url.replace(/^https?:\/\/(www\.)?|\/$/g, "")})` : "";
  const on = x.screen ? `, ${x.screen}. ekranda` : "";
  const choice = STEP_CHOICES[x.action]?.find(([v]) => v === x.value)?.[1].toLocaleLowerCase("tr").replace("hdmi", "HDMI");
  const value = choice ?? (x.action === "open_url" ? x.value.replace(/^https?:\/\/(www\.)?|\/$/g, "") : /^\d+$/.test(x.value) ? `%${x.value}` : x.value);
  return [STEP_LABEL[x.action], `${value}${site}${on}`];
}

export function setupSettings(store: Store, assistant: Assistant, platform: Platform, notify: (text: string) => void) {
  const dialog = $<HTMLDialogElement>("settings");
  const panel = $("panel");
  const tabs = $("tabs");
  const s = () => store.state.settings;
  const desktop = platform.kind === "desktop";
  let apps: string[] = [];
  let outputs: SoundOutput[] = [];
  let editing: Routine | null = null;

  const set = (patch: Partial<Settings>) => store.patchSettings(patch);

  const teaching = voiceTeaching(store, assistant);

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
  const check = (key: "handControl" | "webSearch" | "wakeWord" | "speakReplies" | "uiSounds" | "lightMode" | "gameSummary" | "pilot" | "orb" | "greet" | "postureWatch", label: string, hint: string, after?: () => void) =>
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
  const present = (nodes: (Node | false)[]) => nodes.filter((x): x is Node => !!x);
  const group = (title: string, ...nodes: (Node | false)[]) => h("section", { className: "group" }, h("h3", {}, title), ...nodes);
  const failing = (fn: () => Promise<void>) => () => void fn().catch((e) => notify(e instanceof Error ? e.message : String(e)));

  // ---- Genel ----

  async function general(): Promise<Node[]> {
    const provider = await platform.hasKey();
    const claude = provider === "claude";
    const autostart = desktop && (await window.jarvis!.getAutostart());
    return [
      group(s().assistantName,
        h("div", { className: "two" },
          text("assistantName", "Asistanın adı", "Bu adı söyleyince sizi dinler."),
          select("lang", "Dil", Object.entries(LANG_PROFILES).map(([k, p]) => [k, p.label]), "Hem anladığı hem konuştuğu dil.", () => {
            assistant.brain.reset();
            void render();
          })),
        field("Karakter", h("textarea", { rows: 2, value: s().persona, placeholder: "Boş bırakırsanız filmdeki gibi sakin, kibar ve esprili olur.",
          onchange: (e: Event) => set({ persona: (e.target as HTMLTextAreaElement).value.trim() }) }))),
      group("Görünüş", ...lookFields(store)),
      group("Siz",
        h("div", { className: "two" },
          text("userName", "Adınız"),
          text("honorific", "Size hitabı", "Örneğin efendim, patron, Sir.")),
        placeField(),
        desktop && calendarField(window.jarvis!, () => void render())),
      group("Serbest sohbet (isteğe bağlı)",
        keyField(provider, () => void render()),
        // Bu ikisi yalnızca ücretli Claude anahtarıyla işe yarar; anahtar yokken görünüp ücret varmış sanılmasın.
        claude && select("effort", "Düşünme derinliği", [["low", "Hızlı"], ["medium", "Dengeli"], ["high", "Derin"]], "Derin düşünme daha geç cevap verir ve daha çok kredi harcar."),
        claude && check("webSearch", "Claude internette arasın", "Güncel sorularda web'de arar. Claude hesabınızdan 1.000 arama için 10 dolar düşer.", () => assistant.brain.reset())),
      group("Uygulama",
        desktop && h("label", { className: "check" },
          h("input", { type: "checkbox", checked: autostart, onchange: (e: Event) => void window.jarvis!.setAutostart((e.target as HTMLInputElement).checked) }),
          h("span", {}, "Windows ile başlat", h("span", {}, "Bilgisayar açılınca arka planda hazır bekler."))),
        desktop && check("lightMode", "Oyunda hafif çalış", "Oyun ya da tam ekran bir uygulama açıkken kamera ve animasyonlar yavaşlar; bilgisayarın gücü oyuna kalır."),
        desktop && check("gameSummary", "Oyun özeti", "Oyun kapanınca ne kadar oynadığınızı söyler; OBS ile kayıt aldıysanız klasörünü açmayı önerir."),
        desktop && check("orb", "Masaüstünde küre", "Her zaman üstte duran küçük Jarvis: tıklayınca dinler, sürükleyince yer değiştirir, sağ tık pencereyi açar. Oyunda ve tam ekranda gizlenir."),
        desktop && check("pilot", "Pilot", "“Kaydet'e tıkla”, “aşağı kaydır” ya da “arama kutusuna hava yaz” deyince öndeki programı kendi imleciyle kullanır. Göndermeden, silmeden ve satın almadan önce sorar; iki kez Esc durdurur."),
        h("div", { className: "field" },
          h("span", { className: "label" }, "Ayarları taşı"),
          h("div", { className: "row" },
            h("button", { type: "button", className: "ghost", onclick: exportFile }, "Dışa aktar"),
            h("button", { type: "button", className: "ghost", onclick: importFile }, "İçe aktar")),
          h("p", { className: "hint" }, "Ad, modlar ve hafızayı laptop ile telefon arasında taşır. API anahtarı dosyaya yazılmaz."))),
    ];
  }

  /** Konum isteğe bağlıdır; yalnızca hava, güneş saatleri ve yerel haberler için kullanılır. */
  function placeField(): HTMLElement {
    const place = store.state.place;
    const label = "Konum (isteğe bağlı)";
    if (place) {
      return h("div", { className: "field" },
        h("span", { className: "label" }, label),
        h("div", { className: "row" }, h("span", {}, [place.name, place.region].filter(Boolean).join(", ")),
          h("button", { type: "button", className: "danger", onclick: () => {
            store.setPlace(null);
            void render();
          } }, "Kaldır")),
        h("p", { className: "hint" }, `“${s().assistantName}, yarın hava nasıl?”, “gün batımı ne zaman?” ya da “yerel haberler” diye sorabilirsiniz.`));
    }
    const input = h("input", { id: "place", placeholder: "Şehir ya da ilçe", maxLength: 80, autocomplete: "off" });
    const button = h("button", { type: "submit" }, "Bul");
    const results = h("div", { className: "choices", role: "status" });
    const form = h("form", { className: "row", onsubmit: async (e: Event) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      button.disabled = true;
      const found = await findPlaces(input.value, s().lang, (url) => platform.get(url)).catch(() => null);
      button.disabled = false;
      if (!found?.length) return results.replaceChildren(h("p", { className: "hint" }, found ? "Bu adda bir yer bulunamadı." : "Aranamadı. İnternet bağlantısını kontrol edin."));
      results.replaceChildren(...found.map((p) => h("button", { type: "button", className: "ghost", onclick: () => {
        store.setPlace(p);
        void render();
      } }, [p.name, p.region].filter(Boolean).join(", "))));
    } }, input, button);
    return h("div", { className: "field" }, h("label", { htmlFor: "place" }, label), form, results,
      h("p", { className: "hint" }, "Hava durumu, gün doğumu, gün batımı ve yerel haberler için. Yalnızca seçtiğiniz yer Open-Meteo'ya sorulur."));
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
        h("span", { className: "label" }, groq ? "Groq anahtarı" : "Claude API anahtarı"),
        h("div", { className: "row" }, h("span", {}, "Kayıtlı"),
          h("button", { type: "button", className: "danger", onclick: async () => {
            await save("");
            done();
          } }, "Anahtarı sil")),
        groq && h("p", { className: "hint" }, "Ücretsiz sınır dolunca Jarvis kendi bildikleriyle cevap verir, ücret alınmaz. Groq hesabınızı ücretli plana geçirirseniz kullandıkça ödersiniz."));
    }
    const input = h("input", { id: "api-key", type: "password", placeholder: "gsk_… ya da sk-ant-…", autocomplete: "off", spellcheck: false });
    const error = h("p", { className: "hint", role: "alert" });
    const button = h("button", { type: "submit" }, "Kaydet");
    const form = h("form", { className: "row", onsubmit: async (e: Event) => {
      e.preventDefault();
      const key = input.value.trim();
      if (!key) return;
      button.disabled = true;
      button.textContent = "Deneniyor";
      const problem = await save(key).catch((x) => String(x));
      button.disabled = false;
      button.textContent = "Kaydet";
      error.textContent = problem ?? "";
      if (!problem) done();
    } }, input, button);
    return h("div", { className: "field" }, h("label", { htmlFor: "api-key" }, "Kendi anahtarınız"), form, error,
      h("p", { className: "hint" }, "Anahtar olmadan da Jarvis çalışır. Her konuda sohbet isterseniz ikisinden birini girin; yalnızca bu cihazda saklanır."),
      h("p", { className: "hint" }, h("strong", {}, "Groq, ücretsiz kotalı. "), to("https://console.groq.com/keys", "console.groq.com"), " adresinden alınır, kart istemez. Kota dolunca ücret kesilmez, bir süre beklenir. Groq hesabı 18 yaş ister. Sorularınız, Jarvis'e verdiğiniz bilgiler ve hafızası Groq'a (ABD) gider."),
      h("p", { className: "hint" }, h("strong", {}, "Claude, ücretli. "), to("https://platform.claude.com/settings/keys", "platform.claude.com"), " adresinden alınır, kullandıkça ücretlenir. Daha iyi cevap verir ve internette arar."));
  }

  function exportFile(): void {
    const url = URL.createObjectURL(new Blob([store.exportJson()], { type: "application/json" }));
    h("a", { href: url, download: "jarvis-yedek.json" }).click();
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
      throw e instanceof SyntaxError ? new Error("Dosya okunamadı.") : e;
    }
    assistant.brain.reset();
    notify("Ayarlar içe aktarıldı.");
    void render();
  }));

  // ---- Ses ----

  /** Takılı olmayan cihazın adı da görünsün diye adlar bu cihazda saklanır. */
  const NAMES = "jarvis.device-names";
  async function devices(kind: MediaDeviceKind, chosen = ""): Promise<[string, string][]> {
    const all = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
    const named = all.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications");
    const list = named.map((d, i): [string, string] => [d.deviceId, d.label || `Cihaz ${i + 1}`]);
    const names = { ...(JSON.parse(localStorage.getItem(NAMES) ?? "{}") as Record<string, string>), ...Object.fromEntries(named.filter((d) => d.label).map((d) => [d.deviceId, d.label])) };
    localStorage.setItem(NAMES, JSON.stringify(names));
    if (chosen && !list.some(([id]) => id === chosen)) list.push([chosen, `${names[chosen] ?? "Seçtiğiniz cihaz"} (takılı değil)`]);
    return [["", "Windows varsayılanı"], ...list];
  }

  async function sound(): Promise<Node[]> {
    const restart = failing(() => assistant.restartListening());
    const [inputs, outputs] = await Promise.all([devices("audioinput", s().inputDevice), devices("audiooutput", s().outputDevice)]);
    inputs[0]![1] = "Kendiliğinden seç";
    const canPick = s().sttEngine !== "browser";
    const engines: [string, string][] = [
      ...(s().lang === "tr"
        ? [[canPick ? s().sttEngine : "whisper-base", "Cihazda, Türkçeye özel (45 MB)"] as [string, string]]
        : [["whisper-base", "Cihazda, hızlı (80-170 MB)"], ["whisper-small", "Cihazda, daha doğru (250-410 MB)"]] as [string, string][]),
      ...(!desktop && browserSpeechAvailable() ? [["browser", "Tarayıcının ses tanıması"] as [string, string]] : []),
    ];
    const jarvis = s().ttsEngine === "jarvis";
    const ownVoices = systemVoices(s().lang).map((v): [string, string] => [v.name, v.name]);
    return [
      group("Sizi dinlerken",
        h("div", { className: "two" },
          canPick ? select("inputDevice", "Ses girişi", inputs, assistant.micName ? `Şu an: ${assistant.micName}` : undefined, failing(async () => {
            await assistant.restartListening();
            void render();
          }))
            : h("div", { className: "field" }, h("span", { className: "label" }, "Ses girişi"), h("p", { className: "hint" }, "Telefonun mikrofonu kullanılır.")),
          select("sttEngine", "Ses tanıma", engines, "Cihazda çalışan tanımada sesiniz internete gönderilmez.", () => {
            restart();
            void render();
          })),
        assistant.isListening && hearingMeter(),
        check("wakeWord", "Adını söyleyince uyan", `Kapalıyken duyduğu her şeyi komut sayar. Şu an: “${s().assistantName}, …”`),
        range("followUpSeconds", "Cevaptan sonra dinleme", 0, 30, 1, (n) => (n ? `${n} saniye` : "kapalı"), "Bu sürede adını söylemeden konuşmaya devam edebilirsiniz.")),
      ...(canPick ? [group("Sizi tanısın", teaching.node)] : []),
      group("Konuşurken",
        check("speakReplies", "Sesli cevap ver", "Kapalıyken cevaplar yalnızca yazılır."),
        h("div", { className: "two" },
          select("ttsEngine", "Konuşma motoru", [["jarvis", "Jarvis sesi"], ["system", "Cihazın kendi sesi"]], undefined, () => void render()),
          jarvis ? select("voice", "Ses", VOICES)
            : select("systemVoice", "Ses", [["", "Otomatik"], ...ownVoices], ownVoices.length ? undefined : `Bu cihazda ${LANG_PROFILES[s().lang].label} ses kurulu değil.`)),
        jarvis && !assistant.speaker.jarvisReady && downloadVoice(() => void render()),
        h("div", { className: "two" },
          range("speechRate", "Konuşma hızı", 0.7, 1.5, 0.05, (n) => `${n.toFixed(2)}×`),
          range("volume", "Jarvis'in ses düzeyi", 0, 1, 0.05, (n) => `%${Math.round(n * 100)}`)),
        "setSinkId" in HTMLMediaElement.prototype && jarvis
          ? select("outputDevice", "Ses çıkışı", outputs, assistant.speaker.output.missing ? "Takılana kadar Windows'un varsayılanı kullanılır." : undefined)
          : h("div", { className: "field" }, h("span", { className: "label" }, "Ses çıkışı"), h("p", { className: "hint" }, "Cihazın varsayılan hoparlörü kullanılır.")),
        jarvis && effect(),
        h("div", {}, h("button", { type: "button", className: "ghost", onclick: () => {
          assistant.speaker.stop();
          assistant.speaker.speak(SAMPLE[s().lang](s().honorific));
        } }, icon("speaker"), "Sesi dinle"))),
      group("Arayüz sesleri",
        check("uiSounds", "Düğme sesleri", "Düğmeler, pencereler, modlar ve uyarılar kısa sesler çıkarır. Jarvis konuşurken ve sizi dinlerken susar."),
        range("uiVolume", "Düğme seslerinin düzeyi", 0, 1, 0.05, (n) => (n ? `%${Math.round(n * 100)}` : "kapalı"))),
    ];
  }

  /** Sesin tınısı; tek seçimdir ama iki ayrı ayarda durur (`effectOf`). */
  function effect(): HTMLElement {
    const el = h("select", { onchange: () => set({ ultronVoice: el.value === "ultron", ...(el.value !== "ultron" && { jarvisEffect: el.value === "jarvis" }) }) },
      ...[["", "Sade"], ["jarvis", "Jarvis: hafif hoparlör yankısı"], ["ultron", "Ultron: derin ve metalik"]].map(([value, name]) => h("option", { value: value! }, name!)));
    el.value = effectOf(s());
    return field("Sesin tınısı", el, "Denemek için “Sesi dinle”ye basın.");
  }

  /** Mikrofonun sizi duyup duymadığı görülsün; pencere kapanınca durur. */
  function hearingMeter(): HTMLElement {
    const bar = h("progress", { max: 1, value: 0, "aria-label": "Mikrofona gelen ses" });
    let away = 0;
    const timer = setInterval(() => {
      if (bar.isConnected && dialog.open) bar.value = assistant.micLevel;
      else if (++away > 10) clearInterval(timer);
    }, 80);
    return h("div", { className: "field" }, h("span", { className: "label" }, "Duyduğum ses"), bar);
  }

  function downloadVoice(done: () => void): HTMLElement {
    const bar = h("progress", { max: 1, value: 0, hidden: true });
    const note = h("p", { className: "hint", role: "status" }, voiceDownloaded() ? "Jarvis sesi bu cihazda, yüklenmesi gerekiyor." : "Bir kez indirilir (400 MB), sonra internetsiz çalışır.");
    const button = h("button", { type: "button", onclick: async () => {
      button.disabled = true;
      bar.hidden = false;
      try {
        await loadVoice(assistant, (r) => {
          bar.value = r;
          note.textContent = r < 1 ? `İndiriliyor: %${Math.floor(r * 100)}` : "Hazırlanıyor";
        });
        done();
      } catch (e) {
        note.textContent = `İndirilemedi: ${e instanceof Error ? e.message : e}. Tekrar deneyin.`;
        button.disabled = false;
        bar.hidden = true;
      }
    } }, voiceDownloaded() ? "Sesi yükle" : "Jarvis sesini indir");
    return h("div", { className: "field" }, h("div", {}, button), bar, note);
  }

  // ---- Modlar ----

  async function commands(): Promise<Node[]> {
    if (editing) return editor(editing);
    return present([
      h("p", { className: "hint" }, `“${s().assistantName}, oyun modunu etkinleştir” gibi söyleyin ya da yazın. Yeni modu ona sözle de öğretebilirsiniz.`),
      h("div", {}, h("button", { type: "button", onclick: () => {
        editing = { id: newId(), name: "", phrases: [], steps: [{ action: desktop ? "open_app" : "open_url", value: "" }] };
        void render();
      } }, icon("plus"), "Yeni mod")),
      h("div", { className: "list" }, ...store.state.routines.map((r) =>
        h("div", { className: "item" },
          h("div", {}, h("h3", {}, r.name), h("div", { className: "steps" }, ...r.steps.map((x) => h("span", {}, icon(stepIcon(x.action)), describe(x))))),
          h("div", { className: "row" },
            h("button", { type: "button", className: "ghost", "aria-label": `${r.name} düzenle`, onclick: () => {
              editing = structuredClone(r);
              void render();
            } }, "Düzenle"),
            h("button", { type: "button", className: "danger", "aria-label": `${r.name} sil`, onclick: () => {
              store.removeRoutine(r.id);
              void render();
            } }, "Sil"))))),
      !store.state.routines.length && h("p", { className: "hint" }, "Henüz mod yok."),
    ]);
  }

  const describe = (x: Step): string => stepParts(x).filter(Boolean).join(": ");

  async function editor(r: Routine): Promise<Node[]> {
    const screens = desktop ? await assistant.loadScreens() : [];
    if (desktop && !apps.length) apps = await assistant.loadApps();
    if (desktop) outputs = (await platform.setup().catch(() => ({ outputs: [] as SoundOutput[] }))).outputs;
    const name = h("input", { value: r.name, placeholder: "Oyun modu", maxLength: 60 });
    const phrases = h("input", { value: r.phrases.join(", "), placeholder: "oyun zamanı, oynayalım" });
    const steps = h("div", {});
    const error = h("p", { className: "hint", role: "alert" });
    const rows: { action: HTMLSelectElement; value: HTMLInputElement | HTMLSelectElement; more: HTMLElement; screen?: HTMLSelectElement; url?: HTMLInputElement; row: HTMLElement }[] = [];
    const sorted = [...apps].sort((a, b) => a.localeCompare(b, "tr"));
    const allowed = STEP_ACTIONS.filter((a) => desktop || a === "open_url" || a === "wait" || a === "say");

    const addStep = (step: Step) => {
      const action = h("select", { "aria-label": "Ne yapılsın" }, ...allowed.map((a) => h("option", { value: a }, STEP_LABEL[a])));
      action.value = allowed.includes(step.action) ? step.action : allowed[0]!;
      const control = (current: string): HTMLInputElement | HTMLSelectElement => {
        const a = action.value as StepAction;
        const choices = a.endsWith("_app") ? sorted.map((x): [string, string] => [x, x])
          : a === "audio_output" ? outputs.map((o): [string, string] => [outputTitle(o.name), `${outputTitle(o.name)}${o.connected ? "" : " (şu an kapalı)"}`])
          : STEP_CHOICES[a];
        if (!choices) return h("input", { value: current, placeholder: STEP_HINT[a] ?? "", "aria-label": "Değer" });
        // Kaldırılmış ya da adı elle yazılmış uygulama listede yoksa kaybolmasın.
        const known = !current || choices.some(([v]) => v === current);
        const select = h("select", { "aria-label": a.endsWith("_app") ? "Uygulama" : "Değer" },
          h("option", { value: "" }, a.endsWith("_app") ? `Uygulama seçin (${choices.length})` : "Seçin"),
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
          ? h("input", { value: url, placeholder: "Açılacak site: youtube.com", "aria-label": "Tarayıcıda açılacak site (isteğe bağlı)" })
          : undefined;
        entry.screen = undefined;
        const opens = a === "open_app" || a === "open_url";
        if (SCREEN_ACTIONS.includes(a) && (screens.length > 1 || screen)) {
          const known = !screen || screens.some((x) => String(x.number) === screen);
          entry.screen = h("select", { "aria-label": opens ? "Hangi ekranda açılsın" : "Hangi ekran" },
            h("option", { value: "" }, opens ? "Ekran fark etmez" : a === "brightness" ? "Bütün ekranlar" : "Harici monitör"),
            ...(known ? [] : [h("option", { value: screen }, `${screen}. ekran`)]),
            ...screens.map((x) => h("option", { value: String(x.number) }, x.name ? `${x.number}. ekran: ${x.name}` : `${x.number}. ekran`)));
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
      entry.row.append(action, entry.value, h("button", { type: "button", className: "danger", "aria-label": "Adımı sil", onclick: () => {
        rows.splice(rows.indexOf(entry), 1);
        entry.row.remove();
      } }, "Sil"), entry.more);
      rows.push(entry);
      steps.append(entry.row);
    };
    r.steps.forEach(addStep);

    return [
      field("Modun adı", name),
      field("Başka nasıl söylenebilir", phrases, "Virgülle ayırın. İsteğe bağlı."),
      h("div", { className: "field" }, h("span", { className: "label" }, "Yapılacaklar"), steps,
        h("div", {}, h("button", { type: "button", className: "ghost", onclick: () => addStep({ action: allowed[0]!, value: "" }) }, icon("plus"), "Adım ekle"))),
      ...(desktop ? [h("p", { className: "hint" }, "Listede Başlat menüsündeki bütün uygulamalar vardır. Eksik olanı Başlat menüsüne eklerseniz burada da çıkar.")] : []),
      error,
      h("div", { className: "row" },
        h("button", { type: "button", onclick: () => {
          try {
            store.upsertRoutine(cleanRoutine({
              name: name.value,
              phrases: phrases.value.split(","),
              steps: rows.map((x) => ({ action: x.action.value as StepAction, value: x.value.value, screen: x.screen?.value, url: x.url?.value })),
            }, r.id));
            editing = null;
            void render();
          } catch (e) {
            error.textContent = (e as Error).message;
          }
        } }, "Kaydet"),
        h("button", { type: "button", className: "ghost", onclick: () => {
          editing = null;
          void render();
        } }, "Vazgeç")),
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
      h("p", { className: "hint" }, `“${s().assistantName}, 2. ekranımda Discord'u aç” ya da “Chrome'u sol ekrana taşı” diyebilirsiniz. Ekrana ad verirseniz adıyla da olur: “televizyonda YouTube'u aç”.`),
      h("div", {}, h("button", { type: "button", onclick: failing(() => platform.identify(list.map((x) => ({ id: x.id, text: screenTitle(x) })))) }, "Hangisi hangisi, göster")),
      ...list.map((x, i) => {
        const order = h("select", { "aria-label": `${x.number}. ekranın numarası`, onchange: () => {
          const to = Number(order.value) - 1;
          [list[i], list[to]] = [list[to]!, list[i]!];
          save();
        } }, ...list.map((_, n) => h("option", { value: String(n + 1) }, `${n + 1}. ekran`)));
        order.value = String(x.number);
        const name = h("input", { value: x.name, maxLength: 40, placeholder: "Ad verin (isteğe bağlı): Televizyon", "aria-label": `${x.number}. ekranın adı`, onchange: () => {
          x.name = name.value.trim();
          store.setScreens(list);
        } });
        const about = x.connected
          ? [x.label, `${x.width} × ${x.height}`, x.primary && "ana ekran", list.length > 1 && side(x, list)].filter(Boolean).join(", ")
          : [x.label, "bağlı değil"].filter(Boolean).join(", ");
        return h("div", { className: "item screen" },
          h("div", { className: "row" }, order, name,
            !x.connected && h("button", { type: "button", className: "danger", "aria-label": `${x.number}. ekranı sil`, onclick: () => {
              list.splice(i, 1);
              save();
            } }, "Sil")),
          h("p", {}, about));
      }),
      ...(list.length ? [] : [h("p", { className: "hint" }, "Ekran bilgisi okunamadı.")]),
    ];
  }

  /** Ekranın Windows'taki yeri; kullanıcı hangisi olduğunu tanısın. */
  function side(x: { x: number; connected: boolean }, list: { x: number; connected: boolean }[]): string {
    const at = list.filter((o) => o.connected).map((o) => o.x);
    return at.length < 2 || new Set(at).size < 2 ? "" : x.x === Math.min(...at) ? "solda" : x.x === Math.max(...at) ? "sağda" : "ortada";
  }

  // ---- Kamera ----

  let stopPreview = () => {};
  async function cameraTab(): Promise<Node[]> {
    const camera = assistant.camera!;
    const [cameras, screens] = await Promise.all([devices("videoinput"), assistant.loadScreens()]);
    stopPreview();
    const video = h("video", { muted: true, autoplay: true, playsInline: true, className: "preview", "aria-label": "Kameranın gördüğü" });
    const dots = h("canvas", { width: 320, height: 240, "aria-hidden": "true" });
    const seen = h("div", { className: "seen" }, video, dots);
    const button = h("button", { type: "button", onclick: () => {
      if (camera.wanted) return camera.close();
      void camera.act("on").then((r) => !r.ok && (note.textContent = r.message));
    } });
    const note = h("p", { className: "hint", role: "status" });
    const show = () => {
      button.textContent = camera.wanted ? "Kamerayı kapat" : "Kamerayı aç";
      note.textContent = camera.text || "Kamera kapalı. İlk açılışta tanıma dosyaları bir kez indirilir (19 MB).";
      seen.hidden = !camera.stream;
      if (video.srcObject !== (camera.stream ?? null)) video.srcObject = camera.stream ?? null;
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
    const works: [string, string][] = [["", "Hiçbir şey"], ...GESTURE_ACTIONS.map(([id, label]): [string, string] => [id, label]), ...modes.map((m): [string, string] => [MODE + m.id, `Mod: ${m.name}`])];
    const choose = (id: Gesture, label: string, hint?: string) => {
      const now = actionOf(s(), id);
      // Silinen modun hareketi boşa düşer; listede görünmeyen bir seçim kalmasın.
      const el = h("select", { onchange: () => set({ gestures: { ...s().gestures, [id]: el.value } }) }, ...works.map(([value, name]) => h("option", { value }, name)));
      el.value = works.some(([value]) => value === now) ? now : "";
      return field(label, el, hint);
    };
    // Seçilen kamera takılı değilse listede yoktur; kutu boş görünmesin.
    const gone: [string, string][] = s().cameraDevice && !cameras.some(([id]) => id === s().cameraDevice) ? [[s().cameraDevice, "Seçtiğiniz kamera (şu an bağlı değil)"]] : [];
    const posture = postureSettings(store, camera);
    const move = (what: string, does: string) => h("li", {}, h("b", {}, what), `: ${does}`);
    return [
      h("p", { className: "hint" }, "Kamera siz açana kadar kapalıdır. Görüntü yalnızca bu bilgisayarda işlenir, kaydedilmez ve hiçbir yere gönderilmez."),
      h("div", {}, button), note, seen,
      h("label", { className: "check" },
        h("input", { type: "checkbox", checked: camera.practice, onchange: (e: Event) => camera.practise((e.target as HTMLInputElement).checked) }),
        h("span", {}, "Yalnızca dene", h("span", {}, "Hareketleriniz yukarıda yazılır ama hiçbir şey yapılmaz. Siz kapatana kadar sürer."))),
      select("cameraDevice", "Hangi kamera", [["", "Kendiliğinden seç (önce takılı kamera)"], ...cameras.slice(1), ...gone], undefined, () => void camera.plugged()),
      check("handControl", "Elimle yönet", "Eliniz klavyede ya da faredeyken hiçbir şey yapmaz; ikisini bıraktıktan 1,5 saniye sonra başlar."),
      ...(screens.length > 1 ? [select("handScreen", "Elim hangi ekranı yönetsin", [["", "Windows'un ana ekranı"], ...screens.map((x): [string, string] => [String(x.number), x.name ? `${x.number}. ekran: ${x.name}` : `${x.number}. ekran`])])] : []),
      h("div", { className: "field" }, h("span", { className: "label" }, "İmleç ve ses"),
        h("ul", { className: "moves" },
          move("İşaret parmağı", "imleci gezdirir; eliniz yavaşken imleç de yavaşlar, küçük düğmelere böyle yanaşın"),
          move("İşaret ve başparmağı birleştirmek", "tıklar; iki kez yaparsanız çift tıklar, birleşik tutarsanız sürükler. Parmağınızı biraz açmak bırakır"),
          move("İşaret parmağı açıkken orta ve başparmağı birleştirmek", "sağ tıklar"),
          move("İki parmak (işaret ve orta)", "yukarı ya da aşağı kaydırır"),
          move("Üç parmak (işaret, orta ve yüzük ya da serçe)", "eliniz yükselince sesi açar, alçalınca kısar"),
          move("İki açık el", "aralarını açmak yakınlaştırır, kapatmak uzaklaştırır"),
          move("Yumruk", "hiçbir şey yapmaz; eliniz dinlenir"))),
      group("Hareketlerin işi",
        h("p", { className: "hint" }, "Her harekete istediğiniz işi ya da kendi modunuzu bağlayın. Jarvis konuşurken açık el onu susturur, soru sorduğunda başparmak “evet” demektir."),
        h("div", { className: "two" }, ...HAND_GESTURES.map((g) => choose(g.id, g.name, `${g.how.charAt(0).toLocaleUpperCase("tr")}${g.how.slice(1)}.`)))),
      group("Mimiklerin işi",
        h("p", { className: "hint" }, "Mimiğinizi yarım saniye tutunca yapılır. İsterseniz boş bırakın; Jarvis soru sorduğunda başınızı sallayarak da cevap verebilirsiniz."),
        h("div", { className: "two" }, ...FACE_GESTURES.map((g) => choose(g.id, g.name)))),
      select("awayAction", "Masadan kalkınca", [["", "Hiçbir şey yapma"], ["screens", "Ekranları kapat, dönünce aç"], ["lock", "Bilgisayarı kilitle"]], "Kamera açıkken bir dakika boyunca yüzünüz, hareket, klavye ve fare hiç yoksa kalktığınız anlaşılır."),
      range("awayMinutes", "Ne kadar sonra yapılsın", 1, 60, 1, (n) => `${n} dakika`),
      check("greet", "Masaya gelince karşıla", "Kamera açıkken döndüğünüzü görünce selam verir ve son kullandığınız modu önerir. Modu siz “evet” demeden açmaz."),
      group("Duruş",
        check("postureWatch", "Uzun süre kambur oturunca uyar", "Kamera zaten açıkken yaklaşık 10 saniyede bir bakar; en çok yarım saatte bir, kibarca söyler. Kısa eğilmeleri saymaz, oyunda ve tam ekranda susar.",
          () => s().postureWatch && !store.state.spor.upright && void posture.sample()),
        posture.node),
      h("p", { className: "hint" }, `“${s().assistantName}, nasıl görünüyorum?”, “odayı tara”, “odaya göz kulak ol” ve “el hareketlerini say” da diyebilirsiniz.`),
    ];
  }

  /** Elin noktalarını önizlemenin üstüne çizer; kullanıcı elinin görülüp görülmediğini anlasın. */
  function drawHands(canvas: HTMLCanvasElement, hands: Point[][], aspect: number): void {
    const g = canvas.getContext("2d")!;
    const { width, height } = canvas;
    g.clearRect(0, 0, width, height);
    g.strokeStyle = g.fillStyle = getComputedStyle(canvas).color;
    g.lineWidth = 2;
    // Önizleme görüntünün yanlarını kırpar (object-fit: cover).
    const wide = (aspect * height) / width;
    const at = (p: Point): [number, number] => [((p.x - 0.5) * Math.max(1, wide) + 0.5) * width, ((p.y - 0.5) * Math.max(1, 1 / wide) + 0.5) * height];
    for (const hand of hands) {
      for (const line of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]) {
        g.beginPath();
        line.forEach((i, n) => (n ? g.lineTo(...at(hand[i]!)) : g.moveTo(...at(hand[i]!))));
        g.stroke();
      }
    }
  }

  // ---- Hakkımda: kullanıcının yazdıkları ve konuşurken öğrenilenler ----

  async function memory(): Promise<Node[]> {
    const input = h("input", { placeholder: "Örneğin: Kahvemi şekersiz içerim", maxLength: 300, "aria-label": "Yeni bilgi" });
    return [
      field("Sizin hakkınızda bilmesi gerekenler", h("textarea", { rows: 6, value: s().about, maxLength: 2000,
        placeholder: "Örneğin:\nAdım Deniz, 17 yaşındayım.\nAnnemin doğum günü 5 Mart.\nEn sevdiğim oyun Minecraft.",
        onchange: (e: Event) => set({ about: (e.target as HTMLTextAreaElement).value.trim() }) }),
        "Her bilgiyi ayrı satıra yazın; “annemin doğum günü ne zaman?” diye sorabilirsiniz. Şifre ya da kart bilgisi yazmayın."),
      group("Konuşurken öğrendikleri",
        h("p", { className: "hint" }, "Konuşurken öğrendiği kalıcı bilgiler. “Bunu hatırla” diyerek de ekletebilirsiniz."),
        h("form", { className: "row", onsubmit: (e: Event) => {
          e.preventDefault();
          store.remember(input.value);
          assistant.brain.reset();
          void render();
        } }, input, h("button", { type: "submit" }, "Ekle")),
        h("div", { className: "list" }, ...store.state.memory.map((m) =>
          h("div", { className: "item" }, h("p", {}, m.text),
            h("button", { type: "button", className: "danger", "aria-label": `Sil: ${m.text}`, onclick: () => {
              store.forget(m.id);
              assistant.brain.reset();
              void render();
            } }, "Sil")))),
        !store.state.memory.length && h("p", { className: "hint" }, "Henüz bir şey öğrenmedi.")),
      group("Yanlış duyduklarının doğrusu",
        h("p", { className: "hint" }, "Jarvis yanlış duyarsa “Hayır, Spotify dedim” deyin; bir dahaki sefere kendisi düzeltir."),
        h("div", { className: "list" }, ...store.state.fixes.toReversed().map((f) =>
          h("div", { className: "item" }, h("p", {}, `“${f.heard}” duyunca: ${f.meant}`, ...(f.sure ? [] : [h("span", { className: "hint" }, " (önce sorar)")])),
            h("button", { type: "button", className: "danger", "aria-label": `Düzeltmeyi sil: ${f.heard}`, onclick: () => {
              store.unlearn(f.heard);
              void render();
            } }, "Sil")))),
        !store.state.fixes.length && h("p", { className: "hint" }, "Henüz bir düzeltme yok.")),
    ];
  }

  // ---- Sekmeler ----

  const TABS: [string, string, () => Promise<Node[]>, string][] = [
    ["general", "Genel", general, "settings"],
    ["sound", "Ses", sound, "speaker"],
    ["commands", "Modlar", commands, "modes"],
    ...(desktop ? [["screens", "Ekranlar", screensTab, "screen"], ["camera", "Kamera", cameraTab, "camera"]] as [string, string, () => Promise<Node[]>, string][] : []),
    ["memory", "Hakkımda", memory, "user"],
  ];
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
    $("panel-title").textContent = tab[1];
  }

  tabs.append(...TABS.map(([id, label, , image]) => {
    const b = h("button", { type: "button", role: "tab", "aria-controls": "panel", onclick: () => {
      current = id;
      editing = null;
      panel.scrollTop = 0;
      b.scrollIntoView({ block: "nearest", inline: "nearest" });
      void render();
    } }, icon(image), label);
    b.dataset.tab = id;
    return b;
  }));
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
  $("close-settings").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    stopPreview();
    teaching.stop();
  });
  dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());

  // Takılan ya da çıkarılan mikrofon ve hoparlör listede hemen görünsün.
  onDevices(() => dialog.open && current === "sound" && !panel.contains(document.activeElement) && void render());

  // Asistan kendi ayarını sesle değiştirirse açık paneli tazele; kullanıcı o sırada yazıyorsa dokunma.
  store.onChange(() => {
    if (dialog.open && !panel.contains(document.activeElement)) void render();
  });

  return {
    async open(tab = current): Promise<void> {
      current = tab;
      await render();
      if (dialog.open) return;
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
