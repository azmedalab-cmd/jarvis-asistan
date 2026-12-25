/** `index.html` içindeki Türkçe yazılar: açılışta bir kez toplanır, dil değiştikçe yenilenir. */
import { known, lang, onLang, t } from "./index";

const ATTRIBUTES = ["aria-label", "title", "placeholder"];

export function followPage(root: HTMLElement): void {
  const apply: (() => void)[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node: Node | null = root; node; node = walk.nextNode()) {
    if (node instanceof HTMLElement) {
      for (const name of ATTRIBUTES) {
        const text = node.getAttribute(name);
        const el = node;
        if (text && known(text)) apply.push(() => el.setAttribute(name, t(text)));
      }
    } else if (node instanceof Text) {
      const text = node.data.trim();
      const el = node;
      if (known(text)) apply.push(() => (el.data = t(text)));
    }
  }
  const show = () => {
    document.documentElement.lang = lang();
    for (const fn of apply) fn();
  };
  onLang(show);
  show();
}
