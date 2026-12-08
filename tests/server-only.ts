/*
 * Remplace le paquet `server-only` dans les tests (alias de vitest.config.ts).
 * Next le fournit lui-même et refuse qu'un module serveur soit importé côté navigateur ;
 * Vitest s'exécute dans Node, sans cette frontière.
 */
export {};
