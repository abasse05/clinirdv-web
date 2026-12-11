import { api, enTeteVersion } from "@/lib/api";
import type { EnregistrerMedecin, Medecin, RdvAReprogrammer } from "@/lib/types";

/*
 * Médecins, via les routes BFF /api/medecins.
 * Lecture : Secrétaire et Admin (tous), Médecin (sa fiche). Création et modification : Admin.
 * Aucun RDV n'est jamais annulé par une modification : ceux qui sortent des horaires sont « à reprogrammer ».
 */

export function listerMedecins(): Promise<Medecin[]> {
  return api<Medecin[]>("/api/medecins");
}

/** Une fiche, avec sa `version` (à renvoyer pour la modifier). */
export function lireMedecin(id: string): Promise<Medecin> {
  return api<Medecin>(`/api/medecins/${encodeURIComponent(id)}`);
}

export function creerMedecin(demande: EnregistrerMedecin): Promise<Medecin> {
  return api<Medecin>("/api/medecins", { method: "POST", body: demande });
}

/**
 * Modifie une fiche (complète), version attendue dans `If-Match`.
 * 409 `version-perimee` : modifiée sur un autre poste. 409 `rdv-a-reprogrammer` (`ApiError.rdvAReprogrammer`,
 * liste dans `problem.rendezVous`) : renvoyer avec `rdvConfirmes` après confirmation explicite.
 */
export function modifierMedecin(id: string, version: string, demande: EnregistrerMedecin): Promise<Medecin> {
  return api<Medecin>(`/api/medecins/${encodeURIComponent(id)}`, { method: "PATCH", headers: enTeteVersion(version), body: demande });
}

/** RDV planifiés à venir hors des horaires du médecin (tous s'il est inactif), à reprogrammer. */
export function rdvAReprogrammer(id: string): Promise<RdvAReprogrammer[]> {
  return api<RdvAReprogrammer[]>(`/api/medecins/${encodeURIComponent(id)}/a-reprogrammer`);
}
