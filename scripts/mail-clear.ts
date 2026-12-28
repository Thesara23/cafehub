import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const defaultOutboxPath = join(process.cwd(), "dev-mail", "outbox.jsonl");

export async function clearOutbox(filePath = defaultOutboxPath) {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, "", { encoding: "utf8", mode: 0o600 });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.NODE_ENV === "production") {
    console.error("mail:clear is development-only.");
    process.exitCode = 1;
  } else {
  await clearOutbox();
  console.log("Development email outbox cleared.");
  }
}
