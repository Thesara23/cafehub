import { createHash } from "node:crypto";
import { identityRepository } from "@/lib/identity/repository";
export class AuthRequestError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number) { super(message); }
}
export async function readAuthBody(request: Request) {
  const limit = 4096;
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > limit)) throw new AuthRequestError(413, "Request too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new AuthRequestError(400, "Invalid authentication request.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new AuthRequestError(413, "Request too large."); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new AuthRequestError(400, "Invalid authentication request."); }
}
export async function limitAuth(request: Request, account: string, accountScoped = true) {
  // Forwarded headers are trusted only behind an explicitly configured sanitizing proxy.
  const ip = process.env.CAFEHUB_TRUST_PROXY === "true"
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
    : "untrusted-direct";
  const windowStart = new Date(Math.floor(Date.now() / 900000) * 900000);
  const keys = [`ip:${ip}`, ...(accountScoped ? [`account:${account.trim().toLowerCase()}`] : [])].map(value =>
    createHash("sha256").update(value).digest("hex"));
  const counts = await identityRepository.incrementAuthRateLimit(keys, windowStart);
  if (counts.some((value, i) => value.count > (accountScoped && i === 1 ? 5 : 50))) {
    const retryAfter = Math.max(1, Math.ceil((windowStart.getTime() + 900000 - Date.now()) / 1000));
    throw new AuthRequestError(429, "Unable to authenticate. Try again later.", retryAfter);
  }
}
