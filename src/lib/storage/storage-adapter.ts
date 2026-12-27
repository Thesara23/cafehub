export interface StorageAdapter {
  put(key: string, contents: Buffer, contentType?: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}

export function assertStorageKey(key: string) {
  if (!/^[0-9a-f-]{36}\.(?:jpg|png|webp)$/.test(key)) throw new Error("INVALID_AVATAR_STORAGE_KEY");
  return key;
}
