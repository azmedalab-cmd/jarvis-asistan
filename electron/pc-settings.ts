import { shell } from "electron";
import { PAGES, type PageName, type PcChange, type PcSettings, type SettingsHands } from "../src/core/pc-settings";
import type { Agent } from "./windows";

/** Windows ayarları. Yalnızca aşağıdaki beş ayar değişir; sayfaların adresi arayüzden gelmez. */
export class WindowsSettings implements SettingsHands {
  constructor(private agent: () => Agent) {}

  read(): Promise<PcSettings> {
    return this.agent().call<PcSettings>({ cmd: "getsettings" });
  }

  async set(change: PcChange): Promise<boolean> {
    const { name, value } = change ?? {};
    const good =
      name === "theme" ? value === "dark" || value === "light"
        : name === "bluetooth" || name === "wifi" ? typeof value === "boolean"
          : (name === "screenOff" || name === "sleep") && Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 600;
    return good && (await this.agent().call<boolean>({ cmd: "setsetting", name, value }).catch(() => false));
  }

  async open(page: PageName): Promise<boolean> {
    if (!Object.hasOwn(PAGES, page)) return false;
    return shell.openExternal(PAGES[page][0]).then(() => true, () => false);
  }
}
