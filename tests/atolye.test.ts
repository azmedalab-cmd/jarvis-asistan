import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { folderOf, Models, rank } from "../electron/models";
import { build, HEAD, jsonLength, plan, slim } from "../src/atolye/glb";
import { Grips, place, type Hand, type Table, type Target } from "../src/atolye/grips";
import { Hologram } from "../src/atolye/hologram";
import { readable } from "../src/atolye/names";
import { computer, motor, reading } from "../src/atolye/samples";
import { partInfo } from "../src/atolye/parts";
import { narrator, storyOf } from "../src/atolye/tell";
import { CLOSED, forJarvis, readWish, spoken, toEnglish, type View } from "../src/atolye/words";
import type { PcInfo } from "../src/core/types";
import type { Fetcher } from "../src/core/world";

// ---- GLB ----

/** Bir üçgen, bir resim ve bir dış bağlantı taşıyan dosya */
function glb(change: (json: any) => void = () => {}, picture = 1000): Uint8Array {
  const points = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]);
  const bin = new Uint8Array(picture + 36 + 8);
  bin.fill(7, 0, picture);
  bin.set(new Uint8Array(points.buffer), picture);
  bin.set(new Uint8Array(new Uint16Array([0, 1, 2]).buffer), picture + 36);
  const json: any = {
    asset: { version: "2.0", generator: "deneme" }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: "Piston", mesh: 0, extras: { x: 1 } }],
    meshes: [{ name: "m", primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }],
    images: [{ bufferView: 0, mimeType: "image/png" }, { uri: "https://kotu.example/iz.png" }],
    accessors: [{ bufferView: 1, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 2, 0] }, { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: picture }, { buffer: 0, byteOffset: picture, byteLength: 36 }, { buffer: 0, byteOffset: picture + 36, byteLength: 6 }],
    buffers: [{ byteLength: bin.length }],
  };
  change(json);
  const p = { json, views: [{ from: 0, length: bin.length, to: 0 }], bytes: bin.length, triangles: 1, parts: 1 };
  return build(p, () => bin);
}
const read = (file: Uint8Array) => {
  const n = jsonLength(file);
  return { json: JSON.parse(new TextDecoder().decode(file.subarray(HEAD, HEAD + n))), bin: file.subarray(HEAD + n + 8) };
};

describe("GLB", () => {
  it("yalnızca biçimi alır: resim, malzeme ve dış bağlantı kalmaz", () => {
    const file = glb();
    const small = slim(file);
    const { json, bin } = read(small);
    expect(small.length).toBeLessThan(file.length - 900);
    expect(JSON.stringify(json)).not.toMatch(/kotu|image|material|texture|extras/);
    expect(json.nodes[0]).toEqual({ name: "Piston", mesh: 0 });
    expect([...new Float32Array(bin.slice(0, 36).buffer)]).toEqual([0, 0, 0, 1, 0, 0, 0, 2, 0]);
    expect([...new Uint16Array(bin.slice(36, 42).buffer)]).toEqual([0, 1, 2]);
  });

  it("indirmeden önce hangi baytların gerektiğini ve üçgen sayısını söyler", () => {
    const file = glb();
    const n = jsonLength(file);
    const p = plan(file.subarray(HEAD, HEAD + n), file.length);
    expect(p).toMatchObject({ triangles: 1, parts: 1, bytes: 44 });
    expect(p.views.map((v) => v.from)).toEqual([HEAD + n + 8 + 1000, HEAD + n + 8 + 1036]);
  });

  it.each<[string, (j: any) => void]>([
    ["dışarıdaki dosya", (j) => (j.buffers[0].uri = "https://kotu.example/a.bin")],
    ["dosyanın dışını gösteren bölüm", (j) => (j.bufferViews[1].byteLength = 1e9)],
    ["eksi yer", (j) => (j.bufferViews[1].byteOffset = -4)],
    ["bölümünden uzun liste", (j) => (j.accessors[0].count = 4000)],
    ["olmayan liste", (j) => (j.meshes[0].primitives[0].indices = 99)],
    ["kendine dönen dal", (j) => (j.nodes[0].children = [0])],
    ["sıkıştırılmış model", (j) => (j.extensionsRequired = ["KHR_draco_mesh_compression"])],
    ["boş model", (j) => (j.meshes = [])],
  ])("reddeder: %s", (_ad, change) => {
    expect(() => slim(glb(change))).toThrow();
  });

  it("3D olmayan dosyayı tanır", () => {
    expect(() => slim(new TextEncoder().encode("<!doctype html><p>merhaba dünya</p>"))).toThrow("3D model değil");
    expect(() => slim(new Uint8Array(4))).toThrow();
  });
});

// ---- Arama ----

const uid = (n: number) => n.toString(16).padStart(32, "a");
const row = (n: number, name: string, more: object = {}) => ({ uid: uid(n), name, likeCount: 10, license: { label: "CC Attribution" }, user: { displayName: "Ada" }, thumbnails: { images: [{ url: "https://media.sketchfab.com/x.jpg", width: 256 }] }, ...more });

describe("Model arama", () => {
  it("adı uyanı öne alır, başka şeyin adında geçeni ayırır", () => {
    const hits = rank([row(1, "Eiffel Tower Telephone", { likeCount: 5000 }), row(2, "Eiffel Tower, Paris, printable monument"), row(3, "Tower Bridge")], "eiffel tower");
    expect(hits.filter((h) => h.exact).map((h) => h.id)).toEqual([uid(2)]);
    expect(rank([row(1, "Hagia Sophia Doorbell")], "hagia sophia")[0]!.exact).toBe(false);
    expect(rank([row(1, "V8 Engine"), row(2, "Engine Car Candle")], "engine").map((h) => h.exact)).toEqual([true, false]);
    expect(rank([row(1, "Low Poly Gears - rigged")], "gear")[0]!.exact).toBe(true);
  });

  it("açık lisanslı olmayanı ve yaş sınırı olanı göstermez", () => {
    expect(rank([row(1, "Engine", { license: { label: "Free Standard" } }), row(2, "Engine", { license: null }), row(3, "Engine", { license: { label: "CC Attribution-NoDerivs" } }), row(4, "Engine", { isAgeRestricted: true }), { uid: "../../x", name: "Engine", license: { label: "CC0" } }], "engine")).toEqual([]);
  });

  let folder = "";
  afterEach(() => folder && rm(folder, { recursive: true, force: true }));

  /** İnternetin yerine geçer; istenen adresleri yazar. */
  function net(rows: object[], files: Record<string, Uint8Array>, to = "https://cdn.hf.co/dosya/") {
    const asked: string[] = [];
    const index = gzipSync(JSON.stringify(Object.fromEntries([...Object.keys(files), ...Array.from({ length: 1500 }, (_, i) => uid(90_000 + i))].map((id, i) => [id, `glbs/000-${String(i % 160).padStart(3, "0")}/${id}.glb`]))));
    const fetcher = vi.fn(async (address: string, init: any) => {
      asked.push(address);
      const url = new URL(address);
      if (url.host === "api.sketchfab.com") return Response.json({ results: rows });
      if (url.host === "media.sketchfab.com") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
      if (url.pathname.endsWith("object-paths.json.gz")) return new Response(index);
      const id = url.pathname.split("/").at(-1)!.replace(".glb", "");
      if (url.host === "huggingface.co") return new Response(null, { status: 302, headers: { location: to + id } });
      const [, from, end] = /bytes=(\d+)-(\d+)/.exec(init.headers.range)!.map(Number);
      const file = files[id]!;
      return new Response(file.slice(from, end! + 1), { status: 206, headers: { "content-range": `bytes ${from}-${Math.min(end!, file.length - 1)}/${file.length}` } });
    });
    return { asked, fetcher: fetcher as unknown as typeof fetch };
  }

  it("bulur, yalnızca biçimi indirir, saklar ve ikinci kez internete gitmez", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "atolye-"));
    const { asked, fetcher } = net([row(1, "Engine")], { [uid(1)]: glb(undefined, 400_000) });
    const models = new Models(folder, fetcher);
    const { found } = await models.search("engine");
    expect(found).toMatchObject([{ id: uid(1), name: "Engine", author: "Ada", license: "CC Attribution", parts: 1, triangles: 1, saved: false }]);
    expect(found[0]!.thumb).toBe("data:image/jpeg;base64,AQID");
    const { bytes, credit } = await models.load(uid(1), "engine");
    expect(bytes.length).toBeLessThan(2000);
    expect(credit).toMatchObject({ author: "Ada", link: `https://sketchfab.com/3d-models/${uid(1)}` });

    const before = asked.length;
    const again = new Models(folder, fetcher);
    expect((await again.search("Engine")).found).toMatchObject([{ id: uid(1), saved: true }]);
    expect((await again.load(uid(1), "engine")).bytes.length).toBe(bytes.length);
    expect(asked.length).toBe(before);
    expect((await readdir(folder)).some((x) => x.endsWith(".yeni"))).toBe(false);
    expect(JSON.parse(await readFile(path.join(folder, `${uid(1)}.json`), "utf8")).asked).toEqual(["engine"]);
  });

  it("izinli olmayan adrese yönlendirilince gitmez", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "atolye-"));
    const { asked, fetcher } = net([row(1, "Engine")], { [uid(1)]: glb() }, "https://hf.co.kotu.example/");
    expect(await new Models(folder, fetcher).search("engine")).toEqual({ found: [], near: [] });
    expect(asked.some((a) => a.includes("kotu"))).toBe(false);
  });

  it("uyan yoksa yakınları ayrıca söyler, bilinmeyen numarayı açmaz", async () => {
    folder = await mkdtemp(path.join(tmpdir(), "atolye-"));
    const models = new Models(folder, net([row(1, "Hagia Sophia Doorbell")], { [uid(1)]: glb() }).fetcher);
    const { found, near } = await models.search("hagia sophia");
    expect(found).toEqual([]);
    expect(near.map((n) => n.name)).toEqual(["Hagia Sophia Doorbell"]);
    await expect(models.load("../../kayitlar", "x")).rejects.toThrow();
    await expect(models.load(uid(5), "x")).rejects.toThrow("önce aramak");
  });

  it("listede olmayan numarayı bulmaz", () => {
    const key = (id: string) => parseInt(id.slice(0, 11), 16) * 256;
    const index = Float64Array.from([key("0".repeat(32)) + 3, key("f".repeat(32)) + 159]).sort();
    expect(folderOf(index, "0".repeat(32))).toBe(3);
    expect(folderOf(index, "f".repeat(32))).toBe(159);
    expect(folderOf(index, "7".repeat(32))).toBeNull();
  });
});

// ---- Eller ----

function table(at: Target | null = { model: 1, part: 2 }) {
  const log: string[] = [];
  const state = { at, spread: 0, zoom: 1, x: 0, y: 0, yaw: 0, splits: true, card: false };
  const t: Table = {
    at: () => state.at,
    active: () => 1,
    spreadOf: () => state.spread,
    splits: () => state.splits,
    grab: (x) => log.push(`grab ${x.part ?? "-"}`),
    drop: (x) => log.push(`drop ${x.part ?? "-"}`),
    turn: (_m, dx) => void (state.yaw += dx),
    move: (_m, dx, dy) => ((state.x += dx), void (state.y += dy)),
    zoom: (_m, f) => void (state.zoom *= f),
    pull: (x, dx) => log.push(`pull ${x.part} ${dx.toFixed(2)}`),
    spread: (_m, v) => void (state.spread = v),
    whole: () => log.push("whole"),
    press: () => state.card && !!log.push("card"),
  };
  return { t, log, state };
}
const hand = (id: number, x: number, grip: Hand["grip"], more: Partial<Hand> = {}): Hand => ({ id, x, y: 0.5, grip, roll: 0, confidence: 0.9, lost: false, ...more });

describe("Atölye'de eller", () => {
  it("parmak ucuyla çevirir, yumrukla taşır", () => {
    const { t, state, log } = table();
    const g = new Grips(t);
    g.update([hand(1, 0.4, "pinch")], 0, 2);
    g.update([hand(1, 0.5, "pinch")], 40, 2);
    expect(state.yaw).toBeCloseTo(0.2);
    g.update([hand(1, 0.5, "open")], 80, 2);
    g.update([hand(1, 0.5, "fist")], 120, 2);
    g.update([hand(1, 0.6, "fist", { y: 0.6 })], 160, 2);
    expect(state.x).toBeCloseTo(0.2);
    expect(state.y).toBeCloseTo(0.1);
    expect(log).toEqual(["grab -", "drop -", "grab -"]);
  });

  it("iki elle büyütür; ikinci elin modele değmesi gerekmez, biri bırakınca model sıçramaz", () => {
    const { t, state } = table();
    const g = new Grips(t);
    g.update([hand(1, 0.4, "pinch")], 0, 1);
    state.at = null;
    g.update([hand(1, 0.4, "pinch"), hand(2, 0.6, "pinch")], 40, 1);
    g.update([hand(1, 0.3, "pinch"), hand(2, 0.7, "pinch")], 80, 1);
    expect(state.zoom).toBeCloseTo(2);
    expect(state.yaw).toBe(0);
    g.update([hand(1, 0.3, "pinch"), hand(2, 0.7, "open")], 120, 1);
    expect([state.yaw, state.x]).toEqual([0, 0]);
  });

  it("güvenilmeyen el tutamaz; kısa süre kaybolan el tuttuğunu bırakmaz, gidince model yerinde kalır", () => {
    const { t, state, log } = table();
    const g = new Grips(t);
    g.update([hand(1, 0.4, "pinch", { confidence: 0.3 })], 0, 1);
    expect(log).toEqual([]);
    g.update([hand(1, 0.4, "pinch")], 40, 1);
    g.update([hand(1, 0.9, "pinch", { lost: true })], 80, 1);
    expect(state.yaw).toBe(0);
    expect(log).toEqual(["grab -"]);
    g.update([], 600, 1);
    expect(log).toEqual(["grab -", "drop -"]);
    expect(state.yaw).toBe(0);
  });

  it("iki açık el modeli dağıtır, yarım bırakınca tamamlar, yaklaşınca toplar", () => {
    const { t, state } = table();
    const g = new Grips(t);
    const both = (gap: number, at: number, grip: Hand["grip"] = "open") => g.update([hand(1, 0.5 - gap / 2, grip), hand(2, 0.5 + gap / 2, grip)], at, 1);
    both(0.2, 0);
    both(0.24, 300);
    expect(state.spread).toBe(0);
    for (let i = 0; i <= 10; i++) both(0.24 + i * 0.035, 340 + i * 40);
    expect(state.spread).toBeGreaterThan(0.5);
    g.update([], 1200, 1);
    expect(state.spread).toBe(1);
    both(0.7, 2000);
    for (let i = 0; i <= 14; i++) both(0.7 - i * 0.04, 2300 + i * 40);
    g.update([], 3400, 1);
    expect(state.spread).toBe(0);
  });

  it("dağıttıktan sonra inen eller modeli toplamaz; durup yaklaşınca toplar", () => {
    const { t, state } = table();
    const g = new Grips(t);
    let at = 0;
    const slide = (from: number, to: number) => {
      for (let i = 0; i <= 10; i++) {
        const gap = from + ((to - from) * i) / 10;
        g.update([hand(1, 0.5 - gap / 2, "open"), hand(2, 0.5 + gap / 2, "open")], (at += 45), 1);
      }
    };
    slide(0.2, 0.2);
    slide(0.2, 0.7);
    expect(state.spread).toBe(1);
    slide(0.7, 0.25);
    expect(state.spread).toBe(1);
    slide(0.25, 0.6);
    slide(0.6, 0.6);
    slide(0.6, 0.6);
    slide(0.6, 0.2);
    expect(state.spread).toBe(0);
  });

  it("elleri kaldırmak ve kısa bir an açmak modeli dağıtmaz", () => {
    const { t, state } = table();
    const g = new Grips(t);
    g.update([hand(1, 0.45, "open"), hand(2, 0.55, "open")], 0, 1);
    g.update([hand(1, 0.2, "open"), hand(2, 0.8, "open")], 60, 1);
    g.update([hand(1, 0.2, "none"), hand(2, 0.8, "none")], 500, 1);
    expect(state.spread).toBe(0);
  });

  it("tek parça model ayrılmaz, söylenir", () => {
    const { t, state, log } = table();
    state.splits = false;
    const g = new Grips(t);
    for (let i = 0; i < 12; i++) g.update([hand(1, 0.45 - i * 0.03, "open"), hand(2, 0.55 + i * 0.03, "open")], i * 60, 1);
    expect(state.spread).toBe(0);
    expect(log).toContain("whole");
  });

  it("dağılmış modelde parçayı tutar; seçenek kartı modelden önce gelir", () => {
    const { t, state, log } = table();
    state.spread = 1;
    const g = new Grips(t);
    g.update([hand(1, 0.4, "pinch")], 0, 1);
    g.update([hand(1, 0.5, "pinch")], 40, 1);
    expect(log).toEqual(["grab 2", "pull 2 0.00", "pull 2 0.10"]);
    state.card = true;
    g.update([], 100, 1);
    g.update([hand(3, 0.4, "pinch")], 140, 1);
    g.update([hand(3, 0.6, "pinch")], 180, 1);
    expect(log.slice(3)).toEqual(["drop 2", "card"]);
  });

  it("elin yeri, kırpılan görüntüde de elin üstüne düşer", () => {
    // 4:3 görüntü 16:9 pencerede üstten ve alttan kırpılır.
    expect(place({ aspect: 4 / 3 }, { x: 0.2, y: 0.5 }, 16 / 9)).toEqual({ x: 0.2, y: 0.5 });
    expect(place({ aspect: 4 / 3 }, { x: 0.5, y: 0.125 }, 16 / 9).y).toBeCloseTo(0);
    expect(place({ aspect: 4 / 3 }, { x: 0.25, y: 0.3 }, 1)).toMatchObject({ y: 0.3 });
  });
});

// ---- Modeller ----

const PC: PcInfo = { cpu: 20, memory: { used: 4 * 2 ** 30, total: 16 * 2 ** 30 }, disks: [{ name: "C:", used: 99e9, total: 100e9 }, { name: "E:", used: 10e9, total: 100e9 }], temperature: null };

describe("Atölye'nin modelleri", () => {
  it("örnek motorun her parçasının adı, açıklaması ve gideceği yer vardır; hafiftir", () => {
    const parts = motor();
    expect(parts.length).toBeGreaterThan(12);
    expect(new Set(parts.map((p) => p.name)).size).toBe(parts.length);
    for (const p of parts) {
      expect(p.note).toMatch(/\.$/);
      expect(p.positions.every(Number.isFinite)).toBe(true);
      expect(Math.max(...p.center.map(Math.abs))).toBeLessThan(0.7);
    }
    expect(parts.reduce((n, p) => n + p.index.length / 3, 0)).toBeLessThan(20_000);
  });

  it("bilgisayarda takılı disk kadar disk vardır; dolu olan ısınır, okunamayan değer yazılmaz", () => {
    const parts = computer(PC, true);
    expect(parts.filter((p) => p.live?.startsWith("disk")).map((p) => p.name)).toEqual(["Disk C:", "Disk E:"]);
    expect(reading("disk:C:", PC)!.heat).toBe(1);
    expect(reading("disk:E:", PC)!.heat).toBe(0);
    expect(reading("heat", PC)).toBeNull();
    expect(reading("heat", { ...PC, temperature: 96 })).toEqual({ text: "96°", heat: 1 });
    expect(reading("memory", PC)!.text).toBe("4 / 16 GB");
    expect(computer(PC, false).some((p) => p.name === "Pil")).toBe(false);
  });

  it("dağılır, toplanır ve elle çekilen parça yerine döner", () => {
    const m = new Hologram(1, { title: "Motor", kind: "motor" }, motor());
    const run = () => {
      for (let i = 0; i < 400 && m.step(1 / 60, 0.05); i++);
    };
    run();
    m.spread = 1;
    run();
    const top = m.parts.find((p) => p.name === "Külbütör kapağı")!;
    expect(top.mesh.position.y).toBeCloseTo(top.home.y + 0.76, 1);
    m.pull(m.parts.indexOf(top), top.home.clone(), 0.3);
    run();
    m.spread = 0;
    run();
    for (const p of m.parts) expect(p.mesh.position.distanceTo(p.home)).toBeLessThan(0.01);
    // Duran model çizim istemez.
    expect(m.step(1 / 60, 0.05)).toBe(false);
  });

  it("parça adlarını okunur yapar, ad verilmemişse uydurmaz", () => {
    expect(readable("oilPanCap_lambert2_0")).toBe("Oil Pan Cap");
    expect(readable("BUDILNIK_korpus_0")).toBe("BUDILNIK korpus");
    for (const x of ["Object_4", "Cube.028__0", "defaultMaterial", "Icosphere__0", "", "polySurface12"]) expect(readable(x)).toBeNull();
  });
});

// ---- Sözler ----

describe("Modeli bırakınca", () => {
  /** Saniyede `speed` radyan çevirip bırakır; bıraktıktan sonra ne kadar döndüğünü verir. */
  const glide = (speed: number, wait = 0) => {
    const m = new Hologram(1, { title: "Motor", kind: "motor" }, motor());
    m.held = 1;
    for (let i = 0; i < 12; i++) m.turn(speed / 30, 0, 0, 1 / 30, i * 33);
    m.held = 0;
    m.letGo(11 * 33 + wait);
    const at = m.quaternion.clone();
    for (let i = 0; i < 120; i++) m.step(1 / 60, 0.1);
    return at.angleTo(m.quaternion);
  };
  it("bırakıldığı yerde kalır", () => {
    expect(glide(2.5)).toBeLessThan(0.001);
    expect(glide(8, 200)).toBeLessThan(0.001);
  });
  it("hızlı savrulunca biraz süzülüp durur", () => {
    expect(glide(8)).toBeGreaterThan(0.5);
    expect(glide(30)).toBeLessThan(1.3);
  });
});

describe("Atölye'de yazılan sözler", () => {
  it.each([
    ["sıfırla", { do: "reset" }], ["Hepsini sıfırla", { do: "reset" }], ["parçalarına ayır", { do: "split" }], ["geri topla", { do: "join" }],
    ["bilgisayarımı göster", { do: "pc" }], ["Bilgisayarım", { do: "pc" }], ["örnek motor", { do: "motor" }], ["bunu anlat", { do: "present" }], ["sunum", { do: "present" }],
    ["dur", { do: "stop" }], ["dosya aç", { do: "file" }], ["kapat", { do: "close" }],
    ["motor", { do: "show", what: "motor", fresh: false }],
    ["Bana bir motor göster", { do: "show", what: "motor", fresh: false }],
    ["Eyfel Kulesi", { do: "show", what: "Eyfel Kulesi", fresh: false }],
    ["Eyfel Kulesi'ni göster", { do: "show", what: "Eyfel Kulesi", fresh: false }],
    ["başka bir araba getir", { do: "show", what: "araba", fresh: true }],
    ["bilgisayar", { do: "show", what: "bilgisayar", fresh: false }],
  ])("%s", (text, wish) => expect(readWish(text)).toEqual(wish));

  it("seçenek varken sırayla seçilir, yokken sayı aranır", () => {
    expect(readWish("ikinci", true)).toEqual({ do: "pick", n: 2 });
    expect(readWish("3", true)).toEqual({ do: "pick", n: 3 });
    expect(readWish("birinciyi getir", true)).toEqual({ do: "pick", n: 1 });
    expect(readWish("3")).toMatchObject({ do: "show" });
    expect(readWish("bana göster")).toBeNull();
  });

  it("İngilizceye çevirir: sözlük, Vikipedi, olmazsa olduğu gibi", async () => {
    const none = vi.fn(async () => { throw new Error("internet yok"); });
    const first = async (x: string, get: Fetcher = none) => (await toEnglish(x, "tr", get)).queries[0];
    for (const [tr, en] of [["motor", "engine"], ["uçağı", "airplane"], ["Kalbi", "human heart"], ["arabalar", "car"], ["burnu", "nose"], ["köpek balığını", "shark"], ["kırmızı spor arabasını", "sports car"], ["mavi balina", "blue whale"], ["v8 motoru", "v8 engine"], ["kedi iskeleti", "cat skeleton"], ["timsah", "crocodile"], ["ayı", "bear"], ["ay", "moon"]]) expect(await first(tr!)).toBe(en);
    expect(none).not.toHaveBeenCalled();
    expect(await first("Porsche 911")).toBe("Porsche 911");
    expect((await toEnglish("engine", "en", none)).queries).toEqual(["engine"]);
    expect(await toEnglish("tesla motoru", "tr", none)).toMatchObject({ queries: ["tesla engine", "tesla motoru"], near: "engine" });
  });

  it("Vikipedi'de önce tam başlığa, sonra benzerine bakar; anlam ayrımı sayfasını almaz", async () => {
    const page = (title: string, en: string, more = {}) => ({ title, langlinks: [{ title: en }], ...more });
    const wiki = (exact: object[], like: object[] = []) => async (url: string) => JSON.stringify({ query: { pages: /titles=/.test(url) ? exact : like } });
    const first = async (x: string, get: Fetcher) => (await toEnglish(x, "tr", get)).queries[0];
    expect(await first("merkezkaç", wiki([page("Merkezkaç", "Centrifugal (force)")]))).toBe("Centrifugal");
    expect(await first("zurna", wiki([page("Zurna", "Zurna", { pageprops: { disambiguation: "" } })], [page("Zurna (çalgı)", "Sorna")]))).toBe("Sorna");
    // Başı uymayan ilk sonuç eskiden doğru sanılıyordu.
    expect(await first("zurna", wiki([], [page("Zurnacı Mehmet", "Mehmet")]))).toBe("zurna");
    expect(await first("kulesi pisa", wiki([], [page("Bambaşka", "Other")]))).toBe("tower pisa");
  });

  it("son kelimesi atılınca bulunan maddeden önce sözün tamamını arar", async () => {
    const wiki = async (url: string) => JSON.stringify({ query: { pages: /titles=/.test(url) ? [{ title: "Minecraft", langlinks: [{ title: "Minecraft" }] }] : [] } });
    expect((await toEnglish("Minecraft kılıcı", "tr", wiki)).queries.slice(0, 2)).toEqual(["minecraft sword", "Minecraft"]);
    expect((await toEnglish("Minecraft", "tr", wiki)).queries[0]).toBe("Minecraft");
  });

  it("anlatılacak maddeyi modelin İngilizcesiyle doğrular", async () => {
    const say = `Uzunca bir ilk cümle burada durur ve konuyu tanıtır. İkinci cümle de biraz ayrıntı verir. ${"Dinlenmeyecek kadar uzun ".repeat(9)}bir cümle. Üçüncü cümle parçalardan sonra söylenir.`;
    const get = async (url: string) => {
      const u = new URL(url);
      const titles = u.searchParams.get("titles")!;
      const pages = u.host.startsWith("en") ? [{ title: "Eagle", langlinks: [{ title: "Kartal (kuş)" }] }] : /kuş/.test(titles) ? [{ title: "Kartal (kuş)", extract: say, langlinks: [{ title: "Eagle" }] }] : [{ title: "Kartal", extract: "Kartal, İstanbul'un bir ilçesidir ve Anadolu yakasında yer alan bir yerleşimdir.", langlinks: [{ title: "Kartal, Istanbul" }] }];
      return JSON.stringify({ query: { pages } });
    };
    const story = await storyOf("kartal", "eagle", "tr", get);
    expect(story).toMatchObject({ title: "Kartal (kuş)", rest: ["Üçüncü cümle parçalardan sonra söylenir."] });
    expect(story!.first).toHaveLength(2);
  });

  it("sunum: bilinen parçalar Türkçe anlatılır, bilinmeyene anlam uydurulmaz", async () => {
    const offline: Fetcher = async () => { throw new Error("internet yok"); };
    const tell = narrator(() => "tr", offline);
    const named = (names: string[]) => motor().slice(0, names.length).map((p, i) => { const { note: _, ...rest } = p; return { ...rest, name: names[i]! }; });
    const web = await tell(new Hologram(1, { title: "V8 Engine", kind: "web", asked: "motor", words: "engine" }, named(["Crankshaft", "Parça 2", "Zorb Fender LP", "Piston", "Piston"])));
    const text = web.map((l) => l.text).join(" ");
    expect(text).toMatch(/Vikipedi'ye şu an ulaşamadım/);
    expect(text).toMatch(/Krank mili\. Pistonların gidip gelmesini/);
    expect(text).not.toMatch(/Zorb|Parça 2/);
    expect(web.filter((l) => l.text.startsWith("Piston."))).toHaveLength(1);
    expect((await tell(new Hologram(2, { title: "X", kind: "web", asked: "x" }, named(["Parça 1", "Parça 2"])))).at(-1)!.text).toMatch(/tek tek anlatmıyorum/);
    const empty = narrator(() => "tr", async () => JSON.stringify({ query: { pages: [] } }));
    expect((await empty(new Hologram(3, { title: "X", kind: "web", asked: "x" }, named(["Parça 1"]))))[0]!.text).toMatch(/güvenilir bir bilgi bulamadım/);
  });

  it("sunum: örnek motorda pistonlar bir kez anlatılır, bilgisayarda canlı değer söylenir", async () => {
    const tell = narrator(() => "tr", async () => { throw new Error("internet yok"); });
    const engine = await tell(new Hologram(2, { title: "Örnek motor", kind: "motor" }, motor()));
    expect(engine.filter((l) => /^Piston/.test(l.text))).toHaveLength(1);
    expect(engine.at(-2)!.text).toMatch(/dört adımda/);
    const info: PcInfo = { ...PC, cpu: 40 };
    const pc = await tell(new Hologram(3, { title: "Bilgisayarınız", kind: "pc" }, computer(info, true)), info);
    expect(pc.map((l) => l.text).join(" ")).toMatch(/İşlemci\. .* Şu an yüzde 40 çalışıyor\./);
  });

  it("parça adını Türkçeye çevirir; yarısını bildiği adı çevirmez", () => {
    expect(partInfo("Front Left Wheel")).toEqual({ name: "Ön sol tekerlek", note: "" });
    expect(partInfo("Cylinder Heads")!.name).toBe("Silindir kapağı");
    expect(partInfo("Zorb Wheel")).toBeNull();
    expect(partInfo("Parça 3")).toBeNull();
  });
});

describe("Atölye'ye konuşma", () => {
  const OPEN: View = { open: true, choosing: false, shown: ["V8 Engine", "motor"], parts: ["Motor bloğu", "1. piston", "Krank mili", "Volan"] };
  const show = (what: string) => ({ do: "show", what, fresh: false });
  const jobs = (text: string, view: View) => spoken(text, view)?.wishes ?? null;

  it.each<[string, object[]]>([
    ["atölyeyi aç", [{ do: "open" }]], ["bana bir motor göster", [show("motor")]], ["bana bi motor göstersene ya", [show("motor")]],
    ["bana eyfel kulesinin 3d modelini göster", [show("eyfel kulesi")]], ["uçağı gösterir misin", [show("uçak")]], ["kediyi göster", [show("kedi")]],
    ["ekran kartını göster", [show("ekran kartı")]], ["bilgisayarımı göster", [{ do: "pc" }]], ["kalbi sunum modunda anlat", [show("kalp"), { do: "present" }]],
    ["motoru parçalarına ayır", [show("motor"), { do: "split" }]], ["motor göster ve parçalarına ayır", [show("motor"), { do: "split" }]],
  ])("kapalıyken: %s", (text, wishes) => expect(spoken(text, CLOSED)).toEqual({ wishes, sure: true }));

  it("kapalıyken model olmayan şeyi açmaz, tanımadığını sorar", () => {
    for (const t of ["haberleri göster", "hava durumunu göster", "saati göster", "masaüstünü göster", "notlarımı göster", "bana kedi resmi göster", "spotify aç", "kapıyı aç", "hepsini sıfırla", "bunu anlat", "parçalarına ayır", "kapat", "kalbi anlat", "bilgisayarımın durumu"]) expect(jobs(t, CLOSED), t).toBeNull();
    expect(spoken("zorblax göster", CLOSED)).toEqual({ wishes: [show("zorblax")], sure: false });
  });

  it.each<[string, object]>([
    ["parçalarına ayırır mısın", { do: "split" }], ["motoru parçalarına ayır", { do: "split" }], ["geri topla", { do: "join" }], ["hepsini sıfırla", { do: "reset" }],
    ["ekranı temizler misin", { do: "reset" }], ["bunu anlat", { do: "present" }], ["bana bunu güzelce anlatır mısın", { do: "present" }], ["motoru anlat", { do: "present" }],
    ["bu parça ne", { do: "part" }], ["bu ne işe yarıyor", { do: "part" }], ["pistonu göster", { do: "part", name: "1. piston" }], ["krank mili nerede", { do: "part", name: "Krank mili" }],
    ["biraz büyüt", { do: "zoom", by: 1.25 }], ["arkasını göster", { do: "turn", side: 1, up: 0 }], ["bunu kaldır", { do: "remove" }], ["kapat", { do: "close" }], ["eyfel kulesi", show("eyfel kulesi")],
  ])("açıkken: %s", (text, wish) => expect(jobs(text, OPEN)).toEqual([wish]));

  it.each<[string, object[]]>([
    ["çok küçük kaldı, yaklaştır", [{ do: "zoom", by: 1.6 }]], ["patlat motoru, her şey ayrılsın", [{ do: "split" }]], ["parçaları topla, biraz da büyüt", [{ do: "join" }, { do: "zoom", by: 1.25 }]],
    ["motoru parçalara ayır sonra da anlat", [{ do: "split" }, { do: "present" }]], ["birinci pistonu anlat", [{ do: "part", name: "1. piston" }]], ["bu motor nasıl çalışıyor anlatsana", [{ do: "present" }]],
    ["tuttuğum şey ne işe yarıyor", [{ do: "part" }]], ["çevir de arkasını görelim", [{ do: "turn", side: 1, up: 0 }]], ["parçaları yerine tak", [{ do: "join" }]],
  ])("günlük ağızla: %s", (text, wishes) => expect(spoken(text, OPEN)).toEqual({ wishes, sure: true }));

  it("istekle karışık başka bir iş varsa hiçbirini yapmaz", () => {
    expect(jobs("müziği kapat, geri topla", OPEN)).toBeNull();
  });

  it("açıkken de başka işleri Jarvis'e bırakır", () => {
    for (const t of ["hava nasıl", "saat kaç", "spotify'ı aç", "sesi aç", "müziği kapat", "kalbi anlat", "bunu kim icat etti", "10 dakika sayaç kur", "teşekkürler", "evet", "çok güzelmiş"]) expect(jobs(t, OPEN), t).toBeNull();
    expect(forJarvis("bunu kim icat etti")).toBe(true);
    expect(forJarvis("Eyfel Kulesi")).toBe(false);
  });

  it("seçenekler dururken sırasını söylemek yeter", () => {
    for (const [t, n] of [["ikincisini getir", 2], ["soldaki", 1], ["sağdakini aç", 3], ["sonuncuyu getir", 3], ["iki", 2]] as const) expect(jobs(t, { ...OPEN, choosing: true }), t).toEqual([{ do: "pick", n }]);
  });
});
