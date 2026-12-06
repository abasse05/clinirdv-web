import { api } from "@/lib/api";
import type { SessionUtilisateur } from "@/lib/types";

/*
 * Authentification, via les routes BFF de Next.js (/api/auth/*).
 * Le cookie de session est posé et lu par le serveur ; le navigateur ne voit jamais de jeton.
 */

/** Connexion. Lève ApiError 401 si les identifiants sont refusés. */
export function seConnecter(email: string, motDePasse: string): Promise<SessionUtilisateur> {
  // 401 = identifiants refusés ici, pas une session expirée : pas de redirection.
  return api<SessionUtilisateur>("/api/auth/connexion", {
    method: "POST",
    body: { email, motDePasse },
    rediriger401: false,
  });
}

/** Déconnexion : supprime le cookie de session. */
export function seDeconnecter(): Promise<void> {
  return api<void>("/api/auth/deconnexion", { method: "POST" });
}

/** Utilisateur courant. Lève ApiError 401 sans session valide. */
export function sessionCourante(): Promise<SessionUtilisateur> {
  return api<SessionUtilisateur>("/api/auth/session");
}
