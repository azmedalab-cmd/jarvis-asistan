import { pastOf, type Line } from "./core/past";
import type { Store } from "./core/store";
import { fold } from "./core/text";
import { h } from "./dom";
import { lang, t } from "./i18n";

/** Bu kadar sessizlikten (ms) sonrası ayrı bir konuşma sayılır (`core/past.ts` ile aynı). */
const PAUSE = 1_800_000;
/** Bir kerede gösterilen konuşma */
const PAGE = 30;
const LOCALE = { tr: "tr-TR", de: "de-DE", en: "en-GB" };

/** Sözler konuşmalara ayrılır; en yenisi önce gelir. */
export function talksOf(lines: readonly Line[]): Line[][] {
  const talks: Line[][] = [];
  for (const line of lines) {
    const talk = talks.at(-1);
    if (talk && line.at - talk.at(-1)!.at < PAUSE) talk.push(line);
    else talks.push([line]);
  }
  return talks.reverse();
}

/** Ayarlar, Geçmiş: önceki konuşmaları bulma, okuma ve silme. Yazılar kullanıcının kendi sözleridir, metin olarak basılır. */
export function pastSettings(store: Store, confirm: (question: string) => Promise<boolean>, redraw: () => void): Node[] {
  const past = pastOf(store);
  const locale = LOCALE[lang()];
  const list = h("div", { className: "talks" });
  const dayName = (at: number) => {
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
    return days === 0 ? t("Bugün") : days === 1 ? t("Dün") : new Date(at).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", ...(days > 300 && { year: "numeric" }) });
  };
  const row = (talk: Line[]) => {
    const asked = talk.find((x) => x.who === "user") ?? talk[0]!;
    const answer = talk.find((x) => x.who === "assistant" && x.at >= asked.at && x !== asked);
    const start = talk[0]!.at;
    return h("details", { className: "talk-row" },
      h("summary", {}, h("time", {}, new Date(start).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })), h("span", {}, h("strong", {}, asked.text), answer && h("span", {}, answer.text))),
      // Başlıktaki soru aşağıda bir daha yazılmaz.
      ...talk.filter((x) => x !== asked).map((x) => h("p", { className: x.who }, x.text)),
      h("div", { className: "row end" }, h("button", { type: "button", className: "danger", onclick: () => {
        const [from, to] = [start, talk.at(-1)!.at];
        past.drop((x) => x.at >= from && x.at <= to);
        redraw();
      } }, t("Bu konuşmayı sil"))));
  };
  const draw = (words = "", most = PAGE) => {
    const key = fold(words).trim();
    const all = talksOf(past.lines).filter((talk) => !key || talk.some((x) => fold(x.text).includes(key)));
    let day = "";
    list.replaceChildren(...all.slice(0, most).flatMap((talk) => {
      const name = dayName(talk[0]!.at);
      const head = name === day ? [] : [h("h3", {}, name)];
      day = name;
      return [...head, row(talk)];
    }));
    if (all.length > most) list.append(h("button", { type: "button", className: "ghost", onclick: () => draw(words, most + PAGE) }, t("Daha eskiler")));
    if (!all.length) list.append(h("p", { className: "hint" }, key ? t("Bu sözün geçtiği bir konuşma yok.") : past.on ? t("Henüz saklanan bir konuşma yok.") : t("Konuşmalar saklanmıyor.")));
  };
  draw();
  const toggle = (key: "on" | "share", label: string, hint: string) => h("label", { className: "check" },
    h("input", { type: "checkbox", checked: past[key], onchange: (e: Event) => past.set({ [key]: (e.target as HTMLInputElement).checked }) }),
    h("span", {}, label, h("span", {}, hint)));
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
      toggle("share", t("Serbest sohbette kullan"), t("Sorunuzla ilgili eski sözler, bağladığınız Groq ya da Claude'a da gönderilir."))),
  ];
}
