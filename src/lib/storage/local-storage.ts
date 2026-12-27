import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { assertStorageKey, type StorageAdapter } from "./storage-adapter";

export class LocalStorage implements StorageAdapter {
  private readonly root: string;
  constructor(root: string) { this.root = resolve(root); }
  private pathFor(key: string) { return resolve(this.root, assertStorageKey(key)); }
  async put(key: string, contents: Buffer) {
    await mkdir(this.root, { recursive: true });
    await writeFile(this.pathFor(key), contents, { flag: "wx", mode: 0o600 });
  }
  async get(key: string) {
    try { return await readFile(this.pathFor(key)); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
  async delete(key: string) {
    try { await unlink(this.pathFor(key)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
}
