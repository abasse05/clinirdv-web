import "server-only";

/** Délai réseau simulé (300 à 600 ms) des routes de démo, pour voir les états de chargement. */
export function delaiDemo(): Promise<void> {
  const ms = 300 + Math.floor(Math.random() * 301);
  return new Promise((resolve) => setTimeout(resolve, ms));
}
