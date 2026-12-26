import { afterWakeWord, fold, namesOf, phonetic } from "./text";

/** İki sözün kulağa ne kadar yakın geldiği. Harf değil ses karşılaştırılır: "Potifi" ile "Spotify", "Diş kordu" ile "Discord'u" yakındır. */

const VOWEL = /[aeiou]/;
/** Ses tanımada en çok karışan çiftler ve değiştirme bedelleri */
const NEAR: Record<string, number> = {
  bp: 0.35, dt: 0.35, gk: 0.35, cs: 0.4, sz: 0.3, cz: 0.5, cj: 0.2, js: 0.4, fv: 0.35, bv: 0.4, mn: 0.4, lr: 0.5, gy: 0.5, bm: 0.6, nl: 0.7, pt: 0.7, kt: 0.7, dg: 0.7, hk: 0.6, fh: 0.6, fp: 0.6, cd: 0.6, ct: 0.6, dn: 0.7,
  ei: 0.3, ae: 0.35, ou: 0.3, iu: 0.35, ao: 0.45, eo: 0.5, io: 0.55, ai: 0.5, au: 0.5, eu: 0.5,
};
/** Yutulan ya da araya giren ses */
const goneCost = (c: string) => (VOWEL.test(c) ? 0.55 : /[hyg]/.test(c) ? 0.5 : /[rnltd]/.test(c) ? 0.75 : 0.9);

// Bir cümle yüzlerce söze benzetilir: bedeller tabloda, seslendirilmiş biçimler bellekte durur.
const SIZE = 128;
const SWAP = new Float32Array(SIZE * SIZE).fill(1);
const GONE = Float32Array.from({ length: SIZE }, (_, i) => goneCost(String.fromCharCode(i)));
for (let i = 0; i < SIZE; i++) SWAP[i * SIZE + i] = 0;
for (const [pair, cost] of Object.entries(NEAR)) {
  const [a, b] = [pair.charCodeAt(0), pair.charCodeAt(1)];
  SWAP[a * SIZE + b] = SWAP[b * SIZE + a] = cost;
}
const swap = (a: number, b: number): number => (a === b ? 0 : a < SIZE && b < SIZE ? SWAP[a * SIZE + b]! : 1);
const gone = (c: number): number => (c < SIZE ? GONE[c]! : 0.9);

const sounds = new Map<string, string>();
const REMEMBER = 4000;

/** Yazılışı sese yaklaştırır; kelime sınırı da yanlış duyulabildiği için boşluklar atılır. */
export function soundOf(text: string): string {
  const known = sounds.get(text);
  if (known !== undefined) return known;
  const sound = fold(text)
    .replace(/[' ]/g, "")
    .replace(/ph/g, "f").replace(/sch|sh/g, "s").replace(/ch/g, "c").replace(/th/g, "t").replace(/ck|q/g, "k")
    .replace(/x/g, "ks").replace(/w/g, "v").replace(/ou/g, "u").replace(/ee|y$/g, "i")
    .replace(/(.)\1+/g, "$1");
  if (sounds.size >= REMEMBER) sounds.clear();
  sounds.set(text, sound);
  return sound;
}

/** 1: aynı ses, 0: ilgisiz */
export function alike(a: string, b: string): number {
  return compare(soundOf(a), soundOf(b)).whole;
}

/** "Jarvis" ile karışan ama kendi anlamı olan sözler: "Servis ne zaman geliyor" */
const NOT_NAME = new Set(["servis", "dervis", "cavus"]);
/** "Velmor" gündelik sözlere daha yakındır: "vermiyor" ve "vielmehr" 0,81 benzer. */
const nameStart = (name: string) => (phonetic(name) === "velmor" ? 0.83 : 0.75);

/** Zaten dinlerken sözün başında yanlış duyulmuş adı atar: "Carbesi yarın hava nasıl" → "yarın hava nasıl". */
export function withoutMisheardName(text: string, name: string): string {
  const [first = "", ...rest] = text.trim().split(/\s+/);
  const word = fold(first);
  if (!rest.length || word.length < 5 || word.includes("'") || NOT_NAME.has(word) || namesOf(name).every((n) => alike(first, n) < nameStart(n))) return text;
  return rest.join(" ");
}

/** Sözün başı adı andırıyor mu: "Vermez müziği kapat". Yalnızca sese bir daha bakmaya değer mi diye sorulur; tek başına uyandırmaz. */
export function hintsAtName(text: string, name: string): boolean {
  return text.trim().split(/\s+/).slice(0, 2).some((part) => part.length >= 5 && namesOf(name).some((n) => alike(part, n) >= 0.65));
}

/** Aynı sese ikinci bakışta ad, en iyi okunuşa bu kadar yakınsa (log olasılık) söylenmiş sayılır; ölçümde film sözleri 4'ün üstünde kaldı. */
const NAME_GAP = 2;
/** İkinci bakışın okunuşlarından adla başlayan, sese yeterince uyan söz */
export function nameHeard(list: readonly { text: string; sound: number }[], name: string): string | null {
  const top = Math.max(...list.map((x) => x.sound));
  return list.filter((x) => top - x.sound <= NAME_GAP && afterWakeWord(x.text, name) !== null).sort((x, y) => y.sound - x.sound)[0]?.text ?? null;
}

/** `name` sözün başında geçiyorsa ne kadar benzediği: "devala pırmanda" içinde "developer" */
export const startsLike = (text: string, name: string): number => compare(soundOf(name), soundOf(text)).start;

function compare(x: string, y: string): { whole: number; start: number } {
  if (!x || !y) return { whole: 0, start: 0 };
  let prev = new Float64Array(y.length + 1);
  let row = new Float64Array(y.length + 1);
  for (let j = 1; j <= y.length; j++) prev[j] = prev[j - 1]! + gone(y.charCodeAt(j - 1));
  for (let i = 1; i <= x.length; i++) {
    const a = x.charCodeAt(i - 1);
    const drop = gone(a);
    row[0] = prev[0]! + drop;
    for (let j = 1; j <= y.length; j++) {
      const b = y.charCodeAt(j - 1);
      row[j] = Math.min(prev[j - 1]! + swap(a, b), prev[j]! + drop, row[j - 1]! + gone(b));
    }
    [prev, row] = [row, prev];
  }
  const score = (cost: number, length: number) => Math.max(0, 1 - cost / length);
  return { whole: score(prev[y.length]!, Math.max(x.length, y.length)), start: score(Math.min(...prev.slice(1)), x.length) };
}
