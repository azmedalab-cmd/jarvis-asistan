// Deneme sayfasını tek dosya yapar: node design/canli/yap.mjs  ->  design/canli.html
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const { outputFiles } = await build({ entryPoints: [here("sayfa.ts")], bundle: true, write: false, format: "iife", target: "chrome130", charset: "utf8" });
const page = readFileSync(here("sayfa.html"), "utf8");
writeFileSync(here("../canli.html"), page.replace("/*KOD*/", () => outputFiles[0].text.replaceAll("</script", "<\\/script")));
console.log("design/canli.html hazır");
