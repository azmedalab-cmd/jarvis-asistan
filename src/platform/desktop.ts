import type { Bridge } from "../../electron/preload";
import { ClaudeError } from "../core/claude";
import type { InstalledApp } from "../core/types";
import type { Platform } from "./index";

export function desktopPlatform(bridge: Bridge): Platform {
  const listeners = new Map<string, (delta: string) => void>();
  bridge.onText((id, delta) => listeners.get(id)?.(delta));

  return {
    kind: "desktop",
    hasKey: bridge.hasKey,
    setKey: bridge.setKey,
    act: bridge.act,
    setup: bridge.setup,
    show: bridge.show,
    get: bridge.get,
    displays: bridge.displays,
    identify: bridge.identify,
    appNames: async () => ((await bridge.apps()) as InstalledApp[]).map((a) => a.name),
    async stream(params, onText, signal) {
      const id = crypto.randomUUID();
      const abort = () => void bridge.abort(id);
      listeners.set(id, onText);
      signal.addEventListener("abort", abort);
      try {
        const result = await bridge.stream(id, params);
        if (result.error) throw new ClaudeError(result.error.kind, result.error.message);
        return result.message;
      } finally {
        signal.removeEventListener("abort", abort);
        listeners.delete(id);
      }
    },
  };
}
