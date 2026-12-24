import { contextBridge, ipcRenderer } from "electron";
import type { Setup } from "../src/core/devices";
import type { DeviceAction, Display } from "../src/core/types";
import type { HandMove } from "./devices";

const bridge = {
  hasKey: (): Promise<boolean> => ipcRenderer.invoke("key:has"),
  setKey: (key: string): Promise<string | null> => ipcRenderer.invoke("key:set", key),
  stream: (id: string, params: unknown) => ipcRenderer.invoke("claude:stream", id, params),
  abort: (id: string): Promise<void> => ipcRenderer.invoke("claude:abort", id),
  onText: (fn: (id: string, delta: string) => void) => void ipcRenderer.on("claude:text", (_e, id, delta) => fn(id, delta)),
  /** Kayıtların diskteki ikinci kopyası. */
  loadRecords: (): Promise<string | null> => ipcRenderer.invoke("records:load"),
  saveRecords: (json: string): Promise<void> => ipcRenderer.invoke("records:save", json),
  act: (action: DeviceAction) => ipcRenderer.invoke("device:act", action),
  apps: () => ipcRenderer.invoke("device:apps"),
  setup: (): Promise<Setup> => ipcRenderer.invoke("device:setup"),
  hand: (move: HandMove): Promise<number> => ipcRenderer.invoke("device:hand", move),
  get: (url: string): Promise<string> => ipcRenderer.invoke("world:get", url),
  displays: (): Promise<Display[]> => ipcRenderer.invoke("screens:list"),
  identify: (labels: { id: string; text: string }[]): Promise<void> => ipcRenderer.invoke("screens:identify", labels),
  show: (): Promise<void> => ipcRenderer.invoke("window:show"),
  getAutostart: (): Promise<boolean> => ipcRenderer.invoke("autostart:get"),
  setAutostart: (on: boolean): Promise<void> => ipcRenderer.invoke("autostart:set", on),
  onVisible: (fn: (visible: boolean) => void) => void ipcRenderer.on("window:visible", (_e, on) => fn(on)),
  onTalk: (fn: () => void) => void ipcRenderer.on("talk", () => fn()),
};

export type Bridge = typeof bridge;
contextBridge.exposeInMainWorld("jarvis", bridge);
