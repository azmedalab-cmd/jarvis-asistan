/** Ücretsiz yapay zekâ anahtarının anlatımı (`src/key-guide.ts`): Türkçe cümle, Almancası, İngilizcesi. */
import type { Words } from "./index";

export default {
  "Ücretsiz sohbet, üç adımda": ["Kostenlos chatten, in drei Schritten", "Free conversation in three steps"],
  "Hesabınızı açın.": ["Konto anlegen.", "Create your account."],
  "Groq'un anahtar sayfasına gidip kendi hesabınızla girin; 18 yaş ister.": ["Öffnen Sie die Schlüsselseite von Groq und melden Sie sich mit Ihrem eigenen Konto an; ab 18 Jahren.", "Go to Groq’s key page and sign in with your own account; you must be 18."],
  "Anahtar oluşturun.": ["Schlüssel erstellen.", "Create a key."],
  "“Create API Key” düğmesine basın, bir ad verin ve gsk_ ile başlayan yazıyı kopyalayın. Bir kez gösterilir.": ["Klicken Sie auf „Create API Key“, vergeben Sie einen Namen und kopieren Sie den Text, der mit gsk_ beginnt. Er wird nur einmal angezeigt.", "Press “Create API Key”, give it a name and copy the text starting with gsk_. It is shown only once."],
  "Buraya yapıştırın.": ["Hier einfügen.", "Paste it here."],
  "Aşağıdaki kutuya yapıştırıp Kaydet'e basın. Velmor anahtarı dener ve yalnızca bu cihazda saklar.": ["Fügen Sie ihn in das Feld unten ein und klicken Sie auf Speichern. Velmor prüft den Schlüssel und bewahrt ihn nur auf diesem Gerät auf.", "Paste it into the box below and press Save. Velmor checks the key and stores it only on this device."],
  "Ücretsiz planda kalın: ödeme bilgisi yalnızca ücretli plana geçerken istenir. Günlük ve dakikalık sınır dolunca ücret kesilmez, Velmor kendi bildikleriyle cevap verir.": ["Bleiben Sie im kostenlosen Tarif: Zahlungsdaten werden nur beim Wechsel in den bezahlten Tarif verlangt. Ist das Tages- oder Minutenlimit erreicht, entstehen keine Kosten; Velmor antwortet dann mit eigenem Wissen.", "Stay on the free plan: payment details are only asked for when you upgrade. When the daily or per-minute limit is reached you are not charged; Velmor answers with what it knows."],
  "Sınırlarım": ["Meine Limits", "My limits"],
  "Groq'a ne gider?": ["Was geht an Groq?", "What is sent to Groq?"],
  "Sorularınız, Hakkımda kutusu, konumunuz, modlarınız ve hafızadaki notlar Groq'a (ABD) gider. Eski konuşmalar yalnızca siz izin verirseniz gider. Ekrandaki yazı, pano, takvim, dosya adları ve kurulu uygulamalar gitmez.": ["Ihre Fragen, das Feld „Über mich“, Ihr Ort, Ihre Modi und die Notizen im Gedächtnis gehen an Groq (USA). Frühere Gespräche nur, wenn Sie es erlauben. Bildschirmtext, Zwischenablage, Kalender, Dateinamen und installierte Apps nicht.", "Your questions, the About me box, your location, your modes and the notes in memory go to Groq (USA). Past conversations go only if you allow it. On-screen text, the clipboard, your calendar, file names and installed apps do not."],
  "Groq'un sözleşmesine göre yazdıklarınız yapay zekâ eğitiminde kullanılmaz; normalde saklanmaz, hata ve kötüye kullanım incelemesinde en çok 30 gün tutulabilir. Zero Data Retention'ı açarsanız bu da kapanır.": ["Laut Vertrag nutzt Groq Ihre Texte nicht zum Trainieren von KI; normalerweise werden sie nicht gespeichert, bei der Prüfung von Fehlern oder Missbrauch bis zu 30 Tage. Mit Zero Data Retention schalten Sie auch das ab.", "Under its agreement Groq does not use what you write to train AI. It is not normally kept, but may be held for up to 30 days when errors or abuse are investigated. Turning on Zero Data Retention stops that too."],
  "Veri ayarlarım": ["Meine Dateneinstellungen", "My data settings"],
  "Groq bu hizmeti tüketiciler için değil, geliştiriciler için sunduğunu yazıyor.": ["Groq schreibt, dass sich der Dienst an Entwickler richtet, nicht an Verbraucher.", "Groq states that this service is meant for developers, not consumers."],
} satisfies Words;
