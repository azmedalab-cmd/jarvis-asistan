import { alike } from "../core/sound";
import { fold } from "../core/text";
import type { Lang } from "../core/types";
import { SAMPLE_RATE } from "./vad";
import { mark } from "../i18n/mark";

/**
 * Sesin kime ait olduğu. Ses, `stt.worker.ts` içindeki küçük modelle bir sayı dizisine ("iz") çevrilir; aynı kişinin izleri
 * birbirine yakındır. İzden söz ya da ses geri elde edilemez. Yalnızca kayıtta durur, yedek dosyasına da yazılmaz.
 */
export interface Heard {
  /** Uzunluğu 1 olan iz */
  print: number[];
  /** İçindeki konuşma (sn); sessizlik sayılmaz */
  seconds: number;
}

/**
 * [söz (sn), benzerlik]: benzerlik bunun altındaysa söyleyen başkasıdır; arada kalan her söz kullanıcının sayılır. Kısa sözün
 * izi oynaktır, ilkinden kısasına hiç karar verilmez. 20 gerçek kişinin 587 sözüyle ölçüldü: kişinin
 * kendisi 2 kez susturuldu; başkaları 1,5 saniyeden uzun sözde %86-90, daha kısasında %62-67 ayırt edildi.
 */
const STRANGER: readonly (readonly [number, number])[] = [[0.9, 0.08], [1.5, 0.2], [2, 0.22]];
/** Öğrenirken cümleler birbirine en az bu kadar benzemeli. */
const SAME = 0.4;
/** Öğrenilen cümlelerin en kısası (sn) */
const ENOUGH = 1.6;
/** Okunan cümlenin sözcüklerinden en az bu kadarı duyulmalı; televizyondaki söz öğrenilmesin. */
const READ = 0.5;
const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
function readOut(text: string, line: string): boolean {
  const heard = words(text);
  const wanted = words(line);
  return wanted.filter((w) => heard.some((x) => alike(w, x) >= 0.7)).length >= wanted.length * READ;
}

export function likeness(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * (b[i] ?? 0);
  return sum;
}

export function unit(v: ArrayLike<number>): number[] {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i]! * v[i]!;
  const size = Math.sqrt(sum) || 1;
  return Array.from(v, (x) => Math.round((x / size) * 1e4) / 1e4);
}

/** Söyleyen kesin olarak başkası mı? Emin olunamazsa `false`: kullanıcı susturulmaz. */
export function isStranger(known: readonly number[], { print, seconds }: Heard): boolean {
  if (seconds < STRANGER[0]![0] || print.length !== known.length) return false;
  const next = STRANGER.findIndex(([s]) => s > seconds);
  if (next < 0) return likeness(known, print) < STRANGER.at(-1)![1];
  const [[from, low], [to, high]] = [STRANGER[next - 1]!, STRANGER[next]!];
  return likeness(known, print) < low + ((high - low) * (seconds - from)) / (to - from);
}

/** Diskten gelen iz; bozuksa hiç yok sayılır. */
export function cleanVoice(raw: unknown): number[] | null {
  return Array.isArray(raw) && raw.length >= 64 && raw.length <= 1024 && raw.every((x) => typeof x === "number" && Number.isFinite(x)) ? unit(raw) : null;
}

const FRAME = SAMPLE_RATE / 100;
/** Söyleyeni anlamak için ilk 2 saniye yeter: her saniye cevabı ~0,2 sn geciktirir. Öğrenirken daha uzununa bakılır. */
export const LOOK = 2;
export const LEARN = 5;

/** Sessiz yerleri atar: oda gürültüsü ize karışmasın. En çok `limit` saniye konuşma verir. */
export function onlyVoice(audio: Float32Array, limit: number): Float32Array {
  const frames = Math.floor(audio.length / FRAME);
  const levels = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * FRAME; i < (f + 1) * FRAME; i++) sum += audio[i]! * audio[i]!;
    levels[f] = Math.sqrt(sum / FRAME);
  }
  const loud = [...levels].sort((a, b) => b - a)[Math.floor(frames * 0.05)] ?? 0;
  const heard = levels.map((x) => (x > loud * 0.06 ? 1 : 0));
  // Hecelerin arası ve sönük sessiz harfler de sözdendir.
  const keep: number[] = [];
  for (let f = 0; f < frames && keep.length < limit * 100; f++) if (heard.subarray(Math.max(0, f - 5), f + 6).some((x) => x)) keep.push(f);
  const out = new Float32Array(keep.length * FRAME);
  keep.forEach((f, i) => out.set(audio.subarray(f * FRAME, (f + 1) * FRAME), i * FRAME));
  return out;
}

/** Ses öğrenilirken okunan üç cümle. Virgül yoktur: okuyan orada durunca cümle ikiye bölünmesin. */
export const LESSON: Record<Lang, readonly [string, string, string]> = {
  tr: ["Yarın sabah evden çıkarken şemsiyemi yanıma almam gerekir mi?", "Akşam yemeğinden sonra bana sakin bir müzik açarsan çok sevinirim.", "Bugün eve dönünce bilgisayarımın başına geçip biraz oyun oynayacağım."],
  de: ["Brauche ich morgen früh auf dem Weg zur Arbeit einen Regenschirm?", "Nach dem Abendessen möchte ich gern etwas ruhige Musik hören.", "Heute Abend setze ich mich noch eine Weile an meinen Computer."],
  en: ["Should I take my umbrella when I leave the house tomorrow morning?", "I would like to hear some quiet music after dinner this evening.", "When I get home today I will play a game on my computer."],
};

/** Üç cümleyi sırayla toplar. Beğenmediğini yeniden ister, nedenini söyler. */
export class Lesson {
  private prints: number[][] = [];
  private odd = 0;
  readonly lines: readonly string[];

  constructor(lang: Lang) {
    this.lines = LESSON[lang];
  }

  /** Sıradaki cümle (0-2); 3 ise bitti */
  get step(): number {
    return this.prints.length;
  }

  /** Sorun varsa kullanıcıya söylenecek söz, yoksa boş */
  add(text: string, heard: Heard | null): string {
    if (!heard || heard.seconds < ENOUGH) return mark("Biraz kısa oldu. Cümlenin tamamını okuyun.");
    if (!readOut(text, this.lines[this.step]!)) return mark("Başka bir söz duydum. Ekrandaki cümleyi okuyun.");
    if (this.prints.some((p) => likeness(p, heard.print) < SAME)) {
      // Karışan ses ilk cümlede de olabilir; iki kez uymazsa baştan alınır.
      if (++this.odd > 1) {
        this.prints = [];
        this.odd = 0;
        return mark("Araya başka bir ses karışıyor. Baştan alalım; televizyon açıksa kısın.");
      }
      return mark("Araya başka bir ses karıştı. Aynı cümleyi bir daha okuyun.");
    }
    this.odd = 0;
    this.prints.push(heard.print);
    return "";
  }

  /** Üç cümlenin ortak izi */
  get result(): number[] {
    return unit(this.prints[0]!.map((_, i) => this.prints.reduce((sum, p) => sum + p[i]!, 0)));
  }
}
