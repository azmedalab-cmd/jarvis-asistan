import type { ToolContext } from "./tools";

/** Jarvis'in kimi dinleyeceği ve hangi tınıyla konuşacağı. `t`: sadeleştirilmiş söz (`tidy`) */
export function voiceWish(t: string, { store, teachVoice }: ToolContext, sir: (s: string) => string): string | null {
  const said = t.replace(/^(?:lutfen|artik|bundan sonra|tamam|peki) | (?:lutfen|artik)$/g, "");
  const teach = (): string => {
    if (!teachVoice) return sir("Sesinizi bu cihazda öğrenemiyorum");
    teachVoice();
    return "";
  };
  if (/^(?:benim )?sesimi (?:(?:yeniden|tekrar|bastan) )?(?:(?:ogren|tani)(?:r| misin|r misin)?|ogrenir(?: misin)?|ogretmek istiyorum|ogreteyim)$/.test(said)) return teach();
  if (/^(?:benim )?sesimi(?:n izini)? (?:unut|sil)$/.test(said)) {
    if (!store.state.voice) return sir("Sesinizi zaten bilmiyorum");
    store.setVoice(null);
    return sir("Sesinizin izini sildim. Artık herkese cevap veririm");
  }
  if (/^(?:yalnizca|yalniz|sadece|bir tek) (?:bana cevap ver|beni dinle|benim sesime cevap ver|benim sesimi dinle)$/.test(said)) {
    if (!store.state.voice) return teach();
    store.patchSettings({ onlyMe: true });
    return sir("Bundan sonra yalnızca size cevap veririm");
  }
  if (/^(?:herkese cevap ver|herkesi dinle)$/.test(said)) {
    store.patchSettings({ onlyMe: false });
    return sir("Herkese cevap veririm");
  }
  if (/^ultron (?:sesini (?:ac|kullan)|sesine gec|sesiyle konus|gibi konus|sesi ac)$/.test(said)) {
    store.patchSettings({ ultronVoice: true });
    return sir("Bundan sonra böyle konuşurum");
  }
  if (/^(?:ultron (?:sesini|sesi) (?:kapat|birak)|(?:jarvis|normal|eski|kendi) (?:sesine|sesinle|sesini) (?:don|gec|konus|kullan)|ultron gibi konusma)$/.test(said)) {
    store.patchSettings({ ultronVoice: false });
    return sir("Kendi sesime döndüm");
  }
  return null;
}
