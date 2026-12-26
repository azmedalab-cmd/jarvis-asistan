import { randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, readdir, readFile, realpath, rename, rm, rmdir, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { extensionOf, FOLDER_NAMES, GROUPS, kindOf, rank, type FileHands, type FileKind, type FileOrder, type FilePlan, type FileQuery, type Folder, type Found, type FoundFile, type LastJob } from "../src/core/files";
import { fold } from "../src/core/text";
import { t } from "../src/i18n";

/** Windows'un yaptığı işler; denemelerde yerine sahtesi konur. */
export interface FileShell {
  /** Sorun varsa açıklaması, yoksa "" */
  open(full: string): Promise<string>;
  reveal(full: string): void;
  trash(full: string): Promise<void>;
  /** Geri Dönüşüm Kutusu'ndan eski yerine; geri gelenler */
  restore(paths: string[]): Promise<string[]>;
}

type Entry = Omit<FoundFile, "id"> & { path: string };
interface Seen {
  path: string;
  size: number;
  changed: number;
  kind: FileKind;
}
interface Move {
  from: string;
  to: string;
}
/** `name`: tek dosyaysa ya da klasörse adı, toplamada klasörün anahtarı; çoksa boş */
interface Job {
  do: FileOrder["do"];
  name: string;
  at: number;
  moves: Move[];
  trashed: string[];
  made: string[];
}
interface Plan {
  do: FileOrder["do"];
  name: string;
  at: number;
  items: { seen: Seen; to?: string }[];
  /** Yeni açılacak klasör */
  make?: string;
  exact?: boolean;
}

const MOST_ENTRIES = 80_000;
const MOST_MS = 5_000;
const DEPTH = 8;
const MOST_FOUND = 40;
const TOGETHER = 32;
const PLAN_MS = 10 * 60_000;
const JOBS = 30;
const MONTH_MS = 30 * 86_400_000;
/** İnmekte olan ya da az önce kaydedilen dosyaya dokunulmaz. */
const FRESH_MS = 10 * 60_000;
const HALF = /\.(?:crdownload|part|partial|tmp|download|opdownload|aria2|!ut)$/i;
const SKIP = /^(?:[.$]|~\$|desktop\.ini$|thumbs\.db$|node_modules$|\$recycle\.bin$|system volume information$)/i;
/** Kendi programıyla açılan, kendiliğinden bir şey çalıştırmayan türler; ötekiler yalnızca klasöründe gösterilir. */
const OPENS = new Set<FileKind>(["pdf", "doc", "sheet", "slides", "text", "image", "video", "audio", "archive", "folder"]);

const DOES = new Set<unknown>(["tidy", "installers", "move", "trash", "rename", "folder"] satisfies FileOrder["do"][]);

const only = (list: Seen[]) => (list.length === 1 ? path.basename(list[0]!.path) : "");
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const within = (full: string, root: string) => same(full, root) || full.toLowerCase().startsWith(root.toLowerCase().replace(/[\\/]+$/, "") + path.sep);
const stat = (full: string) => lstat(full).catch(() => null);

/** Bakılabilecek bir yer mi? Disk kökü, Windows, programlar ve başka kullanıcıların klasörleri hiçbir zaman değildir. */
export function safeRoot(root: string, home: string, system: string[]): boolean {
  const parts = root.split(/[\\/]+/).filter(Boolean);
  if (parts.length < 2 || system.some((s) => s && (within(root, s) || within(s, root)))) return false;
  const users = path.dirname(home);
  return !within(root, users) || (within(root, home) && !same(root, home));
}

/** Windows'ta kullanılabilecek bir dosya adı; değilse `null` */
export function safeName(name: string): string | null {
  const n = name.trim().replace(/[. ]+$/, "");
  if (!n || n.length > 120 || /[\\/:*?"<>|\u0000-\u001f\u200e\u200f\u202a-\u202e]/.test(n) || /^\.+$/.test(n)) return null;
  return /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(n) ? null : n;
}

/** Kullanıcının klasörleri. Yolları yalnızca burası bilir; arayüze numara verilir. */
export class UserFiles implements FileHands {
  private known = new Map<string, Seen>();
  private plans = new Map<string, Plan>();
  private next = 1;
  private jobs: Job[] | null = null;
  /** Aynı anda tek iş: iki taşıma birbirine karışmasın. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private folders: () => Partial<Record<Folder, string>>,
    private shell: FileShell,
    /** Geri alma kaydı; yalnızca bu bilgisayarda durur. */
    private journal: string,
    private home: string,
    private system: string[],
    private now: () => number = Date.now,
  ) {}

  private async roots(): Promise<[Folder, string][]> {
    const out: [Folder, string][] = [];
    for (const [place, folder] of Object.entries(this.folders()) as [Folder, string][]) {
      const root = await realpath(folder).catch(() => "");
      if (root && safeRoot(root, this.home, this.system) && !out.some(([, r]) => same(r, root))) out.push([place, root]);
    }
    return out;
  }

  /** Aranana uyan dosyalar. Bağlantıların arkasına ve gizli klasörlere bakılmaz. */
  private async scan(q: FileQuery, depth = DEPTH): Promise<Entry[]> {
    const until = performance.now() + MOST_MS;
    const roots = await this.roots();
    const stops = new Set(roots.map(([, r]) => r.toLowerCase()));
    const maybe: Entry[] = [];
    let left = MOST_ENTRIES;
    let level = roots.filter(([p]) => !q.place || p === q.place).map(([place, root]) => ({ place, root, dir: root }));
    for (let d = 0; d < depth && level.length && left > 0 && performance.now() < until; d++) {
      const deeper: typeof level = [];
      for (let i = 0; i < level.length && left > 0 && performance.now() < until; i += TOGETHER) {
        await Promise.all(level.slice(i, i + TOGETHER).map(async ({ place, root, dir }) => {
          for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
            if (left-- <= 0) return;
            if (SKIP.test(e.name) || !(e.isFile() || e.isDirectory())) continue;
            const full = path.join(dir, e.name);
            // Bilinen klasörlerden biri ötekinin içindeyse iki kez sayılmaz.
            if (e.isDirectory() && !stops.has(full.toLowerCase())) deeper.push({ place, root, dir: full });
            const x: Entry = { path: full, name: e.name, kind: e.isDirectory() ? "folder" : kindOf(e.name), place, inside: path.relative(root, dir), size: 0, changed: q.from ?? 0, made: q.from ?? 0 };
            if (rank([x], q).length) maybe.push(x);
          }
        }));
      }
      level = deeper;
    }
    for (let i = 0; i < maybe.length; i += TOGETHER) {
      await Promise.all(maybe.slice(i, i + TOGETHER).map(async (x) => {
        const s = await stat(x.path);
        Object.assign(x, { size: s?.size ?? -1, changed: s?.mtimeMs ?? 0, made: s?.birthtimeMs ?? 0 });
      }));
    }
    return rank(maybe.filter((x) => x.size >= 0), q);
  }

  private give({ path: full, ...x }: Entry): FoundFile {
    const id = `d${this.next++}`;
    this.known.set(id, { path: full, size: x.size, changed: x.changed, kind: x.kind });
    if (this.known.size > 2_000) for (const old of [...this.known.keys()].slice(0, 500)) this.known.delete(old);
    return { id, ...x };
  }

  async find(query: FileQuery): Promise<Found> {
    const list = await this.scan(cleanQuery(query));
    return { files: list.slice(0, MOST_FOUND).map((x) => this.give(x)), total: list.length };
  }

  /** Dosya hâlâ yerinde ve hâlâ kullanıcının klasörlerinden birinin içinde mi? */
  private async live(id: string): Promise<Seen | null> {
    const seen = this.known.get(String(id));
    return seen && (await this.mine(seen.path)) ? seen : null;
  }
  private async mine(full: string): Promise<boolean> {
    const s = await stat(full);
    if (!s || s.isSymbolicLink()) return false;
    const real = await realpath(path.dirname(full)).catch(() => "");
    const target = path.join(real, path.basename(full));
    const roots = await this.roots();
    // Klasörün kendisi (ya da içinde bir başkası olan klasör) taşınmaz ve silinmez.
    return !!real && roots.some(([, r]) => within(real, r)) && !roots.some(([, r]) => within(r, target));
  }

  async open(id: string): Promise<"open" | "shown" | "gone" | "failed"> {
    const seen = await this.live(id);
    if (!seen) return "gone";
    if (!OPENS.has(seen.kind)) return this.shell.reveal(seen.path), "shown";
    return (await this.shell.open(seen.path)) ? "failed" : "open";
  }
  async reveal(id: string): Promise<boolean> {
    const seen = await this.live(id);
    if (seen) this.shell.reveal(seen.path);
    return !!seen;
  }
  async openPlace(place: Folder): Promise<boolean> {
    const root = (await this.roots()).find(([p]) => p === place)?.[1];
    return !!root && !(await this.shell.open(root));
  }

  async plan(order: FileOrder): Promise<FilePlan> {
    const roots = new Map(await this.roots());
    const none = (problem?: FilePlan["problem"]): FilePlan => ({ id: "", count: 0, size: 0, groups: [], names: [], ...(problem && { problem }) });
    const keep = (p: Omit<Plan, "at">, groups: FilePlan["groups"] = [], names = p.items.map((x) => path.basename(x.to ?? x.seen.path))): FilePlan => {
      if (!p.items.length && !p.make) return none();
      const id = randomBytes(8).toString("hex");
      this.plans.clear();
      this.plans.set(id, { ...p, at: this.now() });
      return { id, count: p.items.length, size: p.items.reduce((n, x) => n + x.seen.size, 0), groups, names };
    };
    const all = async (ids: unknown): Promise<Seen[]> => {
      const list = Array.isArray(ids) ? ids.slice(0, 500) : [];
      return (await Promise.all(list.map((id) => this.live(String(id))))).filter((x) => x !== null);
    };

    switch (order?.do) {
      case "tidy": {
        const root = roots.get(order.place);
        if (!root) return none("folder");
        const items: Plan["items"] = [];
        for (const e of await readdir(root, { withFileTypes: true })) {
          const kind = e.isFile() && !SKIP.test(e.name) && !HALF.test(e.name) ? GROUPS[kindOf(e.name)] : undefined;
          const group = kind && t(kind);
          const s = group && (await stat(path.join(root, e.name)));
          if (!s || this.now() - Math.max(s.mtimeMs, s.birthtimeMs) < FRESH_MS) continue;
          items.push({ seen: { path: path.join(root, e.name), size: s.size, changed: s.mtimeMs, kind: kindOf(e.name) }, to: path.join(root, group!, e.name) });
        }
        const by = new Map<string, Plan["items"]>();
        for (const x of items) {
          const group = path.basename(path.dirname(x.to!));
          by.set(group, [...(by.get(group) ?? []), x]);
        }
        // Tek dosya için yeni klasör açmak toplamak değildir.
        for (const [group, list] of by) if (list.length < 2 && !(await stat(path.join(root, group)))?.isDirectory()) by.delete(group);
        return keep({ do: "tidy", name: order.place, items: [...by.values()].flat() }, [...by].map(([to, list]) => ({ to, count: list.length })));
      }
      case "installers": {
        const found = await this.scan({ words: [], kinds: ["installer"], place: "downloads", order: "big" }, 2);
        const old = found.filter((x) => this.now() - Math.max(x.changed, x.made) > MONTH_MS);
        return keep({ do: "installers", name: "", items: old.map(({ path: full, size, changed, kind }) => ({ seen: { path: full, size, changed, kind } })) });
      }
      case "trash": {
        const list = await all(order.ids);
        return list.length ? keep({ do: "trash", name: only(list), items: list.map((seen) => ({ seen })) }) : none("gone");
      }
      case "move": {
        const list = await all(order.ids);
        if (!list.length) return none("gone");
        let target = roots.get(order.to);
        if (order.folder) {
          const words = fold(String(order.folder)).split(" ").filter(Boolean);
          const dirs = words.length ? await this.scan({ words, kinds: ["folder"], order: "new" }, 5) : [];
          target = (dirs.find((d) => fold(d.name) === words.join(" ")) ?? dirs[0])?.path;
        }
        if (!target || list.some((x) => within(target, x.path))) return none("folder");
        const away = list.filter((x) => !same(path.dirname(x.path), target));
        if (away.some((x) => x.kind === "folder" && !same(path.parse(x.path).root, path.parse(target).root))) return none("disk");
        return keep({ do: "move", name: only(away), items: away.map((seen) => ({ seen, to: path.join(target, path.basename(seen.path)) })) });
      }
      case "rename": {
        const seen = await this.live(order.id);
        if (!seen) return none("gone");
        const ext = seen.kind === "folder" ? "" : path.extname(seen.path);
        // Uzantı değişmez: türü değişen dosya açılmaz.
        const typed = String(order.name).trim();
        const name = safeName(ext && !typed.toLowerCase().endsWith(ext.toLowerCase()) ? `${typed}${ext}` : typed);
        if (!name) return none("name");
        const to = path.join(path.dirname(seen.path), name);
        if (!same(to, seen.path) && (await stat(to))) return none("taken");
        return keep({ do: "rename", name: only([seen]), items: [{ seen, to }], exact: true });
      }
      case "folder": {
        const root = roots.get(order.place);
        const name = safeName(String(order.name));
        if (!root || !name) return none(root ? "name" : "folder");
        const make = path.join(root, name);
        return (await stat(make)) ? none("taken") : keep({ do: "folder", name, items: [], make }, [], [name]);
      }
      default:
        return none("gone");
    }
  }

  apply(id: string): Promise<{ done: number; left: number }> {
    return this.alone(async () => {
      const plan = this.plans.get(String(id));
      this.plans.clear();
      if (!plan || this.now() - plan.at > PLAN_MS) return { done: 0, left: 0 };
      const job: Job = { do: plan.do, name: plan.name, at: this.now(), moves: [], trashed: [], made: [] };
      let done = 0;
      try {
        if (plan.make) {
          await mkdir(plan.make);
          job.made.push(plan.make);
          done++;
        }
        for (const { seen, to } of plan.items) {
          const s = await stat(seen.path);
          // Gösterildikten sonra değişen dosyaya dokunulmaz.
          if (!s || s.mtimeMs !== seen.changed || (seen.kind !== "folder" && s.size !== seen.size) || !(await this.mine(seen.path))) continue;
          try {
            if (!to) {
              await this.shell.trash(seen.path);
              job.trashed.push(seen.path);
            } else {
              const dir = path.dirname(to);
              if (!(await stat(dir))) {
                await mkdir(dir);
                job.made.push(dir);
              }
              const target = plan.exact ? to : await free(to);
              if (plan.exact && !same(to, seen.path) && (await stat(to))) continue;
              await shift(seen.path, target);
              job.moves.push({ from: seen.path, to: target });
            }
            done++;
          } catch {
            // Açık dosya: yerinde kalır.
          }
        }
      } catch {
        // Klasör oluşturulamadı.
      } finally {
        await this.record(job);
      }
      return { done, left: plan.items.length + (plan.make ? 1 : 0) - done };
    });
  }

  async last(): Promise<LastJob | null> {
    const job = (await this.load()).at(-1);
    return job ? { do: job.do, name: job.name, count: job.moves.length + job.trashed.length, at: job.at } : null;
  }

  undo(): Promise<{ done: number; left: number }> {
    return this.alone(async () => {
      const jobs = await this.load();
      const job = jobs.pop();
      if (!job) return { done: 0, left: 0 };
      let done = 0;
      const stuck: Move[] = [];
      for (const m of job.moves.toReversed()) {
        try {
          if (!(await stat(m.to)) || !(await stat(path.dirname(m.from))) || (!same(m.from, m.to) && (await stat(m.from)))) continue;
          await shift(m.to, m.from);
          done++;
        } catch {
          stuck.unshift(m);
        }
      }
      if (job.trashed.length) done += (await this.shell.restore(job.trashed).catch(() => [])).length;
      // Yalnızca bu işin açtığı ve boş kalan klasörler kapanır.
      let closed = 0;
      for (const dir of job.made.toReversed()) await patient(() => rmdir(dir)).then(() => closed++, () => {});
      const total = job.moves.length + job.trashed.length;
      if (stuck.length) jobs.push({ ...job, moves: stuck, trashed: [] });
      await this.save(jobs);
      return total ? { done, left: total - done } : { done: closed, left: job.made.length - closed };
    });
  }

  private alone<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.catch(() => {});
    return run;
  }

  private async load(): Promise<Job[]> {
    if (this.jobs) return this.jobs;
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(this.journal, "utf8"));
    } catch {
      raw = [];
    }
    const texts = (x: unknown) => (Array.isArray(x) ? x.filter((p): p is string => typeof p === "string") : []);
    return (this.jobs = (Array.isArray(raw) ? raw : []).filter((j) => j && DOES.has(j.do) && Number.isFinite(j.at)).map((j) => ({
      do: j.do, name: String(j.name ?? ""), at: j.at, trashed: texts(j.trashed), made: texts(j.made),
      moves: (Array.isArray(j.moves) ? j.moves : []).filter((m: any) => typeof m?.from === "string" && typeof m?.to === "string").map((m: Move) => ({ from: m.from, to: m.to })),
    })));
  }
  private async record(job: Job): Promise<void> {
    if (job.moves.length || job.trashed.length || job.made.length) await this.save([...(await this.load()), job]);
  }
  private async save(jobs: Job[]): Promise<void> {
    this.jobs = jobs.slice(-JOBS);
    const part = `${this.journal}.yeni`;
    await writeFile(part, JSON.stringify(this.jobs));
    await rename(part, this.journal);
  }
}

/** Arayüzden gelen arama güvenilmezdir; yalnızca bilinen alanlar alınır. */
function cleanQuery(q: FileQuery): FileQuery {
  const number = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
  const [from, to] = [number(q?.from), number(q?.to)];
  return {
    words: (Array.isArray(q?.words) ? q.words : []).slice(0, 12).map((w) => fold(String(w)).slice(0, 60)).filter(Boolean),
    ...(Array.isArray(q?.kinds) && q.kinds.length && { kinds: q.kinds.map(String) as FileKind[] }),
    ...(q?.shot === true && { shot: true }),
    ...(q?.place && Object.hasOwn(FOLDER_NAMES, q.place) && { place: q.place }),
    ...(from !== undefined && { from }),
    ...(to !== undefined && { to }),
    order: q?.order === "big" ? "big" : "new",
  };
}

/** Dolu yere yazılmaz: "ödev.pdf" varsa "ödev (2).pdf" */
async function free(full: string): Promise<string> {
  if (!(await stat(full))) return full;
  const ext = extensionOf(path.basename(full)) ? path.extname(full) : "";
  const base = full.slice(0, full.length - ext.length);
  for (let n = 2; n < 1000; n++) if (!(await stat(`${base} (${n})${ext}`))) return `${base} (${n})${ext}`;
  throw new Error("dolu");
}

/** Virüs tarayıcısı ya da Gezgin dosyayı bir an tutabilir: hemen vazgeçilmez, iki kez daha denenir. */
export async function patient<T>(work: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await work();
    } catch (e) {
      if (i === 3 || !/^(?:EBUSY|EPERM|EACCES|ENOTEMPTY)$/.test((e as NodeJS.ErrnoException).code ?? "")) throw e;
      await new Promise((done) => setTimeout(done, i * 60));
    }
  }
}

/** Taşır. Başka diskteyse önce kopyası çıkarılır, kopya tamamsa aslı kalkar. */
async function shift(from: string, to: string): Promise<void> {
  try {
    await patient(() => rename(from, to));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EXDEV") throw e;
    const s = await lstat(from);
    if (!s.isFile()) throw e;
    try {
      await copyFile(from, to, constants.COPYFILE_EXCL);
      if ((await lstat(to)).size !== s.size) throw e;
      await utimes(to, s.atime, s.mtime);
    } catch (problem) {
      if ((problem as NodeJS.ErrnoException).code !== "EEXIST") await rm(to, { force: true });
      throw problem;
    }
    await rm(from);
  }
}
