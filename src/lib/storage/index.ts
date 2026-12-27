import { resolve } from "node:path";
import { assertStorageConfig } from "@/lib/environment";
import { LocalStorage } from "./local-storage";
import { S3CompatibleClient, S3Storage } from "./s3-storage";
import type { StorageAdapter } from "./storage-adapter";

export type { StorageAdapter } from "./storage-adapter";

export function createStorageAdapter(): StorageAdapter {
  const provider = assertStorageConfig();
  if (provider === "local") {
    const root = process.env.CAFEHUB_AVATAR_STORAGE_DIR ?? resolve(process.cwd(), "uploads/avatars");
    return new LocalStorage(root);
  }
  return new S3Storage(new S3CompatibleClient({
    endpoint: process.env.S3_ENDPOINT!,
    region: process.env.S3_REGION!,
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
  }), process.env.S3_BUCKET!);
}
