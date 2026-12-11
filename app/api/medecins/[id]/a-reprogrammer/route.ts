import { rdvAReprogrammer } from "@/lib/medecins";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { lireMedecinParId, lireTousRendezVous } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { medecinIntrouvable } from "@/lib/server/medecins";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";

/**
 * GET /api/medecins/{id}/a-reprogrammer → RdvAReprogrammer[] : RDV planifiés pas encore commencés qui ne tiennent
 * plus dans les horaires du médecin (tous s'il est inactif), triés par début. Calculé à chaque lecture : un RDV
 * reprogrammé dans les horaires, annulé ou honoré sort de la liste sans autre action.
 * Secrétaire et Admin (ceux qui reprogramment). 400, 401, 403, 404. Règles : docs/api/regles-medecins.md (§ 7).
 */
export async function GET(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ["Secretaire", "Admin"] });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de médecin invalide.");

  if (!modeDemoActif()) return relayerVersApi(request, `/medecins/${id}/a-reprogrammer`);

  await delaiDemo();
  const medecin = lireMedecinParId(id);
  if (!medecin) return medecinIntrouvable();
  return reponseJson(rdvAReprogrammer(medecin, lireTousRendezVous(id), maintenantServeur()));
}
