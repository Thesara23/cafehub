import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.env.NODE_ENV === "production") {
  console.error("db:grant-admin is development-only.");
  process.exit(1);
}

const root = fileURLToPath(new URL("../", import.meta.url));
const preload = fileURLToPath(new URL("./tsx-windows-user.cjs", import.meta.url)).replaceAll("\\", "/");
const nodeOptions = `${process.env.NODE_OPTIONS || ""} --require "${preload}"`.trim();
const result = spawnSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/grant-platform-admin.ts", ...process.argv.slice(2)], {
  cwd: root,
  env: { ...process.env, NODE_OPTIONS: nodeOptions },
  stdio: "inherit",
  windowsHide: true,
});
process.exit(result.status ?? 1);
