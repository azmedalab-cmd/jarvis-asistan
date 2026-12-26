import Anthropic from "@anthropic-ai/sdk";
import { t } from "../i18n";

export const MODEL = "claude-opus-5-6";

export type Params = Omit<Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, "stream">;
export type Message = Anthropic.Beta.Messages.BetaMessage;
export type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
export type ToolUnion = Anthropic.Beta.Messages.BetaToolUnion;
export type ContentBlockParam = Anthropic.Beta.Messages.BetaContentBlockParam;

/** Serbest sohbetin bağlı olduğu yer: ücretli Claude ya da ücretsiz kotalı Groq (`groq.ts`) */
export type Provider = "claude" | "groq";

export type ErrorKind = "auth" | "billing" | "rate" | "overloaded" | "network" | "aborted" | "request" | "other";

/** IPC üzerinden taşınabilen, kullanıcıya gösterilebilir hata. */
export class ClaudeError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "ClaudeError";
  }
}

export function toClaudeError(e: unknown): ClaudeError {
  if (e instanceof ClaudeError) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new ClaudeError("aborted", t("Durduruldu."));
  if (e instanceof Anthropic.AuthenticationError)
    return new ClaudeError("auth", t("API anahtarı geçersiz. Ayarlar → Serbest sohbet bölümünden yeniden girin."));
  if (e instanceof Anthropic.PaymentRequiredError)
    return new ClaudeError("billing", t("API hesabında bakiye yok. platform.claude.com → Billing bölümünden kredi ekleyin."));
  if (e instanceof Anthropic.PermissionDeniedError)
    return new ClaudeError("auth", t`Bu API anahtarının izni yok: ${e.message}`);
  if (e instanceof Anthropic.RateLimitError)
    return new ClaudeError("rate", t("Çok sık istek gönderildi. Birkaç saniye sonra tekrar deneyin."));
  if (e instanceof Anthropic.OverloadedError)
    return new ClaudeError("overloaded", t("Claude şu an çok yoğun. Birazdan tekrar deneyin."));
  if (e instanceof Anthropic.BadRequestError)
    return new ClaudeError("request", t`Claude isteği kabul etmedi: ${e.message}`);
  if (e instanceof Anthropic.APIConnectionError)
    return new ClaudeError("network", t("Claude'a ulaşılamıyor. İnternet bağlantınızı kontrol edin."));
  if (e instanceof Anthropic.APIError) return new ClaudeError("other", t`Claude hatası (${e.status ?? "?"}): ${e.message}`);
  return new ClaudeError("other", e instanceof Error ? e.message : String(e));
}

/** Tek bir isteği akıtır. Masaüstünde ana süreçte, telefonda tarayıcıda çalışır. */
export async function streamMessage(
  client: Anthropic,
  params: Params,
  onText: (delta: string) => void,
  signal?: AbortSignal,
): Promise<Message> {
  for (let attempt = 0; ; attempt++) {
    let started = false;
    try {
      const stream = client.beta.messages.stream(params, { signal });
      stream.on("text", (delta) => {
        started = true;
        onText(delta);
      });
      return await stream.finalMessage();
    } catch (e) {
      // SDK, API hatalarını kendisi yeniden dener. Burada yalnızca bağlantı akış
      // ortasında koptuysa ve kullanıcı henüz bir şey duymadıysa tekrar denenir.
      if (e instanceof Anthropic.APIError || signal?.aborted || started || attempt >= 1) throw toClaudeError(e);
    }
  }
}

/** Anahtarı ücretsiz bir istekle dener. `null`: çalışıyor ya da (internet yoksa) şimdilik denenemedi. */
export async function keyProblem(client: Anthropic): Promise<string | null> {
  try {
    await client.models.retrieve(MODEL);
    return null;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return t("Bu anahtar geçersiz. Tamamını kopyaladığınızdan emin olun (sk-ant- ile başlar).");
    if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError)
      return t("Bu anahtarın Claude Opus 5.6'ya erişimi yok.");
    return null;
  }
}
