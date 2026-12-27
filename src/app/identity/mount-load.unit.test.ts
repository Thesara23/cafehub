import { describe, expect, it, vi } from "vitest";
import { oncePerMount } from "./mount-load";

describe("mount data loading", () => {
  it("makes one profile request even when the mount effect is replayed", async () => {
    const fetcher = vi.fn(async (_path: string) => ({ id: "fixture" }));
    const mount = oncePerMount(() => fetcher("/api/account/profile"));
    await Promise.all([mount.load(), mount.load(), mount.load()]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("/api/account/profile");
    await mount.retry();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("does not automatically retry a failed request", async () => {
    const fetcher = vi.fn(async () => { throw new Error("429"); });
    const mount = oncePerMount(fetcher);
    await expect(mount.load()).rejects.toThrow("429");
    await expect(mount.load()).rejects.toThrow("429");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
