import { contextBridge, ipcRenderer } from "electron";
import type { DeviceAction } from "../src/core/types";

const bridge = {
  hasKey: (): Promise<boolean> => ipcRenderer.invoke("key:has"),
  setKey: (key: string): Promise<string | null> => ipcRenderer.invoke("key:set", key),
  stream: (id: string, params: unknown) => ipcRenderer.invoke("claude:stream", id, params),
  abort: (id: string): Promise<void> => ipcRenderer.invoke("claude:abort", id),
  onText: (fn: (id: string, delta: string) => void) => void ipcRenderer.on("claude:text", (_e, id, delta) => fn(id, delta)),
  act: (action: DeviceAction) => ipcRenderer.invoke("device:act", action),
  apps: () => ipcRenderer.invoke("device:apps"),
  show: (): Promise<void> => ipcRenderer.invoke("window:show"),
  getAutostart: (): Promise<boolean> => ipcRenderer.invoke("autostart:get"),
  setAutostart: (on: boolean): Promise<void> => ipcRenderer.invoke("autostart:set", on),
  onTalk: (fn: () => void) => void ipcRenderer.on("talk", () => fn()),
};

export type Bridge = typeof bridge;
contextBridge.exposeInMainWorld("jarvis", bridge);
