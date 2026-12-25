import { defineConfig } from "vitest/config";
import { requireTestDatabase } from "./src/lib/environment.ts";
requireTestDatabase();
export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname.replace(/^\/(.:)/, "$1") } },
  test: { environment: "node", include: ["src/**/*.integration.test.ts", "src/lib/orders.test.ts"], fileParallelism: false },
});
