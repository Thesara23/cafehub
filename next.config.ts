import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: projectRoot,
  turbopack: { root: projectRoot },
  experimental: { authInterrupts: true },
};
export default nextConfig;
