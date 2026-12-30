import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { securityHeaders } from "./src/lib/security-headers";
const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  outputFileTracingRoot: projectRoot,
  turbopack: { root: projectRoot },
  experimental: { authInterrupts: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "production") }];
  },
};
export default nextConfig;
