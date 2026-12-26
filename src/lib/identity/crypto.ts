import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import argon2 from "argon2";
import bcrypt from "bcryptjs";

const argonOptions = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;

export function hashPassword(password: string) {
  return argon2.hash(password, argonOptions);
}

export async function verifyPassword(password: string, storedHash: string | null) {
  if (storedHash?.startsWith("$argon2id$")) {
    try { return await argon2.verify(storedHash, password); } catch { return false; }
  }
  if (storedHash?.startsWith("$2")) {
    try {
      const verified = await bcrypt.compare(password, storedHash);
      if (!verified) await hashPassword(password);
      return verified;
    } catch { await hashPassword(password); return false; }
  }
  // Unknown accounts perform the same Argon2id work as a password check.
  await hashPassword(password);
  return false;
}

export function newOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function hashOpaqueToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function identityEncryptionKey() {
  const key = Buffer.from(process.env.CAFEHUB_IDENTITY_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) throw new Error("A 32-byte CAFEHUB_IDENTITY_ENCRYPTION_KEY is required.");
  return key;
}

export function encryptIdentitySecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", identityEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString("base64url")).join(".");
}

export function decryptIdentitySecret(value: string) {
  const [ivValue, tagValue, ciphertextValue] = value.split(".");
  if (!ivValue || !tagValue || !ciphertextValue) throw new Error("Stored identity secret is malformed.");
  const decipher = createDecipheriv("aes-256-gcm", identityEncryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextValue, "base64url")), decipher.final()]).toString("utf8");
}

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function encodeBase32(bytes: Uint8Array) {
  let bits = 0, value = 0, output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; output += base32Alphabet[(value >>> bits) & 31]; }
  }
  if (bits) output += base32Alphabet[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(value: string) {
  let bits = 0, accumulator = 0;
  const output: number[] = [];
  for (const char of value.toUpperCase().replace(/=+$/g, "")) {
    const index = base32Alphabet.indexOf(char);
    if (index < 0) throw new Error("Invalid TOTP secret.");
    accumulator = (accumulator << 5) | index; bits += 5;
    if (bits >= 8) { bits -= 8; output.push((accumulator >>> bits) & 255); }
  }
  return Buffer.from(output);
}

export function totpCode(secret: string, counter: number) {
  const message = Buffer.alloc(8); message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export function matchingTotpCounter(secret: string, code: string, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30_000);
  for (const counter of [current, current - 1, current + 1]) {
    if (counter < 0) continue;
    if (timingSafeEqual(Buffer.from(totpCode(secret, counter)), Buffer.from(code))) return counter;
  }
  return null;
}

export function isStrongPassword(password: string) {
  return password.length >= 12 && password.length <= 128;
}
