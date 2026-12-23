import { defineConfig } from "vite";

// COOP/COEP: ses modellerinin birden çok işlemci çekirdeği kullanabilmesi için gerekir.
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  base: "./",
  build: { target: "es2023", chunkSizeWarningLimit: 2000 },
  worker: { format: "es" },
  server: { headers },
  preview: { headers },
});
