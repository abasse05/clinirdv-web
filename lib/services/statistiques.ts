import { api } from "@/lib/api";
import type { StatistiquesActivite } from "@/lib/types";

/** Activité de la clinique sur une période (jours ISO, bornes incluses, 31 jours au plus). Admin uniquement. */
export function statistiquesActivite({ du, au }: { du: string; au: string }): Promise<StatistiquesActivite> {
  return api<StatistiquesActivite>(`/api/statistiques/activite?${new URLSearchParams({ du, au })}`);
}
