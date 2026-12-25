import type { Bridge } from "../electron/preload";
import { h } from "./dom";
import { t } from "./i18n";

/** Ayarlar, Genel: takvimin gizli iCal adresi. Adres kaydedilince bir daha gösterilmez, yalnızca takvimin adı görünür. */
export function calendarField(bridge: Pick<Bridge, "calendarNames" | "calendarAdd" | "calendarRemove">, done: () => void): HTMLElement {
  // Adlar takvimin içinden okunur; internet yavaşken ayarlar beklemesin diye sonradan yazılır.
  const list = h("div", {});
  void bridge.calendarNames().then((names) => list.replaceChildren(...names.map((name, i) => h("div", { className: "row" }, h("span", {}, name),
    h("button", { type: "button", className: "danger", onclick: async () => {
      await bridge.calendarRemove(i);
      done();
    } }, t("Kaldır"))))), () => {});
  const input = h("input", { id: "calendar-address", type: "password", placeholder: "https://calendar.google.com/calendar/ical/…/basic.ics", autocomplete: "off", spellcheck: false });
  const error = h("p", { className: "hint", role: "alert" });
  const button = h("button", { type: "submit" }, t("Ekle"));
  const form = h("form", { className: "row", onsubmit: async (e: Event) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    button.disabled = true;
    button.textContent = t("Deneniyor");
    const problem = await bridge.calendarAdd(input.value).catch(() => t("Takvim eklenemedi."));
    button.disabled = false;
    button.textContent = t("Ekle");
    error.textContent = problem ?? "";
    if (!problem) done();
  } }, input, button);
  return h("div", { className: "field" },
    h("label", { htmlFor: "calendar-address" }, t("Takvim (isteğe bağlı)")),
    list,
    form,
    h("p", { className: "hint" }, t("Google Takvim'de: Ayarlar, takviminizin adı, “iCal biçimindeki gizli adres”. Yalnızca okunur, hiçbir şey yazılmaz; adres bu bilgisayarda şifreli saklanır. “Bugün takvimimde ne var” diye sorabilirsiniz.")),
    error);
}
