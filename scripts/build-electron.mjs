import { build } from "esbuild";
import { cp } from "node:fs/promises";

const common = { bundle: true, platform: "node", format: "cjs", target: "node22", external: ["electron"], minify: false };
await build({ ...common, entryPoints: ["electron/main.ts"], outfile: "dist-electron/main.cjs" });
await build({ ...common, entryPoints: ["electron/preload.ts"], outfile: "dist-electron/preload.cjs" });
for (const script of ["agent.ps1", "devices.ps1", "cursor.ps1", "pilot.ps1"]) await cp(`electron/${script}`, `dist-electron/${script}`);
