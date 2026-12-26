// Deneme sayfalarını tek dosya yapar: node design/canli/yap.mjs  ->  design/canli.html, canli-kure.html, canli-spor.html, canli-oyun.html
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
for (const [name, out] of [["sayfa", "canli.html"], ["masa", "canli-kure.html"], ["salon", "canli-spor.html"], ["pist", "canli-oyun.html"]]) {
  const { outputFiles } = await build({ entryPoints: [here(`${name}.ts`)], bundle: true, write: false, format: "iife", target: "chrome130", charset: "utf8", loader: { ".html": "text" } });
  const page = readFileSync(here(`${name}.html`), "utf8");
  writeFileSync(here(`../${out}`), page.replace("/*KOD*/", () => outputFiles[0].text.replaceAll("</script", "<\\/script")));
  console.log(`design/${out} hazır`);
}
