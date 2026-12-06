import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Remplace les exclusions par défaut d'eslint-config-next (.next, out, build, next-env.d.ts).
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "node_modules/**",
    ".yarn/**",
    "next-env.d.ts",
  ]),
]);
