import { ClaudeError, type Message, type Params } from "./claude";
import { t } from "../i18n";

/**
 * İsteğe bağlı ücretsiz sohbet: Groq'un kotalı planı (kart istemez). İstek Claude biçiminde gelir, burada çevrilir; `brain.ts` ikisini ayırt etmez.
 * Ücretsiz sınır dakikada ~8 bin sözcük parçasıdır. Bu yüzden istek kısaltılır: araçların bir bölümü, konuşmanın son kısmı.
 * Ekran yazısı, pano, takvim ve kurulu uygulamalar bu yolla hiç gönderilmez.
 */
const API = "https://api.groq.com/openai/v1";
export const GROQ_MODEL = "openai/gpt-oss-120b";
export const isGroqKey = (key: string): boolean => /^gsk_/.test(key);

/** Bilgisayarı kapatma, Pilot, ekran ve ayar araçları yoktur; onları Velmor zaten kendisi anlar. */
const TOOLS = new Set(["open_app", "close_app", "open_url", "get_weather", "get_news", "set_volume", "media_control", "set_reminder", "set_timer", "remember", "forget", "run_routine"]);
/** Sistem metni ve konuşma için en çok harf */
const SYSTEM_CHARS = 6000;
const TALK_CHARS = 5000;
const REPLY_TOKENS = 1500;
/** Sınır bu kadar kısa sürede açılacaksa beklenir (sn). */
const WAIT_MOST = 12;

interface Call {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
type Out = { role: "system" | "user"; content: string } | { role: "assistant"; content: string | null; tool_calls?: Call[] } | { role: "tool"; tool_call_id: string; content: string };

function shortSystem(system: string): string {
  const parts = system.split(/\n\n(?=## )/).filter((p) => !p.startsWith("## Kurulu uygulamalar"));
  // Sığmazsa en eskiler düşer: önce önceki konuşmanın, sonra hafızanın baştaki satırları. Son sözler hep kalır.
  const size = () => parts.join("\n\n").length;
  for (const [title, least] of [["## Önceki konuşmanın", 4], ["## Hafızan", 5]] as const) {
    const at = parts.findIndex((p) => p.startsWith(title));
    while (at >= 0 && size() > SYSTEM_CHARS) {
      const [head, ...lines] = parts[at]!.split("\n");
      if (lines.length <= least) break;
      parts[at] = [head, ...lines.slice(1)].join("\n");
    }
  }
  const text = parts.join("\n\n").replace(" ya da internette ara.", ".");
  return `${text.length > SYSTEM_CHARS ? `${text.slice(0, SYSTEM_CHARS)}…` : text}\n\nİnternette arama yapamazsın; güncel bir bilgi istenirse bunu söyle.`;
}

/** Bir Claude mesajının karşılığı; araç sonuçları ayrı mesaj olur. */
function convert({ role, content }: Params["messages"][number]): Out[] {
  const blocks = typeof content === "string" ? [{ type: "text" as const, text: content }] : (content ?? []);
  const text = blocks.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  if (role === "assistant") {
    const calls = blocks.flatMap((b): Call[] => (b.type === "tool_use" ? [{ id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input) } }] : []));
    return text || calls.length ? [{ role, content: text || null, ...(calls.length && { tool_calls: calls }) }] : [];
  }
  const results = blocks.flatMap((b): Out[] => (b.type === "tool_result" ? [{ role: "tool", tool_call_id: b.tool_use_id, content: typeof b.content === "string" ? b.content.slice(0, 3000) : "" }] : []));
  return [...results, ...(text ? [{ role: role as "user" | "system", content: text }] : [])];
}

export function toGroq(params: Params): Record<string, unknown> {
  // Konuşma yalnızca bir kullanıcı sözünden başlayarak kesilir; araç sonucu çağrısından ayrı kalmasın.
  const turns: Out[][] = [];
  for (const m of params.messages) {
    if (m.role === "user" && typeof m.content === "string") turns.push([]);
    turns.at(-1)?.push(...convert(m));
  }
  const kept = turns.filter((_, i) => i === turns.length - 1 || JSON.stringify(turns.slice(i)).length <= TALK_CHARS);
  const tools = (params.tools ?? []).flatMap((t) =>
    "input_schema" in t && TOOLS.has(t.name) ? [{ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } }] : [],
  );
  return {
    model: GROQ_MODEL,
    messages: [{ role: "system", content: shortSystem(typeof params.system === "string" ? params.system : "") }, ...kept.flat()],
    ...(tools.length && { tools }),
    max_completion_tokens: REPLY_TOKENS,
    reasoning_effort: "low",
    include_reasoning: false,
    stream: true,
  };
}

const headers = (key: string) => ({ authorization: `Bearer ${key}`, "content-type": "application/json" });

/** Saniye; okunamazsa sonsuz */
const retryAfter = (res: Response) => {
  const n = Number(res.headers.get("retry-after") ?? NaN);
  return Number.isFinite(n) && n >= 0 ? n : Infinity;
};
const inWords = (s: number) => (s < 90 ? `${Math.ceil(s)} saniye` : s < 5400 ? `${Math.ceil(s / 60)} dakika` : `${Math.ceil(s / 3600)} saat`);

async function problem(res: Response): Promise<ClaudeError> {
  const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
  const said = (body?.error?.message ?? "").slice(0, 200);
  if (res.status === 401) return new ClaudeError("auth", t("Groq anahtarı geçersiz. Ayarlar → Serbest sohbet bölümünden yeniden girin."));
  if (res.status === 403) return new ClaudeError("auth", t("Groq bu anahtara izin vermedi."));
  if (res.status === 404) return new ClaudeError("request", t("Groq bu modeli artık sunmuyor. Velmor'un yeni sürümüne bakın."));
  if (res.status === 413) return new ClaudeError("rate", t("Bu konuşma Groq'un ücretsiz sınırına sığmıyor. Daha kısa sorun ya da yeni bir konuşma başlatın."));
  if (res.status === 429) {
    const wait = retryAfter(res);
    return new ClaudeError("rate", t`Groq'un ücretsiz sınırı doldu${Number.isFinite(wait) ? t`; ${inWords(wait)} sonra yeniden açılır` : ""}. Ücret alınmaz.`);
  }
  if (res.status >= 500) return new ClaudeError("overloaded", t("Groq şu an cevap veremiyor. Birazdan tekrar deneyin."));
  return new ClaudeError("request", t`Groq isteği kabul etmedi${said ? `: ${said}` : "."}`);
}

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((done, fail) => {
    const stop = () => (clearTimeout(timer), fail(new ClaudeError("aborted", t("Durduruldu."))));
    const timer = setTimeout(() => (signal?.removeEventListener("abort", stop), done()), ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, { once: true });
  });

/** Akan cevabın satırları: "data: {...}" */
async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += done ? "\n" : decoder.decode(value, { stream: true });
      const lines = rest.split(/\r?\n/);
      rest = lines.pop()!;
      for (const line of lines) {
        const data = /^data:\s*(.+)$/.exec(line)?.[1];
        if (data && data !== "[DONE]") yield JSON.parse(data);
      }
      if (done) return;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function read(res: Response, onText: (delta: string) => void, offered: Set<string>): Promise<Message> {
  let text = "";
  let finish = "";
  let usage = { prompt_tokens: 0, completion_tokens: 0 };
  const calls: { id: string; name: string; args: string }[] = [];
  for await (const e of events(res.body!)) {
    if (e.error) throw new ClaudeError("other", t`Groq cevabı yarıda kesti: ${String(e.error.message ?? "").slice(0, 200)}`);
    usage = e.usage ?? e.x_groq?.usage ?? usage;
    const choice = e.choices?.[0];
    if (!choice) continue;
    if (choice.delta?.content) {
      text += choice.delta.content;
      onText(choice.delta.content);
    }
    for (const c of choice.delta?.tool_calls ?? []) {
      // Çağrı tek parça da gelebilir, bölünerek de.
      const at = typeof c.index === "number" ? c.index : calls.length;
      const call = (calls[at] ??= { id: "", name: "", args: "" });
      call.id ||= c.id ?? "";
      call.name ||= c.function?.name ?? "";
      call.args += c.function?.arguments ?? "";
    }
    finish = choice.finish_reason ?? finish;
  }
  if (!finish) throw new ClaudeError("network", t("Groq bağlantısı yarıda koptu. Tekrar deneyin."));
  // Verilmeyen bir aracı isteyen çağrı çalıştırılmaz.
  const uses = calls.filter((c) => c && offered.has(c.name)).map((c, i) => ({ type: "tool_use", id: c.id || `cagri_${i}`, name: c.name, input: parsed(c.args) }));
  return {
    content: [...(text ? [{ type: "text", text, citations: null }] : []), ...uses],
    stop_reason: finish === "length" ? "max_tokens" : uses.length ? "tool_use" : "end_turn",
    usage: { input_tokens: usage.prompt_tokens ?? 0, output_tokens: usage.completion_tokens ?? 0 },
  } as unknown as Message;
}

/** Bozuk girdi boş sayılır; aracın kendi denetimi hatayı modele bildirir. */
function parsed(args: string): unknown {
  try {
    return JSON.parse(args || "{}");
  } catch {
    return {};
  }
}

export async function streamGroq(key: string, params: Params, onText: (delta: string) => void, signal?: AbortSignal, get: typeof fetch = fetch): Promise<Message> {
  const body = toGroq(params);
  const offered = new Set(((body.tools as { function: { name: string } }[]) ?? []).map((t) => t.function.name));
  let started = false;
  const told = (delta: string) => ((started = true), onText(delta));
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await get(`${API}/chat/completions`, { method: "POST", headers: headers(key), body: JSON.stringify(body), signal: signal ?? null, credentials: "omit", referrerPolicy: "no-referrer" });
      if (res.ok) return await read(res, told, offered);
      const again = attempt < 1 && (res.status === 429 ? retryAfter(res) <= WAIT_MOST : res.status === 400 || res.status >= 500);
      if (!again) throw await problem(res);
      // 400: model aracı bozuk çağırdı; ikinci denemede çoğu zaman düzelir.
      await pause(res.status === 429 ? retryAfter(res) * 1000 + 200 : 500, signal);
    } catch (e) {
      if (signal?.aborted) throw new ClaudeError("aborted", t("Durduruldu."));
      if (e instanceof ClaudeError) throw e;
      if (started || attempt >= 1) throw new ClaudeError("network", t("Groq'a ulaşılamıyor. İnternet bağlantınızı kontrol edin."));
    }
  }
}

/** Anahtarı model listesini isteyerek dener; kotadan düşmez. `null`: çalışıyor ya da şimdilik denenemedi. */
export async function groqKeyProblem(key: string, get: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await get(`${API}/models`, { headers: headers(key), credentials: "omit", referrerPolicy: "no-referrer" });
    if (res.status === 401) return t("Bu anahtar geçersiz. Tamamını kopyaladığınızdan emin olun (gsk_ ile başlar).");
    if (res.status === 403) return t("Groq bu anahtara izin vermedi.");
    if (!res.ok) return null;
    const { data } = (await res.json()) as { data?: { id: string }[] };
    return data?.length && !data.some((m) => m.id === GROQ_MODEL) ? t("Bu Groq hesabında Velmor'un kullandığı model açık değil.") : null;
  } catch {
    return null;
  }
}
