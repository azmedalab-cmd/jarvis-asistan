type Child = Node | string | false | null | undefined;

/** Küçük DOM yardımcısı. Metinler her zaman metin olarak eklenir; HTML olarak yorumlanmaz. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k in el && k !== "list") (el as any)[k] = v;
    else if (v !== false && v !== undefined) el.setAttribute(k, String(v));
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** `icons.css` içindeki simgelerden biri; rengini yazıdan alır. */
export const icon = (name: string) => h("span", { className: "icon", style: `--icon: var(--i-${name})` });
