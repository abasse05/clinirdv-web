import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { refusProprietaire } from "@/lib/server/demo/droits";
import { lireRendezVousParId } from "@/lib/server/demo/magasin";
import { etag, probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, rdvIntrouvable, type ContexteId } from "@/lib/server/rendez-vous";

/**
 * GET /api/rendez-vous/{id} → RendezVous, en-tête `ETag` (version à renvoyer dans `If-Match`).
 * Tous les rôles ; un médecin ne lit que ses propres RDV (403 sur celui d'un confrère). 400 (id), 401, 404.
 * Sert la reprogrammation (assistant de prise de RDV, `?rdv=`). Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 14).
 */
export async function GET(request: Request, ctx: ContexteId) {
  const session = await protegerRoute(request);
  if (session instanceof Response) return session;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de rendez-vous invalide.");

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}`);

  await delaiDemo();
  const rdv = lireRendezVousParId(id);
  if (!rdv) return rdvIntrouvable();
  const interdit = refusProprietaire(session, rdv);
  if (interdit) return interdit;
  return reponseJson(rdv, 200, { ETag: etag(rdv.version) });
}
