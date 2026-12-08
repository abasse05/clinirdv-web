import { api } from "@/lib/api";
import type { Periode } from "@/lib/periodes";
import type { StatistiquesActivite } from "@/lib/types";

/** Paramètres de la vue d'ensemble : la période (Jour, Semaine, Mois) qui contient `date` (jour ISO). */
export type DemandeActivite = { periode: Periode; date: string };

/** Activité de la clinique sur la période qui contient `date`. Admin uniquement. */
export function statistiquesActivite({ periode, date }: DemandeActivite): Promise<StatistiquesActivite> {
  return api<StatistiquesActivite>(`/api/statistiques/activite?${new URLSearchParams({ periode, date })}`);
}
