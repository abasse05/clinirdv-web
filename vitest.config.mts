import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

/*
 * Tests unitaires (`yarn test`, `yarn test:watch`) : modules purs de lib/, session et magasin de démo.
 * Sans navigateur ni composant. Fichiers `*.test.ts` placés à côté du module testé.
 *
 * Fuseau local volontairement éloigné d'Abidjan (UTC+14) : un calcul qui dépendrait du fuseau
 * de la machine au lieu de `Africa/Abidjan` échoue. Posé ici pour que les processus de test en héritent.
 */
process.env.TZ = "Pacific/Kiritimati";

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: fileURLToPath(new URL("./", import.meta.url)) },
      // `server-only` est résolu par Next (absent de node_modules) : neutralisé hors de Next.
      { find: /^server-only$/, replacement: fileURLToPath(new URL("./tests/server-only.ts", import.meta.url)) },
    ],
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: [...configDefaults.exclude, ".next/**", "docs/**"],
  },
});
