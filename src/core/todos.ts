import { locale, t, upperFirst } from "../i18n";
import { mark } from "../i18n/mark";
import type { CalendarEvent } from "./ical";
import { clockIn, dayIn, parseAlarm } from "./reckon";
import { isReminder, thing } from "./reminders";
import type { Store } from "./store";
import { fold } from "./text";
import type { Todo } from "./types";
import { clock, leading } from "./wording";

/**
 * Yapılacaklar ve günün planı: "yapılacaklara yarın matematik ödevi ekle", "ödevi bitirdim", "gecikenler neler", "günümü planla".
 * Kayıtta durur, telefonda da çalışır. Plan bir öneridir; hiçbir şeyi değiştirmez.
 */
export type TodoWish =
  | { ask: "add"; text: string; due?: number; timed?: true }
  | { ask: "list"; from?: number; to?: number; name?: string }
  | { ask: "late" | "clear" | "how" }
  | { ask: "done" | "undone" | "drop"; which: Todo[] }
  | { ask: "later"; which: Todo[]; due: number; name: string }
  | { ask: "plan"; day: number };

const DAY_MS = 86_400_000;
const start = (d: Date | number, plus = 0) => ((x) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + plus).getTime())(new Date(d));

const LIST = "(?:yapilacak(?:lar)?(?:im|imi|imiz|i)?(?: is(?:ler)?(?:im|imi)?)?(?: liste(?:si|m|mi|sini)?)?|gorev(?:ler|leri|lerim|lerimi|lerimiz| listem| listesi))";
const INTO = /^(?:yapilacak(?:lar|larim)?(?:'?[iy]?a|ima)|yapilacaklarima|gorevler(?:e|ime)|(?:yapilacak(?:lar)?|gorev(?:ler)?) liste(?:sine|me|mize))$/;
const FROM = /^(?:yapilacaklar(?:dan|imdan)|gorevler(?:den|imden)|(?:yapilacak(?:lar)?|gorev(?:ler)?) liste(?:sinden|mden))$/;
const PUT = /^(?:ekle|ekler|eklesene|yaz|yazar|koy|koyar|kaydet|not)$/;
const TAKE = /^(?:sil|siler|cikar|cikarir|kaldir|kaldirir)$/;

/** "yapılacaklara … ekle" ya da "… yapılacaklara ekle": aradaki söz, söylendiği yazımla */
function between(text: string, place: RegExp, verb: RegExp): string | null {
  const tokens = text.trim().replace(/[.!?]+$/, "").split(/\s+/).filter((x) => fold(x));
  while (tokens.length > 2 && /^(?:lutfen|hadi|bana|benim|misin|et|artik)$/.test(fold(tokens[tokens.length - 1]!))) tokens.pop();
  while (tokens.length > 2 && /^(?:lutfen|hadi|bana|benim|simdi)$/.test(fold(tokens[0]!))) tokens.shift();
  const w = tokens.map(fold);
  if (!verb.test(w[w.length - 1] ?? "")) return null;
  for (let i = 0; i < w.length - 1; i++)
    for (const n of [2, 1]) {
      if (i + n >= w.length || !place.test(w.slice(i, i + n).join(" "))) continue;
      const rest = [...tokens.slice(0, i), ...tokens.slice(i + n, -1)].join(" ").replace(/^["“'”]+|["“”]+$/g, "").trim();
      // "Yapılacaklara ekle: süt al"
      return i === 0 ? rest : object(rest);
    }
  return null;
}
/** "matematik ödevini" → "matematik ödevi", "annemi aramayı" → "annemi aramak" */
const object = (s: string) => (/[ıiuü]n[ıiuü]$/i.test(s) && !/['’]/.test(s) ? s.slice(0, -2) : thing(s));

/** Sözden günü ve saati ayırır; kalan söz işin adıdır. */
function dated(said: string, now: Date): { text: string; due?: number; timed?: true } {
  let words = said.replace(/(^|\s)(yarın)a(?=\s|$)/i, "$1$2").replace(/(^|\s)(bugün)e(?=\s|$)/i, "$1$2").split(/\s+/).filter((x) => fold(x));
  const cut = (from: number, to: number) => (words = [...words.slice(0, from), ...words.slice(/^kadar$/.test(fold(words[to] ?? "")) ? to + 1 : to)]);
  const day = dayIn(words.join(" "), now);
  if (day) cut(day.from, day.to);
  const hour = clockIn(words.join(" "));
  let due = day ? start(day.date) : undefined;
  let timed: true | undefined;
  if (hour) {
    const at = parseAlarm(`${day ? "yarin " : ""}${words.slice(hour.from, hour.to).join(" ")} hatirlat`, now)?.at;
    if (at) {
      due = new Date(due ?? at).setHours(at.getHours(), at.getMinutes(), 0, 0);
      timed = true;
      cut(hour.from - (fold(words[hour.from - 1] ?? "") === "saat" ? 1 : 0), hour.to);
    }
  }
  const text = words.join(" ").replace(/^[:,\-–]\s*/, "").replace(/[,;:]+$/, "").trim();
  return { text, ...(due !== undefined && { due }), ...(timed && { timed }) };
}

const isLate = (x: Todo, now: number) => x.due !== undefined && (x.timed ? x.due < now : x.due < start(now));
/** Önce gecikenler, sonra günü olanlar, en sonda günsüzler */
export const ordered = (list: Todo[]): Todo[] => list.filter((x) => !x.done).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.at - b.at);

/** Söylenen adın uyduğu işler; numara da olur ("2 numarayı yaptım"). */
function matching(said: string, list: Todo[]): Todo[] {
  const n = /^(\d{1,2})(?:'?\w{0,3}| numara\w*)?$/.exec(said.trim());
  if (n) return list[Number(n[1]) - 1] ? [list[Number(n[1]) - 1]!] : [];
  const stems = said.replace(/'\w*/g, "").split(" ").filter((x) => x.length > 2 && !/^(?:isi|isini|benim|bugunku|yarinki|butun)$/.test(x)).map((x) => x.slice(0, Math.max(3, Math.min(5, x.length - 1))));
  return stems.length ? list.filter((x) => stems.every((k) => ` ${fold(x.text)}`.includes(` ${k}`))) : [];
}

/** Yapılacaklarla ilgili söz; değilse `null`. "… bitirdim" ancak listedeki bir işe uyarsa sayılır. */
export function todoWish(text: string, now: Date, todos: Todo[]): TodoWish | null {
  const t = fold(text).replace(/^(?:lutfen|hadi|bana|peki) /, "").replace(/ (?:lutfen|bakalim|soyle|soyler misin|acaba)$/, "");
  const is = (re: string) => new RegExp(`^(?:${re})$`).test(t);
  const open = ordered(todos);

  const colon = /^\s*(?:yap[ıi]lacak|yeni (?:görev|gorev|iş|is)|görev|gorev)\s*:\s*(\S.*)$/i.exec(text);
  const add = colon ? colon[1]! : between(text, INTO, PUT);
  if (add !== null) {
    const x = dated(add.replace(/^(?:bir|yeni)\s+/i, ""), now);
    return x.text && x.text.length <= 200 ? { ask: "add", ...x, text: upperFirst(x.text) } : { ask: "how" };
  }
  const drop = between(text, FROM, TAKE);
  if (drop) return { ask: "drop", which: matching(fold(drop), open) };

  if (is(`(?:butun |tum )?${LIST} (?:temizle|bosalt|sil|sifirla)|(?:yapilacaklarin|gorevlerin) (?:hepsini|tamamini) sil`)) return { ask: "clear" };
  if (is("(?:neler |neyi |hangi isler |hangi islerim )?(?:gecik(?:en|enler|mis|enlerim|mis olan)|geciktirdim|gecikti)(?: (?:is|gorev|odev)(?:ler|lerim|im)?)?(?: (?:neler|ne|var mi|goster|say))*") && !/tren|ucak|otobus/.test(t)) return { ask: "late" };

  const plan = /^(?:(bugun|yarin) (?:icin )?)?(?:bana )?(?:bir )?(?:(bugunumu|gunumu|yarinimi|yarini|bugunu|gunu) (?:planla\w*|programla\w*|duzenle|organize et)(?: misin)?|(?:(bugunun|yarinin|gunun|gun|gunluk|bugunku|yarinki) )?plan(?:i|imi|ini|im)? (?:yap|yapar misin|cikar|hazirla|ne|nedir|soyle|olustur))$|^(bugunun|yarinin|gunun|gun|gunluk) plani(?:m)?$/.exec(t);
  if (plan && (plan[1] || plan[2] || plan[3] || plan[4])) return { ask: "plan", day: start(now, /yarin/.test(plan.slice(1).join(" ")) ? 1 : 0) };

  const span = /^(bugun|yarin|bu hafta) /.exec(t)?.[1];
  const day = span && { from: start(now, span === "yarin" ? 1 : 0), to: span === "bu hafta" ? start(now, 7 - ((now.getDay() + 6) % 7)) : start(now, span === "yarin" ? 2 : 1), name: span === "yarin" ? mark("yarın") : span === "bugun" ? mark("bugün") : mark("bu hafta") };
  if (is(`(?:(?:bugun|yarin|bu hafta) (?:icin )?)?(?:benim )?(?:${LIST}(?:de|mde|sinde)?(?: (?:neler|ne|ne var|neler var|var mi|goster|oku|say|listele|bak))*|(?:ne|neler) yap(?:mam|malarim) (?:gerek|lazim|gerekiyor)|(?:ne|neler) yapmaliyim|yapilacak (?:ne|neler) var|yapacak (?:ne|neler) isim var|yapilacaklarimi? goster)`) && !/^gorevler$/.test(t))
    return { ask: "list", ...(day || {}) };

  const did = /^(.+?) (?:(yaptim|bitirdim|tamamladim|hallettim|bitti|tamamlandi|halloldu)|(yapmadim|bitmedi|bitirmedim)|(.+?) ertele)$/.exec(t);
  if (did) {
    if (did[2]) {
      const which = matching(did[1]!, open);
      return which.length ? { ask: "done", which } : null;
    }
    if (did[3]) {
      const which = matching(did[1]!, todos.filter((x) => x.done));
      return which.length ? { ask: "undone", which } : null;
    }
    const to = /^(.+?) (yarina|bugune|haftaya|(?:pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar)(?:ye|ya)?(?: gunune)?|\d+ gun sonraya|(?:bir|iki|uc|dort|bes) gun sonraya)$/.exec(`${did[1]} ${did[4]}`);
    const at = to && dayIn(to[2]!.replace(/^yarina$/, "yarin").replace(/^bugune$/, "bugun").replace(/sonraya$/, "sonra").replace(/^pazara?$/, "pazar"), now);
    const which = at ? matching(to![1]!, open) : [];
    return at && which.length ? { ask: "later", which, due: start(at.date), name: dayName(start(at.date), now.getTime()) } : null;
  }
  return null;
}

function dayName(at: number, now: number): string {
  const days = Math.round((start(at) - start(now)) / DAY_MS);
  return days === 0 ? t("bugün") : days === 1 ? t("yarın") : days === -1 ? t("dün") : new Date(at).toLocaleDateString(locale(), { day: "numeric", month: "long", weekday: "long" });
}
/** "yarın", "bugün 17.00", "dünden kaldı", "3 gün gecikti" */
export function dueText(x: Todo, now: number): string {
  if (x.due === undefined) return "";
  const days = Math.round((start(now) - start(x.due)) / DAY_MS);
  if (days > 0) return days === 1 ? t("dünden kaldı") : t`${days} gün gecikti`;
  return `${dayName(x.due, now)}${x.timed ? ` ${clock(x.due)}` : ""}${isLate(x, now) ? `, ${t("saati geçti")}` : ""}`;
}
const named = (x: Todo, now: number) => `${x.text}${x.due === undefined ? "" : ` (${dueText(x, now)})`}`;
const SHOWN = 8;
const more = (n: number) => (n > 0 ? t` ve ${n} iş daha` : "");
const lines = (list: Todo[], now: number) => list.slice(0, SHOWN).map((x, i) => `${i + 1}. ${named(x, now)}`).join("\n") + (list.length > SHOWN ? `\n…${more(list.length - SHOWN)}` : "");

export interface TodoContext {
  store: Store;
  confirm(question: string, lines?: string[]): Promise<boolean>;
  /** Takvim; telefonda ya da bağlı değilken yoktur */
  events?: (from: number, to: number) => Promise<CalendarEvent[] | string>;
  desk?: { secret?: boolean };
}

export async function tellTodos(wish: TodoWish, ctx: TodoContext, now: Date, sir: (s: string) => string): Promise<string> {
  const { store } = ctx;
  const ms = now.getTime();
  const all = () => store.state.todos;
  const open = ordered(all());
  /** İşin saatine kurulan hatırlatma da işle birlikte gider. */
  const quiet = (gone: Todo[]) => store.setTimers(store.state.timers.filter((x) => !(x.remind && !x.every && gone.some((g) => g.timed && g.due === x.at && g.text === x.label))));
  const which = (question: string, list: Todo[]) => `${question}\n${lines(list, ms)}`;

  switch (wish.ask) {
    case "how":
      return sir(t("Ne ekleyeyim? Örneğin “yapılacaklara yarın matematik ödevi ekle” diyebilirsiniz"));
    case "add": {
      const same = open.find((x) => fold(x.text) === fold(wish.text));
      const todo: Todo = { id: same?.id ?? Math.max(0, ...all().map((x) => x.id)) + 1, text: wish.text, at: same?.at ?? ms, ...(wish.due !== undefined ? { due: wish.due } : same?.due !== undefined && { due: same.due }), ...((wish.timed ?? (wish.due === undefined && same?.timed)) && { timed: true as const }) };
      if (same) quiet([same]);
      store.setTodos([...all().filter((x) => x !== same), todo]);
      const rings = !!todo.timed && todo.due! > ms;
      if (rings) store.setTimers([...store.state.timers, { label: todo.text, at: todo.due!, remind: true }]);
      return sir(`${same ? t("Bu iş zaten vardı, güncelledim") : t("Yapılacaklara ekledim")}: ${named(todo, ms)}${rings ? `. ${t("Saatinde hatırlatırım")}` : ""}`);
    }
    case "done":
    case "undone":
    case "drop": {
      if (!wish.which.length) return open.length ? `${t("Listede öyle bir iş yok. Olanlar:")}\n${lines(open, ms)}` : sir(t("Yapılacaklar listeniz boş"));
      if (wish.which.length > 1) return which(wish.ask === "drop" ? t("Hangisini sileyim?") : wish.ask === "done" ? t("Hangisini bitirdiniz?") : t("Hangisini yeniden açayım?"), wish.which);
      const x = wish.which[0]!;
      const { done: _, ...rest } = x;
      if (wish.ask !== "undone") quiet([x]);
      store.setTodos(wish.ask === "drop" ? all().filter((y) => y.id !== x.id) : all().map((y) => (y.id === x.id ? (wish.ask === "done" ? { ...rest, done: ms } : rest) : y)));
      if (wish.ask === "drop") return sir(t`“${x.text}” listeden çıktı`);
      if (wish.ask === "undone") return sir(t`“${x.text}” yeniden listede`);
      const left = open.length - 1;
      return sir(`${t`“${x.text}” tamam.`} ${left ? t`Geriye ${left} iş kaldı` : t("Listede başka iş kalmadı")}`);
    }
    case "later": {
      if (wish.which.length > 1) return which(t("Hangisini erteleyeyim?"), wish.which);
      const x = wish.which[0]!;
      quiet([x]);
      const due = x.timed ? new Date(wish.due).setHours(new Date(x.due!).getHours(), new Date(x.due!).getMinutes(), 0, 0) : wish.due;
      store.setTodos(all().map((y) => (y.id === x.id ? { ...y, due } : y)));
      if (x.timed && due > ms) store.setTimers([...store.state.timers, { label: x.text, at: due, remind: true }]);
      return sir(t`“${x.text}” artık ${wish.name}`);
    }
    case "clear": {
      if (!open.length) return sir(t("Yapılacaklar listeniz zaten boş"));
      if (!(await ctx.confirm(t`Yapılacaklar listesindeki ${open.length} iş silinsin mi?`, open.slice(0, SHOWN).map((x) => named(x, ms))))) return sir(t("Tamam, silmedim"));
      quiet(open);
      store.setTodos([]);
      return sir(t("Yapılacaklar listesi boş"));
    }
    case "late": {
      const late = open.filter((x) => isLate(x, ms));
      return late.length ? `${late.length === 1 ? t("Bir işiniz gecikti") : t`${late.length} işiniz gecikti`}:\n${lines(late, ms)}` : sir(t("Geciken işiniz yok"));
    }
    case "list": {
      const { from, to, name } = wish;
      const list = to === undefined ? open : open.filter((x) => x.due !== undefined && x.due < to && (x.due >= from! || (from! <= ms && isLate(x, ms))));
      if (!list.length) return sir(name ? `${t`${leading(name)} için bir iş yok`}${open.length ? `. ${t`Listede başka ${open.length} iş var`}` : ""}` : t("Yapılacaklar listeniz boş. “Yapılacaklara matematik ödevi ekle” diyebilirsiniz"));
      return `${name ? t`${leading(name)} için ${list.length} iş var:` : t`Listenizde ${list.length} iş var:`}\n${lines(list, ms)}`;
    }
    case "plan":
      return planDay(wish.day, ctx, ms, sir);
  }
}

// ---- Günün planı ----

const HOUR = 3_600_000;
const FIRST_HOUR = 9;
const LAST_HOUR = 21;
const STEP = 30 * 60_000;
const PAUSE = 15 * 60_000;

/** Dolu saatlerin arasındaki en az bir saatlik boşluklar; işler sırayla bunlara önerilir. */
export function fit(todos: Todo[], busy: { from: number; to: number }[], from: number, to: number): { todo: Todo; at: number }[] {
  const full = [...busy].sort((a, b) => a.from - b.from);
  const out: { todo: Todo; at: number }[] = [];
  let at = Math.ceil(from / STEP) * STEP;
  for (const todo of todos) {
    for (let hit = full.find((x) => x.from < at + HOUR && x.to > at); hit; hit = full.find((x) => x.from < at + HOUR && x.to > at)) at = Math.ceil((hit.to + 1) / STEP) * STEP;
    if (at + HOUR > to) break;
    out.push({ todo, at });
    at = Math.ceil((at + HOUR + PAUSE) / STEP) * STEP;
  }
  return out;
}

async function planDay(day: number, ctx: TodoContext, now: number, sir: (s: string) => string): Promise<string> {
  const end = start(day, 1);
  const today = day <= now;
  const read = ctx.events ? await ctx.events(day, end).catch(() => "") : "";
  if (ctx.desk && Array.isArray(read) && read.length) ctx.desk.secret = true;
  const events = (Array.isArray(read) ? read : []).filter((e) => e.end > now);
  const reminders = ctx.store.state.timers.filter((x) => isReminder(x) && x.run !== "briefing" && x.at >= Math.max(day, now) && x.at < end);
  const open = ordered(ctx.store.state.todos);
  const mine = open.filter((x) => x.due !== undefined && x.due < end && (today || x.due >= day || isLate(x, now)));
  const fixed = mine.filter((x) => x.timed && x.due! >= Math.max(day, now));
  // Hatırlatması kurulu iş zaten saatiyle görünür.
  const loose = [...mine.filter((x) => !fixed.includes(x)), ...open.filter((x) => x.due === undefined)].filter((x) => !reminders.some((r) => fold(r.label) === fold(x.text)));
  const rows = [
    ...events.filter((e) => !e.allDay).map((e) => ({ at: Math.max(e.start, day), text: e.title, note: t("takvim") })),
    ...reminders.filter((x) => !fixed.some((y) => y.due === x.at && y.text === x.label)).map((x) => ({ at: x.at, text: upperFirst(x.label), note: t("hatırlatma") })),
    ...fixed.map((x) => ({ at: x.due!, text: x.text, note: t("yapılacak") })),
  ];
  const busy = [...events.filter((e) => !e.allDay).map((e) => ({ from: e.start, to: Math.max(e.end, e.start + STEP) })), ...fixed.map((x) => ({ from: x.due!, to: x.due! + HOUR }))];
  const placed = fit(loose.slice(0, 5), busy, Math.max(now + 10 * 60_000, new Date(day).setHours(FIRST_HOUR)), new Date(day).setHours(LAST_HOUR));
  const name = leading(today ? mark("bugün") : mark("yarın"));
  const whole = events.filter((e) => e.allDay).map((e) => e.title);
  if (!rows.length && !loose.length) return `${whole.length ? `${upperFirst(t`${name} bütün gün: ${whole.join(", ")}.`)} ` : ""}${sir(t`${name} için planlanacak bir iş yok. “Yapılacaklara matematik ödevi ekle” diyebilirsiniz`)}`;

  const plan = [...rows, ...placed.map((x) => ({ at: x.at, text: x.todo.text, note: `${t("önerim")}${isLate(x.todo, now) ? `, ${dueText(x.todo, now)}` : ""}` }))].sort((a, b) => a.at - b.at);
  const over = loose.filter((x) => !placed.some((p) => p.todo === x));
  return [
    `${t`${name} için plan:`}${whole.length ? ` ${t`(bütün gün: ${whole.join(", ")})`}` : ""}`,
    ...plan.map((x) => `${clock(x.at)} ${x.text} (${x.note})`),
    ...(over.length ? [`${placed.length || rows.length ? t("Saat bulamadıklarım") : t("Bugüne saat kalmadı, bekleyenler")}: ${over.slice(0, 5).map((x) => x.text).join(", ")}${more(over.length - 5)}.`] : []),
    ...(placed.length ? [t("Önerdiğim saatler birer saatliktir. “15'te matematik ödevini hatırlat” derseniz saatinde haber veririm.")] : []),
  ].join("\n");
}

/** Sabah özetindeki satır: gecikenler ve bugünün işleri; yoksa boş */
export function todoLine(todos: Todo[], now: number): string {
  const open = ordered(todos);
  const late = open.filter((x) => isLate(x, now));
  const today = open.filter((x) => !late.includes(x) && x.due !== undefined && x.due < start(now, 1));
  const say = (list: Todo[]) => list.slice(0, 4).map((x) => `${x.text}${x.timed && !isLate(x, now) ? ` ${clock(x.due!)}` : ""}`).join(", ") + more(list.length - 4);
  return [late.length === 1 ? t`Geciken bir iş var: ${say(late)}.` : late.length ? t`Geciken ${late.length} iş var: ${say(late)}.` : "", today.length ? t`Bugün yapılacaklar: ${say(today)}.` : ""].filter(Boolean).join(" ");
}

/** Günde bir kez, kendiliğinden söylenen gecikme haberi; gerek yoksa boş */
export function lateNews(store: Store, now: Date): string {
  const today = start(now);
  if (now.getHours() < FIRST_HOUR || store.state.todoTold >= today) return "";
  const late = ordered(store.state.todos).filter((x) => x.due !== undefined && x.due < today);
  if (!late.length) return "";
  store.setTodoTold(today);
  return `${late.length === 1 ? t("Bir işiniz gecikti") : t`${late.length} işiniz gecikti`}: ${late.slice(0, 3).map((x) => x.text).join(", ")}${more(late.length - 3)}. ${t("“Yarına ertele” ya da “bitirdim” diyebilirsiniz.")}`;
}
