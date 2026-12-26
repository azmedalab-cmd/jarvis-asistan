import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { answer } from "../electron/obs";
import { DeviceActions, type Panel } from "../electron/devices";
import { findOutput, outputTitle, parseColor, parseDevice, parseInput, setupModes, type SoundOutput } from "../src/core/devices";
import { parseStep, runLocal } from "../src/core/local";
import { cleanRoutine, matchRoutine, toAction } from "../src/core/routines";
import { arrange } from "../src/core/screens";
import { Store } from "../src/core/store";
import type { DeviceAction } from "../src/core/types";

const SCREENS = arrange(
  [
    { id: "a", label: "Dahili ekran", primary: true, x: 0, y: 0, width: 1536, height: 864 },
    { id: "b", label: "27M2N3200NF", primary: false, x: 1920, y: 0, width: 1920, height: 1080 },
  ],
  [
    { id: "a", label: "", name: "Laptop" },
    { id: "b", label: "", name: "Ana Ekran" },
  ],
);
const out = (name: string, connected = true, current = false): SoundOutput => ({ id: name, name, connected, current });
/** Kullanıcının bilgisayarındaki gerçek liste */
const OUTPUTS = [
  out("Kopfhörer (E7 Hands-Free)", false), out("Lautsprecher (JBL Charge 5)", false), out("Kopfhörer (Realtek(R) Audio)", false),
  out("1 - 27M2N3200NF (AMD High Definition Audio Device)"), out("Lautsprecher (Realtek(R) Audio)", true, true),
  out("Line (Voicemod Virtual Audio Device (WDM))"), out("Kopfhörer (E7)", false), out("Lautsprecher (Yeti Classic)"),
];
const APPS = ["Discord", "Kamera", "OBS Studio", "Spotify"];
const said = (text: string) => {
  const s = parseDevice(text, SCREENS);
  return s && [s.action, s.value, ...(s.screen ? [s.screen] : [])].join(" ");
};

describe("cihaz komutları", () => {
  it.each([
    ["Parlaklığı 50 yap", "brightness 50"],
    ["ekran parlaklığını yüzde otuz yap", "brightness 30"],
    ["Parlaklığı %70'e çıkar", "brightness 70"],
    ["parlaklığı biraz azalt", "brightness -20"],
    ["parlaklığı 10 artır", "brightness +10"],
    ["parlaklığı sonuna kadar aç", "brightness 100"],
    ["Ekranı karart", "brightness -20"],
    ["Ekranı biraz aydınlat", "brightness +20"],
    ["2. ekranın parlaklığını 40 yap", "brightness 40 2"],
    ["ekranları kapat", "screens off"],
    ["Ekranı kapatır mısın", "screens off"],
    ["ekranları aç", "screens on"],
    ["monitörü HDMI 2'ye al", "screen_input hdmi2"],
    ["Monitörü DisplayPort'a geçir", "screen_input dp1"],
    ["2. ekranı HDMI 1'e al", "screen_input hdmi1 2"],
    ["Sesi JBL'e ver", "audio_output jbl"],
    ["sesi jbl ye ver", "audio_output jbl"],
    ["Sesi JBL Charge 5'e ver", "audio_output jbl charge 5"],
    ["sesi kulaklığa al", "audio_output kulaklik"],
    ["Sesi monitöre ver", "audio_output monitor"],
    ["sesi hoparlöre geçir", "audio_output hoparlor"],
    ["ses çıkışını laptop yap", "audio_output laptop"],
    ["Mikrofonu kapat", "mic mute"],
    ["mikrofonumu sessize al", "mic mute"],
    ["mikrofonu aç", "mic unmute"],
    ["Kaydı başlat", "obs start"],
    ["ekran kaydını başlat", "obs start"],
    ["kaydı durdur", "obs stop"],
    ["fare ışığını mavi yap", "mouse_light mavi"],
    ["Farenin rengini kırmızı yap", "mouse_light kirmizi"],
    ["mouse ışığını kapat", "mouse_light kapat"],
    ["fare ışığını normale döndür", "mouse_light normal"],
    ["farenin rengini eski haline getir", "mouse_light normal"],
    ["kamerayı aç", "camera on"],
    ["Kamerayı kapat", "camera off"],
    ["el kontrolünü kapat", "camera hands_off"],
    ["odaya göz kulak ol", "camera guard_on"],
    ["nöbeti bitir", "camera guard_off"],
    ["odayı tara", "camera scan"],
    ["odamda neler var", "camera scan"],
    ["nasıl görünüyorum", "camera face"],
    ["beni görüyor musun", "camera who"],
    ["kamerada kim var", "camera who"],
    ["odada kimse var mı", "camera who"],
    ["el hareketlerini say", "camera moves"],
  ])("%s", (text, want) => expect(said(text)).toBe(want));

  // Başka anlamı olan cümleler cihaz komutu sanılmaz.
  it.each([
    "sesi 30 yap", "sesi 30'a al", "sesi elliye getir", "sesi kapat", "sesi biraz aç", "müziği kapat", "ekranı kilitle", "2. ekranda Discord'u aç", "Discord'u 2. ekrana al",
    "nasılsın", "hava nasıl", "HDMI nedir", "mikrofon nedir", "mavi ne demek", "kayıt nedir", "kamera uygulamasını aç", "Spotify'ı aç", "parlaklık nedir", "nasıl gidiyor", "9. ekranın parlaklığını 40 yap",
  ])("%s → değil", (text) => expect(said(text)).toBeNull());

  it("eski komutları bozmaz", () => {
    expect(parseStep("sesi 30 yap", APPS, SCREENS)).toEqual({ action: "volume", value: "30" });
    expect(parseStep("2. ekranda Discord'u aç", APPS, SCREENS)).toEqual({ action: "open_app", value: "Discord", screen: "2" });
    expect(parseStep("kamera uygulamasını aç", APPS, SCREENS)).toEqual({ action: "open_app", value: "Kamera" });
  });

  it("sohbette çalışır, yazım hatasını düzeltir", async () => {
    const data = new Map<string, string>();
    const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
    const acts: DeviceAction[] = [];
    const tools = { store, act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "Parlaklık %50." }), confirm: async () => true, say: () => {}, setTimer: () => {}, sleep: async () => {}, get: async () => "" };
    const ask = (t: string) => runLocal(t, { tools, apps: APPS, screens: SCREENS, alone: true });
    expect(await ask("Parlaklığı 50 yapar mısın?")).toBe("Parlaklık %50, efendim.");
    await ask("parlaklgı 50 yap");
    expect(acts).toEqual([{ type: "brightness", value: "50" }, { type: "brightness", value: "50" }]);
    expect(await ask("ekran çok parlak")).toContain("parlaklığı azalt");
    expect(await ask("ders modu oluştur, parlaklığı 60 yap, sesi JBL'e ver")).toContain("2 adımla");
    expect(store.state.routines.at(-1)!.steps).toEqual([{ action: "brightness", value: "60" }, { action: "audio_output", value: "jbl" }]);
  });
});

describe("değerler", () => {
  it("ses çıkışını söylendiği gibi bulur", () => {
    const name = (x: string) => findOutput(x, OUTPUTS)?.name;
    expect(name("jbl")).toBe("Lautsprecher (JBL Charge 5)");
    expect(name("jbl charge 5")).toBe("Lautsprecher (JBL Charge 5)");
    expect(name("kulaklik")).toBe("Kopfhörer (E7)");
    expect(name("monitor")).toBe("1 - 27M2N3200NF (AMD High Definition Audio Device)");
    expect(name("hoparlor")).toBe("Lautsprecher (Realtek(R) Audio)");
    expect(name("laptop")).toBe("Lautsprecher (Realtek(R) Audio)");
    expect(name("27M2N3200NF")).toBe("1 - 27M2N3200NF (AMD High Definition Audio Device)");
    expect(name("buzdolabi")).toBeUndefined();
    for (const o of OUTPUTS) expect(findOutput(outputTitle(o.name), OUTPUTS)?.name.includes(outputTitle(o.name))).toBe(true);
  });
  it("renk ve giriş", () => {
    expect(parseColor("#00FF7f")?.rgb).toEqual([0, 255, 127]);
    expect(parseColor("kapat")?.rgb).toEqual([0, 0, 0]);
    expect(parseColor("hızlı")).toBeNull();
    expect(["hdmi1", "HDMI 2", "dp1", "DisplayPort 2", "USB-C", "vga"].map((x) => parseInput(x)?.code)).toEqual([17, 18, 15, 16, 27, undefined]);
  });
  it("OBS şifresi belgedeki yöntemle karıştırılır", () => {
    // Örnek değerler: sha256(sha256(şifre + tuz) + soru), base64
    expect(answer("supersecretpassword", "lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=", "+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY=")).toBe("1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=");
  });
});

describe("hazır modlar", () => {
  const modes = setupModes({ outputs: OUTPUTS, light: true }, () => "x");
  it("cihazlara göre hazırlanır ve düzenleyiciden geçer", () => {
    expect(modes.map((m) => cleanRoutine(m, m.id).steps.length)).toEqual(modes.map((m) => m.steps.length));
    expect(modes[0]!.steps).toContainEqual({ action: "audio_output", value: "JBL Charge 5" });
    expect(setupModes({ outputs: [], light: false }, () => "x")[0]!.steps.map((s) => s.action)).toEqual(["screens", "brightness", "say"]);
    for (const m of modes) for (const s of m.steps) if (s.action !== "say" && s.action !== "wait") expect(toAction(s)).not.toBeNull();
  });
  it.each([["sistemleri uyandır", 0], ["Sistemleri uyandırır mısın", 0], ["ben çıkıyorum", 1], ["ben gidiyorum", 1]] as const)("%s", (text, i) => {
    expect(matchRoutine(text, modes as never)?.name ?? null).toBe(modes[i]!.name);
  });
});

describe("çalanı durdurma", () => {
  /** `playing`: çalan programlar; `blind`: Windows ne çaldığını söylemiyor. */
  function rig(playing: string[], blind = false) {
    const state = new Map(["muzik", "video"].map((id) => [id, playing.includes(id)]));
    const keys: unknown[] = [];
    const agent = {
      call: async (body: any) => {
        if (body.cmd === "pointer") return body.vk && keys.push(body.vk), 60_000;
        if (blind) throw new Error("windows did not answer");
        await new Promise((r) => setTimeout(r, 5));
        const now = [...state].filter(([id, on]) => (body.do === "resume" ? body.apps.includes(id) && !on : on)).map(([id]) => id);
        if (body.do !== "ready") for (const id of now) state.set(id, body.do === "resume");
        // PowerShell tek elemanlı listeyi düz yazı olarak gönderebilir.
        return { apps: now.length === 1 ? now[0] : now };
      },
    };
    const on = () => [...state].filter(([, x]) => x).map(([id]) => id);
    return { on, keys, devices: new DeviceActions(agent as never, () => [], () => {}, () => null, "") };
  }
  it("yalnızca çalanı durdurur, yalnızca durdurduğunu sürdürür; tuşa basmaz", async () => {
    const r = rig(["video"]);
    expect([await r.devices.media("ready"), r.on()]).toEqual(["done", ["video"]]);
    expect([await r.devices.media("pause"), r.on()]).toEqual(["done", []]);
    expect([await r.devices.media("resume"), r.on()]).toEqual(["done", ["video"]]);
    expect([await r.devices.media("resume"), r.on(), r.keys]).toEqual(["none", ["video"], []]);
  });
  it("üst üste iki yumruk, durdurulanı unutturmaz", async () => {
    const r = rig(["video"]);
    expect([await r.devices.media("pause"), await r.devices.media("pause"), await r.devices.media("resume"), r.on()]).toEqual(["done", "none", "done", ["video"]]);
  });
  it("çalmayan müziği başlatmaz", async () => {
    const r = rig([]);
    expect([await r.devices.media("pause"), await r.devices.media("resume"), r.on(), r.keys]).toEqual(["none", "none", [], []]);
  });
  it("hemen açılan yumruk da durdurulanı sürdürür", async () => {
    const r = rig(["muzik", "video"]);
    expect(await Promise.all([r.devices.media("pause"), r.devices.media("resume")])).toEqual(["done", "done"]);
    expect(r.on()).toEqual(["muzik", "video"]);
  });
  it("Windows söylemiyorsa bilinen son duruma göre davranır, bilmiyorsa dokunmaz", async () => {
    const r = rig([], true);
    expect([await r.devices.media("pause"), await r.devices.media("resume"), r.keys.length]).toEqual(["unknown", "none", 0]);
    (r.devices as unknown as { playing: boolean }).playing = true;
    expect([await r.devices.media("pause"), r.keys.length, await r.devices.media("pause"), r.keys.length]).toEqual(["done", 1, "none", 1]);
    expect([await r.devices.media("resume"), r.keys.length]).toEqual(["done", 2]);
  });
});

describe("parlaklık", () => {
  const PANELS: Panel[] = [{ id: "a", x: 1, y: 1, internal: true }, { id: "b", x: 9, y: 1, internal: false }];
  function rig(locked: string[] = []) {
    const level: Record<string, number> = { a: 100, b: 100 };
    const covers: [string, number][] = [];
    const calls: Record<string, unknown>[] = [];
    const agent = {
      call: async (body: any) => {
        calls.push(body);
        if (body.cmd === "input") return body.code === 15 ? { done: true, codes: 15 } : { done: false, codes: [17, 15] };
        if (body.cmd === "outputs") return OUTPUTS;
        if (body.cmd !== "brightness") return true;
        const p = body.screens[0];
        if (body.set !== undefined && !locked.includes(p.id)) level[p.id] = body.set;
        return { id: p.id, level: body.set ?? level[p.id] };
      },
    };
    return { level, covers, calls, devices: new DeviceActions(agent as never, () => PANELS, (id, n) => void covers.push([id, n]), () => ({ x: 5, y: 6 }), "") };
  }
  it("yazılan değeri tutan ekranda gerçek parlaklık değişir", async () => {
    const r = rig();
    expect((await r.devices.act({ type: "brightness", value: "40" })).message).toBe("Parlaklık %40.");
    expect(r.level).toEqual({ a: 40, b: 40 });
  });
  it("değeri geri alan ekranı örtüyle karartır ve sonraki değişimi oradan sürdürür", async () => {
    const r = rig(["b"]);
    await r.devices.act({ type: "brightness", value: "60", screen: "b" });
    await r.devices.act({ type: "brightness", value: "-20", screen: "b" });
    await r.devices.act({ type: "brightness", value: "100", screen: "b" });
    expect(r.covers).toEqual([["b", 60], ["b", 40], ["b", 100]]);
  });
  it("olmayan girişi ve kapalı hoparlörü açıklar", async () => {
    const r = rig();
    expect((await r.devices.act({ type: "screen_input", value: "dp1" })).message).toBe("Monitör DisplayPort 1 girişine geçti.");
    expect((await r.devices.act({ type: "screen_input", value: "hdmi2" })).message).toBe("Bu monitörde HDMI 2 yok. Olanlar: HDMI 1, DisplayPort 1.");
    expect((await r.devices.act({ type: "audio_output", value: "jbl" })).message).toContain("JBL Charge 5 şu an bağlı değil");
  });
  it("elden gelen istekte yalnızca bilinen alanlar yardımcıya gider", async () => {
    const r = rig();
    await r.devices.hand({ x: 0.5, y: 0.5, button: "down", wheel: 1e9, key: "shutdown" as never });
    await r.devices.hand({ x: 7, y: 0.5, button: "x" as never });
    expect(r.calls).toEqual([{ cmd: "pointer", rest: 1500, x: 5, y: 6, button: "down", wheel: 600 }, { cmd: "pointer", rest: 1500 }]);
  });
});

describe("elin dairesi çöküşten sonra kalmaz", () => {
  const start = (marker: string) => {
    const calls: { cmd: string; left?: boolean }[] = [];
    const agent = { call: async (body: { cmd: string }) => (calls.push(body), 60_000) };
    return { calls, devices: new DeviceActions(agent as never, () => [], () => {}, () => ({ x: 5, y: 6 }), "", marker) };
  };

  it("işaret yalnızca daire görününce konur, düzgün kapanınca silinir; çökmüşse açılışta ok geri yüklenir", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "imlec-"));
    const marker = path.join(folder, "imlec");
    try {
      const first = start(marker);
      await first.devices.leftover();
      await first.devices.hand({ x: 0.5, y: 0.5 });
      expect(existsSync(marker)).toBe(false);
      expect(first.calls.map((c) => c.cmd)).toEqual(["pointer"]);
      await first.devices.hand({ x: 0.5, y: 0.5, near: 0 });
      await first.devices.hand({});
      expect(existsSync(marker)).toBe(true);

      // Kapanmadan öldürüldü: sonraki açılış bakar, bir sonraki bakmaz.
      const second = start(marker);
      await second.devices.leftover();
      expect(second.calls).toEqual([{ cmd: "arrow", left: true }]);
      expect(existsSync(marker)).toBe(false);

      await second.devices.hand({ near: 1 });
      expect(existsSync(marker)).toBe(true);
      second.devices.close();
      expect(existsSync(marker)).toBe(false);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
