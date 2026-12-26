import type { ActionResult, DeviceAction, Display, PcInfo } from "../core/types";
import type { Setup } from "../core/devices";
import type { Copied } from "../core/clip";
import type { FileHands } from "../core/files";
import type { WindowHands } from "../core/layout";
import type { SettingsHands } from "../core/pc-settings";
import type { Upkeep } from "../core/upkeep";
import type { CalendarEvent } from "../core/ical";
import type { ScreenText } from "../core/onscreen";
import type { PilotHands } from "../core/pilot";
import type { StreamFn } from "../core/brain";
import type { Provider } from "../core/claude";
import type { Bridge } from "../../electron/preload";
import { desktopPlatform } from "./desktop";
import { webPlatform } from "./web";

declare global {
  interface Window {
    jarvis?: Bridge;
  }
}

export interface Platform {
  kind: "desktop" | "web";
  /** Anahtarı girilmiş sohbet; anahtar yoksa `null` */
  hasKey(): Promise<Provider | null>;
  /** Anahtarı doğrulayıp saklar (Groq'unki başından tanınır); sorun varsa açıklamasını döndürür. Boş metin anahtarı siler. Aynı anda tek anahtar durur. */
  setKey(key: string): Promise<string | null>;
  stream: StreamFn;
  act(action: DeviceAction): Promise<ActionResult>;
  appNames(): Promise<string[]>;
  /** Ses çıkışları ve ışığı değişebilen cihazlar */
  setup(): Promise<Setup>;
  /** Hava ve haber kaynaklarından metin okur. */
  get(url: string): Promise<string>;
  displays(): Promise<Display[]>;
  /** Her ekranda kısa süre büyük bir yazı gösterir. */
  identify(labels: { id: string; text: string }[]): Promise<void>;
  /** Bilgisayarın canlı bilgileri; yalnızca izleyen varken okunur. Dönen işlev izlemeyi bitirir. */
  watchPc(show: (info: PcInfo) => void): () => void;
  /** Öndeki programı kullanma; yalnızca masaüstünde. `watch`: açılınca ve kapanınca haber verir. */
  pilot?: PilotHands & { watch(fn: (on: boolean, why?: "idle" | "stop") => void): void };
  /** Bilgisayar bakımı ve pano. Yalnızca masaüstünde. */
  upkeep?: Upkeep;
  files?: FileHands;
  windows?: WindowHands;
  settings?: SettingsHands;
  clipboard?: { read(): Promise<Copied>; clear(): Promise<void> };
  /** Takvimdeki etkinlikler; okunamadıysa nedeni. Yalnızca masaüstünde. */
  events?(from: number, to: number): Promise<CalendarEvent[] | string>;
  /** Öndeki pencerenin yazısı; okunamadıysa nedeni. Yalnızca masaüstünde. */
  readScreen?(): Promise<ScreenText | string>;
  /** Onay gibi durumlarda pencereyi öne getirir. */
  show(): Promise<void>;
}

export const platform: Platform = window.jarvis ? desktopPlatform(window.jarvis) : webPlatform();
