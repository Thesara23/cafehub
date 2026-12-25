import { createHash, randomBytes } from "node:crypto";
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

export function isStrongPassword(password: string) {
  return password.length >= 12 && password.length <= 128;
}
