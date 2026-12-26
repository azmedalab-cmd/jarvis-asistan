import { describe, expect, it } from "vitest";
import { splitWeights, WEIGHTS } from "../src/voice/onnx";
import { CHUNK, Gate } from "../src/voice/vad";

const varint = (n: number): number[] => (n > 127 ? [(n % 128) | 128, ...varint(Math.floor(n / 128))] : [n]);
const field = (id: number, body: number[]) => [...varint(id * 8 + 2), ...varint(body.length), ...body];
const bytes = (s: string) => [...new TextEncoder().encode(s)];

describe("model ağırlıklarını ayırma", () => {
  const big = Array.from({ length: 5000 }, (_, i) => (i * 7) % 256);
  const tensor = (name: string, raw: number[]) => field(5, [8, ...varint(raw.length), 16, 2, ...field(8, bytes(name)), ...field(9, raw)]);
  const file = Uint8Array.from([8, 10, ...field(7, [...field(1, bytes("düğüm")), ...tensor("küçük", [1, 2, 3]), ...tensor("büyük", big)]), ...field(8, bytes("son"))]);

  it("büyük ağırlık dosyadaki yerini gösterir, küçük olan modelde kalır", () => {
    const { model, data } = splitWeights(file);
    const text = new TextDecoder("latin1").decode(model);
    expect(model.length).toBeLessThan(300);
    expect(text).toContain(WEIGHTS);
    expect(text).toContain("\x01\x02\x03");
    const offset = Number(/offset\x12.(\d+)/s.exec(text)![1]);
    const length = Number(/length\x12.(\d+)/s.exec(text)![1]);
    expect([...data.subarray(offset, offset + length)]).toEqual(big);
  });

  it("küçük model yine geçerlidir; ikinci kez ayrılınca değişmez", () => {
    const { model } = splitWeights(file);
    expect(splitWeights(model).model).toEqual(model);
  });

  it("aynı anda açılan iki modelin ağırlıkları kendi adını taşır", () => {
    const text = new TextDecoder("latin1").decode(splitWeights(file, "encoder_model_fp16").model);
    expect(text).toContain("encoder_model_fp16");
    expect(text).not.toContain(WEIGHTS);
  });

  it("yarım dosyayı kabul etmez", () => expect(() => splitWeights(file.subarray(0, 900))).toThrow());
});

describe("sessizlikte dinlenen konuşma algılama", () => {
  let n = 0;
  const sound = (level: number, tag = 0) => Float32Array.from({ length: CHUNK }, (_, i) => (i ? level * Math.sin(i * 0.7 + n++) * Math.SQRT2 : tag));
  /** Oda bu gürültüdeyken ~5 sn geçer; model konuşma duymaz. */
  const settle = (gate: Gate, level: number) => {
    for (let i = 0; i < 150; i++) for (const chunk of gate.next(sound(level), false)) gate.heard(chunk, 0.02);
  };

  it.each([0, 0.0003, 0.002, 0.01])("odanın kendi gürültüsünde (%s) modele sorulmaz", (level) => {
    const gate = new Gate();
    settle(gate, level);
    let asked = 0;
    for (let i = 0; i < 300; i++) asked += gate.next(sound(level * (i % 2 ? 1.15 : 0.9)), false).length;
    expect(asked).toBe(0);
  });

  it.each([[0.0003, 0.0012], [0.002, 0.004], [0.01, 0.02]])("kısık söz (%s içinde %s) başıyla birlikte verilir", (room, voice) => {
    const gate = new Gate();
    settle(gate, room);
    for (let i = 1; i <= 12; i++) gate.next(sound(room, i * 1e-5), false);
    const given = gate.next(sound(voice), false);
    expect(given).toHaveLength(13);
    expect(given[1]![0]).toBeCloseTo(2e-5, 8);
  });

  it("söz sürerken ve hemen ardından her parça verilir", () => {
    const gate = new Gate();
    settle(gate, 0.002);
    gate.next(sound(0.05), false);
    for (let i = 0; i < 50; i++) expect(gate.next(sound(0.002), true)).toHaveLength(1);
    for (let i = 0; i < 15; i++) expect(gate.next(sound(0.002), false)).toHaveLength(1);
  });

  it("gürültü artınca kısa sürede ona alışır", () => {
    const gate = new Gate();
    settle(gate, 0.002);
    settle(gate, 0.006);
    expect(gate.next(sound(0.006), false)).toHaveLength(0);
  });
});
