import { api, enTeteVersion } from "@/lib/api";
import type { CreerPatient, HistoriquePatient, ModifierPatient, PagePatients, Patient } from "@/lib/types";

/*
 * Patients, via les routes BFF /api/patients.
 * Un médecin ne voit que les patients qui ont au moins un RDV avec lui, et seulement ces RDV (403 sinon) ;
 * seuls le secrétariat et l'Admin créent et modifient un dossier.
 */

export type FiltrePatients = { q: string; page: number; taille: number };

/** Liste paginée, triée par nom ; `q` : recherche par nom, prénoms ou chiffres du téléphone. */
export function listerPatients({ q, page, taille }: FiltrePatients): Promise<PagePatients> {
  const params = new URLSearchParams({ ...(q ? { q } : {}), page: String(page), taille: String(taille) });
  return api<PagePatients>(`/api/patients?${params}`);
}

/** Dossier complet d'un patient, avec sa `version` (à renvoyer pour le modifier). */
export function lirePatient(id: string): Promise<Patient> {
  return api<Patient>(`/api/patients/${encodeURIComponent(id)}`);
}

/**
 * Crée un dossier. 409 `doublon-possible` (`ApiError.doublonPossible`, liste dans `problem.doublons`) :
 * renvoyer la demande avec `doublonsConfirmes` après confirmation explicite (« Créer quand même »).
 */
export function creerPatient(demande: CreerPatient): Promise<Patient> {
  return api<Patient>("/api/patients", { method: "POST", body: demande });
}

/**
 * Modifie un dossier (champs modifiés seulement), version attendue dans `If-Match`.
 * 409 `version-perimee` : modifié sur un autre poste ; 409 `doublon-possible` : comme à la création.
 */
export function modifierPatient(id: string, version: string, demande: ModifierPatient): Promise<Patient> {
  return api<Patient>(`/api/patients/${encodeURIComponent(id)}`, { method: "PATCH", headers: enTeteVersion(version), body: demande });
}

/** Dernière visite et RDV d'un patient, du plus récent au plus ancien. */
export function historiquePatient(id: string, taille = 20): Promise<HistoriquePatient> {
  return api<HistoriquePatient>(`/api/patients/${encodeURIComponent(id)}/historique?taille=${taille}`);
}
