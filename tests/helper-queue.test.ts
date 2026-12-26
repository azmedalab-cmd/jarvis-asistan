import { afterEach, describe, expect, it, vi } from "vitest";
import { WindowsActions, type Agent } from "../electron/windows";

/** Listeyi isteyince veren, kaç kez çağrıldığını sayan yardımcılar */
function setup() {
  const made: { calls: string[]; stopped: boolean; answer: (names: string[]) => void }[] = [];
  const helper = () => {
    const me = { calls: [] as string[], stopped: false, answer: (_: string[]) => {} };
    made.push(me);
    return {
      call: ({ cmd }: { cmd: string }) => {
        me.calls.push(cmd);
        return cmd === "apps" ? new Promise((r) => (me.answer = (names) => r(names.map((name) => ({ name, id: name }))))) : Promise.resolve(null);
      },
      stop: () => (me.stopped = true),
    } as unknown as Agent;
  };
  return { made, windows: new WindowsActions("", async () => {}, () => null, helper) };
}
const names = (list: { name: string }[]) => list.map((x) => x.name);

afterEach(() => void vi.useRealTimers());

describe("uygulama listesi", () => {
  it("asıl yardımcıyı bekletmez, okuyan yardımcı kapanır", async () => {
    const { made, windows } = setup();
    const both = [windows.listApps(), windows.listApps()];
    expect(made).toHaveLength(2);
    expect(made[0]!.calls).toEqual(["front"]);
    made[1]!.answer(["Discord"]);
    expect((await Promise.all(both)).map(names)).toEqual([["Discord"], ["Discord"]]);
    expect(made.map((x) => x.stopped)).toEqual([false, true]);
  });

  it("eskiyen liste yenilenirken eldeki hemen verilir; istenirse yenisi beklenir", async () => {
    vi.useFakeTimers();
    const { made, windows } = setup();
    const first = windows.listApps();
    made[1]!.answer(["Discord"]);
    await first;
    vi.advanceTimersByTime(11 * 60_000);
    expect(names(await windows.listApps())).toEqual(["Discord"]);
    const fresh = windows.listApps(true);
    expect(made).toHaveLength(3);
    made[2]!.answer(["Discord", "Spotify"]);
    expect(names(await fresh)).toEqual(["Discord", "Spotify"]);
    expect(made[2]!.stopped).toBe(true);
  });
});
