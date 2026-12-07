import { api } from "@/lib/api";
import type { HistoriquePatient } from "@/lib/types";

/*
 * Patients, via les routes BFF /api/patients.
 * Un médecin ne voit que les patients qui ont au moins un RDV avec lui, et seulement ces RDV (403 sinon).
 */

/** Dernière visite et RDV d'un patient, du plus récent au plus ancien. */
export function historiquePatient(id: string, taille = 20): Promise<HistoriquePatient> {
  return api<HistoriquePatient>(`/api/patients/${encodeURIComponent(id)}/historique?taille=${taille}`);
}
