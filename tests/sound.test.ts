import { withoutMisheardName } from "../src/core/sound";
import { describe, expect, it } from "vitest";
import { pickMic, type Device } from "../src/voice/mics";
import { envelope, polish, wav } from "../src/voice/pcm";
import { LADDER, TONES, TONE_RATE, motionOf, peakOf, render } from "../src/voice/tones";
import { spokenParts } from "../src/voice/tts-text";

const RATE = 44_100;
/** Boşluk, konuşma yerine geçen dalgalı ses, boşluk */
function sentence(before: number, length: number, after: number, amp: number): Float32Array {
  const pcm = new Float32Array(Math.round((before + length + after) * RATE));
  const from = Math.round(before * RATE);
  for (let i = 0; i < length * RATE; i++) pcm[from + i] = amp * Math.sin((2 * Math.PI * 180 * i) / RATE) * (0.7 + 0.3 * Math.sin((2 * Math.PI * 4 * i) / RATE));
  return pcm;
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);
const peak = (x: Float32Array) => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0);

describe("Jarvis'in cümlesi çalınmadan önce", () => {
  it("baştaki ve sondaki boşluk atılır, sözün kendisi kısalmaz", () => {
    const out = polish(sentence(0.3, 1, 0.5, 0.3), RATE);
    expect(out.length / RATE).toBeGreaterThan(1);
    expect(out.length / RATE).toBeLessThan(1.12);
  });

  it("kısık ve gür cümle aynı düzeyde duyulur", () => {
    const quiet = rms(polish(sentence(0.1, 1, 0.1, 0.06), RATE));
    const loud = rms(polish(sentence(0.1, 1, 0.1, 0.24), RATE));
    expect(Math.abs(20 * Math.log10(quiet / loud))).toBeLessThan(0.5);
  });

  it("uçlar sıfırdan başlayıp sıfırda biter, ses taşmaz", () => {
    const out = polish(sentence(0, 1, 0, 0.02), RATE);
    expect(Math.abs(out[0]!)).toBeLessThan(1e-4);
    expect(Math.abs(out.at(-1)!)).toBeLessThan(1e-4);
    expect(peak(out)).toBeLessThanOrEqual(0.9);
  });

  it("sessizliğe dokunulmaz", () => expect(polish(new Float32Array(1000), RATE)).toHaveLength(1000));

  it("WAV: başlık ve örnekler doğru", async () => {
    const bytes = new DataView(await wav([Float32Array.of(0, 1, -1), Float32Array.of(0.5, 0, 2)], RATE).arrayBuffer());
    expect(bytes.byteLength).toBe(44 + 12);
    expect([bytes.getUint32(4, true), bytes.getUint16(22, true), bytes.getUint32(24, true), bytes.getUint32(40, true)]).toEqual([48, 2, RATE, 12]);
    expect([0, 1, 2, 3, 4, 5].map((i) => bytes.getInt16(44 + i * 2, true))).toEqual([0, 16383, 32767, 0, -32767, 32767]);
  });

  it("reaktörün ses düzeyi sözle birlikte değişir", () => {
    const e = envelope(sentence(0.5, 0.5, 0, 0.8), RATE, 50);
    expect(e[10]).toBe(0);
    expect(e[40]).toBeGreaterThan(0.3);
  });
});

describe("cevabın okunacak parçaları", () => {
  it("cümleler ayrılır; kısaltma ve sıra sayısı bölünmez", () =>
    expect(spokenParts("Tamam, efendim. Dr. Ayşe 3. sırada. Başka bir şey?")).toEqual(["Tamam, efendim.", "Dr. Ayşe 3. sırada. Başka bir şey?"]));
  it("satırlar birbirine karışmaz", () => expect(spokenParts("Haberler:\n- Birinci haber\n- İkinci haber")).toEqual(["Haberler:", "Birinci haber. İkinci haber"]));
  it("söylenecek şey yoksa boştur", () => expect(spokenParts(" ... \n!")).toEqual([]));
  it("çok uzun cümle virgülden bölünür, sözler eksilmez", () => {
    const long = "Bugün hava parçalı bulutlu, en yüksek sıcaklık 7,5 derece olacak, akşama doğru rüzgâr biraz artacak, gece ise kar yağışı bekleniyor, bu yüzden sabah yola erken çıkmanızı öneririm";
    const parts = spokenParts(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join(" ")).toBe(long);
    expect(Math.max(...parts.map((x) => x.length))).toBeLessThanOrEqual(160);
  });
});

describe("hangi mikrofon", () => {
  const mic = (deviceId: string, label: string): Device => ({ kind: "audioinput", deviceId, label });
  const VOICEMOD = mic("v", "Mikrofon (Voicemod Virtual Audio Device (WDM))");
  const REALTEK = mic("r", "Mikrofonarray (Realtek(R) Audio)");
  const YETI = mic("y", "Mikrofon (Yeti Classic)");
  const CAMERA = mic("c", "Mikrofon (USB 2.0 Camera)");
  const HANDS_FREE = mic("h", "Headset (E7 Hands-Free)");
  const standard = (d: Device) => mic("default", `Standard - ${d.label}`);

  it("seçilen takılıysa odur", () => expect(pickMic("c", [standard(YETI), YETI, CAMERA]).id).toBe("c"));
  it("varsayılan gerçek bir mikrofonsa Windows'a bırakılır", () => expect(pickMic("", [standard(YETI), YETI, REALTEK])).toEqual({ id: "", label: YETI.label }));
  it("varsayılan sanalsa gerçek olan dinlenir", () => expect(pickMic("", [standard(VOICEMOD), VOICEMOD, HANDS_FREE, CAMERA, REALTEK, YETI]).id).toBe("y"));
  it("masa mikrofonu yoksa laptopunki, kameradan ve Bluetooth hattından önce", () => expect(pickMic("y", [standard(VOICEMOD), VOICEMOD, HANDS_FREE, CAMERA, REALTEK]).id).toBe("r"));
  it("sanal mikrofon elle seçilebilir", () => expect(pickMic("v", [standard(VOICEMOD), VOICEMOD, YETI]).id).toBe("v"));
  it("sanaldan başkası yoksa o kullanılır", () => expect(pickMic("", [standard(VOICEMOD), VOICEMOD]).id).toBe(""));
  it("izin verilmeden adlar boştur", () => expect(pickMic("", [mic("", "")])).toEqual({ id: "", label: "" }));
});

describe("arayüz sesleri", () => {
  /** Hareketin bittiği an (sn); ses, yankısıyla birlikte en çok bir saniye daha söner. */
  const LIMIT = { press: 0.08, notch: 0.05, tab: 0.3, close: 0.3 } as Record<string, number>;

  it.each(TONES)("%s: çıtlamaz, taşmaz, kısa sürer", (tone) => {
    const [left, right] = render(tone);
    for (const side of [left, right]) {
      expect(side.every(Number.isFinite)).toBe(true);
      expect(Math.abs(side[0]!)).toBeLessThan(0.001);
      expect(Math.abs(side.at(-1)!)).toBeLessThan(0.001);
    }
    expect(Math.max(peak(left), peak(right))).toBeCloseTo(peakOf(tone), 3);
    expect(left.length / TONE_RATE).toBeLessThanOrEqual(LIMIT[tone] ?? 1.8);
    expect(motionOf(tone)).not.toBe("");
  });

  it("sayaç dışında hepsi Jarvis'in sesinden belirgin biçimde kısıktır", () => {
    const voice = rms(polish(sentence(0.1, 1, 0.1, 0.3), RATE));
    for (const tone of TONES.filter((t) => t !== "alarm")) {
      const [left] = render(tone);
      expect([tone, 20 * Math.log10(rms(left) / voice) < -6]).toEqual([tone, true]);
    }
  });

  it("mod adımları hep yükselir", () => expect(LADDER.every((x, i) => !i || x > LADDER[i - 1]!)).toBe(true));
});

describe("dinlerken yanlış duyulan ad", () => {
  it.each([
    ["Carbesi yarın hava nasıl olacak", "yarın hava nasıl olacak"], ["Carbi saat kaç?", "saat kaç?"], ["Carviset motoru göster", "motoru göster"],
    ["Paris hava nasıl", "Paris hava nasıl"], ["Barış Manço kimdir", "Barış Manço kimdir"], ["Sivas'ta hava nasıl", "Sivas'ta hava nasıl"],
    ["servis ne zaman geliyor", "servis ne zaman geliyor"], ["çarşı kaçta açılıyor", "çarşı kaçta açılıyor"], ["Şerbis", "Şerbis"],
  ])("%s → %s", (heard, meant) => expect(withoutMisheardName(heard, "Jarvis")).toBe(meant));
});
