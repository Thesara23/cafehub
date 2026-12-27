import { describe, expect, it, vi } from "vitest";
import { assertStorageConfig } from "../environment";
import { S3CompatibleClient, S3Storage, type S3Client } from "./s3-storage";

describe("S3 avatar storage", () => {
  it("maps storage operations to a mocked S3 client", async () => {
    const client: S3Client = {
      putObject: vi.fn(async () => undefined),
      getObject: vi.fn(async () => Buffer.from("image bytes")),
      deleteObject: vi.fn(async () => undefined),
    };
    const storage = new S3Storage(client, "private-avatar-bucket");
    const key = "82fbce23-5b63-4e8d-a466-0e61f4ba7441.webp";
    const bytes = Buffer.from("image bytes");
    await storage.put(key, bytes, "image/webp");
    expect(await storage.get(key)).toEqual(bytes);
    await storage.delete(key);
    expect(client.putObject).toHaveBeenCalledWith({ bucket: "private-avatar-bucket", key, contents: bytes, contentType: "image/webp" });
    expect(client.getObject).toHaveBeenCalledWith({ bucket: "private-avatar-bucket", key });
    expect(client.deleteObject).toHaveBeenCalledWith({ bucket: "private-avatar-bucket", key });
  });

  it("signs requests while keeping credentials out of the request URL", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 200 }));
    const client = new S3CompatibleClient({
      endpoint: "https://s3.example.invalid",
      region: "us-east-1",
      accessKeyId: "test-access-id",
      secretAccessKey: "test-private-secret",
    }, fetcher as typeof fetch, () => new Date("2026-12-27T12:34:56.000Z"));
    await client.putObject({ bucket: "avatars", key: "82fbce23-5b63-4e8d-a466-0e61f4ba7441.jpg", contents: Buffer.from("bytes"), contentType: "image/jpeg" });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe("https://s3.example.invalid/avatars/82fbce23-5b63-4e8d-a466-0e61f4ba7441.jpg");
    expect(String(url)).not.toContain("test-private-secret");
    const authorization = (init?.headers as Record<string, string>).authorization;
    expect(authorization).toContain("Credential=test-access-id/");
    expect(authorization).toMatch(/Signature=[a-f0-9]{64}$/);
    expect(JSON.stringify(init)).not.toContain("test-private-secret");
  });

  it("rejects local production storage and incomplete S3 configuration", () => {
    expect(() => assertStorageConfig({ NODE_ENV: "production", STORAGE_PROVIDER: "local" })).toThrow("Production storage must use S3.");
    expect(() => assertStorageConfig({ NODE_ENV: "production", STORAGE_PROVIDER: "s3", S3_ENDPOINT: "https://s3.example.invalid" })).toThrow("S3_REGION");
    expect(assertStorageConfig({ NODE_ENV: "production", STORAGE_PROVIDER: "s3", S3_ENDPOINT: "https://s3.example.invalid", S3_REGION: "us-east-1", S3_BUCKET: "avatars", S3_ACCESS_KEY_ID: "id", S3_SECRET_ACCESS_KEY: "secret" })).toBe("s3");
  });
});
