import type { Store } from "./core/store";
import type { Settings } from "./core/types";
import { applyCursor } from "./cursor";
import { h } from "./dom";
import { ULTRON_COLORS } from "./ultron";
import { figureOf, type Skin } from "./velmor";
import { t, translated } from "./i18n";

/** Pilot'un imleci de aynı renkte olsun diye saklanır; sayfası ayarı okuyamaz. Velmor'un rengi oradadır, boş kalır. */
const COLOR_KEY = "jarvis.renk";
const REACTOR = "rgb(111 216 247)";

const ultronLook = (look: Settings["look"]): boolean => look === "sphere" || look === "face";

/** Seçilen görünüşün ışık rengi; reaktörünki biçim dosyalarındadır. */
export const colorOf = ({ look, ultronColor }: Skin): string => (look === "reactor" ? "" : look === "velmor" ? "rgb(185 164 245)" : `rgb(${ULTRON_COLORS[ultronColor].rgb.join(" ")})`);

/** Seçilen görünüşü bütün arayüze verir. Renkler `styles.css` içindedir; yalnızca Ultron'unki ayardan gelir. */
export function applySkin(settings: Settings): void {
  const { style, dataset } = document.body;
  const color = colorOf(settings);
  dataset.look = settings.look;
  applyCursor(settings.look === "velmor" ? undefined : color || "rgb(111 216 247)");
  dataset.picture = settings.cameraPicture ? "on" : "off";
  if (ultronLook(settings.look)) style.setProperty("--arc", color);
  else style.removeProperty("--arc");
  if (settings.look === "velmor") localStorage.removeItem(COLOR_KEY);
  else localStorage.setItem(COLOR_KEY, color || REACTOR);
}

const LOOKS: [Settings["look"], string][] = translated([["velmor", "Velmor'un gözü"], ["reactor", "Reaktör"], ["sphere", "Ultron küresi"], ["face", "Ultron'un yüzü"]]);
const PREVIEW = 220;

/** Görünüş seçimi: dört resimli seçenek; Ultron seçiliyse yedi renk. Seçilen hemen uygulanır. */
export function lookFields(store: Store): HTMLElement[] {
  const s = () => store.state.settings;
  const pictures = new Map<Settings["look"], HTMLCanvasElement>();
  const paint = () => {
    for (const [look, canvas] of pictures) {
      if (look === "reactor") continue;
      const g = canvas.getContext("2d")!;
      const figure = figureOf({ look, ultronColor: s().ultronColor })!;
      for (let i = 0; i < 30; i++) figure.step("waiting", 0, false, 0.05);
      g.clearRect(0, 0, PREVIEW, PREVIEW);
      figure.draw(g, PREVIEW, PREVIEW);
    }
  };
  /** Klavyede ok tuşları da çalışsın diye tek seçimlik kutulardır. */
  const radio = (name: string, value: string, checked: boolean, pick: () => void) =>
    h("input", { type: "radio", className: "sr", name, value, checked, onchange: pick });

  const colors = h("fieldset", { className: "field colors", hidden: !ultronLook(s().look) }, h("legend", {}, t("Rengi")),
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
        colors.hidden = !ultronLook(id);
      }), id === "reactor" ? h("img", { src: "./reaktor.png", alt: "" }) : canvas, h("span", {}, label));
    })));
  paint();
  return [looks, colors];
}
