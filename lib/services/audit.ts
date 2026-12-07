import { api } from "@/lib/api";
import type { AuditEntry, PageResult } from "@/lib/types";

/** Dernières entrées du journal d'audit, de la plus récente à la plus ancienne. Admin uniquement. */
export function dernieresActions(taille: number): Promise<PageResult<AuditEntry>> {
  return api<PageResult<AuditEntry>>(`/api/audit?${new URLSearchParams({ page: "1", taille: String(taille) })}`);
}
