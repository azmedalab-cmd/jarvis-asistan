import type { Bridge } from "../../electron/preload";
import { ClaudeError } from "../core/claude";
import type { InstalledApp, PcInfo } from "../core/types";
import type { Platform } from "./index";

const PC_MS = 2_000;

export function desktopPlatform(bridge: Bridge): Platform {
  const listeners = new Map<string, (delta: string) => void>();
  bridge.onText((id, delta) => listeners.get(id)?.(delta));

  // Kaç yer izlerse izlesin tek okuma yapılır; son izleyen gidince okuma da durur.
  const watchers = new Set<(info: PcInfo) => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const readPc = async (): Promise<void> => {
    const info = await bridge.pcInfo().catch(() => null);
    if (info) for (const show of watchers) show(info);
    timer = watchers.size ? setTimeout(() => void readPc(), PC_MS) : undefined;
  };

  let pilotOn = false;
  let turn = 0;
  bridge.onPilot((on) => {
    pilotOn = on;
    if (!on) turn++;
  });

  return {
    kind: "desktop",
    pilot: {
      get on() {
        return pilotOn;
      },
      get turn() {
        return turn;
      },
      look: bridge.pilotLook,
      run: bridge.pilotRun,
      focused: bridge.pilotFocused,
      open: bridge.pilotOpen,
      halt: () => {
        turn++;
        if (pilotOn) void bridge.pilotHalt();
      },
      close: () => {
        turn++;
        void bridge.pilotClose();
      },
      watch: bridge.onPilot,
    },
    readScreen: bridge.readScreen,
    events: bridge.calendarEvents,
    upkeep: bridge.upkeep,
    files: bridge.files,
    windows: bridge.windows,
    settings: bridge.settings,
    clipboard: bridge.clipboard,
    hasKey: bridge.hasKey,
    setKey: bridge.setKey,
    act: bridge.act,
    setup: bridge.setup,
    show: bridge.show,
    get: bridge.get,
    displays: bridge.displays,
    identify: bridge.identify,
    appNames: async () => ((await bridge.apps()) as InstalledApp[]).map((a) => a.name),
    watchPc(show) {
      const mine = (info: PcInfo) => show(info);
      watchers.add(mine);
      if (watchers.size === 1 && !timer) {
        timer = setTimeout(() => void readPc());
      }
      return () => {
        watchers.delete(mine);
      };
    },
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
