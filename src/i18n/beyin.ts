/** Velmor'un işten önce sorduğu sorular (`src/core/tools.ts`): Türkçe cümle, Almancası, İngilizcesi. */
import type { Words } from "./index";

export default {
  "Bilgisayar kapatılsın mı?": ["Den Computer herunterfahren?", "Shut down the computer?"],
  "Bilgisayar yeniden başlatılsın mı?": ["Den Computer neu starten?", "Restart the computer?"],
  "Bilgisayar uyku moduna geçsin mi?": ["Den Computer in den Energiesparmodus versetzen?", "Put the computer to sleep?"],
  "Kopyaladığınız yazıyı Claude'a göndereyim mi?": ["Soll ich den kopierten Text an Claude senden?", "Shall I send the text you copied to Claude?"],
  "“{0}” penceresindeki yazıyı Claude'a göndereyim mi?": ["Soll ich den Text aus dem Fenster „{0}“ an Claude senden?", "Shall I send the text in the “{0}” window to Claude?"],
  "Kağıttaki yazıyı Claude'a göndereyim mi?": ["Soll ich den Text vom Blatt an Claude senden?", "Shall I send the text on the paper to Claude?"],
  "Kamera kapalı. Kağıdı okumak için açayım mı? Okuyunca kapatırım.": ["Die Kamera ist aus. Soll ich sie einschalten, um das Blatt zu lesen? Danach schalte ich sie wieder aus.", "The camera is off. Shall I turn it on to read the paper? I will turn it off again afterwards."],
  "Tamam, kamerayı açmadım.": ["In Ordnung, die Kamera bleibt aus.", "Very well, the camera stays off."],
  "Kağıtta şunlar yazıyor:": ["Auf dem Blatt steht:", "The paper says:"],
  "Kağıt Türkçe. Şunlar yazıyor:": ["Das Blatt ist auf Türkisch. Darauf steht:", "The paper is in Turkish. It says:"],
  "Kağıt Almanca. Şunlar yazıyor:": ["Das Blatt ist auf Deutsch. Darauf steht:", "The paper is in German. It says:"],
  "Kağıt İngilizce. Şunlar yazıyor:": ["Das Blatt ist auf Englisch. Darauf steht:", "The paper is in English. It says:"],
  "Özeti yalnızca Claude çıkarabiliyor, o da şu an bağlı değil. Yazının kendisini okuyorum.": ["Zusammenfassen kann nur Claude, und Claude ist gerade nicht verbunden. Ich lese Ihnen den Text selbst vor.", "Only Claude can summarise, and Claude is not connected at the moment. I will read you the text itself."],
  "{0} satırı seçemedim; kağıdı biraz yaklaştırıp tekrar sorabilirsiniz.": ["{0|Eine Zeile|{0} Zeilen} konnte ich nicht erkennen; halten Sie das Blatt etwas näher und fragen Sie noch einmal.", "I could not make out {0|one line|{0} lines}; hold the paper a little closer and ask again."],
  "Yazı çok net değil, bazı harfleri yanlış okumuş olabilirim.": ["Die Schrift ist nicht ganz klar; einzelne Buchstaben können falsch sein.", "The writing is not quite clear; I may have misread a few letters."],
  "Yazının devamı var; gerisi için kağıdın alt yarısını yaklaştırıp tekrar sorun.": ["Der Text geht noch weiter; halten Sie für den Rest die untere Hälfte näher und fragen Sie noch einmal.", "There is more text; for the rest, hold the lower half closer and ask again."],
} satisfies Words;
