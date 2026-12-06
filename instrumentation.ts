/**
 * Appelé une fois au démarrage du serveur Next.js.
 * Prévient si les comptes de démonstration sont ouverts sur un serveur de production.
 */
export function register() {
  if (process.env.NODE_ENV === "production" && process.env.AUTH_MODE === "demo") {
    console.warn(
      "[CliniRdv] AUTH_MODE=demo est actif en production : les comptes de démonstration permettent de se connecter. " +
        "Retirez AUTH_MODE avant toute mise en service.",
    );
  }
}
