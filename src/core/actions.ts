/** Asistanın açabileceği bağlantı türleri. `file:`, `javascript:` ve benzerleri bilerek yok. */
const SCHEMES = new Set(["https:", "http:", "mailto:", "tel:", "sms:", "spotify:", "whatsapp:", "geo:", "maps:", "steam:"]);

export function safeUrl(input: string): string | null {
  const text = input.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[\w.-]+:\d+(\/|$)/.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (!SCHEMES.has(url.protocol)) return null;
    if (url.protocol.startsWith("http") && (!url.hostname || url.username)) return null;
    // Steam'de yalnızca oyun başlatma; kaldırma/kurma bağlantıları değil.
    if (url.protocol === "steam:" && !/^steam:\/\/(rungameid|run|open)\//i.test(url.href)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export type Volume = { kind: "set" | "change"; amount: number } | { kind: "mute"; mute: boolean };

export function parseVolume(value: string): Volume | null {
  const v = value.trim().toLocaleLowerCase("tr").replace("%", "");
  if (/^(mute|sessiz|kapat|kapalı)$/.test(v)) return { kind: "mute", mute: true };
  if (/^(unmute|aç|açık)$/.test(v)) return { kind: "mute", mute: false };
  const m = /^([+-]?)\s*(\d{1,3})$/.exec(v);
  if (!m) return null;
  const n = Number(m[2]);
  if (n > 100) return null;
  return m[1] ? { kind: "change", amount: m[1] === "-" ? -n : n } : { kind: "set", amount: n };
}
