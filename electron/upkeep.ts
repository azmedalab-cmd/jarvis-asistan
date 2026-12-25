import { app, shell } from "electron";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Junk, Program, Startup, Upkeep } from "../src/core/upkeep";
import { Junkyard } from "./junk";
import type { Agent } from "./windows";

const PAGES = { apps: "ms-settings:appsfeatures", startup: "ms-settings:startupapps" };

/** Steam ve Epic oyunlarının boyutu Windows'un listesinde yazmaz; kendi kayıtlarından okunur. */
async function games(steam: string): Promise<Program[]> {
  const text = (file: string) => readFile(file, "utf8").catch(() => "");
  const field = (s: string, key: string) => new RegExp(`"${key}"\\s+"([^"]*)"`, "i").exec(s)?.[1] ?? "";
  const libraries = steam ? [...new Set([steam, ...[...(await text(path.join(steam, "steamapps/libraryfolders.vdf"))).matchAll(/"path"\s+"([^"]+)"/g)].map((m) => m[1]!.replaceAll("\\\\", "\\"))].map((x) => path.resolve(x).toLowerCase()))] : [];
  const out: Program[] = [];
  for (const dir of libraries) {
    for (const f of (await readdir(path.join(dir, "steamapps")).catch(() => [])).filter((x) => /^appmanifest_\d+\.acf$/.test(x)).slice(0, 500)) {
      const s = await text(path.join(dir, "steamapps", f));
      out.push({ name: field(s, "name"), size: Number(field(s, "SizeOnDisk")) || 0 });
    }
  }
  const epic = path.join(process.env.ProgramData ?? "C:\\ProgramData", "Epic/EpicGamesLauncher/Data/Manifests");
  for (const f of (await readdir(epic).catch(() => [])).filter((x) => x.endsWith(".item")).slice(0, 500)) {
    try {
      const x = JSON.parse(await text(path.join(epic, f)));
      out.push({ name: String(x.DisplayName ?? ""), size: Number(x.InstallSize) || 0 });
    } catch {
      // Bozuk kayıt atlanır.
    }
  }
  return out;
}

/** Bilgisayar bakımı. Yalnızca sorulunca bakar; arka planda hiçbir şey çalışmaz. */
export class PcUpkeep implements Upkeep {
  private junk = new Junkyard(() => [app.getPath("temp"), path.join(process.env.LOCALAPPDATA ?? "", "CrashDumps")]);

  constructor(private agent: () => Agent) {}

  async programs(): Promise<Program[]> {
    const r = await this.agent().call<{ list: Program[]; steam: string }>({ cmd: "programs" });
    const best = new Map<string, Program>();
    for (const p of [...r.list, ...(await games(r.steam))]) {
      const name = String(p.name).trim().slice(0, 80);
      const key = name.toLowerCase();
      if (name && p.size > 0 && p.size > (best.get(key)?.size ?? 0)) best.set(key, { name, size: p.size });
    }
    return [...best.values()].sort((a, b) => b.size - a.size).slice(0, 30);
  }

  async memory(): Promise<Program[]> {
    const list = await this.agent().call<Program[]>({ cmd: "memory" });
    return list.map((p) => ({ name: String(p.name).slice(0, 80), size: p.size }));
  }
  startup(): Promise<Startup[]> {
    return this.agent().call<Startup[]>({ cmd: "startup" });
  }
  setStartup(id: string, on: boolean): Promise<boolean> {
    return this.agent().call<boolean>({ cmd: "setstartup", id: String(id), on: !!on }).catch(() => false);
  }
  temp(): Promise<Junk> {
    return this.junk.look();
  }
  cleanTemp(): Promise<Junk> {
    return this.junk.clean();
  }
  bin(): Promise<Junk> {
    return this.agent().call<Junk>({ cmd: "bin" });
  }
  emptyBin(): Promise<boolean> {
    return this.agent().call<boolean>({ cmd: "emptybin" }).catch(() => false);
  }
  async open(page: "apps" | "startup"): Promise<void> {
    const url = Object.hasOwn(PAGES, page) ? PAGES[page] : null;
    if (url) await shell.openExternal(url);
  }
}
