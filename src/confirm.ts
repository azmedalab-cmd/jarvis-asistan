import { $, h } from "./dom";
import { boxOf, type HomeScene } from "./home-scene";
import type { Box } from "./sahne/velmor";

/** Gözün yanındaki sorunun üstünde (üst çubuk) ve altında en az bu kadar boşluk kalır (px). */
const ROOM = { above: 64, below: 16 };
const middle = ({ x, y, w, h }: Box) => ({ x: x + w / 2, y: y + h / 2 });

/**
 * "Evet" ya da "Vazgeç" ile cevaplanan soru. Ana ekranda kartı yoktur: gözün altında (basık pencerede sağında) yazar,
 * gözbebeğindeki altın halka soru işaretine açılır, noktasından sıçrayan kıvılcım düğmelerin arasına iner (`data-lit`).
 * Düğmeler onu beklemez, basılınca ışık göze döner. Ayrıntısı olan soru (taşınacak dosyalar), sığmayan soru ve başka
 * ekrandaki soru kartındadır.
 */
export function setupConfirm(home: HomeScene): (question: string, lines?: string[]) => Promise<boolean> {
  const card = $<HTMLDialogElement>("confirm");
  const [text, no, yes] = [$("confirm-text"), $("confirm-no"), $("confirm-yes")];
  const list = h("ul", { id: "confirm-lines" });
  text.after(list);
  yes.addEventListener("click", () => card.close("yes"));
  no.addEventListener("click", () => card.close(""));

  /** Soruyu gözün altına koyar; göz orada değilse ya da soru sığmıyorsa kartında bırakır. */
  const seat = (): boolean => {
    const under = list.hidden ? home.under : undefined;
    card.toggleAttribute("data-eye", under !== undefined);
    if (under === undefined) return false;
    card.style.setProperty("--under", `${under}px`);
    const box = boxOf(card)!;
    const fits = box.y >= ROOM.above && box.y + box.h + ROOM.below <= innerHeight;
    card.toggleAttribute("data-eye", fits);
    return fits;
  };
  addEventListener("resize", () => card.open && card.hasAttribute("data-eye") && seat());

  return (question, lines = []) => {
    // Soru büyük, ayrıntısı altında küçük yazar.
    const [, head = question, rest = ""] = /^([^?]+\?)\s+(.+)$/s.exec(question) ?? [];
    text.replaceChildren(head, rest && " ", ...(rest ? [h("small", {}, rest)] : []));
    list.hidden = !lines.length;
    list.replaceChildren(...lines.map((x) => h("li", {}, x)));
    card.returnValue = "";
    delete card.dataset.lit;
    card.showModal();
    const [left, right] = seat() ? [boxOf(no), boxOf(yes)] : [];
    if (left && right) home.ask({ x: (left.x + left.w + right.x) / 2, y: middle(left).y }, () => (card.dataset.lit = ""));
    return new Promise((resolve) => card.addEventListener("close", () => {
      const agreed = card.returnValue === "yes";
      const from = boxOf(yes) ?? right;
      home.answered(agreed, from && middle(from));
      resolve(agreed);
    }, { once: true }));
  };
}
