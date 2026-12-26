import { stat, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Activity, type Front, type Pace, type Played } from "../src/core/activity";
import type { PcParts } from "../src/core/fit";
import type { PcInfo } from "../src/core/types";
import type { Agent } from "./windows";

/** Öndeki pencereye bu aralıkla bakılır; tek bir kısa Windows çağrısıdır. */
const LOOK_MS = 5_000;
/** Yeni kurulan oyunlar da tanınsın */
const GAMES_MS = 10 * 60_000;
/** Kullanım süresi arayüze bu aralıkla gider. */
const USED_MS = 60_000;
/** Fareye ve klavyeye bu kadar dokunulmazsa kişi başında değildir (sn). */
const IDLE_S = 120;

export interface ActivityNews {
  pace: Pace;
  /** Az önce kapanan oyun */
  played?: Played;
  /** O oyun sırasında OBS kaydı alınmış */
  recorded?: boolean;
  /** Program dosyası → son haberden beri önde kaldığı süre (ms); yalnızca istenirse sayılır */
  used?: Record<string, number>;
}

/** PowerShell tek elemanlı listeyi liste olmadan, boş listeyi `null` olarak gönderir. */
export const list = <T>(x: T | T[] | null | undefined): T[] => (Array.isArray(x) ? x : x === null || x === undefined ? [] : [x]);

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0); // 0: sinyal göndermez, yalnızca süreç var mı diye bakar.
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Oyun ya da tam ekran uygulama açık mı diye bakar; istenmiyorsa hiç çalışmaz. */
export class ActivityWatch {
  private activity = new Activity();
  private timer?: ReturnType<typeof setTimeout>;
  /** Windows'un oyun saydığı programların dosyaları; izleme kapalıysa boş */
  games: ReadonlySet<string> = new Set();
  private gamesAt = -Infinity;
  private run = 0;
  private counting = false;
  private used: Record<string, number> = {};
  private usedAt = 0;
  private seenAt = 0;

  constructor(
    private agent: Agent,
    private news: (n: ActivityNews) => void,
    private recordings: () => Promise<string | null>,
    /** Fare ve klavyeye kaç saniyedir dokunulmadığı */
    private idle: () => number = () => 0,
  ) {}

  set(on: boolean, count = false): void {
    this.counting = on && count;
    if (!this.counting) this.used = {};
    if (on === !!this.run) return;
    clearTimeout(this.timer);
    this.run = on ? Date.now() : 0;
    this.activity = new Activity();
    if (on) void this.look(this.run);
  }

  private async look(run: number): Promise<void> {
    try {
      if (Date.now() - this.gamesAt > GAMES_MS) {
        this.games = new Set(list(await this.agent.call<string[] | string | null>({ cmd: "games" })).map((x) => x.toLowerCase()));
        this.gamesAt = Date.now();
      }
      const front = await this.agent.call<Front | null>({ cmd: "front" });
      if (run !== this.run) return;
      const before = this.activity.pace;
      this.count(front && front.pid !== process.pid ? front : null, Date.now());
      // Velmor'un kendi penceresi hiçbir şeyi değiştirmez.
      const played = this.activity.look(front && front.pid !== process.pid ? front : null, this.games, alive, Date.now());
      if (played) this.news({ pace: this.activity.pace, played, recorded: await this.recordedSince(played.since) });
      else if (this.activity.pace !== before) this.news({ pace: this.activity.pace });
    } catch {
      // Yardımcı o an cevap veremedi; bir sonraki bakışta düzelir.
    }
    if (run === this.run) this.timer = setTimeout(() => void this.look(run), LOOK_MS);
  }

  /** Başında kimse yokken geçen süre sayılmaz; tam ekran film ve oyun sayılır. */
  private count(front: Front | null, now: number): void {
    const passed = Math.min(now - this.seenAt, 2 * LOOK_MS);
    this.seenAt = now;
    if (!this.counting) return;
    const file = front?.path.split("\\").at(-1);
    if (file && (front!.full || this.idle() < IDLE_S)) this.used[file] = (this.used[file] ?? 0) + passed;
    if (now - this.usedAt < USED_MS) return;
    this.usedAt = now;
    if (Object.keys(this.used).length) this.news({ pace: this.activity.pace, used: this.used });
    this.used = {};
  }

  private async recordedSince(since: number): Promise<boolean> {
    const folder = await this.recordings();
    if (!folder) return false;
    const videos = (await readdir(folder).catch(() => [])).filter((x) => /\.(mkv|mp4|mov|flv|ts|m4v)$/i.test(x));
    const times = await Promise.all(videos.map((x) => stat(path.join(folder, x)).then((s) => s.mtimeMs, () => 0)));
    return times.some((t) => t > since);
  }
}

const DISKS_MS = 30_000;
/** İki okuma arası bundan uzunsa ortalama eskidir; işlemci yeniden kısa bir süre izlenir. */
const FRESH_MS = 10_000;

/** Bilgisayarın o anki hâli; yalnızca sorulunca okur, kendi kendine çalışmaz. */
export class PcReader {
  private last?: { idle: number; all: number; at: number };
  private disks: PcInfo["disks"] = [];
  private disksAt = -Infinity;
  /** Bu bilgisayar sıcaklık vermiyorsa bir daha sorulmaz. */
  private heat = true;

  constructor(private agent: Agent) {}

  async read(): Promise<PcInfo> {
    const cpu = await this.cpu();
    if (Date.now() - this.disksAt > DISKS_MS) {
      this.disks = list(await this.agent.call<PcInfo["disks"]>({ cmd: "disks" }).catch(() => this.disks));
      this.disksAt = Date.now();
    }
    const temperature = this.heat ? await this.agent.call<number | null>({ cmd: "temperature" }).catch(() => null) : null;
    this.heat = temperature !== null;
    return { cpu, memory: { used: os.totalmem() - os.freemem(), total: os.totalmem() }, disks: this.disks, temperature };
  }

  private known?: PcParts;
  /** Parçaların adı; bilgisayar açıkken değişmez, bir kez okunur. */
  async parts(): Promise<PcParts> {
    if (this.known) return this.known;
    const found = await this.agent.call<{ gpus: string[]; memory: number }>({ cmd: "parts" }).catch(() => null);
    const parts: PcParts = { cpu: os.cpus()[0]?.model ?? "", gpus: list(found?.gpus ?? []), memory: found?.memory || os.totalmem() };
    if (found) this.known = parts;
    return parts;
  }

  private times(): { idle: number; all: number; at: number } {
    const sum = { idle: 0, all: 0, at: Date.now() };
    for (const { times } of os.cpus()) {
      sum.idle += times.idle;
      for (const t of Object.values(times)) sum.all += t;
    }
    return sum;
  }

  private async cpu(): Promise<number> {
    let from = this.last;
    if (!from || Date.now() - from.at > FRESH_MS || Date.now() - from.at < 300) {
      from = this.times();
      await new Promise((r) => setTimeout(r, 400));
    }
    const now = (this.last = this.times());
    return Math.round(100 * (1 - (now.idle - from.idle) / Math.max(1, now.all - from.all)));
  }
}
