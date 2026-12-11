import { api, enTeteVersion } from "@/lib/api";
import type { Compte, CompteEtMotDePasse, CreerCompte, ModifierCompte } from "@/lib/types";

/*
 * Comptes utilisateurs, via les routes BFF /api/comptes (Admin uniquement). Jamais de suppression.
 * Le mot de passe temporaire n'est renvoyé qu'à la création et à la réinitialisation : l'écran l'affiche
 * une fois, depuis son état local, sans jamais le mettre en cache.
 */

export function listerComptes(): Promise<Compte[]> {
  return api<Compte[]>("/api/comptes");
}

/** 409 `email-pris` (erreur sur `email`) ; 409 rattachement impossible (erreur sur `medecinId`). */
export function creerCompte(demande: CreerCompte): Promise<CompteEtMotDePasse> {
  return api<CompteEtMotDePasse>("/api/comptes", { method: "POST", body: demande });
}

/** Rôle (et fiche) ou statut. 409 `compte-protege` (`problem.raison`) ; 409 `version-perimee`. */
export function modifierCompte(id: string, version: string, demande: ModifierCompte): Promise<Compte> {
  return api<Compte>(`/api/comptes/${encodeURIComponent(id)}`, { method: "PATCH", headers: enTeteVersion(version), body: demande });
}

/** Nouveau mot de passe temporaire ; les sessions du compte sont révoquées. */
export function reinitialiserMotDePasse(id: string, version: string): Promise<CompteEtMotDePasse> {
  return api<CompteEtMotDePasse>(`/api/comptes/${encodeURIComponent(id)}/reinitialisation`, { method: "POST", headers: enTeteVersion(version) });
}
