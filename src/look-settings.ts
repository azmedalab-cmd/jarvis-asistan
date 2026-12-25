import type { Store } from "./core/store";
import type { Settings } from "./core/types";
import { h } from "./dom";
import { Ultron, ULTRON_COLORS } from "./ultron";
import { t, translated } from "./i18n";

/** Yüzen küre ve Pilot'un imleci de aynı renkte olsun diye saklanır; onların sayfaları ayarı okuyamaz. */
const COLOR_KEY = "jarvis.renk";

/** Seçilen görünüşün rengini bütün arayüze verir. Her zamanki görünüşte hiçbir şey değişmez. */
export function applySkin({ look, ultronColor }: Settings): void {
  const { style, dataset } = document.body;
  if (look === "reactor") {
    style.removeProperty("--arc");
    delete dataset.look;
    return localStorage.removeItem(COLOR_KEY);
  }
  const color = `rgb(${ULTRON_COLORS[ultronColor].rgb.join(" ")})`;
  style.setProperty("--arc", color);
  dataset.look = look;
  localStorage.setItem(COLOR_KEY, color);
}

const LOOKS: [Settings["look"], string][] = translated([["reactor", "Reaktör"], ["sphere", "Ultron küresi"], ["face", "Ultron'un yüzü"]]);
const PREVIEW = 220;

/** Görünüş seçimi: üç resimli seçenek; Ultron seçiliyse yedi renk. Seçilen hemen uygulanır. */
export function lookFields(store: Store): HTMLElement[] {
  const s = () => store.state.settings;
  const pictures = new Map<Settings["look"], HTMLCanvasElement>();
  const paint = () => {
    for (const [look, canvas] of pictures) {
      if (look === "reactor") continue;
      const g = canvas.getContext("2d")!;
      const ultron = new Ultron(look, s().ultronColor);
      for (let i = 0; i < 30; i++) ultron.step("waiting", 0, false, 0.05);
      g.clearRect(0, 0, PREVIEW, PREVIEW);
      ultron.draw(g, PREVIEW);
    }
  };
  /** Klavyede ok tuşları da çalışsın diye tek seçimlik kutulardır. */
  const radio = (name: string, value: string, checked: boolean, pick: () => void) =>
    h("input", { type: "radio", className: "sr", name, value, checked, onchange: pick });

  const colors = h("fieldset", { className: "field colors", hidden: s().look === "reactor" }, h("legend", {}, t("Rengi")),
    h("div", {}, ...Object.entries(ULTRON_COLORS).map(([id, { label, rgb }]) =>
      h("label", { title: label, style: `--c: rgb(${rgb.join(" ")})` },
        radio("ultron-color", id, s().ultronColor === id, () => {
          store.patchSettings({ ultronColor: id as Settings["ultronColor"] });
          paint();
        }), h("i", {}), h("span", {}, label)))));
  const looks = h("fieldset", { className: "field looks" }, h("legend", { className: "sr" }, t("Görünüş")),
    h("div", {}, ...LOOKS.map(([id, label]) => {
      const canvas = h("canvas", { width: PREVIEW, height: PREVIEW, "aria-hidden": "true" });
      if (id !== "reactor") pictures.set(id, canvas);
      return h("label", {}, radio("look", id, s().look === id, () => {
        store.patchSettings({ look: id });
        colors.hidden = id === "reactor";
      }), id === "reactor" ? h("img", { src: "./icons/icon-192.png", alt: "" }) : canvas, h("span", {}, label));
    })));
  paint();
  return [looks, colors];
}
