import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const defaultOutboxPath = join(process.cwd(), "dev-mail", "outbox.jsonl");

export function redactOutboxLink(link: string) {
  try {
    const url = new URL(link);
    const token = url.searchParams.get("token") ?? "";
    const suffix = token ? `:${token.slice(-6)}` : "";
    return `${url.origin}${url.pathname}?token=[REDACTED${suffix}]`;
  } catch {
    return "[invalid outbox link]";
  }
}

export function redactOutboxLine(line: string) {
  try {
    const parsed: unknown = JSON.parse(line);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return JSON.stringify({ error: "invalid outbox entry" });
    const entry = parsed as Record<string, unknown>;
    return JSON.stringify({
      timestamp: typeof entry.timestamp === "string" ? entry.timestamp : "",
      recipient: typeof entry.recipient === "string" ? entry.recipient : "",
      subject: typeof entry.subject === "string" ? entry.subject : "",
      purpose: typeof entry.purpose === "string" ? entry.purpose : "",
      link: typeof entry.link === "string" ? redactOutboxLink(entry.link) : "",
    });
  } catch {
    return JSON.stringify({ error: "invalid outbox entry" });
  }
}

export async function tailOutbox(filePath = defaultOutboxPath, emit: (line: string) => void = line => console.log(line)) {
  let contents: string;
  try {
    contents = await readFile(filePath, "utf8");
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      emit("No development email entries.");
      return;
    }
    throw error;
  }
  const lines = contents.split(/\r?\n/).filter(Boolean).slice(-5);
  if (!lines.length) {
    emit("No development email entries.");
    return;
  }
  for (const line of lines) emit(redactOutboxLine(line));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.NODE_ENV === "production") {
    console.error("mail:tail is development-only.");
    process.exitCode = 1;
  } else {
    await tailOutbox();
  }
}
