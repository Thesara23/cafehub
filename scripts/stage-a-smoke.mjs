import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const source = "import { assertProductionEmailSender } from './src/lib/environment.ts'; process.env.NODE_ENV = 'production'; assertProductionEmailSender();";
const result = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "--eval", source], {
  cwd: process.cwd(),
  env: { ...process.env, NODE_ENV: "production" },
  encoding: "utf8",
  windowsHide: true,
});
const output = `${result.stdout || ""}\n${result.stderr || ""}`;
assert.notEqual(result.status, 0, "Production must refuse to start without a production EmailSender.");
assert.match(output, /Production cannot start until a production EmailSender is implemented and configured/);
console.log("PASS production refuses identity startup without a production EmailSender");
