import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** Elin dairesi bir imleci değiştirip bekçi onu bilmezse, çöküşten sonra o imleç daire olarak kalır. */
it("dairenin değiştirdiği her imleci bekçi de tanır", () => {
  const read = (name: string) => readFileSync(new URL(`../electron/${name}`, import.meta.url), "utf8");
  const ring = read("devices.ps1");
  const ids = new Map([...ring.matchAll(/\b([A-Z]+) = (32\d{3})\b/g)].map((m) => [m[1]!, m[2]!]));
  const used = /uint\[\] kinds = \{ ([^}]+) \}/.exec(ring)![1]!.split(", ").map((name) => ids.get(name.trim()));
  const kept = /uint\[\] kinds = \{ ([^}]+) \}/.exec(read("cursor.ps1"))![1]!.split(", ").map((id) => id.trim());
  expect(used).toHaveLength(11);
  expect(used).toEqual(kept);
  // Windows'un kendi genişletme okları da tam ortadan tıklar; kalan daire yalnızca bu üçünde aranır.
  expect(/bool Left\(\) \{\s+foreach \(uint kind in new\[\] \{ ([^}]+) \}/.exec(ring)![1]!.trim()).toBe("NORMAL, TEXT, LINK");
});
