import { ABOUT, mannerOf, NAMES, PERSONAS, setManner, type Dials } from "./core/persona";
import type { Store } from "./core/store";
import { h } from "./dom";
import { lang, t } from "./i18n";

/** Ayarlar, Kişilik: beş kişilik, üç kaydırıcı ve moda özel seçimler. Kişiliğin kendisi `core/persona.ts` içindedir. */
export function personaSettings(store: Store, redraw: () => void): Node[] {
  const manner = mannerOf(store);
  const dials: Partial<Record<keyof Dials, HTMLInputElement>> = {};
  const dial = (key: keyof Dials, name: string, least: string, most: string) => {
    const id = `dial-${key}`;
    return h("div", { className: "field" }, h("label", { htmlFor: id }, name),
      (dials[key] = h("input", { id, type: "range", min: 0, max: 100, step: 5, value: String(manner[key]), onchange: (e: Event) => setManner(store, { [key]: Number((e.target as HTMLInputElement).value) }) })),
      h("p", { className: "ends", "aria-hidden": "true" }, h("span", {}, least), h("span", {}, most)));
  };
  const own = Object.entries(manner.modes).flatMap(([id, persona]) => {
    const mode = store.state.routines.find((r) => r.id === id);
    return mode ? [{ id, mode: mode.name, persona }] : [];
  });
  return [
    h("fieldset", { className: "people" }, h("legend", { className: "sr" }, t("Kişilik")),
      ...PERSONAS.map((p) => h("label", {},
        h("input", { type: "radio", name: "persona", value: p, checked: manner.persona === p, onchange: () => {
          // Kaydırıcılar seçilen kişiliğin ayarına gelir; ekran yeniden çizilmez ki klavyedeki yer kaybolmasın.
          const now = setManner(store, { persona: p });
          for (const key of ["joke", "formal", "chatty"] as const) dials[key]!.value = String(now[key]);
        } }),
        h("span", {}, h("strong", {}, NAMES[p][lang()]), h("span", {}, ABOUT[p][lang()]))))),
    h("section", { className: "group" }, h("h3", {}, t("İnce ayar")),
      h("div", { className: "three dials" }, dial("joke", t("Şaka"), t("Hiç"), t("Bol")), dial("formal", t("Resmiyet"), t("Samimi"), t("Resmî")), dial("chatty", t("Konuşkanlık"), t("Kısa"), t("Ayrıntılı")))),
    ...(own.length ? [h("section", { className: "group" }, h("h3", {}, t("Moda özel kişilik")),
      h("div", { className: "list" }, ...own.map((x) => h("div", { className: "item" }, h("p", {}, `${x.mode}: ${NAMES[x.persona][lang()]}`),
        h("button", { type: "button", className: "danger", "aria-label": t`Sil: ${x.mode}`, onclick: () => {
          const { [x.id]: _, ...modes } = mannerOf(store).modes;
          setManner(store, { modes });
          redraw();
        } }, t("Sil"))))))] : []),
  ];
}
