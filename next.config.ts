import type { NextConfig } from "next";
import { ENTETES_API, entetesSecurite } from "./lib/server/securite";

/*
 * En-têtes statiques sur toutes les réponses. La CSP des pages, propre à chaque requête (nonce),
 * est posée par proxy.ts. Règles : section « En-têtes de sécurité » de CLAUDE.md.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: entetesSecurite(process.env.NODE_ENV === "production") },
      { source: "/api/:path*", headers: ENTETES_API },
    ];
  },
};

export default nextConfig;
