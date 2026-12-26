import { pastOf, type TalkRecord } from "./core/past";
import type { Store } from "./core/store";
import { fold } from "./core/text";
import { h } from "./dom";
import { lang, t } from "./i18n";

/** Bir kerede gösterilen konuşma */
const PAGE = 30;
const LOCALE = { tr: "tr-TR", de: "de-DE", en: "en-GB" };

/** Seçilebilen saklama süreleri, gün; 0 süresizdir. Sesle başka bir süre de söylenebilir. */
const DAYS = [0, 365, 90, 30];

/** Ayarlar, Geçmiş: önceki konuşmaları bulma, okuma ve silme. Yazılar kullanıcının kendi sözleridir, metin olarak basılır. */
export function pastSettings(store: Store, confirm: (question: string) => Promise<boolean>, redraw: () => void): Node[] {
  const past = pastOf(store);
  const locale = LOCALE[lang()];
  const list = h("div", { className: "talks" });
  const dayName = (at: number) => {
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
    return days === 0 ? t("Bugün") : days === 1 ? t("Dün") : new Date(at).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", ...(days > 300 && { year: "numeric" }) });
  };
  const row = (talk: TalkRecord, again: () => void) => {
    // Başlık, konuşulan ilk konudur; altında o söze verilen cevap durur.
    const title = fold(talk.title.replace(/…$/, ""));
    const topic = Math.max(0, talk.lines.findIndex((x) => x.who === "user" && fold(x.text).startsWith(title)));
    const answer = talk.lines.slice(topic).find((x) => x.who === "assistant");
    // Konuşma başlıktaki sözle başlıyorsa o söz aşağıda bir daha yazılmaz.
    const rest = fold(talk.lines[0]!.text) === title ? talk.lines.slice(1) : talk.lines;
    return h("details", { className: "talk-row" },
      h("summary", {}, h("time", {}, new Date(talk.from).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })), h("span", {}, h("strong", {}, talk.title), answer && h("span", {}, answer.text))),
      ...rest.map((x) => h("p", { className: x.who }, x.text)),
      h("div", { className: "row end" }, h("button", { type: "button", className: "danger", onclick: async () => {
        if (!(await confirm(t`“${talk.title}” konuşması silinsin mi? Geri getirilemez.`))) return;
        past.dropTalk(talk.id);
        if (past.lines.length) again();
        else redraw();
      } }, t("Bu konuşmayı sil"))));
  };
  const draw = (words = "", most = PAGE): void => {
    const all = past.talks(lang(), words);
    let day = "";
    list.replaceChildren(...all.slice(0, most).flatMap((talk) => {
      const name = dayName(talk.from);
      const head = name === day ? [] : [h("h3", {}, name)];
      day = name;
      return [...head, row(talk, () => draw(words, most))];
    }));
    if (all.length > most) list.append(h("button", { type: "button", className: "ghost", onclick: () => draw(words, most + PAGE) }, t("Daha eskiler")));
    if (!all.length) list.append(h("p", { className: "hint" }, words.trim() ? t("Bu sözün geçtiği bir konuşma yok.") : past.on ? t("Henüz saklanan bir konuşma yok.") : t("Konuşmalar saklanmıyor.")));
  };
  draw();
  const toggle = (key: "on" | "share", label: string, hint: string) => h("label", { className: "check" },
    h("input", { type: "checkbox", checked: past[key], onchange: (e: Event) => past.set({ [key]: (e.target as HTMLInputElement).checked }) }),
    h("span", {}, label, h("span", {}, hint)));
  const dayText = (n: number) => (n === 0 ? t("Süresiz") : n === 365 ? t("1 yıl") : t`${n} gün`);
  const keep = h("select", { id: "past-days", onchange: async () => {
    const days = Number(keep.value);
    const gone = past.expiring(days);
    if (gone && !(await confirm(t`Bu süreden eski ${gone} söz hemen silinecek ve geri getirilemez. Devam edilsin mi?`))) {
      keep.value = String(past.days);
      return;
    }
    past.set({ days });
    if (gone) redraw();
  } }, ...[...new Set([...DAYS, past.days])].map((n) => h("option", { value: String(n), selected: n === past.days }, dayText(n))));
  return [
    ...(past.lines.length ? [h("div", { className: "row" },
      h("input", { type: "search", placeholder: t("Konuşmalarda ara"), "aria-label": t("Konuşmalarda ara"), oninput: (e: Event) => draw((e.target as HTMLInputElement).value) }),
      h("button", { type: "button", className: "danger", onclick: async () => {
        if (!(await confirm(t("Bütün konuşma geçmişi silinsin mi? Geri getirilemez.")))) return;
        past.drop(() => true);
        redraw();
      } }, t("Hepsini sil")))] : []),
    list,
    h("section", { className: "group" }, h("h3", {}, t("Saklama")),
      toggle("on", t("Konuşmaları sakla"), t("Yalnızca bu cihazda, yazı olarak. Parola ve kart numarası ile ekrandan, panodan ve takvimden okunanlar yazılmaz.")),
      h("div", { className: "field" }, h("label", { htmlFor: "past-days" }, t("Ne kadar saklansın")), keep, h("p", { className: "hint" }, t("Süresi dolan konuşmalar kendiliğinden silinir."))),
      toggle("share", t("Serbest sohbette kullan"), t("Sorunuzla ilgili eski sözler, bağladığınız Groq ya da Claude'a da gönderilir."))),
  ];
}
