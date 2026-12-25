import { net, safeStorage } from "electron";
import { readFile, rm, writeFile } from "node:fs/promises";
import { CALENDAR_NOT_SET } from "../src/core/agenda";
import { calendarAddress, calendarName, eventsIn, isCalendar, type CalendarEvent } from "../src/core/ical";
import { t } from "../src/i18n";

/** Okunan takvim bu süre bellekte kalır; her soruda yeniden indirilmez (ms). */
const FRESH_MS = 10 * 60_000;
const MOST_BYTES = 10 * 1024 * 1024;
const MOST_CALENDARS = 5;

/**
 * Kullanıcının takvimleri; gizli iCal adresinden yalnızca okunur. Adres API anahtarı gibi şifreli saklanır (DPAPI), arayüze,
 * loga ya da hata metnine verilmez. Sorulmadıkça hiçbir şey indirilmez.
 */
export class Calendars {
  private read = new Map<string, { text: string; at: number }>();

  constructor(private file: () => string) {}

  private async addresses(): Promise<string[]> {
    try {
      const list: unknown = JSON.parse(safeStorage.decryptString(await readFile(this.file())));
      return Array.isArray(list) ? list.flatMap((x) => (typeof x === "string" && calendarAddress(x)) || []) : [];
    } catch {
      return []; // Kayıt yok ya da başka bir Windows hesabına ait.
    }
  }

  private async save(list: string[]): Promise<void> {
    if (list.length) await writeFile(this.file(), safeStorage.encryptString(JSON.stringify(list)));
    else await rm(this.file(), { force: true });
  }

  private async load(address: string): Promise<string> {
    const known = this.read.get(address);
    if (known && Date.now() - known.at < FRESH_MS) return known.text;
    const res = await net.fetch(address, { credentials: "omit", signal: AbortSignal.timeout(15_000) });
    if (!res.ok || !res.body || !calendarAddress(res.url || address)) throw new Error(t`Takvim cevap vermedi (${res.status}).`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      if ((size += chunk.length) > MOST_BYTES) throw new Error(t("Takvim çok büyük."));
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (!isCalendar(text)) throw new Error(t("Bu adreste takvim yok."));
    this.read.set(address, { text, at: Date.now() });
    return text;
  }

  /** Ekli takvimlerin adları; adresleri verilmez. */
  async names(): Promise<string[]> {
    return Promise.all((await this.addresses()).map(async (a, i) => (await this.load(a).then(calendarName, () => "")) || `${i + 1}. takvim`));
  }

  /** Adresi deneyip ekler. Sorun varsa kullanıcıya gösterilecek metni döndürür. */
  async add(raw: string): Promise<string | null> {
    if (!safeStorage.isEncryptionAvailable()) return t("Windows şifreli saklama kullanılamıyor.");
    const address = calendarAddress(String(raw));
    if (!address) return t("Bu bir takvim adresi değil. https:// ya da webcal:// ile başlamalı.");
    const list = await this.addresses();
    if (list.includes(address)) return t("Bu takvim zaten ekli.");
    if (list.length >= MOST_CALENDARS) return t`En fazla ${MOST_CALENDARS} takvim eklenebilir.`;
    try {
      await this.load(address);
    } catch {
      return t("Bu adresten takvim okunamadı. Takviminizin “gizli iCal adresi” olduğundan emin olun.");
    }
    await this.save([...list, address]);
    return null;
  }

  async remove(index: number): Promise<void> {
    const list = await this.addresses();
    this.read.delete(list[index] ?? "");
    await this.save(list.filter((_, i) => i !== index));
  }

  async events(from: number, to: number): Promise<CalendarEvent[] | string> {
    if (!Number.isFinite(from) || !Number.isFinite(to) || to - from > 400 * 86_400_000) return [];
    const list = await this.addresses();
    if (!list.length) return CALENDAR_NOT_SET;
    const texts = await Promise.all(list.map((a) => this.load(a).catch(() => this.read.get(a)?.text ?? null)));
    if (texts.every((x) => x === null)) return t("Takviminize ulaşamadım. İnternet bağlantısını kontrol edin");
    const all = texts.flatMap((x) => (x ? eventsIn(x, from, to) : []));
    const seen = new Set<string>();
    // Aynı etkinlik iki takvimde de olabilir.
    return all.filter((e) => !seen.has(`${e.start}|${e.title}`) && seen.add(`${e.start}|${e.title}`)).sort((a, b) => a.start - b.start);
  }
}
