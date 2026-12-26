import type { ToolContext } from "./tools";
import type { Settings, UltronColor } from "./types";
import { BY_DEPTH, OWN_VOICES, isOwn, type OwnVoice } from "../voice/identity";

const NAMES: Record<OwnVoice, string> = { gece: "Gece", altin: "Altın", kadife: "Kadife", isilti: "Işıltı" };

/** "Sesini Kadife yap", "daha derin konuş", "sesini değiştir". Dönen: yeni ses, zaten uçtaysa "deepest" ya da "lightest" */
function personWish(said: string, { voice, ultronVoice }: Settings): OwnVoice | "deepest" | "lightest" | null {
  const one = "(gece|altin|kadife|isilti)";
  const named = new RegExp(`^(?:(?:senin |kendi )?ses(?:in|ini) ${one}(?: yap| olsun| sec| sesine gecir)|${one} ses(?:i|ini|ine|iyle|le) (?:kullan|sec|gec|konus|ac|don|al))$`).exec(said);
  if (named) return (named[1] ?? named[2]) as OwnVoice;
  if (/^(?:(?:kendi )?sesini (?:degistir|degis)|(?:baska|farkli)(?: bir)? ses(?:le konus|e gec| kullan| dene| sec)|(?:sonraki|siradaki|oteki|diger) ses(?:e gec|ini kullan|le konus|ine gec)?)$/.test(said)) {
    return isOwn(voice) ? OWN_VOICES[(OWN_VOICES.indexOf(voice) + 1) % OWN_VOICES.length]! : OWN_VOICES[0];
  }
  const deeper = /^(?:sesini )?(?:biraz )?daha (?:derin|kalin|tok|pes|bas)(?: bir ses(?:le)?)? (?:konus|yap|olsun)$|^sesini (?:biraz )?(?:kalinlastir|derinlestir)$/.test(said);
  const lighter = /^(?:sesini )?(?:biraz )?daha (?:ince|acik|parlak|tiz)(?: bir ses(?:le)?)? (?:konus|yap|olsun)$|^sesini (?:biraz )?incelt$/.test(said);
  if (!deeper && !lighter) return null;
  // Ultron zaten hepsinden derindir.
  if (ultronVoice) return deeper ? "deepest" : isOwn(voice) ? voice : "gece";
  if (!isOwn(voice)) return deeper ? BY_DEPTH.at(-1)! : BY_DEPTH[0]!;
  return BY_DEPTH[BY_DEPTH.indexOf(voice) + (deeper ? 1 : -1)] ?? (deeper ? "deepest" : "lightest");
}

const COLORS: Record<string, UltronColor> = { kirmizi: "red", turuncu: "orange", altin: "gold", sari: "gold", yesil: "green", mavi: "blue", mor: "purple", gumus: "silver", gri: "silver" };

/** "Ultron görünümünü aç", "Ultron'un yüzünü göster", "Ultron rengi mavi olsun", "normal görünümüne dön" */
function lookWish(t: string): Partial<Settings> | null {
  const said = t.replace(/'\w*/g, "");
  if (/^(?:jarvis|reaktor) (?:gorunum\w*|gorunus\w*)(?: (?:ac|don|gec|goster|sec|kullan|getir))$|^reaktoru? (?:ac|don|gec|goster|sec|kullan|getir)$/.test(said)) return { look: "reactor" };
  if (/^(?:normal|eski|her zamanki|kendi|velmor) (?:gorunum\w*|gorunus\w*|hal\w*)(?: (?:don|gec|ac|sec|kullan|getir))$|^ultron (?:gorunum\w*|gorunus\w*) (?:kapat|birak|kaldir)$/.test(said)) return { look: "velmor" };
  if (/^(?:ultron(?:un)? yuz\w*|hologram yuz\w*|insansi gorunum\w*) (?:ac|goster|gec|sec|kullan|don)$/.test(said)) return { look: "face" };
  if (/^(?:ultron (?:gorunum\w*|gorunus\w*|kure\w*)(?: (?:ac|goster|gec|sec|kullan|don))?|(?:gorunumunu|gorunusunu) ultron yap)$/.test(said)) return { look: "sphere" };
  const color = /^ultron(?:un)? (?:reng\w* )?(\w+)(?: renk)?(?: (?:yap|olsun))$/.exec(said)?.[1];
  return color && Object.hasOwn(COLORS, color) ? { ultronColor: COLORS[color]! } : null;
}

/** Velmor'un kimi dinleyeceği ve hangi tınıyla konuşacağı. `t`: sadeleştirilmiş söz (`tidy`) */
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
  if (/^(?:ultron (?:sesini|sesi) (?:kapat|birak)|(?:jarvis|velmor|normal|eski|kendi) (?:sesine|sesinle|sesini) (?:don|gec|konus|kullan)|ultron gibi konusma)$/.test(said)) {
    store.patchSettings({ ultronVoice: false });
    return sir("Kendi sesime döndüm");
  }
  const { settings } = store.state;
  const person = personWish(said, settings);
  if (person === "deepest") return sir(settings.ultronVoice ? "Ultron sesindeyim, bundan derini yok" : "En derin sesim bu. Daha derini için “Ultron sesini aç” diyebilirsiniz");
  if (person === "lightest") return sir("En açık sesim bu");
  if (person) {
    store.patchSettings({ voice: person, ultronVoice: false });
    if (settings.ttsEngine !== "jarvis") return sir(`${NAMES[person]} sesini seçtim, ama şu an cihazın kendi sesiyle konuşuyorum. Ayarlar, Ses bölümünden Velmor sesine geçebilirsiniz`);
    return sir(`Artık ${NAMES[person]} sesimle konuşuyorum`);
  }
  const look = lookWish(said);
  if (look) {
    const hidden = look.ultronColor && !["sphere", "face"].includes(store.state.settings.look);
    // Renk yalnızca Ultron görünümünde görünür.
    store.patchSettings({ ...look, ...(hidden && { look: "sphere" as const }) });
    return sir(look.look === "velmor" ? "Her zamanki görünüşüme döndüm" : look.ultronColor ? "Rengimi değiştirdim" : "Yeni görünüşüm bu. “Normal görünümüne dön” derseniz eskisine dönerim");
  }
  return null;
}
