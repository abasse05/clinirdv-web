import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { lireAudit } from "@/lib/server/demo/magasin";
import { probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import type { AuditEntry, PageResult } from "@/lib/types";

const TAILLE_DEFAUT = 20;
const TAILLE_MAX = 50;

/** Entier entre `min` et `max`, la valeur par défaut si absent, `null` si invalide. */
function lireEntier(valeur: string | null, defaut: number, min: number, max: number): number | null {
  if (valeur === null) return defaut;
  if (!/^\d{1,4}$/.test(valeur)) return null;
  const n = Number(valeur);
  return n >= min && n <= max ? n : null;
}

/**
 * GET /api/audit?page=1&taille=20 → PageResult<AuditEntry>, du plus récent au plus ancien. Admin uniquement.
 * Lecture seule : le journal n'a ni modification ni suppression. Filtres complets avec l'écran Journal (J-*).
 * 400 : page ou taille invalide (taille de 1 à 50). Règles côté API .NET : docs/api/regles-audit.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  const params = new URL(request.url).searchParams;
  const page = lireEntier(params.get("page"), 1, 1, 9999);
  const taille = lireEntier(params.get("taille"), TAILLE_DEFAUT, 1, TAILLE_MAX);
  if (page === null || taille === null) {
    return probleme(400, "Requête invalide", `« page » doit être un entier positif et « taille » un entier de 1 à ${TAILLE_MAX}.`);
  }

  if (!modeDemoActif()) {
    return relayerVersApi(request, `/audit?${new URLSearchParams({ page: String(page), taille: String(taille) })}`);
  }

  await delaiDemo();
  const journal = lireAudit();
  const resultat: PageResult<AuditEntry> = {
    items: journal.slice((page - 1) * taille, page * taille),
    total: journal.length,
    page,
    taillePage: taille,
  };
  return reponseJson(resultat);
}
