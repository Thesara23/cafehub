import { randomUUID } from "node:crypto";
import sharp, { type Metadata } from "sharp";
import { avatarRepository } from "./avatar-repository";
import { createStorageAdapter } from "@/lib/storage";
import type { StorageAdapter } from "@/lib/storage/storage-adapter";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_DIMENSION = 4096;
const MAX_INPUT_PIXELS = MAX_DIMENSION * MAX_DIMENSION;

export class AvatarError extends Error {
  constructor(public readonly code: "AVATAR_TOO_LARGE" | "AVATAR_WRONG_TYPE" | "AVATAR_TOO_MANY_PIXELS" | "AVATAR_INVALID" | "AVATAR_RATE_LIMIT") { super(code); }
}

type ImageKind = { mimeType: "image/jpeg" | "image/png" | "image/webp"; extension: "jpg" | "png" | "webp" };

function imageKind(contents: Buffer): ImageKind | null {
  if (contents.length >= 3 && contents[0] === 0xff && contents[1] === 0xd8 && contents[2] === 0xff) return { mimeType: "image/jpeg", extension: "jpg" };
  if (contents.length >= 8 && contents.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mimeType: "image/png", extension: "png" };
  if (contents.length >= 12 && contents.toString("ascii", 0, 4) === "RIFF" && contents.toString("ascii", 8, 12) === "WEBP") return { mimeType: "image/webp", extension: "webp" };
  return null;
}

function uploadWindowStart(now = Date.now()) {
  return new Date(Math.floor(now / 3_600_000) * 3_600_000);
}

export function createAvatarService(dependencies: { storage?: StorageAdapter } = {}) {
  const storage = dependencies.storage;
  const activeStorage = () => storage ?? createStorageAdapter();
  return {
    async upload(userId: string, contents: Buffer) {
      if (contents.length > MAX_UPLOAD_BYTES) throw new AvatarError("AVATAR_TOO_LARGE");
      const kind = imageKind(contents);
      if (!kind) throw new AvatarError("AVATAR_WRONG_TYPE");
      let metadata: Metadata;
      try { metadata = await sharp(contents, { failOn: "error" }).metadata(); }
      catch { throw new AvatarError("AVATAR_INVALID"); }
      if (metadata.format !== kind.extension && !(metadata.format === "jpeg" && kind.extension === "jpg")) throw new AvatarError("AVATAR_WRONG_TYPE");
      if (!metadata.width || !metadata.height || metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION) throw new AvatarError("AVATAR_TOO_MANY_PIXELS");
      let normalized: Buffer;
      try {
        const pipeline = sharp(contents, { failOn: "error", limitInputPixels: MAX_INPUT_PIXELS }).rotate();
        if (kind.extension === "jpg") normalized = await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
        else if (kind.extension === "png") normalized = await pipeline.png({ compressionLevel: 9 }).toBuffer();
        else normalized = await pipeline.webp({ quality: 88 }).toBuffer();
      } catch { throw new AvatarError("AVATAR_INVALID"); }
      if (normalized.length > MAX_UPLOAD_BYTES) throw new AvatarError("AVATAR_TOO_LARGE");
      const storageKey = `${randomUUID()}.${kind.extension}`;
      const selectedStorage = activeStorage();
      await selectedStorage.put(storageKey, normalized);
      let oldStorageKey: string | null;
      try {
        oldStorageKey = await avatarRepository.recordUpload(userId, { storageKey, mimeType: kind.mimeType, sizeBytes: normalized.length });
      } catch (error) {
        await selectedStorage.delete(storageKey);
        throw error;
      }
      if (oldStorageKey && oldStorageKey !== storageKey) await selectedStorage.delete(oldStorageKey);
      return { mimeType: kind.mimeType, sizeBytes: normalized.length };
    },
    async get(userId: string) {
      const avatar = await avatarRepository.find(userId);
      if (!avatar) return null;
      const contents = await activeStorage().get(avatar.storageKey);
      return contents ? { contents, mimeType: avatar.mimeType } : null;
    },
    async remove(userId: string) {
      const storageKey = await avatarRepository.remove(userId);
      if (storageKey) await activeStorage().delete(storageKey);
      return Boolean(storageKey);
    },
    async assertUploadLimit(userId: string) {
      const windowStart = uploadWindowStart();
      const result = await avatarRepository.countUpload(userId, windowStart);
      if (result.count > 10) {
        const retryAfter = Math.max(1, Math.ceil((windowStart.getTime() + 3_600_000 - Date.now()) / 1000));
        throw Object.assign(new AvatarError("AVATAR_RATE_LIMIT"), { status: 429, retryAfter });
      }
    },
  };
}

export const avatarService = createAvatarService();
