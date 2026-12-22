import { fileURLToPath } from "node:url";
/** @type {import('next').NextConfig} */
const config = {
  // Keep Next's default export directory: distDir also changes static-export output.
  output: "export",
  // Public Pages and the SSO console have different mount points.
  basePath: process.env.TRUST_CONSOLE_BUILD === "1" ? "/status-console" : "",
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  poweredByHeader: false,
  images: { unoptimized: true },
};
export default (phase) => ({
  ...config,
  ...(phase === "phase-development-server"
    ? {
        output: undefined,
        rewrites: async () => [
          {
            source: "/api/status/:path*",
            destination: "https://sso.rifzki.my.id/api/status/:path*",
          },
        ],
      }
    : {}),
});
