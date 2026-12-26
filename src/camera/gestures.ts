import type { Settings } from "../core/types";
import type { HandGesture } from "./hands";
import type { Expression } from "./see";
import { lowerFirst, t, translated } from "../i18n";

/** Hareketlere ve mimiklere bağlanabilen işler. İmleç, tıklama, kaydırma ve ses sabittir; gerisini kullanıcı seçer. */

/** Bilerek yapılabilen, konuşurken kendiliğinden olmayan mimikler */
export type FaceGesture = Extract<Expression, "wink" | "kiss" | "brows" | "brow" | "side" | "open">;
export type Gesture = HandGesture | FaceGesture;

/** `usual`: kullanıcı değiştirmediyse yapılan iş */
export const HAND_GESTURES: { id: HandGesture; name: string; how: string; usual: string }[] = translated([
  { id: "palm", name: "Açık eli tutmak", how: "avucunuz kameraya dönük, bir saniye kıpırdatmadan", usual: "play_pause" },
  { id: "fist", name: "Açık eli yumruk yapmak", how: "eliniz havada dursun; yeniden açınca sürer", usual: "pause" },
  { id: "swipe_right", name: "Açık eli sağa savurmak", how: "en kolayı sol elinizle; sağ elinizi önce yavaşça sola alın", usual: "next" },
  { id: "swipe_left", name: "Açık eli sola savurmak", how: "en kolayı sağ elinizle; sol elinizi önce yavaşça sağa alın", usual: "previous" },
  { id: "swipe_up", name: "Açık eli yukarı savurmak", how: "yukarıda durdurun", usual: "task_view" },
  { id: "swipe_down", name: "Açık eli aşağı savurmak", how: "aşağıda, görüntünün içinde durdurun", usual: "desktop" },
  { id: "thumb", name: "Başparmak yukarı", how: "diğer parmaklar kapalı", usual: "volume_up" },
  // Parmakları açık tıklamaya çok benzer; istemeden ekran görüntüsü almasın diye kendiliğinden bir işi yoktur.
  { id: "ok", name: "Tamam işareti", how: "baş ve işaret parmağı halka, diğer üçü açık", usual: "" },
  { id: "rock", name: "Rock işareti", how: "işaret ve serçe parmak açık", usual: "mute" },
  { id: "call", name: "Telefon işareti", how: "baş ve serçe parmak açık", usual: "listen" },
]);
export const FACE_GESTURES: { id: FaceGesture; name: string }[] = translated([
  { id: "wink", name: "Göz kırpmak" },
  { id: "brows", name: "Kaşları kaldırmak" },
  { id: "brow", name: "Tek kaşı kaldırmak" },
  { id: "kiss", name: "Öpücük yapmak" },
  { id: "side", name: "Ağzı yana kaydırmak" },
  { id: "open", name: "Ağzı açmak" },
]);

/** Kimlik, ayarlardaki adı, yapınca ekranda görünen söz */
export const GESTURE_ACTIONS: [id: string, label: string, done: string][] = translated([
  ["listen", "Dinlemeyi başlat", "sizi dinliyorum"],
  ["play_pause", "Müziği durdur ya da sürdür", "müzik durdu ya da sürdü"],
  ["pause", "Müziği ve videoyu durdur", "müzik ve video durdu"],
  ["next", "Sonraki şarkı", "sonraki şarkı"],
  ["previous", "Önceki şarkı", "önceki şarkı"],
  ["volume_up", "Sesi artır", "ses artıyor"],
  ["volume_down", "Sesi azalt", "ses azalıyor"],
  ["mute", "Sesi kapat ya da aç", "ses kapandı ya da açıldı"],
  ["switch_window", "Önceki pencereye geç", "önceki pencere"],
  ["task_view", "Açık pencereleri göster", "açık pencereler"],
  ["desktop", "Masaüstünü göster", "masaüstü"],
  ["screenshot", "Ekran görüntüsü al (Resimler klasörüne)", "ekran görüntüsü alındı"],
  ["back", "Tarayıcıda geri", "geri¦söz"],
  ["forward", "Tarayıcıda ileri", "ileri¦söz"],
  ["slide_next", "Sonraki slayt (sağ ok)", "sonraki¦söz"],
  ["slide_previous", "Önceki slayt (sol ok)", "önceki"],
  ["fullscreen", "Tam ekran (F11)", "tam ekran"],
  ["escape", "Kapat ya da vazgeç (Esc)", "vazgeçildi"],
]);
const KNOWN = new Set(GESTURE_ACTIONS.map(([id]) => id));
/** "mode:<kimlik>" bir modu başlatır. */
export const MODE = "mode:";
/** Hareket sürdükçe tekrarlanan işler */
export const REPEATS = new Set(["volume_up", "volume_down"]);

const IDS = new Set<string>([...HAND_GESTURES, ...FACE_GESTURES].map((g) => g.id));

/** Kayıttan ya da yedekten gelen seçimler; tanınmayan hareket ve iş atılır. */
export function cleanGestures(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).filter(([id, action]) => IDS.has(id) && typeof action === "string" && (action === "" || KNOWN.has(action) || (action.startsWith(MODE) && action.length < 60))),
  );
}

/** Harekete bağlı iş; boşsa hiçbir şey yapılmaz. */
export function actionOf(settings: Settings, gesture: Gesture): string {
  return settings.gestures[gesture] ?? HAND_GESTURES.find((g) => g.id === gesture)?.usual ?? "";
}

type Modes = { id: string; name: string }[];

export function actionTitle(action: string, modes: Modes): string {
  if (action.startsWith(MODE)) return modes.find((m) => MODE + m.id === action)?.name ?? t("silinmiş mod");
  return GESTURE_ACTIONS.find(([id]) => id === action)?.[1] ?? t("Hiçbir şey");
}

/** "Hangi el hareketleri var?" sorusunun cevabı */
export function describeGestures(settings: Settings, modes: Modes): string {
  const own = [...HAND_GESTURES, ...FACE_GESTURES].flatMap((g) => {
    const action = actionOf(settings, g.id);
    if (g.id === "fist" && action === "pause") return [t("Havada açık duran elinizi yumruk yapmak müziği ve videoyu durdurur, yeniden açmak sürdürür")];
    const title = actionTitle(action, modes);
    return action ? [`${g.name}: ${action.startsWith(MODE) ? title : lowerFirst(title).replace(/ \(.*\)$/, "")}`] : [];
  });
  return [
    t("İşaret parmağı imleci gezdirir; başparmakla birleştirmek tıklar, orta parmağı başparmakla birleştirmek sağ tıklar"),
    t("İki parmak kaydırır, üç parmağı yükseltip indirmek sesi ayarlar, iki açık eli ayırmak yakınlaştırır"),
    ...own,
    t("Ben soru sorunca başınızı sallayarak da cevap verebilirsiniz"),
  ].join(". ");
}
