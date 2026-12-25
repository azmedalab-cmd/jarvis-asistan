/** Hangi mikrofon dinlensin? Cihaz listesi dışında tarayıcıya bağlı değildir. */
export interface Device {
  kind: string;
  deviceId: string;
  label: string;
}

/** Ses değiştirici ve sanal kabloların mikrofonu, kendi uygulaması kapalıyken yalnızca sessizlik verir. */
const VIRTUAL = /voicemod|voicemeeter|vb-?audio|virtual|sanal|cable (input|output)|stereo ?mix|blackhole|obs|sonar|clownfish|morphvox/i;
/** Küçük olan önce: masa mikrofonu ya da kulaklık, laptopun mikrofonu, kamera, Bluetooth telefon hattı (açılınca hoparlörün sesini bozar) */
const RANKS: [RegExp, number][] = [
  [/hands-?free|hfp|ag audio/i, 3],
  [/camera|kamera|webcam|\bcam\b/i, 2],
  [/realtek|array|dizi|conexant|cirrus|smart ?sound|high definition audio/i, 1],
];
const rank = (label: string) => RANKS.find(([re]) => re.test(label))?.[1] ?? 0;

/**
 * Dinlenecek mikrofonun kimliği; boşsa Windows'un varsayılanı. Seçili mikrofon takılı değilse kendiliğinden seçilir.
 * Varsayılan mikrofon sanalsa yerine gerçek olan dinlenir: kullanıcı onu Discord ya da oyun için seçmiştir, Velmor'un işine yaramaz.
 */
export function pickMic(wanted: string, all: readonly Device[]): { id: string; label: string } {
  const list = all.filter((d) => d.kind === "audioinput" && d.deviceId);
  const chosen = wanted && list.find((d) => d.deviceId === wanted);
  if (chosen) return { id: chosen.deviceId, label: chosen.label };
  const real = list.filter((d) => d.deviceId !== "default" && d.deviceId !== "communications");
  // Varsayılanın adı "Standard - Mikrofon (Yeti)" gibi gelir; sonundaki asıl addır.
  const standard = list.find((d) => d.deviceId === "default");
  const usual = standard && (real.find((d) => d.label && standard.label.endsWith(d.label)) ?? standard);
  if (usual && VIRTUAL.test(usual.label)) {
    const [best] = real.filter((d) => d.label && !VIRTUAL.test(d.label)).sort((a, b) => rank(a.label) - rank(b.label));
    if (best) return { id: best.deviceId, label: best.label };
  }
  return { id: "", label: usual?.label ?? "" };
}
