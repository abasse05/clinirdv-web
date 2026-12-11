import { TAILLE_PAGE_AUDIT_MAX, TAILLE_PAGE_JOURNAL, filtrerAudit, lireFiltresAudit } from "@/lib/audit";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { lireAudit } from "@/lib/server/demo/magasin";
import { probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import type { AuditEntry, PageResult } from "@/lib/types";

/** Entier entre `min` et `max`, la valeur par défaut si absent, `null` si invalide. */
function lireEntier(valeur: string | null, defaut: number, min: number, max: number): number | null {
  if (valeur === null) return defaut;
  if (!/^\d{1,4}$/.test(valeur)) return null;
  const n = Number(valeur);
  return n >= min && n <= max ? n : null;
}

/**
 * GET /api/audit?page=1&taille=20&utilisateur=u-ya&type=Modification&du=2026-12-01&au=2026-12-07
 * → PageResult<AuditEntry>, du plus récent au plus ancien ; `total` compte les entrées filtrées. Admin uniquement.
 * Filtres facultatifs (règles pures : `lireFiltresAudit`, `filtrerAudit` de lib/audit.ts) : auteur, type d'action,
 * période en jours d'Abidjan, bornes incluses (`du` et `au` ensemble, 366 jours au plus).
 * Lecture seule : le journal n'a ni modification ni suppression.
 * 400 : page, taille ou filtre invalide (taille de 1 à 50). Règles côté API .NET : docs/api/regles-audit.md (§ 1).
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  const params = new URL(request.url).searchParams;
  const page = lireEntier(params.get("page"), 1, 1, 9999);
  const taille = lireEntier(params.get("taille"), TAILLE_PAGE_JOURNAL, 1, TAILLE_PAGE_AUDIT_MAX);
  if (page === null || taille === null) {
    return probleme(400, "Requête invalide", `« page » doit être un entier positif et « taille » un entier de 1 à ${TAILLE_PAGE_AUDIT_MAX}.`);
  }
  const filtres = lireFiltresAudit(params);
  if (!filtres.ok) return probleme(400, "Requête invalide", filtres.message);
  const { filtre } = filtres;

  if (!modeDemoActif()) {
    const relais = new URLSearchParams({ page: String(page), taille: String(taille) });
    if (filtre.utilisateur) relais.set("utilisateur", filtre.utilisateur);
    if (filtre.type) relais.set("type", filtre.type);
    if (filtre.du && filtre.au) {
      relais.set("du", filtre.du);
      relais.set("au", filtre.au);
    }
    return relayerVersApi(request, `/audit?${relais}`);
  }

  await delaiDemo();
  const journal = filtrerAudit(lireAudit(), filtre);
  const resultat: PageResult<AuditEntry> = {
    items: journal.slice((page - 1) * taille, page * taille),
    total: journal.length,
    page,
    taillePage: taille,
  };
  return reponseJson(resultat);
}
