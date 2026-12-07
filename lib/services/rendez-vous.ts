import { api, enTeteVersion } from "@/lib/api";
import type { AnnulerRendezVous, ChangerStatutRdv, RendezVous } from "@/lib/types";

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
