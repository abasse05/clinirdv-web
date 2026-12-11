import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { lireAudit } from "@/lib/server/demo/magasin";
import { probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";

/**
 * GET /api/audit/{id} → AuditEntry complète (avant / après, champs inchangés). Admin uniquement.
 * Sert au détail `?entree=<id>` de l'écran Journal, même quand l'entrée est hors des filtres affichés
 * (liens du tableau de bord). Lecture seule, non journalisée.
 * 400 : id invalide. 401. 403. 404. Règles côté API .NET : docs/api/regles-audit.md (§ 2).
 */
export async function GET(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant d’entrée invalide.");

  if (!modeDemoActif()) return relayerVersApi(request, `/audit/${id}`);

  await delaiDemo();
  const entree = lireAudit().find((e) => e.id === id);
  if (!entree) return probleme(404, "Entrée introuvable", "Cette entrée du journal n’existe pas.");
  return reponseJson(entree);
}
