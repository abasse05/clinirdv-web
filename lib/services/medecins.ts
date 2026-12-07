import { api } from "@/lib/api";
import type { Medecin } from "@/lib/types";

/** Médecins avec leurs horaires. Pour un médecin connecté : sa seule fiche. */
export function listerMedecins(): Promise<Medecin[]> {
  return api<Medecin[]>("/api/medecins");
}
