import type { Assistant } from "./assistant";
import type { Store } from "./core/store";
import { h, icon } from "./dom";
import { Lesson } from "./voice/who";
import { t } from "./i18n";

/** Bu kadar süre hiçbir şey okunmazsa öğrenme kendiliğinden biter; mikrofon boşuna açık kalmasın (ms). */
const QUIET_MS = 60_000;

/**
 * Ayarlar, Ses: "Yalnızca bana cevap ver" ve sesin öğretilmesi. Her cümlenin bir halkası vardır; okurken sesle birlikte büyür,
 * bitince dolar. Parça bir kez kurulur, Ayarlar yeniden çizilse de sürer.
 */
export function voiceTeaching(store: Store, assistant: Assistant): { node: HTMLElement; start(): Promise<void>; stop(): void } {
  const { state } = store;
  const box = h("input", { type: "checkbox", onchange: () => {
    if (box.checked && !store.state.voice) {
      box.checked = false;
      return void start();
    }
    store.patchSettings({ onlyMe: box.checked });
  } });
  const line = h("p", { className: "line" });
  const rings = h("div", { className: "rings", "aria-hidden": "true" }, ...[0, 1, 2].map(() => h("span", {}, icon("check"))));
  const stage = h("div", { className: "teach-stage", hidden: true }, rings, line);
  const note = h("p", { className: "hint", role: "status" });
  const button = h("button", { type: "button", className: "ghost", onclick: () => (lesson ? stop() : void start()) });
  const forget = h("button", { type: "button", className: "danger", onclick: () => {
    store.setVoice(null);
    note.textContent = t("Sesinizin izi silindi. Herkese cevap veririm.");
    show();
  } }, t("Sesimi unut"));
  const node = h("div", { className: "teach" },
    h("label", { className: "check" }, box, h("span", {}, t("Yalnızca bana cevap ver"), h("span", {}, t("Televizyona ve başkalarına cevap vermez. Emin olamadığında yine cevap verir. Sesinizin izi bu bilgisayardan çıkmaz, yedeğe yazılmaz.")))),
    stage, note, h("div", { className: "row" }, button, forget));

  let lesson: Lesson | undefined;
  let busy = false;
  let given = false;
  let wasOff = false;
  let meter = 0;
  let quiet: ReturnType<typeof setTimeout> | undefined;

  function show(): void {
    const known = store.state.voice !== null;
    box.checked = known && store.state.settings.onlyMe;
    button.textContent = lesson ? t("Vazgeç") : known ? t("Sesimi yeniden öğret") : t("Sesimi öğret");
    forget.hidden = !known || !!lesson;
    stage.hidden = !lesson;
    if (!lesson) return;
    line.textContent = lesson.lines[lesson.step] ?? "";
    [...rings.children].forEach((ring, i) => ((ring as HTMLElement).dataset.state = i < lesson!.step ? "done" : i === lesson!.step ? "now" : ""));
  }

  /** Halka sesle büyür; yalnızca öğrenirken ve görünürken çalışır. */
  function beat(): void {
    if (!lesson) return;
    rings.style.setProperty("--level", String(Math.min(1, assistant.micLevel * 1.4)));
    meter = requestAnimationFrame(beat);
  }

  async function start(): Promise<void> {
    if (busy || lesson) return;
    if (store.state.settings.sttEngine === "browser") return void (note.textContent = t("Bunun için ses tanıma “Cihazda” olmalı."));
    busy = true;
    given = false;
    wasOff = !assistant.isListening;
    note.textContent = t("Hazırlanıyor.");
    try {
      assistant.speaker.stop();
      await assistant.startListening();
      await assistant.whisper.loadWho((r) => (note.textContent = r < 1 ? t`Bir kez indiriliyor (27 MB): %${Math.floor(r * 100)}` : t("Hazırlanıyor.")));
      // Hazırlanırken pencere kapatıldıysa söylenenler ders sayılmasın.
      if (given) return void (wasOff && assistant.stopListening());
      lesson = new Lesson(store.state.settings.lang);
      assistant.lesson = (text, heard) => {
        const problem = lesson!.add(text, heard);
        note.textContent = problem ? t(problem) : (lesson!.step < 3 ? t("Güzel. Şimdi bunu okuyun.") : "");
        wait();
        if (lesson!.step < 3) return show();
        store.setVoice(lesson!.result);
        stop();
        note.textContent = t("Sesinizi öğrendim. Artık yalnızca size cevap veririm.");
      };
      assistant.whisper.send({ type: "patient", on: true });
      note.textContent = t("Cümleyi her zamanki sesinizle okuyun.");
      wait();
      beat();
    } catch (e) {
      if (wasOff) assistant.stopListening();
      note.textContent = t`Olmadı: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
      show();
    }
  }

  function wait(): void {
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      stop();
      note.textContent = t("Bir şey duymadım, bıraktım. İstediğinizde yeniden başlayabilirsiniz.");
    }, QUIET_MS);
  }

  function stop(): void {
    given = true;
    if (!lesson) return;
    lesson = assistant.lesson = undefined;
    assistant.whisper.send({ type: "patient", on: false });
    clearTimeout(quiet);
    cancelAnimationFrame(meter);
    note.textContent = "";
    // Mikrofonu yalnızca öğrenmek için açtıysa kapatır.
    if (wasOff) assistant.stopListening();
    show();
  }

  store.onChange(show);
  note.textContent = state.voice ? t("Sesinizi biliyorum.") : t("Üç kısa cümle okursunuz. İlk seferinde 27 MB indirilir.");
  show();
  return { node, start, stop };
}
