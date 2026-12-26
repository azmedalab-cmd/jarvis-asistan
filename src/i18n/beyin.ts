/** Velmor'un işten önce sorduğu sorular (`src/core/tools.ts`): Türkçe cümle, Almancası, İngilizcesi. */
import type { Words } from "./index";

export default {
  "Bilgisayar kapatılsın mı?": ["Den Computer herunterfahren?", "Shut down the computer?"],
  "Bilgisayar yeniden başlatılsın mı?": ["Den Computer neu starten?", "Restart the computer?"],
  "Bilgisayar uyku moduna geçsin mi?": ["Den Computer in den Energiesparmodus versetzen?", "Put the computer to sleep?"],
  "Kopyaladığınız yazıyı Claude'a göndereyim mi?": ["Soll ich den kopierten Text an Claude senden?", "Shall I send the text you copied to Claude?"],
  "“{0}” penceresindeki yazıyı Claude'a göndereyim mi?": ["Soll ich den Text aus dem Fenster „{0}“ an Claude senden?", "Shall I send the text in the “{0}” window to Claude?"],
} satisfies Words;
