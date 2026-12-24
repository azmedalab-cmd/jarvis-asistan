import Anthropic from "@anthropic-ai/sdk";
import { safeUrl } from "../core/actions";
import { ClaudeError, keyProblem, streamMessage } from "../core/claude";
import type { Platform } from "./index";

const KEY = "jarvis.key";

/** Tarayıcı, dokunma olmadan yeni pencereyi engelleyebilir; o zaman ekranda bir düğme gösterilir. */
export const pendingLink = new EventTarget();

export function webPlatform(): Platform {
  return {
    kind: "web",
    hasKey: async () => !!localStorage.getItem(KEY),
    async setKey(key) {
      if (!key) {
        localStorage.removeItem(KEY);
        return null;
      }
      const problem = await keyProblem(new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }));
      if (!problem) localStorage.setItem(KEY, key);
      return problem;
    },
    async stream(params, onText, signal) {
      const apiKey = localStorage.getItem(KEY);
      if (!apiKey) throw new ClaudeError("auth", "Önce Claude API anahtarını girin.");
      // Anahtar kullanıcının kendi anahtarıdır ve yalnızca kendi cihazında durur.
      return streamMessage(new Anthropic({ apiKey, dangerouslyAllowBrowser: true }), params, onText, signal);
    },
    async act(action) {
      if (action.type !== "open_url") return { ok: false, message: "Bu işlem telefonda yapılamıyor; masaüstü uygulaması gerekir." };
      const url = safeUrl(action.url);
      if (!url) return { ok: false, message: "Bu bağlantı türü açılamaz." };
      const opened = window.open(url, "_blank");
      if (opened) {
        opened.opener = null;
        return { ok: true, message: `Bağlantı açıldı: ${url}` };
      }
      pendingLink.dispatchEvent(new CustomEvent("link", { detail: url }));
      return { ok: true, message: "Bağlantı ekranda düğme olarak gösterildi; kullanıcının dokunması gerekiyor." };
    },
    appNames: async () => [],
    setup: async () => ({ outputs: [], light: false }),
    async get(url) {
      const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
      if (!res.ok) throw new Error(`Kaynak cevap vermedi (${res.status}).`);
      return res.text();
    },
    displays: async () => [],
    identify: async () => {},
    watchPc: () => () => {},
    show: async () => {},
  };
}
