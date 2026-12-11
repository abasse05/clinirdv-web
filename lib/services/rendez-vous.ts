import { api, enTeteVersion } from "@/lib/api";
import type { AnnulerRendezVous, ChangerStatutRdv, CreerRendezVous, RendezVous, ReprogrammerRendezVous } from "@/lib/types";

/*
 * Rendez-vous, via les routes BFF /api/rendez-vous.
 * Un médecin ne reçoit que ses propres RDV (filtré côté serveur, 403 sur le médecin d'un confrère).
 * Modifications : la version attendue passe dans `If-Match` (enTeteVersion), jamais dans le corps.
 */

export type FiltreRendezVous = {
  /** Premier jour, ISO « 2026-12-07 » (fuseau d'Abidjan). */
  du: string;
  /** Dernier jour inclus ; 31 jours au plus après `du`. */
  au: string;
  medecinId?: string | null;
};

/** RDV d'une période, triés par début. */
export function listerRendezVous({ du, au, medecinId }: FiltreRendezVous): Promise<RendezVous[]> {
  const params = new URLSearchParams({ du, au });
  if (medecinId) params.set("medecinId", medecinId);
  return api<RendezVous[]>(`/api/rendez-vous?${params}`);
}

/** Un RDV par son identifiant (reprogrammation). Médecin : ses seuls RDV (403 sinon). */
export function lireRendezVous(id: string): Promise<RendezVous> {
  return api<RendezVous>(`/api/rendez-vous/${encodeURIComponent(id)}`);
}

/**
 * Prise de RDV (Secrétaire, Admin). Renvoie le RDV créé. Erreurs : 422 `creneau-invalide`, 409 `creneau-pris`
 * (`creneauxProposes`), 409 `patient-indisponible` (voir `ApiError`).
 */
export function creerRendezVous(demande: CreerRendezVous): Promise<RendezVous> {
  return api<RendezVous>("/api/rendez-vous", { method: "POST", body: demande });
}

/** Note l'arrivée du patient en salle d'attente (Secrétaire, Admin). Renvoie le RDV avec sa nouvelle version. */
export function marquerArrivee(id: string, version: string): Promise<RendezVous> {
  return api<RendezVous>(`/api/rendez-vous/${encodeURIComponent(id)}/arrivee`, { method: "POST", headers: enTeteVersion(version) });
}

/** Retire l'arrivée notée (« Annuler » du toast). Renvoie le RDV avec sa nouvelle version. */
export function annulerArrivee(id: string, version: string): Promise<RendezVous> {
  return api<RendezVous>(`/api/rendez-vous/${encodeURIComponent(id)}/arrivee`, { method: "DELETE", headers: enTeteVersion(version) });
}

const chemin = (id: string, action: string) => `/api/rendez-vous/${encodeURIComponent(id)}/${action}`;

/** Honoré ou Absent (Médecin sur ses RDV, Secrétaire, Admin). Renvoie le RDV avec sa nouvelle version. */
export function changerStatut(id: string, version: string, statut: ChangerStatutRdv["statut"]): Promise<RendezVous> {
  const corps: ChangerStatutRdv = { statut };
  return api<RendezVous>(chemin(id, "statut"), { method: "POST", headers: enTeteVersion(version), body: corps });
}

/** Annulation avec motif obligatoire. Renvoie le RDV annulé avec sa nouvelle version. */
export function annulerRendezVous(id: string, version: string, demande: AnnulerRendezVous): Promise<RendezVous> {
  return api<RendezVous>(chemin(id, "annulation"), { method: "POST", headers: enTeteVersion(version), body: demande });
}

/**
 * « Annuler » du toast : remet le statut d'avant le dernier changement (seul son auteur, dans les 5 minutes).
 * `version` : celle renvoyée par le changement. Renvoie le RDV restauré avec sa nouvelle version.
 */
export function restaurerStatut(id: string, version: string): Promise<RendezVous> {
  return api<RendezVous>(chemin(id, "restauration"), { method: "POST", headers: enTeteVersion(version) });
}

/**
 * Reprogrammation : déplace le RDV (même médecin) sur le créneau `debut` (Secrétaire, Admin).
 * Renvoie le RDV déplacé avec sa nouvelle version. Erreurs : celles de la création, plus 409 `version-perimee`
 * et `etat-incompatible`.
 */
export function reprogrammerRendezVous(id: string, version: string, debut: string): Promise<RendezVous> {
  const corps: ReprogrammerRendezVous = { debut };
  return api<RendezVous>(chemin(id, "creneau"), { method: "PATCH", headers: enTeteVersion(version), body: corps });
}
