import { api } from "@/lib/api";
import type { FiltreAudit } from "@/lib/audit";
import type { AuditEntry, PageResult } from "@/lib/types";

/*
 * Journal d'audit, via les routes BFF /api/audit (Admin uniquement, lecture seule : ni modification ni suppression).
 */

export type DemandeJournal = FiltreAudit & { page: number; taille: number };

/** Dernières entrées du journal d'audit, de la plus récente à la plus ancienne (tableau de bord Admin). */
export function dernieresActions(taille: number): Promise<PageResult<AuditEntry>> {
  return api<PageResult<AuditEntry>>(`/api/audit?${new URLSearchParams({ page: "1", taille: String(taille) })}`);
}

/** Une page du journal filtré ; `total` compte les entrées qui passent les filtres. */
export function listerAudit({ utilisateur, type, du, au, page, taille }: DemandeJournal): Promise<PageResult<AuditEntry>> {
  const params = new URLSearchParams({ page: String(page), taille: String(taille) });
  if (utilisateur) params.set("utilisateur", utilisateur);
  if (type) params.set("type", type);
  if (du && au) {
    params.set("du", du);
    params.set("au", au);
  }
  return api<PageResult<AuditEntry>>(`/api/audit?${params}`);
}

/** Une entrée complète (avant / après), pour le détail `?entree=<id>`. */
export function lireEntreeAudit(id: string): Promise<AuditEntry> {
  return api<AuditEntry>(`/api/audit/${encodeURIComponent(id)}`);
}
