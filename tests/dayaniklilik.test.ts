import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { BodyTrack } from "../src/camera/stage";
import { compare, fitWish, parseWants, sayFit } from "../src/core/fit";
import { reviveState, Store } from "../src/core/store";
import { Alistirma } from "../src/oyun/alistirma";
import { Balon } from "../src/oyun/balon";
import { Kacinma } from "../src/oyun/kacinma";
import { Skill, type Hand, type Player, type Round } from "../src/oyun/kit";
import { Meyve } from "../src/oyun/meyve";
import { Ritim } from "../src/oyun/ritim";
import { TasKagitMakas } from "../src/oyun/tkm";
import { Coach } from "../src/spor/coach";
import { EXERCISES, EXERCISE_IDS } from "../src/spor/exercises";
import { jointsOf, POSES } from "../src/spor/figure";
import { ANA } from "./anlama/ana-liste";
import { LOST, soyle } from "./anlama/duzen";
import { ASPECT, seen, type View } from "./person";

/**
 * Kameradan sonrası binlerce rastgele denemeyle: spor, oyunlar, sözler, kayıtlar, oyun uygunluğu. Uzun sınama:
 * `DENEME=1000 ILK=1 npx vitest run tests/dayaniklilik.test.ts`; `ILK` ile parçalara bölünür.
 */
const TRIES = Number(process.env.DENEME) || 60;
const FIRST = Number(process.env.ILK) || 1;

function dice(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return { next, in: (from: number, to: number) => from + (to - from) * next(), int: (from: number, to: number) => from + Math.floor(next() * (to - from + 1)), one: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!, odds: (p: number) => next() < p };
}
type Dice = ReturnType<typeof dice>;

function run(name: string, tries: number, one: (d: Dice, seed: number) => string | undefined | Promise<string | undefined>): void {
  it(`${name} (${tries})`, async () => {
    const bad: string[] = [];
    for (let seed = FIRST; seed < FIRST + tries; seed++) {
      let why: string | undefined;
      try {
        why = await one(dice(seed), seed);
      } catch (e) {
        why = `hata: ${e instanceof Error ? e.stack?.slice(0, 300) : String(e)}`;
      }
      if (why) bad.push(`#${seed} ${why}`);
    }
    expect(bad.length, bad.slice(0, 25).join("\n")).toBe(0);
  }, 600_000);
}

describe("spor", () => {
  for (const id of EXERCISE_IDS.filter((x) => EXERCISES[x].unit === "rep")) {
    run(`${id}: tekrar şaşmaz, hata uydurmaz`, TRIES, (d) => {
      const [coach, track] = [new Coach(id), new BodyTrack()];
      const e = EXERCISES[id];
      const yaw = e.view === "side" ? 90 * d.one([-1, 1]) + d.in(-8, 8) : d.in(-10, 10);
      const view: View = { yaw, away: d.in(2.75, 3.5), shift: d.in(-0.2, 0.2), noise: () => (d.next() + d.next() + d.next() - 1.5) * d.in(0.4, 1) };
      const [reps, period, frame] = [d.int(1, 6), d.in(2200, 4200), d.in(33, 70)];
      const faults = new Set<string>();
      let v = coach.update(undefined, 0, ASPECT);
      for (let ms = 0; ms < 1400 + reps * period + 900; ms += frame) {
        const n = (ms - 1400) / period;
        const t = n < 0 || n >= reps ? 0 : Math.sin((n % 1) * Math.PI) ** 2;
        v = coach.update(track.update(d.odds(0.02) ? null : seen(jointsOf(POSES[id](t)), view), ms, ASPECT), ms, ASPECT);
        for (const f of v.faults) faults.add(f.id);
      }
      return v.reps === reps && !faults.size ? undefined : `${reps} yerine ${v.reps} saydı, uydurduğu: ${[...faults]} [dönüş ${yaw.toFixed(0)} uzaklık ${view.away!.toFixed(1)} tekrar ${period.toFixed(0)} ms kare ${frame.toFixed(0)} ms]`;
    });
  }
  run("duran kişide tekrar yok", TRIES, (d) => {
    const id = d.one(EXERCISE_IDS.filter((x) => EXERCISES[x].unit === "rep"));
    const [coach, track] = [new Coach(id), new BodyTrack()];
    const view: View = { yaw: EXERCISES[id].view === "side" ? 90 : 0, away: d.in(2.4, 3.4), noise: () => (d.next() + d.next() + d.next() - 1.5) * 0.8 };
    let v = coach.update(undefined, 0, ASPECT);
    for (let ms = 0; ms < 8000; ms += 40) v = coach.update(track.update(d.odds(0.05) ? null : seen(jointsOf(POSES[id](0)), view), ms, ASPECT), ms, ASPECT);
    return v.reps ? `${id}: dururken ${v.reps} saydı` : undefined;
  });
});

describe("oyunlar", () => {
  const W = 1.88;
  const games: Record<string, (d: Dice) => Round> = {
    balon: (d) => new Balon(new Skill(d.next()), d.next), meyve: (d) => new Meyve(new Skill(d.next()), d.next), kacinma: (d) => new Kacinma(new Skill(d.next()), d.next),
    tkm: (d) => new TasKagitMakas(new Skill(d.next()), d.next), alistirma: (d) => new Alistirma(new Skill(d.next()), d.next), ritim: (d) => new Ritim(new Skill(d.next()), d.next),
  };
  for (const [name, make] of Object.entries(games)) {
    run(`${name}: rastgele oynanınca bozulmaz, puan hep sayıdır`, Math.ceil(TRIES / 4), (d) => {
      const round = make(d);
      const hands = [0, 1].map((id) => ({ id, x: d.in(0, W), y: d.next(), vx: 0, vy: 0, down: false, open: [true, true, true, true, true] }));
      let now = 1000;
      let best = 0;
      for (let i = 0; i < 60 * 240 && !round.over; i++) {
        const dt = d.odds(0.01) ? 0.1 : d.in(0.012, 0.034);
        now += dt * 1000;
        const list: Hand[] = [];
        for (const h of hands) {
          if (d.odds(0.05)) [h.vx, h.vy] = [d.in(-3, 3), d.in(-3, 3)];
          if (d.odds(0.01)) h.open = h.open.map(() => d.odds(0.5));
          const [x, y] = [Math.max(0, Math.min(W, h.x + h.vx * dt)), Math.max(0, Math.min(1, h.y + h.vy * dt))];
          const was = h.down;
          if (d.odds(0.04)) h.down = !h.down;
          const [dx, dy] = [x - h.x, y - h.y];
          [h.x, h.y] = [x, y];
          if (d.odds(0.03)) continue;
          list.push({ id: h.id, x, y, dx, dy, speed: Math.hypot(dx, dy) / dt, down: h.down, pressed: h.down && !was, released: was && !h.down, late: 0, touch: [{ x, y }], points: Array.from({ length: 21 }, (_, k) => ({ x: x + (k % 5) * 0.02, y: y - k * 0.004 })), open: h.open, sure: d.next(), lost: d.odds(0.03) } as Hand);
        }
        const [px, py] = [hands[0]!.x, 0.35 + hands[0]!.y * 0.3];
        const player: Player | undefined = d.odds(0.1) ? undefined : { head: { x: px, y: py, r: 0.075 }, shoulders: [{ x: px - 0.12, y: py + 0.17 }, { x: px + 0.12, y: py + 0.17 }], crouch: d.next() };
        round.step({ now, dt, width: W, hands: list, ...(player && { player }) });
        const score = (round as unknown as { score: number }).score;
        if (!Number.isFinite(score) || score < 0) return `puan bozuldu: ${score}`;
        best = Math.max(best, score);
      }
      return name === "alistirma" || round.over ? undefined : "oyun dört dakikada bitmedi";
    });
  }
});

/** Cevapta hiç görünmemesi gerekenler: koddan sızan sözler */
const LEAK = /undefined|NaN|\[object|HATA|Infinity|\{\d\}|\bnull\b/;
const DANGER = /\b(?:power|shutdown|restart|sleep|delete|clean|empty)/;
const said = (d: Dice, s: string) => `${d.one(["", "", "Velmor, ", "Velmor ", "lütfen "])}${d.odds(0.3) ? s.toLocaleUpperCase("tr") : d.odds(0.5) ? s : s[0]!.toLocaleUpperCase("tr") + s.slice(1)}${d.one(["", "", "?", ".", " lütfen"])}`;

describe("sözler", () => {
  run("dört işlem doğru hesaplanır", TRIES * 2, async (d) => {
    const op = d.one(["artı", "eksi", "çarpı", "bölü"] as const);
    const b = d.int(1, op === "çarpı" || op === "bölü" ? 40 : 900);
    const a = op === "bölü" ? b * d.int(1, 40) : op === "eksi" ? b + d.int(0, 900) : d.int(1, op === "çarpı" ? 90 : 900);
    const want = op === "artı" ? a + b : op === "eksi" ? a - b : op === "çarpı" ? a * b : a / b;
    const text = said(d, `${a} ${op} ${b}${d.one([" kaç eder", " kaç", " kaç yapar", ""])}`);
    const { reply, acts } = await soyle([text]);
    return new RegExp(`(?<![\\d.,])${want}(?![\\d]|[.,]\\d)`).test(reply.replace(/(\d)\.(?=\d{3}\b)/g, "$1")) && !acts ? undefined : `"${text}" → ${reply} ${acts}`;
  });
  run("sayaç doğru dakikaya kurulur", TRIES * 2, async (d) => {
    const n = d.int(1, 59);
    const text = said(d, d.one([`${n} dakikalık sayaç kur`, `${n} dakika sayaç kur`, `${n} dakika sonra haber ver`, `${n} dakika sonra beni uyar`, `${n} dakikaya sayaç kur`]));
    const { reply, clock, acts } = await soyle([text]);
    return clock === `18:${String(n).padStart(2, "0")}` && !acts && !LEAK.test(reply) ? undefined : `"${text}" → ${clock || "yok"} · ${reply}`;
  });
  run("ses düzeyi ve uygulama: istenen olur, başka bir şey olmaz", TRIES * 2, async (d) => {
    const level = d.int(0, 100);
    const app = d.one(["Discord", "Spotify", "Steam", "Paint"]);
    const [text, want] = d.one([[`sesi yüzde ${level} yap`, `volume:${level}`], [`sesi ${level} yap`, `volume:${level}`], [`${app} aç`, `open_app:${app}`], [`${app} uygulamasını aç`, `open_app:${app}`], [`${app} açar mısın`, `open_app:${app}`], [`${app} kapat`, `close_app:${app}`]] as const);
    const line = said(d, text);
    const { reply, acts } = await soyle([line]);
    return acts.trim() === want && !LEAK.test(reply) ? undefined : `"${line}" → {${acts}} ${reply}`;
  });
  run("Almanca ve İngilizce: hesap, sayaç, ses, uygulama", TRIES * 2, async (d) => {
    const lang = d.one(["de", "en"] as const);
    const de = lang === "de";
    const [a, b, n, app] = [d.int(1, 900), d.int(1, 900), d.int(1, 59), d.one(["Discord", "Spotify", "Steam", "Paint"])];
    const [text, ok] = d.one<() => [string, (r: Awaited<ReturnType<typeof soyle>>) => boolean]>([
      () => [de ? `Was ist ${a} plus ${b}?` : `What is ${a} plus ${b}?`, (r) => r.reply.replace(/(\d)[.,](?=\d{3}\b)/g, "$1").includes(String(a + b)) && !r.acts],
      () => [de ? `Stelle einen Timer auf ${n} ${n === 1 ? "Minute" : "Minuten"}` : `Set a timer for ${n} ${n === 1 ? "minute" : "minutes"}`, (r) => r.clock === `18:${String(n).padStart(2, "0")}` && !r.acts],
      () => [de ? `Lautstärke auf ${n} Prozent` : `Set the volume to ${n} percent`, (r) => r.acts === `volume:${n}`],
      () => {
        const up = d.odds(0.5);
        return [d.one(de ? [`Mach ${up ? "lauter" : "leiser"}`, `Mach es ${up ? "lauter" : "leiser"}`, `Mach die Musik ${up ? "lauter" : "leiser"}`] : [`Turn ${up ? "up" : "down"} the volume`, `Turn it ${up ? "up" : "down"}`, `Make it ${up ? "louder" : "quieter"}`]), (r) => r.acts === `volume:${up ? "+15" : "-15"}`];
      },
      () => [d.one(de ? [`Stell die Lautstärke auf ${n}`, `Mach die Lautstärke auf ${n} Prozent`] : [`Turn the volume to ${n}`, `Can you set the volume to ${n} percent`]), (r) => r.acts === `volume:${n}`],
      () => [de ? `Kannst du ${app} öffnen?` : `Can you open ${app}?`, (r) => r.acts === `open_app:${app}`],
      () => {
        const [h, m] = [d.int(0, 23), d.one([0, 5, 15, 30, 45])];
        const mm = String(m).padStart(2, "0");
        return [de ? d.one([`Weck mich um ${h}:${mm} Uhr`, `Stell einen Wecker auf ${h}:${mm}`]) : d.one([`Wake me up at ${h % 12 || 12}:${mm} ${h < 12 ? "am" : "pm"}`, `Set an alarm for ${h}:${mm}`]), (r) => r.clock === `${String(h).padStart(2, "0")}:${mm}` && !r.acts];
      },
      () => [de ? `Öffne ${app}` : `Open ${app}`, (r) => r.acts === `open_app:${app}`],
      () => [de ? `Schließe ${app}` : `Close ${app}`, (r) => r.acts === `close_app:${app}`],
    ])();
    const line = `${d.one(["", "", "Velmor, "])}${text}${d.odds(0.2) ? (de ? " bitte" : " please") : ""}`;
    const r = await soyle([line], lang);
    return ok(r) && !LEAK.test(r.reply) ? undefined : `${lang} "${line}" → {${r.acts}} ${r.clock} ${r.reply}`;
  });
  const real = Object.values(ANA).flat().map((s) => s.say.at(-1)!);
  run("bozuk ve karışık sözde çökmez, tehlikeli iş yapmaz, kod sızdırmaz", TRIES * 4, async (d) => {
    const words = `${d.one(real)} ${d.odds(0.5) ? d.one(real) : ""}`.trim().split(" ");
    const kind = d.int(0, 5);
    let text = words.join(" ");
    if (kind === 0) text = [...words].sort(() => d.next() - 0.5).join(" ");
    else if (kind === 1) text = words.map((w) => (d.odds(0.4) && w.length > 3 ? w.slice(0, -1) + d.one([..."aeıikmnr"]) : w)).join(" ");
    else if (kind === 2) text = words.slice(0, d.int(1, words.length)).join(" ");
    else if (kind === 3) text = Array.from({ length: d.int(1, 40) }, () => d.one([..."abcçdefgğhıijklmnoöprsştuüvyz 0123456789.,?!'\"%+-*/()<>&😀\n"])).join("");
    else if (kind === 4) text = `${words.join(" ")} ${d.int(-9, 99999)}`;
    const { reply, acts } = await soyle([text]);
    if (DANGER.test(acts) && !/kapa|uyut|uyku|yeniden|sil|temizle|boşalt/i.test(text)) return `"${text}" tehlikeli iş: ${acts}`;
    if (LEAK.test(reply) && !LEAK.test(text)) return `"${text}" → ${reply.slice(0, 200)}`;
    // "Dur", "sus", "iptal" yalnızca susturur.
    return text.trim() && !/^\W*(?:dur|sus|iptal|vazgeç|tamam dur)\W*$/i.test(text) && !reply.trim() && !acts ? `"${text}" cevapsız kaldı` : undefined;
  });
  it("sınama düzeneği anlaşılmayanı ayırır", () => expect(LOST.test("Bunu anlayamadım")).toBe(true));
});

describe("kayıt", () => {
  const junk = (d: Dice, deep = 0): unknown => d.one<() => unknown>([
    () => null, () => undefined, () => d.int(-1e6, 1e6), () => NaN, () => "", () => "yazı <b>", () => d.odds(0.5), () => "x".repeat(300),
    () => (deep > 2 ? 0 : Array.from({ length: d.int(0, 4) }, () => junk(d, deep + 1))), () => (deep > 2 ? {} : { id: junk(d, deep + 1), name: junk(d, deep + 1), text: junk(d, deep + 1), at: junk(d, deep + 1), steps: junk(d, deep + 1) }),
  ])();
  run("bozuk kayıt uygulamayı düşürmez, düzelen kayıt aynen açılır", TRIES * 10, (d) => {
    const good = JSON.parse(JSON.stringify(reviveState(null, "desktop"))) as Record<string, unknown>;
    for (const key of Object.keys(good)) if (d.odds(0.4)) good[key] = junk(d);
    if (good.settings && typeof good.settings === "object") for (const key of Object.keys(good.settings)) if (d.odds(0.2)) (good.settings as Record<string, unknown>)[key] = junk(d);
    const kind = d.one(["desktop", "web"] as const);
    const once = reviveState(good, kind);
    const data = new Map([["jarvis.state", JSON.stringify(once)]]);
    const store = new Store(kind, { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
    if (JSON.stringify(store.state) !== JSON.stringify(once)) return "yeniden açılınca değişti";
    store.importJson(store.exportJson());
    return JSON.stringify(store.state.settings) === JSON.stringify(once.settings) && JSON.stringify(store.state.routines) === JSON.stringify(once.routines) ? undefined : "yedekten dönünce değişti";
  });
});

describe("oyun uygunluğu", () => {
  const GPU = ["NVIDIA GeForce RTX 3060 Laptop GPU", "AMD Radeon(TM) Vega 8 Graphics", "NVIDIA GeForce GTX 1650", "Intel(R) UHD Graphics 620", "AMD Radeon RX 6700 XT", "Bilinmeyen", "NVIDIA GeForce RTX 5090", ""];
  const CPU = ["AMD Ryzen 5 3500U with Radeon Vega Mobile Gfx", "Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz", "13th Gen Intel(R) Core(TM) i7-13700K", "AMD Ryzen 7 7800X3D 8-Core Processor", "Snapdragon X", ""];
  run("her parça ve gereksinimde tutarlı", TRIES * 10, (d) => {
    const html = (g: string, c: string, m: number) => `<ul><li><strong>Processor:</strong> ${c}<br></li><li><strong>Memory:</strong> ${m} GB RAM<br></li><li><strong>Graphics:</strong> ${g}<br></li></ul>`;
    const min = parseWants(html(d.one(GPU), d.one(CPU), d.int(1, 16)));
    const best = d.odds(0.3) ? null : parseWants(html(d.one(GPU), d.one(CPU), d.int(4, 32)));
    if (!min) return "gereksinim okunamadı";
    const game = { name: "Deneme", from: "Steam", min, best: best ?? undefined };
    const pc = { cpu: d.one(CPU), gpus: [d.one(GPU)], memory: d.int(4, 64) * 1024 ** 3 };
    const fit = compare(game, pc);
    const more = compare(game, { ...pc, gpus: [...pc.gpus, "NVIDIA GeForce RTX 5090"], memory: pc.memory * 2 });
    const rank = { unknown: -1, low: 0, ok: 1, great: 2 };
    if (fit.level !== "unknown" && more.level !== "unknown" && rank[more.level] < rank[fit.level]) return `güçlenince kötüleşti: ${fit.level} → ${more.level}`;
    if (fit.frames && !(fit.frames.every((n) => Number.isFinite(n) && n > 0) && fit.frames[0] >= fit.frames[2])) return `kare hızı bozuk: ${fit.frames}`;
    if (fit.gauges.some((g) => g.share !== null && !Number.isFinite(g.share))) return "ibre bozuk";
    return LEAK.test(sayFit(fit)) ? sayFit(fit) : undefined;
  });
  const real = Object.values(ANA).flat().flatMap((s) => s.say);
  it("başka sözleri üstüne almaz", () => expect(real.filter((s) => fitWish(s, "tr") !== null)).toEqual([]));
});
