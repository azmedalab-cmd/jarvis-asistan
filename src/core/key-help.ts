import { fold } from "./text";
import type { Lang } from "./types";

/**
 * İsteğe bağlı yapay zekâ anahtarı: nasıl alınacağını anlatır, sohbete yanlışlıkla yazılanı saklamaz.
 * Hesabı kullanıcı açar, anahtarı kendisi girer; Velmor ikisini de yapmaz. Ekrandaki hâli `src/key-guide.ts` içindedir.
 * Groq'un resmî sayfaları 26.12.2026'da okundu: 18 yaş ve eğitimde kullanmama Services Agreement 2 ve 4.2'de, ödeme yönteminin yalnızca yükseltirken istendiği Billing FAQ'da yazıyor.
 */
export const KEY_PAGE = "https://console.groq.com/keys";
const KEY = /(?:\bgsk_|\bsk-ant-)[\w-]{8,}/g;

export const hasKey = (text: string): boolean => text.search(KEY) >= 0;
/** Anahtar sohbet kaydına yazılmaz. */
export const maskKeys = (text: string): string => text.replace(KEY, "•••");

export const KEY_TYPED: Record<Lang, string> = {
  tr: "Bu bir anahtar; sohbete yazmayın. Kaydetmedim ve kimseye göndermedim. Ayarlar, Serbest sohbet bölümündeki “Kendi anahtarınız” kutusuna yapıştırın, orada saklanır.",
  de: "Das ist ein Schlüssel; schreiben Sie ihn nicht in den Chat. Ich habe ihn weder gespeichert noch weitergegeben. Fügen Sie ihn unter Einstellungen, Freies Gespräch, bei „Ihr eigener Schlüssel“ ein, dort wird er aufbewahrt.",
  en: "That is a key; please do not type it into the chat. I have neither saved it nor passed it on. Paste it under Settings, Open conversation, into “Your own key”, where it is kept safely.",
};

type Wish = "how" | "need";
const AI = "(?:groq|(?:ucretsiz |bedava )?(?:yapay zeka|api|serbest sohbet))";
const WISH: Record<Lang, [Wish, RegExp][]> = {
  tr: [
    ["need", new RegExp(`^(?:${AI} )?(?:anahtar\\w*|anahtari) (?:sart|gerekli|lazim|gerekiyor|zorunlu) ?m[iu]$|^(?:sen )?ucretsiz misin$|^(?:sana )?para (?:verecek|odeyecek) miyim$`)],
    ["how", new RegExp(`^${AI}(?:'?\\w{0,4})?(?: icin)?(?: anahtar\\w*)? (?:nasil|nereden) (?:al|ac|bagla|kur|edin|kullan|bul|olustur|etkin)\\w*(?: \\w+)?$|^${AI}(?:'?\\w{0,4})? (?:baglamak|acmak|kullanmak|kurmak) istiyorum$|^(?:seni|sen) nasil daha (?:akilli|zeki) (?:yaparim|yapabilirim|olursun|yapariz)$|^groq (?:nedir|ne)$|^${AI} anahtari (?:nedir|ne ise yarar|ne demek)$`)],
  ],
  de: [
    ["need", /^(?:brauch\w*|benotig\w*) (?:ich|du|man) (?:dafur |unbedingt )?(?:einen |den )?(?:api[- ]?|groq[- ]?|ki[- ]?)?schlussel$|^(?:bist du|ist das) (?:kostenlos|gratis|umsonst)$/],
    ["how", /^(?:wie|wo) (?:bekomme|kriege|hole|erstelle|finde) ich (?:einen |den |die )?(?:kostenlose\w* )?(?:api[- ]?|groq[- ]?|ki[- ]?)(?:schlussel)?$|^wie (?:verbinde|aktiviere|benutze) ich (?:die )?(?:kostenlose )?(?:groq|ki)$|^was ist groq$|^wie mache ich dich (?:kluger|schlauer)$/],
  ],
  en: [
    ["need", /^do (?:i|you) (?:really )?need (?:an? |the )?(?:api |groq |ai )?key$|^are you free(?: to use)?$/],
    ["how", /^(?:how|where) (?:do|can) i (?:get|create|find|make) (?:an? |the |my )?(?:free )?(?:api|groq|ai)(?: key)?$|^how (?:do|can) i (?:connect|enable|use|turn on) (?:the )?(?:free )?(?:groq|ai)$|^what is groq$|^how (?:do|can) i make you smarter$/],
  ],
};
export function keyWish(text: string, lang: Lang): Wish | null {
  const t = fold(text).replace(/^(?:velmor|jarvis) | (?:velmor|jarvis)$/g, "");
  return WISH[lang].find(([, re]) => re.test(t))?.[0] ?? null;
}

const HOW: Record<Lang, string> = {
  tr: "Üç adım. Bir: console.groq.com/keys sayfasında kendi hesabınızı açın; Groq 18 yaş ister. İki: “Create API Key” ile yeni bir anahtar oluşturup kopyalayın, gsk_ ile başlar. Üç: Ayarlar, Serbest sohbet bölümündeki “Kendi anahtarınız” kutusuna yapıştırıp kaydedin. Ücretsiz planda kalın, ödeme bilgisi eklemeyin. Sayfayı açayım mı?",
  de: "Drei Schritte. Erstens: Legen Sie auf console.groq.com/keys Ihr eigenes Konto an; Groq verlangt ein Alter von 18 Jahren. Zweitens: Erstellen Sie mit „Create API Key“ einen Schlüssel und kopieren Sie ihn, er beginnt mit gsk_. Drittens: Fügen Sie ihn unter Einstellungen, Freies Gespräch, bei „Ihr eigener Schlüssel“ ein und speichern Sie. Bleiben Sie im kostenlosen Tarif und hinterlegen Sie keine Zahlungsdaten. Soll ich die Seite öffnen?",
  en: "Three steps. One: create your own account at console.groq.com/keys; Groq requires you to be 18. Two: make a key with “Create API Key” and copy it, it starts with gsk_. Three: paste it under Settings, Open conversation, into “Your own key” and save. Stay on the free plan and do not add payment details. Shall I open the page?",
};
const NEED: Record<Lang, string> = {
  tr: "Hayır, ücretsizim ve anahtarsız çalışırım. Anahtar yalnızca her konuda serbest sohbet isterseniz gerekir; Groq'un ücretsiz bir kotası var. Nasıl alınacağını anlatayım mı?",
  de: "Nein, ich bin kostenlos und arbeite ohne Schlüssel. Einen Schlüssel brauchen Sie nur für freie Gespräche über alles; Groq bietet dafür ein kostenloses Kontingent. Soll ich erklären, wie Sie ihn bekommen?",
  en: "No, I am free and work without a key. You only need one for open conversation on any subject; Groq has a free quota for that. Shall I explain how to get it?",
};
/** Cevap ve "evet" denince söylenmiş sayılacak söz */
export const tellKey = (wish: Wish, lang: Lang): { text: string; next: string } =>
  wish === "need"
    ? { text: NEED[lang], next: { tr: "Groq anahtarı nasıl alınır", de: "Wie bekomme ich einen Groq-Schlüssel", en: "How do I get a Groq key" }[lang] }
    : { text: HOW[lang], next: { tr: "console.groq.com/keys sitesini aç", de: "öffne console.groq.com/keys", en: "open console.groq.com/keys" }[lang] };
