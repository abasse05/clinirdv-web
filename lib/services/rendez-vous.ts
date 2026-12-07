import { api, enTeteVersion } from "@/lib/api";
import type { RendezVous } from "@/lib/types";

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
