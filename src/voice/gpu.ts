/// <reference lib="webworker" />
export type Device = "wasm" | "webgpu";

/** İşlemcide çalışırken kullanılacak iş parçacığı sayısı */
export const CORES = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;

/** Ekran kartı (yarım hassasiyet desteğiyle) varsa birkaç kat hızlıdır; yazılımsal taklidi ise işlemciden yavaştır. */
export async function bestDevice(): Promise<Device> {
  try {
    const adapter = await (navigator as any).gpu?.requestAdapter();
    const software = adapter?.info?.isFallbackAdapter || /swiftshader|basic render/i.test(`${adapter?.info?.architecture} ${adapter?.info?.description}`);
    return adapter?.features.has("shader-f16") && !software ? "webgpu" : "wasm";
  } catch {
    return "wasm";
  }
}
