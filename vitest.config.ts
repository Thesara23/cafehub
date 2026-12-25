import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
for (const [key, value] of Object.entries(loadEnv("test", root, ""))) process.env[key] ??= value;
export default defineConfig({
  resolve: { alias: { "@": resolve(root, "src") } },
  test: { environment: "node", include: ["src/**/*.unit.test.ts"], fileParallelism: false },
});
