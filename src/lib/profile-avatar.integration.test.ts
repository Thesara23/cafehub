import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { requireTestDatabase } from "./environment";

requireTestDatabase();
import { POST as uploadAvatar, DELETE as deleteAvatar } from "../app/api/profile/avatar/route";
import { GET as getAvatar } from "../app/api/users/[id]/avatar/route";
import { createSessionToken } from "./auth";
import { hashOpaqueToken } from "./identity/crypto";
import { identityExtrasService } from "./identity/extras-service";

const db = new PrismaClient();
const storageDirPromise = mkdtemp(join(tmpdir(), "cafehub-avatar-integration-"));
let storageDir = "";

async function image(format: "jpeg" | "png" | "webp" = "jpeg", width = 8, height = 6) {
  const pipeline = sharp({ create: { width, height, channels: 3, background: { r: 46, g: 88, b: 61 } } });
  if (format === "jpeg") return pipeline.jpeg().toBuffer();
  if (format === "png") return pipeline.png().toBuffer();
  return pipeline.webp().toBuffer();
}

function request(path: string, token?: string, init: RequestInit = {}) {
  return new Request(`http://localhost${path}`, { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...init.headers } });
}

async function createUser() {
  const user = await db.user.create({ data: { name: "Avatar Test", email: `avatar-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
  return { user, token: await createSessionToken(user.id) };
}

async function post(token: string, contents: Buffer, name = "source-photo.jpg", mimeType = "image/jpeg") {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(contents)], name, { type: mimeType }));
  return uploadAvatar(request("/api/profile/avatar", token, { method: "POST", body: form }));
}

beforeEach(async () => {
  if (!storageDir) { storageDir = await storageDirPromise; vi.stubEnv("CAFEHUB_AVATAR_STORAGE_DIR", storageDir); }
  await rm(storageDir, { recursive: true, force: true });
  await mkdir(storageDir, { recursive: true });
  vi.stubEnv("NODE_ENV", "test");
  await db.authRateLimit.deleteMany();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.$disconnect();
  if (storageDir) await rm(storageDir, { recursive: true, force: true });
});

describe("profile avatar routes", () => {
  it("accepts JPEG and PNG images based on their signatures", async () => {
    for (const [format, mimeType] of [["jpeg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"]] as const) {
      const { user, token } = await createUser();
      const response = await post(token, await image(format), `photo.${format}`, mimeType);
      expect(response.status).toBe(200);
      expect((await db.avatar.findUniqueOrThrow({ where: { userId: user.id } })).mimeType).toBe(mimeType);
      const read = await getAvatar(request(`/api/users/${user.id}/avatar`, token), { params: Promise.resolve({ id: user.id }) });
      expect(read.status).toBe(200);
      expect(read.headers.get("cache-control")).toBe("private, no-store");
      expect(read.headers.get("content-type")).toBe(mimeType);
      expect((await sharp(Buffer.from(await read.arrayBuffer())).metadata()).format).toBe(format);
    }
  });

  it("rejects a text file renamed to jpg without writing it", async () => {
    const { user, token } = await createUser();
    const response = await post(token, Buffer.from("not an image"), "not-really.jpg", "image/jpeg");
    expect(response.status).toBe(400);
    expect(await db.avatar.findUnique({ where: { userId: user.id } })).toBeNull();
    expect(await readdir(storageDir)).toEqual([]);
  });

  it("rejects a file over 2 MB before writing it", async () => {
    const { user, token } = await createUser();
    const response = await post(token, Buffer.alloc(2 * 1024 * 1024 + 1), "large.jpg");
    expect(response.status).toBe(400);
    expect(await db.avatar.findUnique({ where: { userId: user.id } })).toBeNull();
    expect(await readdir(storageDir)).toEqual([]);
  });

  it("rejects either image dimension above 4096 pixels", async () => {
    const { user, token } = await createUser();
    const response = await post(token, await image("png", 4097, 1), "wide.png", "image/png");
    expect(response.status).toBe(400);
    expect(await db.avatar.findUnique({ where: { userId: user.id } })).toBeNull();
    expect(await readdir(storageDir)).toEqual([]);
  });

  it("replaces the first photo and deletes its stored file", async () => {
    const { user, token } = await createUser();
    expect((await post(token, await image("jpeg"), "private-original.jpg")).status).toBe(200);
    const first = await db.avatar.findUniqueOrThrow({ where: { userId: user.id } });
    expect((await post(token, await image("png"), "second-original.png", "image/png")).status).toBe(200);
    const second = await db.avatar.findUniqueOrThrow({ where: { userId: user.id } });
    expect(second.storageKey).not.toBe(first.storageKey);
    expect(second.storageKey).not.toContain("private-original");
    expect(second.storageKey).not.toContain("second-original");
    expect((await readdir(storageDir)).sort()).toEqual([second.storageKey]);
  });

  it("does not let another user read or replace a user's avatar", async () => {
    const owner = await createUser();
    const other = await createUser();
    await post(owner.token, await image());
    const ownerAvatar = await db.avatar.findUniqueOrThrow({ where: { userId: owner.user.id } });
    const read = await getAvatar(request(`/api/users/${owner.user.id}/avatar`, other.token), { params: Promise.resolve({ id: owner.user.id }) });
    expect(read.status).toBe(404);
    const form = new FormData();
    form.set("file", new File([new Uint8Array(await image("png"))], "attempt.png", { type: "image/png" }));
    form.set("userId", owner.user.id);
    expect((await uploadAvatar(request("/api/profile/avatar", other.token, { method: "POST", body: form }))).status).toBe(400);
    expect(await db.avatar.findUniqueOrThrow({ where: { userId: owner.user.id } })).toMatchObject({ storageKey: ownerAvatar.storageKey });
    expect(await db.avatar.findUnique({ where: { userId: other.user.id } })).toBeNull();
  });

  it("returns 401 and private no-store headers for an unauthenticated GET", async () => {
    const response = await getAvatar(request("/api/users/not-a-user/avatar"), { params: Promise.resolve({ id: "not-a-user" }) });
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("removes the avatar row and stored file during account deletion", async () => {
    const { user, token } = await createUser();
    await post(token, await image());
    const avatar = await db.avatar.findUniqueOrThrow({ where: { userId: user.id } });
    const rawDeletionToken = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
    await db.accountDeletionToken.create({ data: { userId: user.id, tokenHash: hashOpaqueToken(rawDeletionToken), expiresAt: new Date(Date.now() + 60_000) } });
    await identityExtrasService.confirmAccountDeletion(rawDeletionToken);
    expect(await db.avatar.findUnique({ where: { userId: user.id } })).toBeNull();
    expect((await readdir(storageDir)).includes(avatar.storageKey)).toBe(false);
  });

  it("limits uploads to ten per user per hour", async () => {
    const { token } = await createUser();
    for (let count = 0; count < 10; count++) expect((await post(token, await image())).status).toBe(200);
    expect((await post(token, await image())).status).toBe(429);
  });

  it("removes the current user's photo through DELETE", async () => {
    const { user, token } = await createUser();
    await post(token, await image());
    const avatar = await db.avatar.findUniqueOrThrow({ where: { userId: user.id } });
    expect((await deleteAvatar(request("/api/profile/avatar", token, { method: "DELETE" }))).status).toBe(200);
    expect(await db.avatar.findUnique({ where: { userId: user.id } })).toBeNull();
    expect((await readdir(storageDir)).includes(avatar.storageKey)).toBe(false);
  });
});
