import { clipboard } from "electron";
import type { Copied } from "../src/core/clip";

const RAW = (name: string) => `electron application/osclipboard;format="${name}"`;
/** Parola yöneticilerinin ve gizli sekmelerin koyduğu işaretler */
const HIDDEN = ["ExcludeClipboardContentFromMonitorProcessing", "Clipboard Viewer Ignore", "CanIncludeInClipboardHistory"];

/** Panodaki yazı; yalnızca kullanıcı isteyince çağrılır. */
export async function copied(): Promise<Copied> {
  const has = (type: string) => clipboard.has(type).catch(() => false);
  if ((await Promise.all(HIDDEN.map((x) => has(RAW(x))))).some(Boolean)) return { kind: "secret" };
  const text = (await clipboard.readText().catch(() => "")).trim();
  if (text) return { kind: "text", text: text.slice(0, 200_000) };
  if (await has(RAW("FileNameW"))) return { kind: "files" };
  return { kind: (await has("image/png")) ? "image" : "empty" };
}
export const clearCopied = (): void => clipboard.clear();
