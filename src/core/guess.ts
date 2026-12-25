import { fold } from "./text";

/**
 * Kalıplara uymayan cümleyi bilinen isteklerin örneklerine benzetir: "akşam ne seyretsem" → "film öner".
 * Harf üçlüleriyle karşılaştırır; Türkçe ekler ve yazım hataları benzerliği az bozar.
 */
interface Intent {
  /** Velmor'un anladığı yalın hali; emin olunmayınca kullanıcıya da bu sorulur. */
  say: string;
  /** Bilgisayarda bir şey değiştirir: benzerlik ne olursa olsun önce sorulur. */
  acts?: true;
  like: string[];
}

const INTENTS: Intent[] = [
  { say: "film öner", like: ["akşam ne seyretsem", "ne seyredeyim", "güzel bir film var mı", "izleyecek bir şey bul", "bir şeyler izlemek istiyorum", "hangi diziye başlasam", "iyi bir film biliyor musun", "bu gece hangi filme baksam"] },
  { say: "oyun öner", like: ["yeni bir oyun arıyorum", "yeni bir oyun lazım", "arkadaşlarımla oynayacak oyun", "oynayacak bir şey bul", "hangi oyuna başlasam", "güzel bir oyun var mı", "bir şeyler oynamak istiyorum"] },
  { say: "müzik öner", like: ["güzel bir şarkı var mı", "dinleyecek bir şey bul", "hangi şarkıyı açsam", "bir şeyler dinlemek istiyorum", "ders çalışırken ne dinlenir"] },
  { say: "kitap öner", like: ["okuyacak bir şey bul", "güzel bir kitap var mı", "hangi kitaba başlasam", "bir şeyler okumak istiyorum"] },
  { say: "yemek öner", like: ["acıktım", "karnım aç", "çok acıktım", "akşama ne pişirsem", "yiyecek bir şey bul", "kahvaltıda ne yesem", "canım bir şeyler yemek istiyor"] },
  { say: "canım sıkılıyor", like: ["yapacak bir şey bul", "boş boş oturuyorum", "yapacak hiçbir şey yok", "sıkıntıdan patlıyorum", "beni oyala", "eğlenceli bir şey bul"] },
  { say: "mod fikri ver", like: ["nasıl bir mod yapabilirim", "mod önerin var mı", "yeni bir mod lazım", "aklına gelen bir mod var mı", "bana güzel bir mod hazırla", "hangi modu yapayım"] },
  { say: "neler yapabilirsin", like: ["özelliklerin neler", "bana nasıl yardımcı olabilirsin", "komutların ne", "sana ne sorabilirim", "sana neler diyebilirim", "seni nasıl kullanırım", "hangi işleri yaparsın", "yeteneklerin neler"] },
  { say: "bugün hava nasıl", like: ["dışarısı soğuk mu", "dışarı çıksam üşür müyüm", "mont giymeli miyim", "hava sıcaklığı", "bugün ne giysem", "dışarısı nasıl", "kalın giyinmeli miyim", "mont giyeyim mi", "şemsiye alayım mı", "dışarı çıkarken ne giyeyim"] },
  { say: "yarın hava nasıl", like: ["yarın dışarısı soğuk mu", "yarın ne giysem", "yarın mont giymeli miyim"] },
  { say: "günün haberleri", like: ["dünyada neler oluyor", "gündemde ne var", "son olaylar neler", "bugün neler olmuş", "gündemi anlat"] },
  { say: "gün batımı ne zaman", like: ["hava ne zaman kararır", "bugün kaçta kararıyor", "güneş ne zaman gidiyor"] },
  { say: "saat kaç", like: ["saati söyle", "saate bak", "saati öğrenebilir miyim"] },
  { say: "fıkra anlat", like: ["komik bir şey söyle", "beni biraz güldür", "bana komik bir şey anlat", "neşelendir beni"] },
  { say: "hakkımda ne biliyorsun", like: ["beni tanıyor musun", "benimle ilgili neler biliyorsun", "benim hakkımda bildiklerin neler", "ben kimim"] },
  { say: "hangi modlar var", like: ["modlarımı göster", "kaç tane modum var", "kayıtlı modlarım neler"] },
  { say: "kimsin", like: ["kendini tanıt", "sen nesin", "bana kendinden bahset", "kendini anlat"] },
  { say: "nasılsın", like: ["iyi misin", "keyfin nasıl", "günün nasıl geçiyor", "keyifler nasıl"] },
  { say: "doğum günüme kaç gün var", like: ["ne zaman yaş alacağım", "doğum günüm yaklaştı mı"] },
  { say: "sesi kıs", acts: true, like: ["ses çok yüksek", "çok gürültülü", "biraz sessiz olsun", "sesi biraz düşürsek"] },
  { say: "sesi yükselt", acts: true, like: ["hiçbir şey duymuyorum", "ses çok az geliyor", "biraz daha yüksek olsun", "ses çok kısık"] },
  { say: "sonraki şarkı", acts: true, like: ["bu şarkıyı sevmedim", "başka şarkı çalsın", "bu şarkı kötü"] },
  { say: "parlaklığı azalt", acts: true, like: ["ekran çok parlak", "gözlerim yoruldu ekran parlak", "ekran gözümü alıyor"] },
  { say: "parlaklığı artır", acts: true, like: ["ekran çok karanlık", "ekranı göremiyorum çok koyu"] },
  { say: "odayı tara", like: ["odamda hangi mobilyalar var", "etrafımda hangi eşyalar var", "odama bakıp eşyaları say"] },
  { say: "müziği durdur", acts: true, like: ["müzik sussun", "şarkıyı kes"] },
];

const COMMON = new Set("bir bana ben sen mi mu misin musun ne var bu su o ve ile icin jarvis velmor lutfen acaba peki ama cok biraz simdi da de".split(" "));

function grams(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of fold(text).split(" ")) {
    const padded = `_${w}_`;
    const weight = COMMON.has(w) ? 0.35 : 1;
    for (let i = 0; i + 3 <= padded.length; i++) {
      const g = padded.slice(i, i + 3);
      out.set(g, Math.max(out.get(g) ?? 0, weight));
    }
  }
  return out;
}

const EXAMPLES = INTENTS.flatMap((intent) => [intent.say, ...intent.like].map((text) => ({ intent, grams: grams(text), single: !text.includes(" ") })));
const rarity = (() => {
  const count = new Map<string, number>();
  for (const e of EXAMPLES) for (const g of e.grams.keys()) count.set(g, (count.get(g) ?? 0) + 1);
  return (g: string) => Math.log((EXAMPLES.length + 1) / ((count.get(g) ?? 0) + 1)) + 0.3;
})();
const size = (m: Map<string, number>) => Math.sqrt([...m].reduce((s, [g, w]) => s + (w * rarity(g)) ** 2, 0));

/** `sure`: sormadan cevaplanacak kadar benzer. */
export function guess(text: string): { say: string; sure: boolean; score: number } | null {
  const asked = grams(text);
  const length = size(asked);
  const count = fold(text).split(" ").length;
  // "Neden", "niye" bilgi sorusudur; öneriye benzetilmesin.
  if (!length || count > 12 || /\b(neden|niye|nicin|nedir|kimdir)\b/.test(fold(text))) return null;
  // "Ders çalıştım bugün": olmuş bir şeyi anlatır, istek değildir.
  if (/[dt][iu]m\b/.test(fold(text)) && !/\b(sikil|aci?k|yorul|ne|mi|kac|bi|bir)\w*/.test(fold(text))) return null;
  let best: { intent: Intent; score: number } | undefined;
  for (const e of EXAMPLES) {
    // Tek kelime ("başka", "müzik") uzun bir cümleyi çağrıştırmaya yetmez.
    if (count === 1 && !e.single) continue;
    let dot = 0;
    for (const [g, w] of asked) dot += w * (e.grams.get(g) ?? 0) * rarity(g) ** 2;
    const score = dot / (length * size(e.grams));
    if (!best || score > best.score) best = { intent: e.intent, score };
  }
  return best && best.score >= (count === 1 ? 0.62 : 0.5) ? { say: best.intent.say, sure: best.score >= 0.62 && !best.intent.acts, score: best.score } : null;
}
