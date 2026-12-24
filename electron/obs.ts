import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** OBS'in kendi uzaktan kontrolü (obs-websocket 5). Yalnızca bu bilgisayardaki OBS'e bağlanılır. */
interface Config {
  server_enabled?: boolean;
  server_port?: number;
  auth_required?: boolean;
  server_password?: string;
}

const TIMEOUT_MS = 5000;
const ALREADY_RUNNING = 500;
const NOT_RUNNING = 501;

const sha = (text: string) => createHash("sha256").update(text).digest("base64");

/** Şifre OBS'in kendi ayar dosyasından okunur; hiçbir yere yazılmaz ve gösterilmez. */
export function answer(password: string, salt: string, challenge: string): string {
  return sha(sha(password + salt) + challenge);
}

/** done: oldu · same: zaten o durumda · disabled: OBS'te sunucu kapalı · failed: cevap yok */
export async function recording(appData: string, what: "start" | "stop" | "check"): Promise<"done" | "same" | "disabled" | "failed"> {
  const file = path.join(appData, "obs-studio/plugin_config/obs-websocket/config.json");
  const config = await readFile(file, "utf8").then((x) => JSON.parse(x.replace(/^\uFEFF/, "")) as Config, () => null);
  if (!config?.server_enabled) return "disabled";
  if (what === "check") return "done";
  return ask(config, what === "start" ? "StartRecord" : "StopRecord").catch(() => "failed" as const);
}

function ask(config: Config, requestType: string): Promise<"done" | "same" | "failed"> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${Number(config.server_port) || 4455}`);
    const end = (fn: () => void) => {
      clearTimeout(timer);
      socket.close();
      fn();
    };
    const timer = setTimeout(() => end(() => reject(new Error("zaman aşımı"))), TIMEOUT_MS);
    const send = (op: number, d: object) => socket.send(JSON.stringify({ op, d }));
    socket.onerror = () => end(() => reject(new Error("bağlanılamadı")));
    socket.onclose = () => end(() => reject(new Error("bağlantı kapandı")));
    socket.onmessage = (e) => {
      const { op, d } = JSON.parse(String(e.data));
      if (op === 0) {
        const auth = d.authentication && answer(config.server_password ?? "", d.authentication.salt, d.authentication.challenge);
        send(1, { rpcVersion: 1, eventSubscriptions: 0, ...(auth && { authentication: auth }) });
      } else if (op === 2) send(6, { requestType, requestId: "jarvis" });
      else if (op === 7) {
        const { result, code } = d.requestStatus;
        end(() => resolve(result ? "done" : code === ALREADY_RUNNING || code === NOT_RUNNING ? "same" : "failed"));
      }
    };
  });
}
