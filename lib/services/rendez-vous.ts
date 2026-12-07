import { api } from "@/lib/api";
import type { RendezVous } from "@/lib/types";

/*
 * Rendez-vous, via les routes BFF /api/rendez-vous.
 * Un médecin ne reçoit que ses propres RDV (filtré côté serveur, 403 sur le médecin d'un confrère).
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
