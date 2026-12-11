import { api } from "@/lib/api";
import type { ChangerMotDePasse, MonCompte, SessionUtilisateur } from "@/lib/types";

/*
 * Authentification, via les routes BFF de Next.js (/api/auth/*).
 * Le cookie de session est posé et lu par le serveur ; le navigateur ne voit jamais de jeton.
 */

/**
 * Connexion. Lève ApiError 401 si les identifiants sont refusés.
 * `doitChangerMotDePasse` : mot de passe temporaire, à changer avant toute autre action.
 */
export function seConnecter(email: string, motDePasse: string): Promise<SessionUtilisateur & { doitChangerMotDePasse: boolean }> {
  // 401 = identifiants refusés ici, pas une session expirée : pas de redirection.
  return api<SessionUtilisateur & { doitChangerMotDePasse: boolean }>("/api/auth/connexion", {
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

/** Nom, e-mail et rôle du compte connecté (écran Compte). */
export function monCompte(): Promise<MonCompte> {
  return api<MonCompte>("/api/auth/compte");
}

/**
 * Nouveau mot de passe. Première connexion (après réinitialisation) : `{ nouveau }` ; écran Compte :
 * `{ actuel, nouveau }`. 400 `errors.nouveau` si une règle n'est pas respectée, dont « différent du temporaire »
 * ou « de l'actuel » ; 400 `errors.actuel` si le mot de passe actuel manque ou est faux ; 429 après 5 échecs.
 * Le cookie est renouvelé, les autres sessions sont révoquées.
 */
export function changerMotDePasse(demande: ChangerMotDePasse): Promise<void> {
  return api<void>("/api/auth/mot-de-passe", { method: "POST", body: demande });
}
